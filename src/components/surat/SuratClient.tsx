"use client";

import { useState, useEffect, useRef, type FormEvent, type ChangeEvent } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Mail,
  Send,
  Search,
  Plus,
  Camera,
  Upload,
  Link2,
  Eye,
  Pencil,
  Trash2,
  Download,
  FileText,
  Image as ImageIcon,
  ExternalLink,
  ClipboardPlus,
  CheckCircle2,
  AlertCircle,
  Clock,
  X,
  Loader2,
  Paperclip,
  Users,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import type { LetterType, Role, TaskPriority } from "@prisma/client";
import { cn, formatDateId, ROLE_LABELS } from "@/lib/utils";
import {
  uploadFileToDrive,
  formatFileSize,
  type UploadedAttachmentPayload,
} from "@/lib/client-upload";
import {
  DocumentPreviewModal,
  type PreviewableAttachment,
} from "@/components/shared/DocumentPreviewModal";

export interface LetterAttachmentItem extends PreviewableAttachment {
  docStage: "LAMPIRAN" | "DRAF" | "FINAL";
  createdAt: string;
}

export interface LetterDispositionItem {
  id: string;
  title: string;
  status: string;
  priority: TaskPriority;
  deadline: string | null;
  assignees: Array<{ user: { id: string; fullName: string } }>;
}

export interface LetterItem {
  id: string;
  type: LetterType;
  letterNumber: string;
  letterDate: string;
  receivedDate: string | null;
  senderOrRecipient: string;
  subject: string;
  notes: string | null;
  year: number;
  categoryId: string | null;
  sourceTaskId: string | null;
  createdById: string;
  createdAt: string;
  category: { id: string; name: string } | null;
  createdBy: { id: string; fullName: string };
  sourceTask: { id: string; title: string } | null;
  dispositions: LetterDispositionItem[];
  attachments: LetterAttachmentItem[];
}

interface CategoryOption {
  id: string;
  name: string;
}

interface TeamUserOption {
  id: string;
  fullName: string;
  position: string | null;
  role: Role;
}

interface SuratClientProps {
  currentUser: {
    id: string;
    fullName: string;
    role: Role;
  };
  initialLetters: LetterItem[];
  initialPagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
  initialSummary: {
    masukCount: number;
    keluarCount: number;
    pendingDisposisiCount: number;
  };
  categories: CategoryOption[];
  teamUsers: TeamUserOption[];
  googleDriveConfigured: boolean;
  defaultYear: number;
}

interface PendingAttachment {
  tempId: string;
  fileName: string;
  mimeType: string | null;
  fileSize: number | null;
  storageType: "GDRIVE" | "EXTERNAL_LINK";
  driveFileId: string | null;
  fileUrl: string;
  docStage: "LAMPIRAN";
  compressedFrom?: number;
}

interface UploadingItem {
  id: string;
  fileName: string;
  progress: number;
}

function toInputDate(isoOrDate: string | Date | null | undefined): string {
  if (!isoOrDate) return "";
  const d = typeof isoOrDate === "string" ? new Date(isoOrDate) : isoOrDate;
  if (Number.isNaN(d.getTime())) return "";
  return d.toISOString().slice(0, 10);
}

export function SuratClient({
  currentUser,
  initialLetters,
  initialPagination,
  initialSummary,
  categories,
  teamUsers,
  googleDriveConfigured,
  defaultYear,
}: SuratClientProps) {
  const searchParams = useSearchParams();

  const isReadOnly = currentUser.role === "PIMPINAN";
  const canDeleteLetter =
    currentUser.role === "ADMIN" || currentUser.role === "KATIMJA";

  // Tabs & Filters
  const [activeTab, setActiveTab] = useState<LetterType>("MASUK");
  const [yearFilter, setYearFilter] = useState<string>(String(defaultYear));
  const [categoryFilter, setCategoryFilter] = useState<string>("");
  const [dispositionFilter, setDispositionFilter] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [dateFrom, setDateFrom] = useState<string>("");
  const [dateTo, setDateTo] = useState<string>("");

  // Data
  const [letters, setLetters] = useState<LetterItem[]>(initialLetters);
  const [pagination, setPagination] = useState(initialPagination);
  const [page, setPage] = useState(initialPagination.page);
  const [summary, setSummary] = useState(initialSummary);
  const [loadingList, setLoadingList] = useState(false);

  // Toast
  const [toast, setToast] = useState<{ type: "success" | "error"; text: string } | null>(
    null
  );

  // Preview Modal
  const [previewState, setPreviewState] = useState<{
    attachments: PreviewableAttachment[];
    initialIndex: number;
    title: string;
  } | null>(null);

  // Create / Edit Letter Modal
  const [letterModalOpen, setLetterModalOpen] = useState(false);
  const [editingLetter, setEditingLetter] = useState<LetterItem | null>(null);
  const [formType, setFormType] = useState<LetterType>("MASUK");
  const [formNumber, setFormNumber] = useState("");
  const [formLetterDate, setFormLetterDate] = useState(toInputDate(new Date()));
  const [formReceivedDate, setFormReceivedDate] = useState(toInputDate(new Date()));
  const [formSender, setFormSender] = useState("");
  const [formSubject, setFormSubject] = useState("");
  const [formCategoryId, setFormCategoryId] = useState("");
  const [formNotes, setFormNotes] = useState("");
  const [existingAttachments, setExistingAttachments] = useState<LetterAttachmentItem[]>(
    []
  );
  const [stagedFiles, setStagedFiles] = useState<Array<{ tempId: string; file: File }>>(
    []
  );
  const [pendingAttachments, setPendingAttachments] = useState<PendingAttachment[]>([]);
  const [uploadingItems, setUploadingItems] = useState<UploadingItem[]>([]);
  const [showLinkInput, setShowLinkInput] = useState(false);
  const [extLinkName, setExtLinkName] = useState("");
  const [extLinkUrl, setExtLinkUrl] = useState("");
  const [savingLetter, setSavingLetter] = useState(false);

  // Quick Disposition Modal
  const [dispModalLetter, setDispModalLetter] = useState<LetterItem | null>(null);
  const [dispTitle, setDispTitle] = useState("");
  const [dispDescription, setDispDescription] = useState("");
  const [dispPriority, setDispPriority] = useState<TaskPriority>("NORMAL");
  const [dispDeadline, setDispDeadline] = useState("");
  const [dispAssignees, setDispAssignees] = useState<string[]>([]);
  const [savingDisp, setSavingDisp] = useState(false);

  const cameraInputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const initialLoadRef = useRef(true);

  function showToast(type: "success" | "error", text: string) {
    setToast({ type, text });
    setTimeout(() => setToast(null), 4500);
  }

  // Open create modal automatically when navigated from Dashboard (+ Catat Surat Masuk)
  useEffect(() => {
    if (searchParams.get("new") === "1" && !isReadOnly) {
      openCreateModal("MASUK");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  async function fetchLetters(opts?: {
    type?: LetterType;
    year?: string;
    categoryId?: string;
    dispositionStatus?: string;
    search?: string;
    dateFrom?: string;
    dateTo?: string;
    page?: number;
  }) {
    setLoadingList(true);
    try {
      const targetPage = opts?.page ?? page;
      const params = new URLSearchParams();
      params.set("type", opts?.type ?? activeTab);
      params.set("year", opts?.year ?? yearFilter);
      params.set("page", String(targetPage));
      params.set("pageSize", String(pagination.pageSize));
      const cat = opts?.categoryId ?? categoryFilter;
      if (cat) params.set("categoryId", cat);
      const disp = opts?.dispositionStatus ?? dispositionFilter;
      if ((opts?.type ?? activeTab) === "MASUK" && disp !== "all") {
        params.set("dispositionStatus", disp);
      }
      const q = (opts?.search ?? searchQuery).trim();
      if (q) params.set("search", q);
      const from = opts?.dateFrom ?? dateFrom;
      if (from) params.set("dateFrom", from);
      const to = opts?.dateTo ?? dateTo;
      if (to) params.set("dateTo", to);

      const res = await fetch(`/api/letters?${params.toString()}`, {
        cache: "no-store",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal memuat data surat.");

      setLetters(data.letters || []);
      if (data.pagination) setPagination(data.pagination);
      if (data.summary) setSummary(data.summary);
    } catch (err) {
      showToast(
        "error",
        err instanceof Error ? err.message : "Gagal memuat arsip surat."
      );
    } finally {
      setLoadingList(false);
    }
  }

  // Refetch when tab or filters change (skip very first mount because SSR already loaded default)
  useEffect(() => {
    if (initialLoadRef.current) {
      initialLoadRef.current = false;
      return;
    }
    const timer = setTimeout(() => {
      setPage(1);
      void fetchLetters({ page: 1 });
    }, 220);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab, yearFilter, categoryFilter, dispositionFilter, searchQuery, dateFrom, dateTo]);

  function openCreateModal(type: LetterType) {
    setEditingLetter(null);
    setFormType(type);
    setFormNumber("");
    const today = toInputDate(new Date());
    setFormLetterDate(today);
    setFormReceivedDate(today);
    setFormSender("");
    setFormSubject("");
    setFormCategoryId("");
    setFormNotes("");
    setExistingAttachments([]);
    setStagedFiles([]);
    setPendingAttachments([]);
    setUploadingItems([]);
    setShowLinkInput(false);
    setExtLinkName("");
    setExtLinkUrl("");
    setLetterModalOpen(true);
  }

  function openEditModal(letter: LetterItem) {
    setEditingLetter(letter);
    setFormType(letter.type);
    setFormNumber(letter.letterNumber);
    setFormLetterDate(toInputDate(letter.letterDate));
    setFormReceivedDate(toInputDate(letter.receivedDate));
    setFormSender(letter.senderOrRecipient);
    setFormSubject(letter.subject);
    setFormCategoryId(letter.categoryId || "");
    setFormNotes(letter.notes || "");
    setExistingAttachments(letter.attachments);
    setStagedFiles([]);
    setPendingAttachments([]);
    setUploadingItems([]);
    setShowLinkInput(false);
    setExtLinkName("");
    setExtLinkUrl("");
    setLetterModalOpen(true);
  }

  function handleFilesSelected(e: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files || []);
    e.target.value = "";
    if (files.length === 0) return;

    if (!googleDriveConfigured) {
      showToast(
        "error",
        "Google Drive belum terkonfigurasi. Gunakan opsi Tempel Link atau cek Pengaturan."
      );
      return;
    }

    // Hold selected files in browser memory — only upload to Google Drive when user clicks Save!
    setStagedFiles((prev) => [
      ...prev,
      ...files.map((file) => ({
        tempId: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        file,
      })),
    ]);
  }

  function handleAddExternalLink() {
    const url = extLinkUrl.trim();
    if (!url) return;
    try {
      new URL(url);
    } catch {
      showToast("error", "Format URL tidak valid (harus diawali https:// atau http://).");
      return;
    }

    const name = extLinkName.trim() || "Tautan Dokumen Eksternal";
    setPendingAttachments((prev) => [
      ...prev,
      {
        tempId: `link_${Date.now()}`,
        fileName: name,
        mimeType: null,
        fileSize: null,
        storageType: "EXTERNAL_LINK",
        driveFileId: null,
        fileUrl: url,
        docStage: "LAMPIRAN",
      },
    ]);
    setExtLinkName("");
    setExtLinkUrl("");
    setShowLinkInput(false);
  }

  async function handleDeleteExistingAttachment(att: LetterAttachmentItem) {
    if (!confirm(`Hapus lampiran "${att.fileName}"? File di Google Drive akan dipindahkan ke Trash.`)) {
      return;
    }
    try {
      const res = await fetch(`/api/attachments/${att.id}`, { method: "DELETE" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal menghapus lampiran.");
      setExistingAttachments((prev) => prev.filter((a) => a.id !== att.id));
      showToast("success", "Lampiran dihapus.");
    } catch (err) {
      showToast(
        "error",
        err instanceof Error ? err.message : "Gagal menghapus lampiran."
      );
    }
  }

  async function handleSaveLetter(e: FormEvent) {
    e.preventDefault();
    if (uploadingItems.length > 0) {
      showToast("error", "Tunggu proses upload lampiran selesai terlebih dahulu.");
      return;
    }

    setSavingLetter(true);
    try {
      // Upload staged files to Google Drive only on Save (prevents orphan files if cancelled)
      const newlyUploaded: PendingAttachment[] = [];
      if (stagedFiles.length > 0) {
        const parsedYear = formLetterDate
          ? new Date(formLetterDate).getFullYear()
          : defaultYear;
        const moduleFolder = formType === "MASUK" ? "Surat-Masuk" : "Surat-Keluar";

        for (const item of stagedFiles) {
          setUploadingItems([{ id: item.tempId, fileName: item.file.name, progress: 5 }]);
          const uploaded: UploadedAttachmentPayload = await uploadFileToDrive({
            file: item.file,
            year: Number.isInteger(parsedYear) ? parsedYear : defaultYear,
            moduleFolder,
            docStage: "LAMPIRAN",
            onProgress: (pct) => {
              setUploadingItems([
                { id: item.tempId, fileName: item.file.name, progress: pct },
              ]);
            },
          });
          newlyUploaded.push({
            tempId: item.tempId,
            fileName: uploaded.fileName,
            mimeType: uploaded.mimeType,
            fileSize: uploaded.fileSize,
            storageType: "GDRIVE",
            driveFileId: uploaded.driveFileId,
            fileUrl: uploaded.fileUrl,
            docStage: "LAMPIRAN",
            compressedFrom: uploaded.compressedFrom,
          });
        }
        setUploadingItems([]);
      }

      const attachmentsPayload = [...pendingAttachments, ...newlyUploaded].map((a) => ({
        fileName: a.fileName,
        mimeType: a.mimeType,
        fileSize: a.fileSize,
        storageType: a.storageType,
        driveFileId: a.driveFileId,
        fileUrl: a.fileUrl,
        docStage: a.docStage,
      }));

      if (editingLetter) {
        const res = await fetch(`/api/letters/${editingLetter.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            letterNumber: formNumber,
            letterDate: formLetterDate,
            receivedDate: formType === "MASUK" ? formReceivedDate || null : null,
            senderOrRecipient: formSender,
            subject: formSubject,
            categoryId: formCategoryId || null,
            notes: formNotes || null,
            newAttachments: attachmentsPayload,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Gagal memperbarui surat.");
        showToast("success", "Data arsip surat berhasil diperbarui.");
      } else {
        const res = await fetch("/api/letters", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            type: formType,
            letterNumber: formNumber,
            letterDate: formLetterDate,
            receivedDate: formType === "MASUK" ? formReceivedDate || null : null,
            senderOrRecipient: formSender,
            subject: formSubject,
            categoryId: formCategoryId || null,
            notes: formNotes || null,
            attachments: attachmentsPayload,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Gagal menyimpan surat.");
        showToast(
          "success",
          `${formType === "MASUK" ? "Surat Masuk" : "Surat Keluar"} berhasil dicatat.`
        );
        if (activeTab !== formType) {
          setActiveTab(formType);
        }
      }

      setLetterModalOpen(false);
      setStagedFiles([]);
      await fetchLetters({ type: formType });
    } catch (err) {
      setUploadingItems([]);
      showToast("error", err instanceof Error ? err.message : "Terjadi kesalahan.");
    } finally {
      setSavingLetter(false);
    }
  }

  async function handleDeleteLetter(letter: LetterItem) {
    const ok = confirm(
      `Hapus ${letter.type === "MASUK" ? "Surat Masuk" : "Surat Keluar"} nomor "${letter.letterNumber}"?\n\nSemua file lampiran di Google Drive akan dipindahkan ke Trash (dapat dipulihkan 30 hari).`
    );
    if (!ok) return;

    try {
      const res = await fetch(`/api/letters/${letter.id}`, { method: "DELETE" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal menghapus surat.");
      showToast("success", "Arsip surat dihapus.");
      await fetchLetters();
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "Gagal menghapus surat.");
    }
  }

  function openDispositionModal(letter: LetterItem) {
    setDispModalLetter(letter);
    setDispTitle(letter.subject);
    setDispDescription("");
    setDispPriority("NORMAL");
    setDispDeadline("");
    setDispAssignees([]);
  }

  function toggleAssignee(userId: string) {
    setDispAssignees((prev) =>
      prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId]
    );
  }

  async function handleCreateDisposition(e: FormEvent) {
    e.preventDefault();
    if (!dispModalLetter) return;

    setSavingDisp(true);
    try {
      const res = await fetch("/api/tasks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: dispTitle,
          description: dispDescription || null,
          sourceType: "SURAT_MASUK",
          sourceLetterId: dispModalLetter.id,
          priority: dispPriority,
          deadline: dispDeadline || null,
          assigneeIds: dispAssignees,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal membuat disposisi.");

      setDispModalLetter(null);
      showToast(
        "success",
        "Disposisi berhasil dibuat dan langsung tercatat di Dashboard Tugas."
      );
      await fetchLetters();
    } catch (err) {
      showToast(
        "error",
        err instanceof Error ? err.message : "Gagal membuat disposisi."
      );
    } finally {
      setSavingDisp(false);
    }
  }

  function getExportUrl(): string {
    const params = new URLSearchParams();
    params.set("type", activeTab);
    params.set("year", yearFilter);
    if (categoryFilter) params.set("categoryId", categoryFilter);
    if (activeTab === "MASUK" && dispositionFilter !== "all") {
      params.set("dispositionStatus", dispositionFilter);
    }
    if (searchQuery.trim()) params.set("search", searchQuery.trim());
    if (dateFrom) params.set("dateFrom", dateFrom);
    if (dateTo) params.set("dateTo", dateTo);
    return `/api/letters/export?${params.toString()}`;
  }

  const hasActiveFilters = Boolean(
    searchQuery.trim() ||
      categoryFilter ||
      dispositionFilter !== "all" ||
      dateFrom ||
      dateTo
  );

  function resetFilters() {
    setSearchQuery("");
    setCategoryFilter("");
    setDispositionFilter("all");
    setDateFrom("");
    setDateTo("");
  }

  const yearOptions = [defaultYear + 1, defaultYear, defaultYear - 1, defaultYear - 2];

  return (
    <>
      <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
            Arsip Surat Masuk &amp; Keluar
          </h1>
          <p className="mt-0.5 text-xs sm:text-sm text-slate-500">
            Digitalisasi surat fisik via kamera HP, unggah PDF ke Google Drive, dan buat
            disposisi langsung.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <a
            href={getExportUrl()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-xs hover:bg-slate-50 transition"
          >
            <Download className="h-4 w-4 text-slate-500" />
            Ekspor CSV
          </a>

          {!isReadOnly && (
            <button
              type="button"
              onClick={() => openCreateModal(activeTab)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs sm:text-sm font-semibold text-white shadow-xs hover:bg-blue-700 transition"
            >
              <Plus className="h-4 w-4" />
              Catat {activeTab === "MASUK" ? "Surat Masuk" : "Surat Keluar"}
            </button>
          )}
        </div>
      </div>

      {/* Tabs: Surat Masuk & Surat Keluar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => {
              setActiveTab("MASUK");
              setDispositionFilter("all");
            }}
            className={cn(
              "inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-semibold transition",
              activeTab === "MASUK"
                ? "border-blue-600 text-blue-700"
                : "border-transparent text-slate-500 hover:text-slate-700"
            )}
          >
            <Mail className="h-4 w-4" />
            Surat Masuk
            <span
              className={cn(
                "rounded-full px-2 py-0.5 text-[11px] font-bold",
                activeTab === "MASUK"
                  ? "bg-blue-50 text-blue-700"
                  : "bg-slate-100 text-slate-600"
              )}
            >
              {summary.masukCount}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("KELUAR")}
            className={cn(
              "inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-semibold transition",
              activeTab === "KELUAR"
                ? "border-blue-600 text-blue-700"
                : "border-transparent text-slate-500 hover:text-slate-700"
            )}
          >
            <Send className="h-4 w-4" />
            Surat Keluar
            <span
              className={cn(
                "rounded-full px-2 py-0.5 text-[11px] font-bold",
                activeTab === "KELUAR"
                  ? "bg-blue-50 text-blue-700"
                  : "bg-slate-100 text-slate-600"
              )}
            >
              {summary.keluarCount}
            </span>
          </button>
        </div>

        {activeTab === "MASUK" && summary.pendingDisposisiCount > 0 && (
          <button
            type="button"
            onClick={() =>
              setDispositionFilter((prev) => (prev === "pending" ? "all" : "pending"))
            }
            className={cn(
              "mb-1.5 inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition",
              dispositionFilter === "pending"
                ? "border-amber-300 bg-amber-100 text-amber-900"
                : "border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100"
            )}
          >
            <Clock className="h-3.5 w-3.5" />
            {summary.pendingDisposisiCount} Menunggu Disposisi
          </button>
        )}
      </div>

      {/* Filter Bar */}
      <div className="rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-xs">
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-12">
          <div className="relative lg:col-span-5">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari nomor surat, perihal, pengirim/tujuan..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50/70 py-2 pl-9 pr-3 text-sm text-slate-800 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none"
            />
          </div>

          <div className="lg:col-span-2">
            <select
              value={yearFilter}
              onChange={(e) => setYearFilter(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:border-blue-500 focus:outline-none"
            >
              <option value="all">Semua Tahun</option>
              {yearOptions.map((y) => (
                <option key={y} value={String(y)}>
                  Tahun {y}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-3">
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:border-blue-500 focus:outline-none"
            >
              <option value="">Semua Kategori</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          {activeTab === "MASUK" && (
            <div className="lg:col-span-2">
              <select
                value={dispositionFilter}
                onChange={(e) => setDispositionFilter(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:border-blue-500 focus:outline-none"
              >
                <option value="all">Semua Status</option>
                <option value="pending">Menunggu Disposisi</option>
                <option value="in_progress">Sedang Ditindaklanjuti</option>
                <option value="done">Selesai Ditindaklanjuti</option>
              </select>
            </div>
          )}
        </div>

        {/* Date Range Row */}
        <div className="mt-2.5 flex flex-wrap items-center gap-2.5 border-t border-slate-100 pt-2.5">
          <span className="text-xs font-semibold text-slate-500">
            Rentang Tanggal Surat:
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="date"
              aria-label="Dari tanggal surat"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="rounded-xl border border-slate-200 bg-slate-50/70 px-2.5 py-1.5 text-xs text-slate-700 focus:border-blue-500 focus:bg-white focus:outline-none"
            />
            <span className="text-xs text-slate-400">s/d</span>
            <input
              type="date"
              aria-label="Sampai tanggal surat"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              min={dateFrom || undefined}
              className="rounded-xl border border-slate-200 bg-slate-50/70 px-2.5 py-1.5 text-xs text-slate-700 focus:border-blue-500 focus:bg-white focus:outline-none"
            />
          </div>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="ml-auto inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold text-slate-500 hover:bg-slate-100 hover:text-slate-800 transition"
            >
              <X className="h-3.5 w-3.5" />
              Reset Filter
            </button>
          )}
        </div>
      </div>

      {/* Letters List */}
      <div className="rounded-2xl border border-slate-200/80 bg-white shadow-sm overflow-hidden">
        {loadingList ? (
          <div className="flex items-center justify-center py-16 text-slate-500">
            <Loader2 className="h-5 w-5 animate-spin mr-2 text-blue-600" />
            <span className="text-sm">Memuat arsip surat...</span>
          </div>
        ) : letters.length === 0 ? (
          <div className="py-16 px-6 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
              {activeTab === "MASUK" ? (
                <Mail className="h-6 w-6" />
              ) : (
                <Send className="h-6 w-6" />
              )}
            </div>
            <h3 className="mt-4 text-sm font-bold text-slate-800">
              Belum ada {activeTab === "MASUK" ? "Surat Masuk" : "Surat Keluar"}
            </h3>
            <p className="mt-1 text-xs text-slate-500 max-w-sm mx-auto">
              {searchQuery || categoryFilter || dispositionFilter !== "all"
                ? "Tidak ada surat yang cocok dengan filter pencarian saat ini."
                : `Mulai catat ${activeTab === "MASUK" ? "surat fisik/digital masuk" : "surat keluar"} pertama Anda beserta foto/PDF lampirannya.`}
            </p>
            {!isReadOnly && (
              <button
                type="button"
                onClick={() => openCreateModal(activeTab)}
                className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 transition"
              >
                <Plus className="h-4 w-4" />
                Catat {activeTab === "MASUK" ? "Surat Masuk" : "Surat Keluar"}
              </button>
            )}
          </div>
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    <th className="py-3 pl-5 pr-3">Nomor &amp; Tanggal</th>
                    <th className="px-3 py-3">
                      Perihal &amp; {activeTab === "MASUK" ? "Pengirim" : "Tujuan"}
                    </th>
                    <th className="px-3 py-3">Lampiran</th>
                    {activeTab === "MASUK" && <th className="px-3 py-3">Disposisi</th>}
                    <th className="py-3 pl-3 pr-5 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {letters.map((letter) => {
                    const canEdit =
                      !isReadOnly &&
                      (currentUser.role === "ADMIN" ||
                        currentUser.role === "KATIMJA" ||
                        letter.createdById === currentUser.id);

                    return (
                      <tr
                        key={letter.id}
                        className="hover:bg-slate-50/60 transition align-top"
                      >
                        <td className="py-3.5 pl-5 pr-3 whitespace-nowrap">
                          <p className="font-semibold text-slate-900">
                            {letter.letterNumber}
                          </p>
                          <p className="mt-0.5 text-xs text-slate-500">
                            Tgl Surat: {formatDateId(letter.letterDate)}
                          </p>
                          {letter.type === "MASUK" && letter.receivedDate && (
                            <p className="text-[11px] text-slate-400">
                              Diterima: {formatDateId(letter.receivedDate)}
                            </p>
                          )}
                        </td>

                        <td className="px-3 py-3.5 max-w-md">
                          <p className="font-semibold text-slate-900 leading-snug">
                            {letter.subject}
                          </p>
                          <p className="mt-0.5 text-xs text-slate-600">
                            {letter.type === "MASUK" ? "Dari: " : "Kepada: "}
                            <span className="font-medium text-slate-800">
                              {letter.senderOrRecipient}
                            </span>
                          </p>
                          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                            {letter.category && (
                              <span className="inline-flex items-center rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                                {letter.category.name}
                              </span>
                            )}
                            <span className="text-[11px] text-slate-400">
                              Dicatat oleh {letter.createdBy.fullName}
                            </span>
                          </div>
                          {letter.notes && (
                            <p className="mt-1 text-xs text-slate-500 line-clamp-2">
                              {letter.notes}
                            </p>
                          )}
                        </td>

                        <td className="px-3 py-3.5">
                          {letter.attachments.length === 0 ? (
                            <span className="text-xs text-slate-400">Tanpa file</span>
                          ) : (
                            <div className="flex flex-col gap-1">
                              {letter.attachments.slice(0, 2).map((att, idx) => (
                                <button
                                  key={att.id}
                                  type="button"
                                  onClick={() =>
                                    setPreviewState({
                                      attachments: letter.attachments,
                                      initialIndex: idx,
                                      title: `${letter.letterNumber} — ${letter.subject}`,
                                    })
                                  }
                                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-left text-xs font-medium text-blue-700 hover:bg-blue-50 hover:border-blue-200 transition max-w-[200px]"
                                >
                                  {att.storageType === "EXTERNAL_LINK" ? (
                                    <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                                  ) : att.mimeType?.startsWith("image/") ? (
                                    <ImageIcon className="h-3.5 w-3.5 shrink-0" />
                                  ) : (
                                    <FileText className="h-3.5 w-3.5 shrink-0" />
                                  )}
                                  <span className="truncate">{att.fileName}</span>
                                </button>
                              ))}
                              {letter.attachments.length > 2 && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setPreviewState({
                                      attachments: letter.attachments,
                                      initialIndex: 0,
                                      title: `${letter.letterNumber} — ${letter.subject}`,
                                    })
                                  }
                                  className="text-left text-[11px] font-semibold text-blue-600 hover:underline pl-1"
                                >
                                  +{letter.attachments.length - 2} lampiran lainnya
                                </button>
                              )}
                            </div>
                          )}
                        </td>

                        {activeTab === "MASUK" && (
                          <td className="px-3 py-3.5 whitespace-nowrap">
                            {letter.dispositions.length === 0 ? (
                              <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
                                <Clock className="h-3 w-3" />
                                Menunggu Disposisi
                              </span>
                            ) : letter.dispositions.every(
                                (d) => d.status === "SELESAI"
                              ) ? (
                              <div className="space-y-1">
                                <Link
                                  href={`/tugas/${letter.dispositions[0].id}`}
                                  title="Klik untuk membuka Detail Tugas & Dokumen Final"
                                  className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-100 transition"
                                >
                                  <CheckCircle2 className="h-3 w-3" />
                                  Selesai Ditindaklanjuti
                                </Link>
                                {letter.dispositions[0]?.assignees.length > 0 && (
                                  <p className="text-[11px] text-slate-500 max-w-[180px] truncate">
                                    PIC:{" "}
                                    {letter.dispositions[0].assignees
                                      .map((a) => a.user.fullName)
                                      .join(", ")}
                                  </p>
                                )}
                              </div>
                            ) : (
                              <div className="space-y-1">
                                <Link
                                  href={`/tugas/${letter.dispositions[0].id}`}
                                  title="Klik untuk memantau progres di Detail Tugas"
                                  className="inline-flex items-center gap-1 rounded-full border border-sky-200 bg-sky-50 px-2.5 py-0.5 text-[11px] font-semibold text-sky-700 hover:bg-sky-100 transition"
                                >
                                  <Clock className="h-3 w-3" />
                                  Sedang Ditindaklanjuti ({letter.dispositions.length})
                                </Link>
                                {letter.dispositions[0]?.assignees.length > 0 && (
                                  <p className="text-[11px] text-slate-500 max-w-[180px] truncate">
                                    PIC:{" "}
                                    {letter.dispositions[0].assignees
                                      .map((a) => a.user.fullName)
                                      .join(", ")}
                                  </p>
                                )}
                              </div>
                            )}
                          </td>
                        )}

                        <td className="py-3.5 pl-3 pr-5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center justify-end gap-1">
                            {letter.attachments.length > 0 && (
                              <button
                                type="button"
                                onClick={() =>
                                  setPreviewState({
                                    attachments: letter.attachments,
                                    initialIndex: 0,
                                    title: `${letter.letterNumber} — ${letter.subject}`,
                                  })
                                }
                                title="Preview Lampiran"
                                className="rounded-lg p-1.5 text-slate-500 hover:bg-blue-50 hover:text-blue-600 transition"
                              >
                                <Eye className="h-4 w-4" />
                              </button>
                            )}

                            {!isReadOnly && activeTab === "MASUK" && (
                              <button
                                type="button"
                                onClick={() => openDispositionModal(letter)}
                                title="Buat Disposisi"
                                className="inline-flex items-center gap-1 rounded-lg bg-blue-50 px-2.5 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100 transition"
                              >
                                <ClipboardPlus className="h-3.5 w-3.5" />
                                Disposisi
                              </button>
                            )}

                            {canEdit && (
                              <button
                                type="button"
                                onClick={() => openEditModal(letter)}
                                title="Edit Surat"
                                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800 transition"
                              >
                                <Pencil className="h-4 w-4" />
                              </button>
                            )}

                            {canDeleteLetter && (
                              <button
                                type="button"
                                onClick={() => handleDeleteLetter(letter)}
                                title="Hapus Surat"
                                className="rounded-lg p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-600 transition"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Cards */}
            <div className="md:hidden divide-y divide-slate-100">
              {letters.map((letter) => {
                const canEdit =
                  !isReadOnly &&
                  (currentUser.role === "ADMIN" ||
                    currentUser.role === "KATIMJA" ||
                    letter.createdById === currentUser.id);

                return (
                  <div key={letter.id} className="p-4 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-blue-700">
                          {letter.letterNumber}
                        </p>
                        <p className="mt-0.5 text-sm font-semibold text-slate-900 leading-snug">
                          {letter.subject}
                        </p>
                      </div>
                      {activeTab === "MASUK" &&
                        (letter.dispositions.length === 0 ? (
                          <span className="shrink-0 rounded-full bg-amber-50 border border-amber-200 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                            Menunggu
                          </span>
                        ) : letter.dispositions.every((d) => d.status === "SELESAI") ? (
                          <Link
                            href={`/tugas/${letter.dispositions[0].id}`}
                            className="shrink-0 rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[10px] font-semibold text-emerald-700"
                          >
                            Selesai
                          </Link>
                        ) : (
                          <Link
                            href={`/tugas/${letter.dispositions[0].id}`}
                            className="shrink-0 rounded-full bg-sky-50 border border-sky-200 px-2 py-0.5 text-[10px] font-semibold text-sky-700"
                          >
                            Ditindaklanjuti
                          </Link>
                        ))}
                    </div>

                    <div className="text-xs text-slate-600 space-y-0.5">
                      <p>
                        {letter.type === "MASUK" ? "Dari: " : "Kepada: "}
                        <span className="font-medium text-slate-800">
                          {letter.senderOrRecipient}
                        </span>
                      </p>
                      <p className="text-slate-400">
                        Tgl Surat: {formatDateId(letter.letterDate)}
                        {letter.category ? ` · ${letter.category.name}` : ""}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      {letter.attachments.length > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            setPreviewState({
                              attachments: letter.attachments,
                              initialIndex: 0,
                              title: `${letter.letterNumber} — ${letter.subject}`,
                            })
                          }
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700"
                        >
                          <Paperclip className="h-3.5 w-3.5 text-blue-600" />
                          Lihat ({letter.attachments.length})
                        </button>
                      )}

                      {!isReadOnly && activeTab === "MASUK" && (
                        <button
                          type="button"
                          onClick={() => openDispositionModal(letter)}
                          className="inline-flex items-center gap-1 rounded-lg bg-blue-50 px-2.5 py-1.5 text-xs font-semibold text-blue-700"
                        >
                          <ClipboardPlus className="h-3.5 w-3.5" />
                          Buat Disposisi
                        </button>
                      )}

                      {canEdit && (
                        <button
                          type="button"
                          onClick={() => openEditModal(letter)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          Edit
                        </button>
                      )}

                      {canDeleteLetter && (
                        <button
                          type="button"
                          onClick={() => handleDeleteLetter(letter)}
                          className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2.5 py-1.5 text-xs font-medium text-red-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Hapus
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}

        {/* Pagination Bar */}
        {pagination.totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50/70 px-4 py-3 text-xs">
            <span className="text-slate-500">
              Halaman <strong>{pagination.page}</strong> dari{" "}
              <strong>{pagination.totalPages}</strong> ({pagination.total} surat)
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => {
                  const next = page - 1;
                  setPage(next);
                  void fetchLetters({ page: next });
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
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
                  void fetchLetters({ page: next });
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
              >
                Berikutnya
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

      </div>

      {/* Toast Notification (outside space-y-5) */}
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

      {/* Modal Catat / Edit Surat */}
      {letterModalOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/60 p-3 sm:p-4 backdrop-blur-xs">
          <div className="flex max-h-[92vh] w-full max-w-2xl flex-col rounded-2xl bg-white shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  {editingLetter
                    ? `Edit ${formType === "MASUK" ? "Surat Masuk" : "Surat Keluar"}`
                    : `Catat ${formType === "MASUK" ? "Surat Masuk" : "Surat Keluar"}`}
                </h2>
                <p className="text-xs text-slate-500">
                  Foto kamera HP otomatis dikompres agar hemat kuota Google Drive.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setLetterModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form
              onSubmit={handleSaveLetter}
              className="flex-1 overflow-y-auto px-5 py-4 space-y-4"
            >
              {/* Toggle Jenis Surat (hanya saat create) */}
              {!editingLetter && (
                <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-100 p-1">
                  <button
                    type="button"
                    onClick={() => setFormType("MASUK")}
                    className={cn(
                      "rounded-lg py-2 text-xs font-semibold transition",
                      formType === "MASUK"
                        ? "bg-white text-blue-700 shadow-xs"
                        : "text-slate-600 hover:text-slate-900"
                    )}
                  >
                    Surat Masuk
                  </button>
                  <button
                    type="button"
                    onClick={() => setFormType("KELUAR")}
                    className={cn(
                      "rounded-lg py-2 text-xs font-semibold transition",
                      formType === "KELUAR"
                        ? "bg-white text-blue-700 shadow-xs"
                        : "text-slate-600 hover:text-slate-900"
                    )}
                  >
                    Surat Keluar
                  </button>
                </div>
              )}

              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Nomor Surat <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={formNumber}
                    onChange={(e) => setFormNumber(e.target.value)}
                    placeholder="Contoh: 005/123/VI.04/2026"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Kategori
                  </label>
                  <select
                    value={formCategoryId}
                    onChange={(e) => setFormCategoryId(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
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
                    Tanggal Surat <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="date"
                    required
                    value={formLetterDate}
                    onChange={(e) => setFormLetterDate(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                  />
                </div>

                {formType === "MASUK" && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Tanggal Diterima
                    </label>
                    <input
                      type="date"
                      value={formReceivedDate}
                      onChange={(e) => setFormReceivedDate(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                    />
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {formType === "MASUK" ? "Pengirim / Asal Surat" : "Tujuan Surat"}{" "}
                  <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={formSender}
                  onChange={(e) => setFormSender(e.target.value)}
                  placeholder={
                    formType === "MASUK"
                      ? "Contoh: Bappeda Provinsi Lampung / Sekretariat Daerah"
                      : "Contoh: Kepala BPKAD Provinsi Lampung"
                  }
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Perihal / Ringkasan Surat <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={formSubject}
                  onChange={(e) => setFormSubject(e.target.value)}
                  placeholder="Contoh: Undangan Rapat Sinkronisasi Renja Tahun 2027"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Catatan Tambahan
                </label>
                <textarea
                  rows={2}
                  value={formNotes}
                  onChange={(e) => setFormNotes(e.target.value)}
                  placeholder="Catatan lembar disposisi fisik atau keterangan tambahan (opsional)..."
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                />
              </div>

              {/* Lampiran Upload Section */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-bold text-slate-800">
                      Lampiran Dokumen (Multi-halaman)
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Tersimpan otomatis di Google Drive: SIRENA_ARCHIVE/
                      {formLetterDate ? new Date(formLetterDate).getFullYear() : defaultYear}
                      /{formType === "MASUK" ? "Surat-Masuk" : "Surat-Keluar"}
                    </p>
                  </div>
                </div>

                {/* Hidden File Inputs */}
                <input
                  ref={cameraInputRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={handleFilesSelected}
                  className="hidden"
                />
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*,application/pdf,.doc,.docx,.xls,.xlsx"
                  multiple
                  onChange={handleFilesSelected}
                  className="hidden"
                />

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => cameraInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-700 transition"
                  >
                    <Camera className="h-3.5 w-3.5" />
                    Ambil Foto Kamera
                  </button>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition"
                  >
                    <Upload className="h-3.5 w-3.5 text-blue-600" />
                    Upload PDF / Gambar
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowLinkInput((v) => !v)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition"
                  >
                    <Link2 className="h-3.5 w-3.5 text-emerald-600" />
                    Tempel Link
                  </button>
                </div>

                {showLinkInput && (
                  <div className="rounded-xl border border-slate-200 bg-white p-3 space-y-2">
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <input
                        type="text"
                        value={extLinkName}
                        onChange={(e) => setExtLinkName(e.target.value)}
                        placeholder="Nama dokumen (misal: Lampiran PDF)"
                        className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs focus:border-blue-500 focus:outline-none"
                      />
                      <input
                        type="url"
                        value={extLinkUrl}
                        onChange={(e) => setExtLinkUrl(e.target.value)}
                        placeholder="https://drive.google.com/..."
                        className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs focus:border-blue-500 focus:outline-none"
                      />
                    </div>
                    <div className="flex justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => setShowLinkInput(false)}
                        className="rounded-lg px-2.5 py-1 text-xs text-slate-500 hover:bg-slate-100"
                      >
                        Batal
                      </button>
                      <button
                        type="button"
                        onClick={handleAddExternalLink}
                        className="rounded-lg bg-emerald-600 px-3 py-1 text-xs font-semibold text-white hover:bg-emerald-700"
                      >
                        Tambahkan Link
                      </button>
                    </div>
                  </div>
                )}

                {/* Active Uploads Progress */}
                {uploadingItems.length > 0 && (
                  <div className="space-y-1.5">
                    {uploadingItems.map((u) => (
                      <div
                        key={u.id}
                        className="rounded-lg border border-blue-200 bg-blue-50/70 px-3 py-2"
                      >
                        <div className="flex items-center justify-between text-xs font-medium text-blue-800">
                          <span className="truncate pr-2">Mengunggah {u.fileName}...</span>
                          <span>{u.progress}%</span>
                        </div>
                        <div className="mt-1.5 h-1.5 w-full rounded-full bg-blue-100 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-blue-600 transition-all"
                            style={{ width: `${u.progress}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {/* Existing Attachments (when editing) */}
                {existingAttachments.length > 0 && (
                  <div className="space-y-1.5">
                    <p className="text-[11px] font-semibold text-slate-500">
                      Lampiran tersimpan:
                    </p>
                    {existingAttachments.map((att, idx) => (
                      <div
                        key={att.id}
                        className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
                      >
                        <button
                          type="button"
                          onClick={() =>
                            setPreviewState({
                              attachments: existingAttachments,
                              initialIndex: idx,
                              title: formSubject || formNumber,
                            })
                          }
                          className="flex items-center gap-2 min-w-0 text-left text-blue-700 hover:underline"
                        >
                          <Paperclip className="h-3.5 w-3.5 shrink-0" />
                          <span className="truncate font-medium">{att.fileName}</span>
                          {att.fileSize && (
                            <span className="shrink-0 text-[11px] text-slate-400">
                              ({formatFileSize(att.fileSize)})
                            </span>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteExistingAttachment(att)}
                          className="shrink-0 rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                          title="Hapus lampiran"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {/* Staged Local Files (uploaded only on Save) */}
                {stagedFiles.length > 0 && (
                  <div className="space-y-1.5">
                    <p className="text-[11px] font-semibold text-blue-700">
                      File dipilih ({stagedFiles.length} file · baru diunggah ke Drive saat Simpan):
                    </p>
                    {stagedFiles.map((item) => (
                      <div
                        key={item.tempId}
                        className="flex items-center justify-between gap-2 rounded-lg border border-blue-200 bg-blue-50/60 px-3 py-2 text-xs"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <Paperclip className="h-3.5 w-3.5 text-blue-600 shrink-0" />
                          <span className="truncate font-medium text-slate-800">
                            {item.file.name}
                          </span>
                          <span className="shrink-0 text-[11px] text-slate-500">
                            ({formatFileSize(item.file.size)})
                          </span>
                        </div>
                        <button
                          type="button"
                          disabled={savingLetter}
                          onClick={() =>
                            setStagedFiles((prev) =>
                              prev.filter((p) => p.tempId !== item.tempId)
                            )
                          }
                          className="shrink-0 rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                          title="Batalkan file ini"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {/* Newly Added External Links */}
                {pendingAttachments.length > 0 && (
                  <div className="space-y-1.5">
                    <p className="text-[11px] font-semibold text-emerald-700">
                      Siap disimpan ({pendingAttachments.length} file):
                    </p>
                    {pendingAttachments.map((att) => (
                      <div
                        key={att.tempId}
                        className="flex items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50/60 px-3 py-2 text-xs"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                          <span className="truncate font-medium text-slate-800">
                            {att.fileName}
                          </span>
                          {att.compressedFrom && att.fileSize ? (
                            <span className="shrink-0 rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-800">
                              Dikompres {formatFileSize(att.compressedFrom)} →{" "}
                              {formatFileSize(att.fileSize)}
                            </span>
                          ) : att.fileSize ? (
                            <span className="shrink-0 text-[11px] text-slate-500">
                              ({formatFileSize(att.fileSize)})
                            </span>
                          ) : null}
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setPendingAttachments((prev) =>
                              prev.filter((p) => p.tempId !== att.tempId)
                            )
                          }
                          className="shrink-0 rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                          title="Batalkan lampiran ini"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-3">
                <button
                  type="button"
                  onClick={() => setLetterModalOpen(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingLetter || uploadingItems.length > 0}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-5 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60 transition"
                >
                  {savingLetter && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  {editingLetter ? "Simpan Perubahan" : "Simpan Arsip Surat"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Buat Disposisi (Ringkas) */}
      {dispModalLetter && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/60 p-3 sm:p-4 backdrop-blur-xs">
          <div className="flex max-h-[90vh] w-full max-w-lg flex-col rounded-2xl bg-white shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Buat Disposisi Tugas
                </h2>
                <p className="text-xs text-slate-500">
                  Dari Surat Masuk #{dispModalLetter.letterNumber}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDispModalLetter(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form
              onSubmit={handleCreateDisposition}
              className="flex-1 overflow-y-auto px-5 py-4 space-y-4"
            >
              <div className="rounded-xl border border-blue-100 bg-blue-50/60 p-3 text-xs">
                <p className="font-semibold text-blue-900">
                  {dispModalLetter.subject}
                </p>
                <p className="mt-0.5 text-blue-700">
                  Pengirim: {dispModalLetter.senderOrRecipient} ·{" "}
                  {formatDateId(dispModalLetter.letterDate)}
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Judul Tugas / Disposisi <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={dispTitle}
                  onChange={(e) => setDispTitle(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Prioritas
                  </label>
                  <select
                    value={dispPriority}
                    onChange={(e) => setDispPriority(e.target.value as TaskPriority)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                  >
                    <option value="NORMAL">Normal</option>
                    <option value="PENTING">Penting</option>
                    <option value="MENDESAK">Mendesak</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Deadline (Opsional)
                  </label>
                  <input
                    type="date"
                    value={dispDeadline}
                    onChange={(e) => setDispDeadline(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 mb-1.5">
                  <Users className="h-3.5 w-3.5 text-blue-600" />
                  Tugaskan ke PIC / Staf ({dispAssignees.length} dipilih)
                </label>
                <div className="max-h-40 overflow-y-auto rounded-xl border border-slate-200 divide-y divide-slate-100">
                  {teamUsers.map((u) => {
                    const checked = dispAssignees.includes(u.id);
                    return (
                      <label
                        key={u.id}
                        className={cn(
                          "flex items-center justify-between gap-2 px-3 py-2 text-xs cursor-pointer transition",
                          checked ? "bg-blue-50/70" : "hover:bg-slate-50"
                        )}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleAssignee(u.id)}
                            className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                          />
                          <div className="min-w-0">
                            <p className="font-semibold text-slate-800 truncate">
                              {u.fullName}
                            </p>
                            {u.position && (
                              <p className="text-[11px] text-slate-500 truncate">
                                {u.position}
                              </p>
                            )}
                          </div>
                        </div>
                        <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                          {ROLE_LABELS[u.role]}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Instruksi / Catatan Disposisi
                </label>
                <textarea
                  rows={3}
                  value={dispDescription}
                  onChange={(e) => setDispDescription(e.target.value)}
                  placeholder="Contoh: Mohon segera ditindaklanjuti dan siapkan draf jawaban sebelum hari Jumat..."
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-3">
                <button
                  type="button"
                  onClick={() => setDispModalLetter(null)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingDisp}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-5 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60 transition"
                >
                  {savingDisp && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  Simpan Disposisi
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Document Preview Modal */}
      {previewState && (
        <DocumentPreviewModal
          attachments={previewState.attachments}
          initialIndex={previewState.initialIndex}
          title={previewState.title}
          onClose={() => setPreviewState(null)}
        />
      )}
    </>
  );
}
