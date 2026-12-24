"use client";

import { useState, useEffect, useRef, type FormEvent, type ChangeEvent } from "react";
import { useSearchParams } from "next/navigation";
import {
  FolderOpen,
  Search,
  Plus,
  Upload,
  Link2,
  Eye,
  Download,
  Pencil,
  Trash2,
  FileText,
  Image as ImageIcon,
  ExternalLink,
  CheckCircle2,
  AlertCircle,
  X,
  Loader2,
  Tag,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import type { Role, StorageType } from "@prisma/client";
import { cn, formatDateId } from "@/lib/utils";
import { uploadFileToDrive, formatFileSize } from "@/lib/client-upload";
import {
  DocumentPreviewModal,
  type PreviewableAttachment,
} from "@/components/shared/DocumentPreviewModal";

export interface BankDataItem {
  id: string;
  title: string;
  description: string | null;
  tags: string | null;
  year: number;
  categoryId: string | null;
  storageType: StorageType;
  driveFileId: string | null;
  fileUrl: string;
  fileName: string;
  mimeType: string | null;
  fileSize: number | null;
  uploadedById: string;
  createdAt: string;
  category: { id: string; name: string } | null;
  uploadedBy: { id: string; fullName: string };
}

interface BankDataClientProps {
  currentUser: {
    id: string;
    fullName: string;
    role: Role;
  };
  initialDocuments: BankDataItem[];
  initialPagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
  categories: Array<{ id: string; name: string }>;
  googleDriveConfigured: boolean;
  defaultYear: number;
}

export function BankDataClient({
  currentUser,
  initialDocuments,
  initialPagination,
  categories,
  googleDriveConfigured,
  defaultYear,
}: BankDataClientProps) {
  const searchParams = useSearchParams();
  const isReadOnly = currentUser.role === "PIMPINAN";

  // Filters & Pagination
  const [searchQuery, setSearchQuery] = useState("");
  const [yearFilter, setYearFilter] = useState<string>("all");
  const [categoryFilter, setCategoryFilter] = useState<string>("");
  const [page, setPage] = useState(initialPagination.page);
  const [pagination, setPagination] = useState(initialPagination);

  // Data
  const [documents, setDocuments] = useState<BankDataItem[]>(initialDocuments);
  const [loading, setLoading] = useState(false);

  // Toast
  const [toast, setToast] = useState<{ type: "success" | "error"; text: string } | null>(
    null
  );

  // Preview Modal
  const [previewDoc, setPreviewDoc] = useState<BankDataItem | null>(null);

  // Upload / Edit Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingDoc, setEditingDoc] = useState<BankDataItem | null>(null);
  const [formTitle, setFormTitle] = useState("");
  const [formYear, setFormYear] = useState(String(defaultYear));
  const [formCategoryId, setFormCategoryId] = useState("");
  const [formTags, setFormTags] = useState("");
  const [formDescription, setFormDescription] = useState("");
  const [uploadMode, setUploadMode] = useState<"GDRIVE" | "EXTERNAL_LINK">("GDRIVE");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [extUrl, setExtUrl] = useState("");
  const [extFileName, setExtFileName] = useState("");
  const [saving, setSaving] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const initialLoadRef = useRef(true);

  function showToast(type: "success" | "error", text: string) {
    setToast({ type, text });
    setTimeout(() => setToast(null), 4000);
  }

  useEffect(() => {
    if (searchParams.get("new") === "1" && !isReadOnly) {
      openCreateModal();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  async function fetchDocuments(targetPage = page) {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      params.set("year", yearFilter);
      params.set("page", String(targetPage));
      params.set("pageSize", String(pagination.pageSize));
      if (categoryFilter) params.set("categoryId", categoryFilter);
      if (searchQuery.trim()) params.set("search", searchQuery.trim());

      const res = await fetch(`/api/bank-data?${params.toString()}`, {
        cache: "no-store",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal memuat Bank Data.");
      setDocuments(data.documents || []);
      if (data.pagination) setPagination(data.pagination);
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "Error");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (initialLoadRef.current) {
      initialLoadRef.current = false;
      return;
    }
    const timer = setTimeout(() => {
      setPage(1);
      void fetchDocuments(1);
    }, 220);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchQuery, yearFilter, categoryFilter]);

  function openCreateModal() {
    setEditingDoc(null);
    setFormTitle("");
    setFormYear(String(defaultYear));
    setFormCategoryId("");
    setFormTags("");
    setFormDescription("");
    setUploadMode(googleDriveConfigured ? "GDRIVE" : "EXTERNAL_LINK");
    setSelectedFile(null);
    setUploadProgress(null);
    setExtUrl("");
    setExtFileName("");
    setModalOpen(true);
  }

  function openEditModal(doc: BankDataItem) {
    setEditingDoc(doc);
    setFormTitle(doc.title);
    setFormYear(String(doc.year));
    setFormCategoryId(doc.categoryId || "");
    setFormTags(doc.tags || "");
    setFormDescription(doc.description || "");
    setModalOpen(true);
  }

  function handleFileSelected(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    if (!googleDriveConfigured) {
      showToast("error", "Google Drive belum dikonfigurasi.");
      return;
    }

    // Hold file in browser memory — only upload to Google Drive when user clicks Save!
    setSelectedFile(file);
    if (!formTitle.trim()) {
      setFormTitle(file.name.replace(/\.[^.]+$/, ""));
    }
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    if (uploadProgress !== null) {
      showToast("error", "Tunggu proses upload file selesai.");
      return;
    }

    setSaving(true);
    try {
      if (editingDoc) {
        const res = await fetch(`/api/bank-data/${editingDoc.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: formTitle,
            year: Number(formYear) || defaultYear,
            categoryId: formCategoryId || null,
            tags: formTags || null,
            description: formDescription || null,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Gagal memperbarui dokumen.");
        showToast("success", "Informasi dokumen Bank Data diperbarui.");
      } else {
        let payload;
        if (uploadMode === "GDRIVE") {
          if (!selectedFile) {
            showToast("error", "Silakan pilih file terlebih dahulu.");
            setSaving(false);
            return;
          }
          setUploadProgress(5);
          const yearNum = Number(formYear) || defaultYear;
          const uploaded = await uploadFileToDrive({
            file: selectedFile,
            year: yearNum,
            moduleFolder: "Bank-Data",
            docStage: "FINAL",
            onProgress: (pct) => setUploadProgress(pct),
          });
          payload = {
            title: formTitle,
            year: yearNum,
            categoryId: formCategoryId || null,
            tags: formTags || null,
            description: formDescription || null,
            storageType: "GDRIVE",
            driveFileId: uploaded.driveFileId,
            fileUrl: uploaded.fileUrl,
            fileName: uploaded.fileName,
            mimeType: uploaded.mimeType,
            fileSize: uploaded.fileSize,
          };
        } else {
          const url = extUrl.trim();
          try {
            new URL(url);
          } catch {
            showToast("error", "Format URL tautan tidak valid.");
            setSaving(false);
            return;
          }
          payload = {
            title: formTitle,
            year: Number(formYear) || defaultYear,
            categoryId: formCategoryId || null,
            tags: formTags || null,
            description: formDescription || null,
            storageType: "EXTERNAL_LINK",
            driveFileId: null,
            fileUrl: url,
            fileName: extFileName.trim() || formTitle,
            mimeType: null,
            fileSize: null,
          };
        }

        const res = await fetch("/api/bank-data", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Gagal menyimpan dokumen.");
        showToast("success", "Dokumen berhasil ditambahkan ke Bank Data.");
      }

      setModalOpen(false);
      setSelectedFile(null);
      await fetchDocuments(1);
      setPage(1);
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "Terjadi kesalahan.");
    } finally {
      setUploadProgress(null);
      setSaving(false);
    }
  }

  async function handleDelete(doc: BankDataItem) {
    const ok = confirm(
      `Hapus dokumen "${doc.title}" dari Bank Data?\n\nFile di Google Drive (jika tidak dipakai di modul lain) akan dipindahkan ke Trash.`
    );
    if (!ok) return;

    try {
      const res = await fetch(`/api/bank-data/${doc.id}`, { method: "DELETE" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal menghapus dokumen.");
      showToast("success", "Dokumen Bank Data dihapus.");
      await fetchDocuments(page);
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "Error");
    }
  }

  function getExportUrl(): string {
    const params = new URLSearchParams();
    params.set("year", yearFilter);
    if (categoryFilter) params.set("categoryId", categoryFilter);
    if (searchQuery.trim()) params.set("search", searchQuery.trim());
    return `/api/bank-data/export?${params.toString()}`;
  }

  function toPreviewable(doc: BankDataItem): PreviewableAttachment {
    return {
      id: doc.id,
      fileName: doc.fileName,
      mimeType: doc.mimeType,
      fileSize: doc.fileSize,
      storageType: doc.storageType,
      driveFileId: doc.driveFileId,
      fileUrl: doc.fileUrl,
      previewUrl: `/api/bank-data/${doc.id}/file`,
      downloadUrl: `/api/bank-data/${doc.id}/file?download=1`,
    };
  }

  const yearOptions = [
    defaultYear + 1,
    defaultYear,
    defaultYear - 1,
    defaultYear - 2,
    defaultYear - 3,
  ];

  return (
    <>
      <div className="space-y-5">
        {/* Hero Search Banner */}
        <section className="rounded-2xl border border-slate-200/80 bg-gradient-to-r from-slate-900 via-slate-900 to-blue-950 p-6 text-white shadow-sm">
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight">
                Bank Data (Knowledge Base)
              </h1>
              <p className="mt-1 text-xs sm:text-sm text-slate-300">
                Pusat referensi dokumen final non-disposisi — Regulasi, Renstra, Renja,
                LKJ, Pedoman, &amp; Template untuk seluruh staf.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <a
                href={getExportUrl()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800/80 px-3.5 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-800 transition"
              >
                <Download className="h-3.5 w-3.5" />
                Ekspor CSV
              </a>
              {!isReadOnly && (
                <button
                  type="button"
                  onClick={openCreateModal}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-blue-500 transition shadow-sm"
                >
                  <Plus className="h-4 w-4" />
                  Upload Bank Data
                </button>
              )}
            </div>
          </div>

          {/* Hero Search Input + Year */}
          <div className="mt-4 flex flex-col gap-2.5 sm:flex-row">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari judul dokumen, kata kunci (misal: Renstra, Permendagri, LKJ, template)..."
                className="w-full rounded-xl border border-slate-700 bg-slate-800/90 py-2.5 pl-10 pr-4 text-sm text-white placeholder:text-slate-400 focus:border-blue-400 focus:outline-none"
              />
            </div>
            <select
              value={yearFilter}
              onChange={(e) => setYearFilter(e.target.value)}
              className="sm:w-40 rounded-xl border border-slate-700 bg-slate-800/90 px-3 py-2.5 text-sm text-white focus:border-blue-400 focus:outline-none"
            >
              <option value="all">Semua Tahun</option>
              {yearOptions.map((y) => (
                <option key={y} value={String(y)}>
                  Tahun {y}
                </option>
              ))}
            </select>
          </div>
        </section>

        {/* Category Filter Chips */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setCategoryFilter("")}
            className={cn(
              "rounded-full border px-3.5 py-1.5 text-xs font-semibold transition",
              categoryFilter === ""
                ? "border-blue-600 bg-blue-600 text-white"
                : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
            )}
          >
            Semua ({pagination.total})
          </button>
          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() =>
                setCategoryFilter((prev) => (prev === cat.id ? "" : cat.id))
              }
              className={cn(
                "rounded-full border px-3.5 py-1.5 text-xs font-semibold transition",
                categoryFilter === cat.id
                  ? "border-blue-600 bg-blue-600 text-white"
                  : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
              )}
            >
              {cat.name}
            </button>
          ))}
        </div>

        {/* Documents Grid */}
        {loading ? (
          <div className="flex items-center justify-center rounded-2xl border border-slate-200 bg-white py-20 text-slate-500">
            <Loader2 className="h-5 w-5 animate-spin mr-2 text-blue-600" />
            <span className="text-sm">Memuat Bank Data...</span>
          </div>
        ) : documents.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white py-16 px-6 text-center shadow-xs">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
              <FolderOpen className="h-6 w-6" />
            </div>
            <h3 className="mt-4 text-sm font-bold text-slate-800">
              Belum ada dokumen ditemukan
            </h3>
            <p className="mt-1 text-xs text-slate-500 max-w-sm mx-auto">
              {searchQuery || categoryFilter || yearFilter !== "all"
                ? "Coba ubah kata kunci pencarian atau filter kategori/tahun."
                : "Unggah dokumen regulasi, Renstra, Renja, LKJ, atau template pertama Anda."}
            </p>
            {!isReadOnly && (
              <button
                type="button"
                onClick={openCreateModal}
                className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
              >
                <Plus className="h-4 w-4" />
                Upload Dokumen Pertama
              </button>
            )}
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {documents.map((doc) => {
                const canModify =
                  !isReadOnly &&
                  (currentUser.role === "ADMIN" ||
                    currentUser.role === "KATIMJA" ||
                    doc.uploadedById === currentUser.id);

                const isExternal = doc.storageType === "EXTERNAL_LINK" || !doc.driveFileId;
                const isImage = !isExternal && doc.mimeType?.startsWith("image/");
                const tagList = doc.tags
                  ? doc.tags
                      .split(",")
                      .map((t) => t.trim())
                      .filter(Boolean)
                  : [];

                return (
                  <div
                    key={doc.id}
                    className="flex flex-col rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs hover:border-blue-300 hover:shadow-sm transition"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                          {isExternal ? (
                            <ExternalLink className="h-4 w-4 text-emerald-600" />
                          ) : isImage ? (
                            <ImageIcon className="h-4 w-4 text-sky-600" />
                          ) : (
                            <FileText className="h-4 w-4" />
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-700">
                            {doc.year}
                          </span>
                          {doc.category && (
                            <span className="rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                              {doc.category.name}
                            </span>
                          )}
                        </div>
                      </div>

                      {canModify && (
                        <div className="flex items-center gap-0.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => openEditModal(doc)}
                            title="Edit informasi"
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(doc)}
                            title="Hapus dokumen"
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      )}
                    </div>

                    <h3 className="mt-3 text-sm font-bold text-slate-900 leading-snug line-clamp-2">
                      {doc.title}
                    </h3>

                    {doc.description && (
                      <p className="mt-1 text-xs text-slate-500 line-clamp-2">
                        {doc.description}
                      </p>
                    )}

                    {tagList.length > 0 && (
                      <div className="mt-2.5 flex flex-wrap gap-1">
                        {tagList.slice(0, 4).map((t) => (
                          <span
                            key={t}
                            className="inline-flex items-center gap-0.5 rounded-md bg-slate-50 border border-slate-200 px-1.5 py-0.5 text-[10px] font-medium text-slate-600"
                          >
                            <Tag className="h-2.5 w-2.5 text-slate-400" />
                            {t}
                          </span>
                        ))}
                      </div>
                    )}

                    <div className="mt-auto pt-3.5">
                      <p className="text-[11px] text-slate-400 truncate">
                        {doc.uploadedBy.fullName} · {formatDateId(doc.createdAt)}
                        {doc.fileSize ? ` · ${formatFileSize(doc.fileSize)}` : ""}
                      </p>

                      <div className="mt-2.5 flex items-center gap-2 border-t border-slate-100 pt-2.5">
                        <button
                          type="button"
                          onClick={() => setPreviewDoc(doc)}
                          className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100 transition"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          Preview
                        </button>
                        {isExternal ? (
                          <a
                            href={doc.fileUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                            Buka Link
                          </a>
                        ) : (
                          <a
                            href={`/api/bank-data/${doc.id}/file?download=1`}
                            className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition"
                          >
                            <Download className="h-3.5 w-3.5" />
                            Unduh
                          </a>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Pagination Bar */}
            {pagination.totalPages > 1 && (
              <div className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white px-4 py-3 text-xs">
                <span className="text-slate-500">
                  Halaman <strong>{pagination.page}</strong> dari{" "}
                  <strong>{pagination.totalPages}</strong> ({pagination.total} dokumen)
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={page <= 1}
                    onClick={() => {
                      const next = page - 1;
                      setPage(next);
                      void fetchDocuments(next);
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                    Sebelumnya
                  </button>
                  <button
                    type="button"
                    disabled={page >= pagination.totalPages}
                    onClick={() => {
                      const next = page + 1;
                      setPage(next);
                      void fetchDocuments(next);
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                  >
                    Berikutnya
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* Toast */}
      {toast && (
        <div
          className={cn(
            "fixed bottom-20 lg:bottom-6 right-4 z-[80] flex items-center gap-2.5 rounded-xl border px-4 py-3 text-sm font-medium shadow-lg",
            toast.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-red-200 bg-red-50 text-red-800"
          )}
        >
          {toast.type === "success" ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          ) : (
            <AlertCircle className="h-4 w-4 shrink-0" />
          )}
          <span>{toast.text}</span>
        </div>
      )}

      {/* Modal Upload / Edit Bank Data */}
      {modalOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/60 p-3 sm:p-4 backdrop-blur-xs">
          <div className="flex max-h-[92vh] w-full max-w-xl flex-col rounded-2xl bg-white shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  {editingDoc ? "Edit Dokumen Bank Data" : "Upload Dokumen Bank Data"}
                </h2>
                <p className="text-xs text-slate-500">
                  Dokumen referensi akan dapat dibaca &amp; diunduh oleh seluruh tim.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form
              onSubmit={handleSave}
              className="flex-1 overflow-y-auto px-5 py-4 space-y-4"
            >
              {!editingDoc && (
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-3">
                  <div className="grid grid-cols-2 gap-2 rounded-lg bg-slate-200/70 p-1">
                    <button
                      type="button"
                      onClick={() => setUploadMode("GDRIVE")}
                      className={cn(
                        "rounded-md py-1.5 text-xs font-semibold transition",
                        uploadMode === "GDRIVE"
                          ? "bg-white text-blue-700 shadow-2xs"
                          : "text-slate-600"
                      )}
                    >
                      Upload ke Google Drive
                    </button>
                    <button
                      type="button"
                      onClick={() => setUploadMode("EXTERNAL_LINK")}
                      className={cn(
                        "rounded-md py-1.5 text-xs font-semibold transition",
                        uploadMode === "EXTERNAL_LINK"
                          ? "bg-white text-emerald-700 shadow-2xs"
                          : "text-slate-600"
                      )}
                    >
                      Tempel Link Eksternal
                    </button>
                  </div>

                  {uploadMode === "GDRIVE" ? (
                    <div>
                      <input
                        ref={fileInputRef}
                        type="file"
                        onChange={handleFileSelected}
                        className="hidden"
                      />
                      <button
                        type="button"
                        disabled={saving || uploadProgress !== null}
                        onClick={() => fileInputRef.current?.click()}
                        className="w-full inline-flex items-center justify-center gap-2 rounded-xl border-2 border-dashed border-blue-300 bg-white py-4 px-3 text-xs font-semibold text-blue-700 hover:bg-blue-50/60 transition"
                      >
                        <Upload className="h-4 w-4" />
                        {selectedFile
                          ? `Ganti File (${selectedFile.name})`
                          : "Pilih File PDF / Word / Excel / Gambar"}
                      </button>

                      {uploadProgress !== null && (
                        <div className="mt-2">
                          <div className="flex justify-between text-[11px] font-medium text-blue-700">
                            <span>Mengunggah ke SIRENA_ARCHIVE/{formYear}/Bank-Data...</span>
                            <span>{uploadProgress}%</span>
                          </div>
                          <div className="mt-1 h-1.5 w-full rounded-full bg-blue-100 overflow-hidden">
                            <div
                              className="h-full rounded-full bg-blue-600 transition-all"
                              style={{ width: `${uploadProgress}%` }}
                            />
                          </div>
                        </div>
                      )}

                      {selectedFile && uploadProgress === null && (
                        <div className="mt-2 flex items-center justify-between gap-2 rounded-lg border border-blue-200 bg-blue-50/60 px-3 py-2 text-xs">
                          <span className="flex items-center gap-1.5 font-medium text-blue-800 truncate">
                            <FileText className="h-3.5 w-3.5 shrink-0" />
                            <span className="truncate">{selectedFile.name}</span>
                            <span className="shrink-0 text-[11px] text-blue-600">
                              ({formatFileSize(selectedFile.size)} · diunggah saat Simpan)
                            </span>
                          </span>
                          <button
                            type="button"
                            onClick={() => setSelectedFile(null)}
                            title="Batalkan pilihan file"
                            className="shrink-0 rounded p-0.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <input
                        type="url"
                        required
                        value={extUrl}
                        onChange={(e) => setExtUrl(e.target.value)}
                        placeholder="https://drive.google.com/..."
                        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
                      />
                      <input
                        type="text"
                        value={extFileName}
                        onChange={(e) => setExtFileName(e.target.value)}
                        placeholder="Nama file / label link (opsional)"
                        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
                      />
                    </div>
                  )}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Judul Dokumen <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={formTitle}
                  onChange={(e) => setFormTitle(e.target.value)}
                  placeholder="Contoh: Renstra Balitbangda Provinsi Lampung 2025-2029"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Kategori
                  </label>
                  <select
                    value={formCategoryId}
                    onChange={(e) => setFormCategoryId(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
                  >
                    <option value="">-- Pilih Kategori --</option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Tahun Dokumen
                  </label>
                  <input
                    type="number"
                    min={2000}
                    max={2100}
                    value={formYear}
                    onChange={(e) => setFormYear(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Kata Kunci / Tags (pisahkan dengan koma)
                </label>
                <input
                  type="text"
                  value={formTags}
                  onChange={(e) => setFormTags(e.target.value)}
                  placeholder="Contoh: renstra, perencanaan, 2026, final"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Deskripsi Ringkas
                </label>
                <textarea
                  rows={2}
                  value={formDescription}
                  onChange={(e) => setFormDescription(e.target.value)}
                  placeholder="Keterangan singkat isi dokumen agar mudah ditemukan rekan tim..."
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>

              <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving || uploadProgress !== null}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-5 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
                >
                  {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  {editingDoc ? "Simpan Perubahan" : "Simpan ke Bank Data"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Preview Modal */}
      {previewDoc && (
        <DocumentPreviewModal
          attachments={[toPreviewable(previewDoc)]}
          initialIndex={0}
          title={`${previewDoc.title} (${previewDoc.year})`}
          onClose={() => setPreviewDoc(null)}
        />
      )}
    </>
  );
}
