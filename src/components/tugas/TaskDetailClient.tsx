"use client";

import { useState, useRef, type FormEvent, type ChangeEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Mail,
  Send,
  Clock,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  Paperclip,
  Upload,
  Link2,
  Eye,
  Trash2,
  Pencil,
  Plus,
  Users,
  FileText,
  FileCheck2,
  MessageSquare,
  ExternalLink,
  Image as ImageIcon,
  X,
  Loader2,
  CheckSquare,
  Square,
  BookOpen,
} from "lucide-react";
import type {
  DocStage,
  Role,
  TaskPriority,
  TaskSourceType,
  TaskStatus,
} from "@prisma/client";
import { cn, formatDateId, ROLE_LABELS } from "@/lib/utils";
import { uploadFileToDrive, formatFileSize } from "@/lib/client-upload";
import {
  DocumentPreviewModal,
  type PreviewableAttachment,
} from "@/components/shared/DocumentPreviewModal";

export interface DetailAttachment extends PreviewableAttachment {
  docStage: DocStage;
  createdAt: string;
  uploadedBy?: { id: string; fullName: string };
}

export interface DetailSubTask {
  id: string;
  title: string;
  assigneeId: string | null;
  isDone: boolean;
  sortOrder: number;
  assignee: { id: string; fullName: string; role: Role } | null;
  attachments: DetailAttachment[];
}

export interface DetailTask {
  id: string;
  title: string;
  description: string | null;
  sourceType: TaskSourceType;
  sourceLetterId: string | null;
  categoryId: string | null;
  year: number;
  status: TaskStatus;
  priority: TaskPriority;
  deadline: string | null;
  createdById: string;
  completedAt: string | null;
  createdAt: string;
  category: { id: string; name: string } | null;
  createdBy: { id: string; fullName: string; role: Role };
  sourceLetter: {
    id: string;
    letterNumber: string;
    letterDate: string;
    receivedDate: string | null;
    senderOrRecipient: string;
    subject: string;
    notes: string | null;
    attachments: DetailAttachment[];
  } | null;
  outputLetters: Array<{
    id: string;
    letterNumber: string;
    letterDate: string;
    senderOrRecipient: string;
    subject: string;
    attachments: DetailAttachment[];
  }>;
  assignees: Array<{
    user: { id: string; fullName: string; position: string | null; role: Role };
  }>;
  subTasks: DetailSubTask[];
  attachments: DetailAttachment[];
  logs: Array<{
    id: string;
    note: string;
    statusSnapshot: TaskStatus;
    createdAt: string;
    user: { id: string; fullName: string; role: Role };
  }>;
}

interface TaskDetailClientProps {
  currentUser: {
    id: string;
    fullName: string;
    role: Role;
  };
  initialTask: DetailTask;
  taskCategories: Array<{ id: string; name: string }>;
  letterCategories: Array<{ id: string; name: string }>;
  bankDataCategories: Array<{ id: string; name: string }>;
  teamUsers: Array<{
    id: string;
    fullName: string;
    position: string | null;
    role: Role;
  }>;
  googleDriveConfigured: boolean;
}

const STATUS_BADGE: Record<TaskStatus, { label: string; className: string }> = {
  BARU: { label: "Baru", className: "bg-slate-100 text-slate-700 border-slate-200" },
  DIKERJAKAN: { label: "Dikerjakan", className: "bg-sky-50 text-sky-700 border-sky-200" },
  REVISI: { label: "Revisi", className: "bg-amber-50 text-amber-700 border-amber-200" },
  SELESAI: { label: "Selesai", className: "bg-emerald-50 text-emerald-700 border-emerald-200" },
};

const DOC_STAGE_BADGE: Record<DocStage, { label: string; className: string }> = {
  FINAL: {
    label: "Dokumen Final",
    className: "bg-emerald-50 text-emerald-700 border-emerald-200",
  },
  DRAF: {
    label: "Draf",
    className: "bg-amber-50 text-amber-800 border-amber-200",
  },
  LAMPIRAN: {
    label: "Lampiran",
    className: "bg-blue-50 text-blue-700 border-blue-200",
  },
};

function toInputDate(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : d.toISOString().slice(0, 10);
}

export function TaskDetailClient({
  currentUser,
  initialTask,
  taskCategories,
  letterCategories,
  bankDataCategories,
  teamUsers,
  googleDriveConfigured,
}: TaskDetailClientProps) {
  const router = useRouter();
  const isReadOnly = currentUser.role === "PIMPINAN";
  const canDeleteTask =
    currentUser.role === "ADMIN" ||
    currentUser.role === "KATIMJA" ||
    (initialTask.sourceType === "NON_SURAT" &&
      initialTask.createdById === currentUser.id);

  const [task, setTask] = useState<DetailTask>(initialTask);
  const isAssignedPic =
    task.assignees.some((a) => a.user.id === currentUser.id) ||
    task.subTasks.some((s) => s.assigneeId === currentUser.id);
  const canModifyTask =
    !isReadOnly &&
    (currentUser.role === "ADMIN" ||
      currentUser.role === "KATIMJA" ||
      isAssignedPic);
  const [toast, setToast] = useState<{ type: "success" | "error"; text: string } | null>(
    null
  );

  // Preview Modal
  const [previewState, setPreviewState] = useState<{
    attachments: PreviewableAttachment[];
    initialIndex: number;
    title: string;
  } | null>(null);

  // Soft confirmation when marking SELESAI without FINAL doc
  const [confirmFinishOpen, setConfirmFinishOpen] = useState(false);

  // Sub-task form
  const [newSubTitle, setNewSubTitle] = useState("");
  const [newSubAssignee, setNewSubAssignee] = useState("");
  const [addingSub, setAddingSub] = useState(false);
  const [uploadingSubId, setUploadingSubId] = useState<string | null>(null);

  // Task Document Upload
  const [uploadStage, setUploadStage] = useState<DocStage>("DRAF");
  const [uploadingDoc, setUploadingDoc] = useState<{
    fileName: string;
    progress: number;
  } | null>(null);
  const [showDocLink, setShowDocLink] = useState(false);
  const [docLinkName, setDocLinkName] = useState("");
  const [docLinkUrl, setDocLinkUrl] = useState("");
  const taskFileInputRef = useRef<HTMLInputElement>(null);

  // Timeline Log Note
  const [logNote, setLogNote] = useState("");
  const [postingLog, setPostingLog] = useState(false);

  // Edit Task Modal
  const [editOpen, setEditOpen] = useState(false);
  const [editTitle, setEditTitle] = useState(task.title);
  const [editDesc, setEditDesc] = useState(task.description || "");
  const [editCategoryId, setEditCategoryId] = useState(task.categoryId || "");
  const [editPriority, setEditPriority] = useState<TaskPriority>(task.priority);
  const [editDeadline, setEditDeadline] = useState(toInputDate(task.deadline));
  const [editAssignees, setEditAssignees] = useState<string[]>(
    task.assignees.map((a) => a.user.id)
  );
  const [savingEdit, setSavingEdit] = useState(false);

  // Output Surat Keluar Modal
  const [outModalOpen, setOutModalOpen] = useState(false);
  const [outNumber, setOutNumber] = useState("");
  const [outDate, setOutDate] = useState(toInputDate(new Date().toISOString()));
  const [outRecipient, setOutRecipient] = useState(
    task.sourceLetter?.senderOrRecipient || ""
  );
  const [outSubject, setOutSubject] = useState(task.title);
  const [outCategoryId, setOutCategoryId] = useState("");
  const [outNotes, setOutNotes] = useState("");
  const [savingOut, setSavingOut] = useState(false);

  // Publish FINAL attachment to Bank Data Modal
  const [publishAtt, setPublishAtt] = useState<DetailAttachment | null>(null);
  const [pubTitle, setPubTitle] = useState("");
  const [pubCategoryId, setPubCategoryId] = useState("");
  const [pubTags, setPubTags] = useState("");
  const [pubDesc, setPubDesc] = useState("");
  const [publishing, setPublishing] = useState(false);

  function showToast(type: "success" | "error", text: string) {
    setToast({ type, text });
    setTimeout(() => setToast(null), 4000);
  }

  async function refreshTask() {
    const res = await fetch(`/api/tasks/${task.id}`, { cache: "no-store" });
    const data = await res.json();
    if (res.ok && data.task) {
      setTask(data.task);
    }
  }

  function requestStatusChange(nextStatus: TaskStatus) {
    if (!canModifyTask || task.status === nextStatus) return;
    const hasFinal =
      task.attachments.some((a) => a.docStage === "FINAL") ||
      task.subTasks.some((s) => s.attachments.some((a) => a.docStage === "FINAL"));

    if (nextStatus === "SELESAI" && !hasFinal) {
      setConfirmFinishOpen(true);
      return;
    }
    void executeStatusChange(nextStatus);
  }

  async function executeStatusChange(nextStatus: TaskStatus) {
    try {
      const res = await fetch(`/api/tasks/${task.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal memperbarui status.");
      setTask(data.task);
      showToast("success", `Status diubah menjadi ${STATUS_BADGE[nextStatus].label}.`);
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "Gagal update status.");
    }
  }

  async function handleAddSubTask(e: FormEvent) {
    e.preventDefault();
    if (!newSubTitle.trim()) return;
    setAddingSub(true);
    try {
      const res = await fetch(`/api/tasks/${task.id}/subtasks`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: newSubTitle.trim(),
          assigneeId: newSubAssignee || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal menambah sub-tugas.");
      setNewSubTitle("");
      setNewSubAssignee("");
      await refreshTask();
      showToast("success", "Sub-tugas / bab ditambahkan.");
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "Error");
    } finally {
      setAddingSub(false);
    }
  }

  async function handleToggleSubTask(sub: DetailSubTask) {
    if (!canModifyTask) return;
    const prevTask = task;
    // Optimistic UI toggle so checkbox responds immediately
    setTask((curr) => ({
      ...curr,
      subTasks: curr.subTasks.map((s) =>
        s.id === sub.id ? { ...s, isDone: !sub.isDone } : s
      ),
    }));
    try {
      const res = await fetch(`/api/tasks/${task.id}/subtasks/${sub.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isDone: !sub.isDone }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal memperbarui sub-tugas.");
    } catch (err) {
      setTask(prevTask);
      showToast("error", err instanceof Error ? err.message : "Error");
    }
  }

  async function handleSubTaskFileUpload(
    sub: DetailSubTask,
    e: ChangeEvent<HTMLInputElement>
  ) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!googleDriveConfigured) {
      showToast("error", "Google Drive belum dikonfigurasi.");
      return;
    }

    setUploadingSubId(sub.id);
    try {
      const uploaded = await uploadFileToDrive({
        file,
        year: task.year,
        moduleFolder: "Hasil-Tugas",
        docStage: "DRAF",
      });

      const res = await fetch(`/api/tasks/${task.id}/subtasks/${sub.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          newAttachments: [
            {
              fileName: uploaded.fileName,
              mimeType: uploaded.mimeType,
              fileSize: uploaded.fileSize,
              storageType: "GDRIVE",
              driveFileId: uploaded.driveFileId,
              fileUrl: uploaded.fileUrl,
              docStage: "DRAF",
            },
          ],
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal menyimpan file bab.");
      await refreshTask();
      showToast("success", `File "${uploaded.fileName}" diunggah ke ${sub.title}.`);
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "Gagal upload file.");
    } finally {
      setUploadingSubId(null);
    }
  }

  async function handleDeleteSubTask(sub: DetailSubTask) {
    if (!confirm(`Hapus sub-tugas "${sub.title}" beserta lampirannya?`)) return;
    try {
      const res = await fetch(`/api/tasks/${task.id}/subtasks/${sub.id}`, {
        method: "DELETE",
      });
      if (!res.ok) throw new Error("Gagal menghapus sub-tugas.");
      await refreshTask();
      showToast("success", "Sub-tugas dihapus.");
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "Error");
    }
  }

  async function handleTaskFileUpload(e: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files || []);
    e.target.value = "";
    if (files.length === 0) return;
    if (!googleDriveConfigured) {
      showToast("error", "Google Drive belum dikonfigurasi.");
      return;
    }

    for (const file of files) {
      setUploadingDoc({ fileName: file.name, progress: 5 });
      try {
        const uploaded = await uploadFileToDrive({
          file,
          year: task.year,
          moduleFolder: "Hasil-Tugas",
          docStage: uploadStage,
          onProgress: (pct) => setUploadingDoc({ fileName: file.name, progress: pct }),
        });

        const res = await fetch(`/api/tasks/${task.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            newAttachments: [
              {
                fileName: uploaded.fileName,
                mimeType: uploaded.mimeType,
                fileSize: uploaded.fileSize,
                storageType: "GDRIVE",
                driveFileId: uploaded.driveFileId,
                fileUrl: uploaded.fileUrl,
                docStage: uploadStage,
              },
            ],
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Gagal menyimpan lampiran.");
        setTask(data.task);
        showToast(
          "success",
          `${DOC_STAGE_BADGE[uploadStage].label} "${uploaded.fileName}" berhasil diunggah.`
        );
      } catch (err) {
        showToast("error", err instanceof Error ? err.message : "Gagal unggah file.");
      } finally {
        setUploadingDoc(null);
      }
    }
  }

  async function handleAddTaskLink(e: FormEvent) {
    e.preventDefault();
    const url = docLinkUrl.trim();
    if (!url) return;
    try {
      new URL(url);
    } catch {
      showToast("error", "Format URL tidak valid.");
      return;
    }

    try {
      const res = await fetch(`/api/tasks/${task.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          newAttachments: [
            {
              fileName: docLinkName.trim() || "Tautan Dokumen",
              mimeType: null,
              fileSize: null,
              storageType: "EXTERNAL_LINK",
              driveFileId: null,
              fileUrl: url,
              docStage: uploadStage,
            },
          ],
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal menyimpan tautan.");
      setTask(data.task);
      setDocLinkName("");
      setDocLinkUrl("");
      setShowDocLink(false);
      showToast("success", "Tautan dokumen ditambahkan.");
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "Error");
    }
  }

  async function handleDeleteAttachment(att: DetailAttachment) {
    if (!confirm(`Hapus file "${att.fileName}"? File di Drive akan dipindah ke Trash.`)) {
      return;
    }
    try {
      const res = await fetch(`/api/attachments/${att.id}`, { method: "DELETE" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal menghapus lampiran.");
      await refreshTask();
      showToast("success", "Lampiran dihapus.");
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "Error");
    }
  }

  async function handlePostLog(e: FormEvent) {
    e.preventDefault();
    if (!logNote.trim()) return;
    setPostingLog(true);
    try {
      const res = await fetch(`/api/tasks/${task.id}/logs`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ note: logNote.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal menambah catatan.");
      setLogNote("");
      await refreshTask();
      showToast("success", "Catatan ditambahkan ke timeline.");
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "Error");
    } finally {
      setPostingLog(false);
    }
  }

  function openEditModal() {
    setEditTitle(task.title);
    setEditDesc(task.description || "");
    setEditCategoryId(task.categoryId || "");
    setEditPriority(task.priority);
    setEditDeadline(toInputDate(task.deadline));
    setEditAssignees(task.assignees.map((a) => a.user.id));
    setEditOpen(true);
  }

  async function handleSaveEdit(e: FormEvent) {
    e.preventDefault();
    setSavingEdit(true);
    try {
      const res = await fetch(`/api/tasks/${task.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: editTitle,
          description: editDesc || null,
          categoryId: editCategoryId || null,
          priority: editPriority,
          deadline: editDeadline || null,
          assigneeIds: editAssignees,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal memperbarui tugas.");
      setTask(data.task);
      setEditOpen(false);
      showToast("success", "Detail tugas diperbarui.");
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "Error");
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleDeleteTask() {
    const ok = confirm(
      `Hapus tugas "${task.title}"?\n\nSeluruh lampiran file di Google Drive akan dipindahkan ke Trash.`
    );
    if (!ok) return;
    try {
      const res = await fetch(`/api/tasks/${task.id}`, { method: "DELETE" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal menghapus tugas.");
      router.push("/tugas");
      router.refresh();
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "Error");
    }
  }

  function openPublishModal(att: DetailAttachment) {
    setPublishAtt(att);
    setPubTitle(task.title);
    setPubCategoryId("");
    setPubTags("");
    setPubDesc(task.description || "");
  }

  async function handlePublishToBankData(e: FormEvent) {
    e.preventDefault();
    if (!publishAtt) return;
    setPublishing(true);
    try {
      const res = await fetch("/api/bank-data", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: pubTitle,
          description: pubDesc || null,
          tags: pubTags || null,
          year: task.year,
          categoryId: pubCategoryId || null,
          storageType: publishAtt.storageType,
          driveFileId: publishAtt.driveFileId || null,
          fileUrl: publishAtt.fileUrl,
          fileName: publishAtt.fileName,
          mimeType: publishAtt.mimeType,
          fileSize: publishAtt.fileSize,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal menerbitkan ke Bank Data.");
      setPublishAtt(null);
      showToast("success", "Dokumen Final berhasil diterbitkan ke Bank Data!");
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "Error");
    } finally {
      setPublishing(false);
    }
  }

  async function handleCreateOutputLetter(e: FormEvent) {
    e.preventDefault();
    setSavingOut(true);
    try {
      const res = await fetch("/api/letters", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "KELUAR",
          letterNumber: outNumber,
          letterDate: outDate,
          senderOrRecipient: outRecipient,
          subject: outSubject,
          categoryId: outCategoryId || null,
          notes: outNotes || null,
          sourceTaskId: task.id,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal mencatat surat keluar.");
      setOutModalOpen(false);
      setOutNumber("");
      setOutNotes("");
      await refreshTask();
      showToast("success", "Surat Keluar berhasil dicatat dan ditautkan ke tugas ini.");
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "Error");
    } finally {
      setSavingOut(false);
    }
  }

  const totalSubs = task.subTasks.length;
  const doneSubs = task.subTasks.filter((s) => s.isDone).length;
  const subPct = totalSubs > 0 ? Math.round((doneSubs / totalSubs) * 100) : 0;

  return (
    <>
      <div className="space-y-5">
        {/* Top Breadcrumb & Actions */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/tugas"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-blue-600 transition"
          >
            <ArrowLeft className="h-4 w-4" />
            Kembali ke Disposisi &amp; Tugas
          </Link>

          <div className="flex flex-wrap items-center gap-2">
            {canModifyTask ? (
              <>
                <select
                  aria-label="Ubah status tugas"
                  value={task.status}
                  onChange={(e) => requestStatusChange(e.target.value as TaskStatus)}
                  className={cn(
                    "rounded-xl border px-3 py-1.5 text-xs font-bold focus:outline-none",
                    STATUS_BADGE[task.status].className
                  )}
                >
                  <option value="BARU">Status: Baru</option>
                  <option value="DIKERJAKAN">Status: Dikerjakan</option>
                  <option value="REVISI">Status: Revisi</option>
                  <option value="SELESAI">Status: Selesai</option>
                </select>

                <button
                  type="button"
                  onClick={openEditModal}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <Pencil className="h-3.5 w-3.5" />
                  Edit
                </button>
              </>
            ) : (
              <span
                title="Hanya PIC yang ditunjuk, Katimja, atau Admin yang dapat mengubah status tugas ini"
                className={cn(
                  "inline-flex items-center rounded-xl border px-3 py-1.5 text-xs font-bold",
                  STATUS_BADGE[task.status].className
                )}
              >
                Status: {STATUS_BADGE[task.status].label} (Lihat Saja)
              </span>
            )}

            {canDeleteTask && (
              <button
                type="button"
                onClick={handleDeleteTask}
                className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-white px-3 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Hapus
              </button>
            )}
          </div>
        </div>

        {/* Main 2-Column Layout */}
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Left 8 Columns */}
          <div className="lg:col-span-8 space-y-5">
            {/* Title & Description Card */}
            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 sm:p-6 shadow-sm">
              <div className="flex flex-wrap items-center gap-2 mb-2">
                <span
                  className={cn(
                    "inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold",
                    STATUS_BADGE[task.status].className
                  )}
                >
                  {STATUS_BADGE[task.status].label}
                </span>
                <span className="rounded-md bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-blue-700">
                  {task.sourceType === "SURAT_MASUK" ? "Disposisi Surat Masuk" : "Tugas Non-Surat"}
                </span>
                {task.priority !== "NORMAL" && (
                  <span
                    className={cn(
                      "rounded-md px-2 py-0.5 text-[11px] font-semibold",
                      task.priority === "MENDESAK"
                        ? "bg-red-50 text-red-700"
                        : "bg-amber-50 text-amber-700"
                    )}
                  >
                    Prioritas: {task.priority === "MENDESAK" ? "Mendesak" : "Penting"}
                  </span>
                )}
                {task.category && (
                  <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                    {task.category.name}
                  </span>
                )}
              </div>

              <h1 className="text-lg sm:text-xl font-bold text-slate-900 leading-snug">
                {task.title}
              </h1>

              {task.description && (
                <p className="mt-3 whitespace-pre-line text-sm text-slate-600 leading-relaxed">
                  {task.description}
                </p>
              )}
            </div>

            {/* Source Letter Preview Card (if from Surat Masuk) */}
            {task.sourceLetter && (
              <div className="rounded-2xl border border-blue-200/80 bg-blue-50/40 p-5 shadow-xs space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-2.5">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-100 text-blue-700">
                      <Mail className="h-4 w-4" />
                    </div>
                    <div>
                      <p className="text-xs font-bold uppercase tracking-wider text-blue-700">
                        Surat Masuk Sumber · #{task.sourceLetter.letterNumber}
                      </p>
                      <p className="mt-0.5 text-sm font-semibold text-slate-900">
                        {task.sourceLetter.subject}
                      </p>
                      <p className="text-xs text-slate-600">
                        Pengirim: {task.sourceLetter.senderOrRecipient} · Tgl Surat:{" "}
                        {formatDateId(task.sourceLetter.letterDate)}
                      </p>
                    </div>
                  </div>
                </div>

                {task.sourceLetter.attachments.length > 0 && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {task.sourceLetter.attachments.map((att, idx) => (
                      <button
                        key={att.id}
                        type="button"
                        onClick={() =>
                          setPreviewState({
                            attachments: task.sourceLetter!.attachments,
                            initialIndex: idx,
                            title: `Surat Masuk #${task.sourceLetter!.letterNumber}`,
                          })
                        }
                        className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-white px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-50 transition"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        Lihat {att.fileName}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Sub-Tasks / Bab Card */}
            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 sm:p-6 shadow-sm space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-bold text-slate-900">
                    Sub-Tugas / Pembagian Bab
                  </h2>
                  <p className="text-xs text-slate-500">
                    Pecah pekerjaan tim per bab (misal LKJ) dan unggah file masing-masing
                    bab.
                  </p>
                </div>
                {totalSubs > 0 && (
                  <span className="rounded-full bg-blue-50 px-2.5 py-1 text-xs font-bold text-blue-700">
                    {doneSubs}/{totalSubs} ({subPct}%)
                  </span>
                )}
              </div>

              {totalSubs > 0 && (
                <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-blue-600 transition-all"
                    style={{ width: `${subPct}%` }}
                  />
                </div>
              )}

              {task.subTasks.length > 0 && (
                <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                  {task.subTasks.map((sub) => (
                    <div key={sub.id} className="p-3 space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <button
                          type="button"
                          disabled={!canModifyTask}
                          onClick={() => handleToggleSubTask(sub)}
                          className="flex items-start gap-2.5 text-left min-w-0 flex-1 disabled:cursor-default"
                        >
                          {sub.isDone ? (
                            <CheckSquare className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                          ) : (
                            <Square className="h-4 w-4 text-slate-400 shrink-0 mt-0.5" />
                          )}
                          <div className="min-w-0">
                            <p
                              className={cn(
                                "text-sm font-medium",
                                sub.isDone
                                  ? "line-through text-slate-400"
                                  : "text-slate-800"
                              )}
                            >
                              {sub.title}
                            </p>
                            {sub.assignee && (
                              <p className="text-[11px] text-slate-500">
                                PIC: {sub.assignee.fullName}
                              </p>
                            )}
                          </div>
                        </button>

                        {canModifyTask && (
                          <div className="flex items-center gap-1 shrink-0">
                            <label
                              title="Upload file khusus bab ini"
                              className="cursor-pointer inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-semibold text-slate-600 hover:bg-blue-50 hover:text-blue-700 transition"
                            >
                              {uploadingSubId === sub.id ? (
                                <Loader2 className="h-3 w-3 animate-spin" />
                              ) : (
                                <Upload className="h-3 w-3" />
                              )}
                              File
                              <input
                                type="file"
                                className="hidden"
                                disabled={uploadingSubId === sub.id}
                                onChange={(e) => handleSubTaskFileUpload(sub, e)}
                              />
                            </label>
                            <button
                              type="button"
                              onClick={() => handleDeleteSubTask(sub)}
                              title="Hapus sub-tugas"
                              className="rounded-lg p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        )}
                      </div>

                      {sub.attachments.length > 0 && (
                        <div className="pl-6 flex flex-wrap gap-1.5">
                          {sub.attachments.map((att, idx) => (
                            <div
                              key={att.id}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[11px]"
                            >
                              <button
                                type="button"
                                onClick={() =>
                                  setPreviewState({
                                    attachments: sub.attachments,
                                    initialIndex: idx,
                                    title: `${task.title} · ${sub.title}`,
                                  })
                                }
                                className="inline-flex items-center gap-1 font-medium text-blue-700 hover:underline max-w-[180px]"
                              >
                                <Paperclip className="h-3 w-3 shrink-0" />
                                <span className="truncate">{att.fileName}</span>
                              </button>
                              {canModifyTask && (
                                <button
                                  type="button"
                                  onClick={() => handleDeleteAttachment(att)}
                                  className="text-slate-400 hover:text-red-600 ml-0.5"
                                >
                                  <X className="h-3 w-3" />
                                </button>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {canModifyTask && (
                <form
                  onSubmit={handleAddSubTask}
                  className="flex flex-col gap-2 sm:flex-row"
                >
                  <input
                    type="text"
                    value={newSubTitle}
                    onChange={(e) => setNewSubTitle(e.target.value)}
                    placeholder="Tambah sub-tugas / bab baru (misal: Bab II — Realisasi Anggaran)"
                    className="flex-1 rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-blue-500 focus:outline-none"
                  />
                  <select
                    value={newSubAssignee}
                    onChange={(e) => setNewSubAssignee(e.target.value)}
                    className="sm:w-44 rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-700 focus:border-blue-500 focus:outline-none"
                  >
                    <option value="">PIC Bab (Opsional)</option>
                    {teamUsers.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.fullName}
                      </option>
                    ))}
                  </select>
                  <button
                    type="submit"
                    disabled={addingSub || !newSubTitle.trim()}
                    className="inline-flex items-center justify-center gap-1 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Tambah
                  </button>
                </form>
              )}
            </div>

            {/* Dokumen Hasil Kerja (Draf vs Final) */}
            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 sm:p-6 shadow-sm space-y-4">
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  Dokumen Hasil Kerja (Draf &amp; Dokumen Final)
                </h2>
                <p className="text-xs text-slate-500">
                  Tersimpan otomatis di Google Drive: SIRENA_ARCHIVE/{task.year}
                  /Hasil-Tugas
                </p>
              </div>

              {canModifyTask && (
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold text-slate-600">
                      Label dokumen:
                    </span>
                    {(["DRAF", "FINAL", "LAMPIRAN"] as DocStage[]).map((stage) => (
                      <button
                        key={stage}
                        type="button"
                        onClick={() => setUploadStage(stage)}
                        className={cn(
                          "rounded-lg border px-2.5 py-1 text-xs font-semibold transition",
                          uploadStage === stage
                            ? DOC_STAGE_BADGE[stage].className + " ring-1 ring-current"
                            : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                        )}
                      >
                        {DOC_STAGE_BADGE[stage].label}
                      </button>
                    ))}
                  </div>

                  <input
                    ref={taskFileInputRef}
                    type="file"
                    multiple
                    onChange={handleTaskFileUpload}
                    className="hidden"
                  />

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={Boolean(uploadingDoc)}
                      onClick={() => taskFileInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60 transition"
                    >
                      <Upload className="h-3.5 w-3.5" />
                      Upload {DOC_STAGE_BADGE[uploadStage].label}
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowDocLink((v) => !v)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition"
                    >
                      <Link2 className="h-3.5 w-3.5 text-emerald-600" />
                      Tempel Link Drive
                    </button>
                  </div>

                  {uploadingDoc && (
                    <div className="rounded-lg border border-blue-200 bg-blue-50/70 px-3 py-2">
                      <div className="flex justify-between text-xs font-medium text-blue-800">
                        <span className="truncate">
                          Mengunggah {uploadingDoc.fileName}...
                        </span>
                        <span>{uploadingDoc.progress}%</span>
                      </div>
                      <div className="mt-1.5 h-1.5 w-full rounded-full bg-blue-100 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-blue-600 transition-all"
                          style={{ width: `${uploadingDoc.progress}%` }}
                        />
                      </div>
                    </div>
                  )}

                  {showDocLink && (
                    <form
                      onSubmit={handleAddTaskLink}
                      className="rounded-xl border border-slate-200 bg-white p-3 space-y-2"
                    >
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        <input
                          type="text"
                          value={docLinkName}
                          onChange={(e) => setDocLinkName(e.target.value)}
                          placeholder="Nama dokumen"
                          className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs focus:border-blue-500 focus:outline-none"
                        />
                        <input
                          type="url"
                          required
                          value={docLinkUrl}
                          onChange={(e) => setDocLinkUrl(e.target.value)}
                          placeholder="https://drive.google.com/..."
                          className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs focus:border-blue-500 focus:outline-none"
                        />
                      </div>
                      <div className="flex justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => setShowDocLink(false)}
                          className="rounded-lg px-2.5 py-1 text-xs text-slate-500 hover:bg-slate-100"
                        >
                          Batal
                        </button>
                        <button
                          type="submit"
                          className="rounded-lg bg-emerald-600 px-3 py-1 text-xs font-semibold text-white hover:bg-emerald-700"
                        >
                          Simpan Link
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              )}

              {task.attachments.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 py-8 text-center text-xs text-slate-400">
                  Belum ada draf atau dokumen final yang diunggah.
                </div>
              ) : (
                <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                  {task.attachments.map((att, idx) => {
                    const stageBadge = DOC_STAGE_BADGE[att.docStage];
                    return (
                      <div
                        key={att.id}
                        className="flex items-center justify-between gap-3 p-3 hover:bg-slate-50/70 transition"
                      >
                        <div className="flex items-center gap-2.5 min-w-0 flex-1">
                          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-blue-600">
                            {att.storageType === "EXTERNAL_LINK" ? (
                              <ExternalLink className="h-4 w-4" />
                            ) : att.mimeType?.startsWith("image/") ? (
                              <ImageIcon className="h-4 w-4" />
                            ) : att.docStage === "FINAL" ? (
                              <FileCheck2 className="h-4 w-4 text-emerald-600" />
                            ) : (
                              <FileText className="h-4 w-4" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() =>
                                  setPreviewState({
                                    attachments: task.attachments,
                                    initialIndex: idx,
                                    title: task.title,
                                  })
                                }
                                className="truncate text-xs font-semibold text-slate-900 hover:text-blue-600 text-left"
                              >
                                {att.fileName}
                              </button>
                              <span
                                className={cn(
                                  "shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-bold",
                                  stageBadge.className
                                )}
                              >
                                {stageBadge.label}
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-400">
                              {att.uploadedBy ? `${att.uploadedBy.fullName} · ` : ""}
                              {formatDateId(att.createdAt)}
                              {att.fileSize ? ` · ${formatFileSize(att.fileSize)}` : ""}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          {canModifyTask && att.docStage === "FINAL" && (
                            <button
                              type="button"
                              onClick={() => openPublishModal(att)}
                              title="Terbitkan ke Bank Data (tanpa upload ulang)"
                              className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2 py-1 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-100 transition"
                            >
                              <BookOpen className="h-3 w-3" />
                              <span className="hidden sm:inline">Bank Data</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              setPreviewState({
                                attachments: task.attachments,
                                initialIndex: idx,
                                title: task.title,
                              })
                            }
                            title="Preview"
                            className="rounded-lg p-1.5 text-slate-500 hover:bg-blue-50 hover:text-blue-600"
                          >
                            <Eye className="h-4 w-4" />
                          </button>
                          {canModifyTask && (
                            <button
                              type="button"
                              onClick={() => handleDeleteAttachment(att)}
                              title="Hapus"
                              className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Output Surat Keluar Card */}
            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 sm:p-6 shadow-sm space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-bold text-slate-900">
                    Output Surat Keluar (Opsional)
                  </h2>
                  <p className="text-xs text-slate-500">
                    Tautkan jika tugas ini menghasilkan surat balasan atau surat keluar
                    resmi.
                  </p>
                </div>
                {canModifyTask && (
                  <button
                    type="button"
                    onClick={() => setOutModalOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100 transition"
                  >
                    <Send className="h-3.5 w-3.5" />
                    Catat sebagai Surat Keluar
                  </button>
                )}
              </div>

              {task.outputLetters.length > 0 && (
                <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                  {task.outputLetters.map((ol) => (
                    <div
                      key={ol.id}
                      className="flex items-center justify-between gap-3 p-3 text-xs"
                    >
                      <div>
                        <p className="font-semibold text-slate-900">
                          #{ol.letterNumber} — {ol.subject}
                        </p>
                        <p className="text-slate-500">
                          Kepada: {ol.senderOrRecipient} · {formatDateId(ol.letterDate)}
                        </p>
                      </div>
                      <Link
                        href="/surat"
                        className="shrink-0 font-semibold text-blue-600 hover:underline"
                      >
                        Lihat di Arsip →
                      </Link>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Right 4 Columns: Meta + Timeline */}
          <div className="lg:col-span-4 space-y-5">
            {/* Assignment Info Card */}
            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm space-y-4">
              <h2 className="text-sm font-bold text-slate-900">Informasi Penugasan</h2>

              <div className="space-y-3 text-xs">
                <div>
                  <p className="text-slate-400 font-medium mb-1">PIC / Pelaksana</p>
                  {task.assignees.length === 0 ? (
                    <p className="text-slate-500">Belum ditentukan</p>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      {task.assignees.map((a) => (
                        <span
                          key={a.user.id}
                          className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2.5 py-1 font-semibold text-blue-800"
                        >
                          {a.user.fullName}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-3 border-t border-slate-100 pt-3">
                  <div>
                    <p className="text-slate-400 font-medium">Deadline</p>
                    <p className="mt-0.5 font-semibold text-slate-800 flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5 text-slate-400" />
                      {task.deadline ? formatDateId(task.deadline) : "-"}
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-400 font-medium">Dibuat Oleh</p>
                    <p className="mt-0.5 font-semibold text-slate-800">
                      {task.createdBy.fullName}
                    </p>
                  </div>
                </div>

                {task.completedAt && (
                  <div className="border-t border-slate-100 pt-3">
                    <p className="text-slate-400 font-medium">Diselesaikan Pada</p>
                    <p className="mt-0.5 font-semibold text-emerald-700">
                      {formatDateId(task.completedAt)}
                    </p>
                  </div>
                )}
              </div>
            </div>

            {/* Timeline Catatan & Revisi */}
            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm space-y-4">
              <div className="flex items-center gap-2">
                <MessageSquare className="h-4 w-4 text-blue-600" />
                <h2 className="text-sm font-bold text-slate-900">
                  Timeline Catatan &amp; Revisi ({task.logs.length})
                </h2>
              </div>

              {!isReadOnly && (
                <form onSubmit={handlePostLog} className="space-y-2">
                  <textarea
                    rows={2}
                    value={logNote}
                    onChange={(e) => setLogNote(e.target.value)}
                    placeholder="Tulis catatan progres, hasil koordinasi fisik, atau arahan revisi..."
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-blue-500 focus:outline-none"
                  />
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={postingLog || logNote.trim().length < 2}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                    >
                      {postingLog && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                      Kirim Catatan
                    </button>
                  </div>
                </form>
              )}

              <div className="space-y-3 max-h-[420px] overflow-y-auto pr-1">
                {task.logs.map((log) => (
                  <div
                    key={log.id}
                    className="rounded-xl border border-slate-100 bg-slate-50/70 p-3 text-xs space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-slate-800">
                        {log.user.fullName}
                      </span>
                      <span
                        className={cn(
                          "rounded-full border px-2 py-0.5 text-[10px] font-semibold",
                          STATUS_BADGE[log.statusSnapshot].className
                        )}
                      >
                        {STATUS_BADGE[log.statusSnapshot].label}
                      </span>
                    </div>
                    <p className="text-slate-600 leading-relaxed whitespace-pre-line">
                      {log.note}
                    </p>
                    <p className="text-[10px] text-slate-400">
                      {formatDateId(log.createdAt)}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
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

      {/* Soft Confirmation Modal: Selesai tanpa Dokumen Final */}
      {confirmFinishOpen && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl space-y-4">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Belum Ada Dokumen Final
                </h3>
                <p className="mt-1 text-xs text-slate-600 leading-relaxed">
                  Tugas ini belum memiliki lampiran berlabel{" "}
                  <strong>Dokumen Final</strong>. Tetap tandai sebagai{" "}
                  <strong>Selesai</strong>?
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-3">
              <button
                type="button"
                onClick={() => setConfirmFinishOpen(false)}
                className="rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmFinishOpen(false);
                  void executeStatusChange("SELESAI");
                }}
                className="rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
              >
                Tetap Selesai
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Edit Tugas */}
      {editOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/60 p-3 sm:p-4 backdrop-blur-xs">
          <div className="flex max-h-[90vh] w-full max-w-xl flex-col rounded-2xl bg-white shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <h2 className="text-base font-bold text-slate-900">Edit Detail Tugas</h2>
              <button
                type="button"
                onClick={() => setEditOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form
              onSubmit={handleSaveEdit}
              className="flex-1 overflow-y-auto px-5 py-4 space-y-4"
            >
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Judul Tugas <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Kategori
                  </label>
                  <select
                    value={editCategoryId}
                    onChange={(e) => setEditCategoryId(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
                  >
                    <option value="">-- Pilih --</option>
                    {taskCategories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Prioritas
                  </label>
                  <select
                    value={editPriority}
                    onChange={(e) => setEditPriority(e.target.value as TaskPriority)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
                  >
                    <option value="NORMAL">Normal</option>
                    <option value="PENTING">Penting</option>
                    <option value="MENDESAK">Mendesak</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Deadline
                  </label>
                  <input
                    type="date"
                    value={editDeadline}
                    onChange={(e) => setEditDeadline(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Instruksi / Uraian
                </label>
                <textarea
                  rows={3}
                  value={editDesc}
                  onChange={(e) => setEditDesc(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 mb-1.5">
                  <Users className="h-3.5 w-3.5 text-blue-600" />
                  PIC / Pelaksana ({editAssignees.length} dipilih)
                </label>
                <div className="max-h-36 overflow-y-auto rounded-xl border border-slate-200 divide-y divide-slate-100">
                  {teamUsers.map((u) => {
                    const checked = editAssignees.includes(u.id);
                    return (
                      <label
                        key={u.id}
                        className="flex items-center justify-between gap-2 px-3 py-2 text-xs cursor-pointer hover:bg-slate-50"
                      >
                        <div className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              setEditAssignees((prev) =>
                                prev.includes(u.id)
                                  ? prev.filter((id) => id !== u.id)
                                  : [...prev, u.id]
                              )
                            }
                            className="h-4 w-4 rounded border-slate-300 text-blue-600"
                          />
                          <span className="font-semibold text-slate-800">
                            {u.fullName}
                          </span>
                        </div>
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-600">
                          {ROLE_LABELS[u.role]}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
                <button
                  type="button"
                  onClick={() => setEditOpen(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-5 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
                >
                  {savingEdit && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  Simpan Perubahan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Catat Output sebagai Surat Keluar */}
      {outModalOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/60 p-3 sm:p-4 backdrop-blur-xs">
          <div className="flex max-h-[90vh] w-full max-w-lg flex-col rounded-2xl bg-white shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Catat sebagai Surat Keluar
                </h2>
                <p className="text-xs text-slate-500">
                  Otomatis masuk ke Arsip Surat Keluar &amp; tertaut ke tugas ini.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOutModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form
              onSubmit={handleCreateOutputLetter}
              className="flex-1 overflow-y-auto px-5 py-4 space-y-3.5"
            >
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Nomor Surat Keluar <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={outNumber}
                    onChange={(e) => setOutNumber(e.target.value)}
                    placeholder="Contoh: 050/456/VI.04/2026"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Tanggal Surat <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="date"
                    required
                    value={outDate}
                    onChange={(e) => setOutDate(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Tujuan Surat <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={outRecipient}
                  onChange={(e) => setOutRecipient(e.target.value)}
                  placeholder="Contoh: Kepala Bappeda Provinsi Lampung"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Perihal <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={outSubject}
                  onChange={(e) => setOutSubject(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Kategori Surat
                </label>
                <select
                  value={outCategoryId}
                  onChange={(e) => setOutCategoryId(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
                >
                  <option value="">-- Pilih Kategori --</option>
                  {letterCategories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Catatan
                </label>
                <textarea
                  rows={2}
                  value={outNotes}
                  onChange={(e) => setOutNotes(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>

              <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
                <button
                  type="button"
                  onClick={() => setOutModalOpen(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingOut}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-5 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
                >
                  {savingOut && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  Simpan Surat Keluar
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Terbitkan Dokumen Final ke Bank Data */}
      {publishAtt && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/60 p-3 sm:p-4 backdrop-blur-xs">
          <div className="flex max-h-[90vh] w-full max-w-lg flex-col rounded-2xl bg-white shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Terbitkan ke Bank Data
                </h2>
                <p className="text-xs text-slate-500">
                  File &ldquo;{publishAtt.fileName}&rdquo; langsung tampil di Bank Data
                  tanpa perlu upload ulang.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPublishAtt(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form
              onSubmit={handlePublishToBankData}
              className="flex-1 overflow-y-auto px-5 py-4 space-y-3.5"
            >
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Judul di Bank Data <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={pubTitle}
                  onChange={(e) => setPubTitle(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Kategori Bank Data
                </label>
                <select
                  value={pubCategoryId}
                  onChange={(e) => setPubCategoryId(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
                >
                  <option value="">-- Pilih Kategori --</option>
                  {bankDataCategories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Kata Kunci / Tags (pisahkan koma)
                </label>
                <input
                  type="text"
                  value={pubTags}
                  onChange={(e) => setPubTags(e.target.value)}
                  placeholder="Contoh: lkj, final, 2026"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Deskripsi
                </label>
                <textarea
                  rows={2}
                  value={pubDesc}
                  onChange={(e) => setPubDesc(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>

              <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
                <button
                  type="button"
                  onClick={() => setPublishAtt(null)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={publishing}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-5 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                >
                  {publishing && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  Terbitkan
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
