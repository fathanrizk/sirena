"use client";

import { useState, useEffect, useRef, type FormEvent, type DragEvent } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ClipboardList,
  LayoutGrid,
  List,
  Plus,
  Search,
  UserCheck,
  Clock,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  Paperclip,
  MessageSquare,
  X,
  Loader2,
  Users,
  Trash2,
  GripVertical,
  FileCheck2,
  Mail,
  Download,
} from "lucide-react";
import type { Role, TaskPriority, TaskSourceType, TaskStatus } from "@prisma/client";
import { cn, formatDateId, ROLE_LABELS } from "@/lib/utils";

export interface TaskListItem {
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
  createdBy: { id: string; fullName: string };
  sourceLetter: {
    id: string;
    letterNumber: string;
    senderOrRecipient: string;
    subject: string;
  } | null;
  assignees: Array<{
    user: { id: string; fullName: string; role: Role };
  }>;
  subTasks: Array<{
    id: string;
    title: string;
    isDone: boolean;
    assigneeId: string | null;
  }>;
  attachments: Array<{
    id: string;
    docStage: "LAMPIRAN" | "DRAF" | "FINAL";
  }>;
  _count: {
    logs: number;
    outputLetters: number;
  };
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

interface LetterOption {
  id: string;
  letterNumber: string;
  subject: string;
  senderOrRecipient: string;
}

interface TugasClientProps {
  currentUser: {
    id: string;
    fullName: string;
    role: Role;
  };
  initialTasks: TaskListItem[];
  initialMineCount: number;
  categories: CategoryOption[];
  teamUsers: TeamUserOption[];
  incomingLetters: LetterOption[];
  defaultYear: number;
}

const KANBAN_COLUMNS: Array<{
  status: TaskStatus;
  label: string;
  dotColor: string;
  headerBg: string;
  badgeClass: string;
}> = [
  {
    status: "BARU",
    label: "Baru",
    dotColor: "bg-slate-400",
    headerBg: "bg-slate-50 border-slate-200",
    badgeClass: "bg-slate-100 text-slate-700 border-slate-200",
  },
  {
    status: "DIKERJAKAN",
    label: "Dikerjakan",
    dotColor: "bg-sky-500",
    headerBg: "bg-sky-50/70 border-sky-200",
    badgeClass: "bg-sky-50 text-sky-700 border-sky-200",
  },
  {
    status: "REVISI",
    label: "Revisi",
    dotColor: "bg-amber-500",
    headerBg: "bg-amber-50/70 border-amber-200",
    badgeClass: "bg-amber-50 text-amber-700 border-amber-200",
  },
  {
    status: "SELESAI",
    label: "Selesai",
    dotColor: "bg-emerald-500",
    headerBg: "bg-emerald-50/70 border-emerald-200",
    badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
  },
];

const PRIORITY_STYLE: Record<TaskPriority, { label: string; className: string }> = {
  NORMAL: { label: "Normal", className: "bg-slate-100 text-slate-600" },
  PENTING: { label: "Penting", className: "bg-amber-50 text-amber-700" },
  MENDESAK: { label: "Mendesak", className: "bg-red-50 text-red-700" },
};

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function isDeadlineUrgent(deadline: string | null, status: TaskStatus): boolean {
  if (!deadline || status === "SELESAI") return false;
  const diff = new Date(deadline).getTime() - Date.now();
  return diff <= 3 * 24 * 60 * 60 * 1000;
}

export function TugasClient({
  currentUser,
  initialTasks,
  initialMineCount,
  categories,
  teamUsers,
  incomingLetters,
  defaultYear,
}: TugasClientProps) {
  const searchParams = useSearchParams();
  const isReadOnly = currentUser.role === "PIMPINAN";

  // View Mode
  const [viewMode, setViewMode] = useState<"kanban" | "list">("kanban");

  // Filters
  const [searchQuery, setSearchQuery] = useState(searchParams.get("q") || "");
  const [yearFilter, setYearFilter] = useState(
    searchParams.get("year") || String(defaultYear)
  );
  const [statusFilter, setStatusFilter] = useState<string>("");
  const [assigneeFilter, setAssigneeFilter] = useState<string>("");
  const [sourceFilter, setSourceFilter] = useState<string>("");
  const [categoryFilter, setCategoryFilter] = useState<string>("");
  const [dateFrom, setDateFrom] = useState<string>("");
  const [dateTo, setDateTo] = useState<string>("");
  const [mineOnly, setMineOnly] = useState<boolean>(false);

  // Data
  const [tasks, setTasks] = useState<TaskListItem[]>(initialTasks);
  const [mineCount, setMineCount] = useState<number>(initialMineCount);
  const [loading, setLoading] = useState(false);

  // Drag-and-Drop State
  const [draggingTaskId, setDraggingTaskId] = useState<string | null>(null);
  const [dragOverStatus, setDragOverStatus] = useState<TaskStatus | null>(null);

  // Soft confirmation modal when marking SELESAI without FINAL doc
  const [confirmFinishTask, setConfirmFinishTask] = useState<TaskListItem | null>(null);

  // Toast
  const [toast, setToast] = useState<{ type: "success" | "error"; text: string } | null>(
    null
  );

  // Modal Buat Tugas / Disposisi
  const [createOpen, setCreateOpen] = useState(false);
  const [formSourceType, setFormSourceType] = useState<TaskSourceType>("NON_SURAT");
  const [formSourceLetterId, setFormSourceLetterId] = useState("");
  const [formTitle, setFormTitle] = useState("");
  const [formCategoryId, setFormCategoryId] = useState("");
  const [formPriority, setFormPriority] = useState<TaskPriority>("NORMAL");
  const [formDeadline, setFormDeadline] = useState("");
  const [formDescription, setFormDescription] = useState("");
  const [formAssignees, setFormAssignees] = useState<string[]>([]);
  const [formSubTasks, setFormSubTasks] = useState<
    Array<{ tempId: string; title: string; assigneeId: string }>
  >([]);
  const [savingTask, setSavingTask] = useState(false);

  const initialLoadRef = useRef(true);

  function isMyTask(task: TaskListItem): boolean {
    return (
      task.assignees.some((a) => a.user.id === currentUser.id) ||
      task.subTasks.some((s) => s.assigneeId === currentUser.id)
    );
  }

  function canEditTask(task: TaskListItem): boolean {
    if (isReadOnly) return false;
    return (
      currentUser.role === "ADMIN" ||
      currentUser.role === "KATIMJA" ||
      isMyTask(task)
    );
  }

  useEffect(() => {
    if (searchParams.get("new") === "1" && !isReadOnly) {
      openCreateModal();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  function showToast(type: "success" | "error", text: string) {
    setToast({ type, text });
    setTimeout(() => setToast(null), 4000);
  }

  async function fetchTasks() {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      params.set("year", yearFilter);
      if (statusFilter && viewMode === "list") params.set("status", statusFilter);
      if (mineOnly) {
        params.set("mine", "1");
      } else if (assigneeFilter) {
        params.set("assigneeId", assigneeFilter);
      }
      if (sourceFilter) params.set("sourceType", sourceFilter);
      if (categoryFilter) params.set("categoryId", categoryFilter);
      if (searchQuery.trim()) params.set("search", searchQuery.trim());
      if (dateFrom) params.set("dateFrom", dateFrom);
      if (dateTo) params.set("dateTo", dateTo);

      const res = await fetch(`/api/tasks?${params.toString()}`, {
        cache: "no-store",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal memuat daftar tugas.");

      setTasks(data.tasks || []);
      if (data.summary?.mineCount !== undefined) {
        setMineCount(data.summary.mineCount);
      }
    } catch (err) {
      showToast(
        "error",
        err instanceof Error ? err.message : "Gagal memuat data tugas."
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (initialLoadRef.current) {
      initialLoadRef.current = false;
      // If navigated with ?q= from global search, trigger initial filtered fetch
      if (!searchParams.get("q") && !searchParams.get("year")) {
        return;
      }
    }
    const timer = setTimeout(() => {
      fetchTasks();
    }, 220);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    yearFilter,
    statusFilter,
    assigneeFilter,
    sourceFilter,
    categoryFilter,
    searchQuery,
    dateFrom,
    dateTo,
    mineOnly,
    viewMode,
  ]);

  function openCreateModal() {
    setFormSourceType("NON_SURAT");
    setFormSourceLetterId("");
    setFormTitle("");
    setFormCategoryId("");
    setFormPriority("NORMAL");
    setFormDeadline("");
    setFormDescription("");
    setFormAssignees([]);
    setFormSubTasks([]);
    setCreateOpen(true);
  }

  function handleSelectSourceLetter(letterId: string) {
    setFormSourceLetterId(letterId);
    const found = incomingLetters.find((l) => l.id === letterId);
    if (found && !formTitle.trim()) {
      setFormTitle(found.subject);
    }
  }

  function toggleAssignee(userId: string) {
    setFormAssignees((prev) =>
      prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId]
    );
  }

  function addSubTaskRow() {
    setFormSubTasks((prev) => [
      ...prev,
      { tempId: `st_${Date.now()}_${prev.length}`, title: "", assigneeId: "" },
    ]);
  }

  async function handleCreateTask(e: FormEvent) {
    e.preventDefault();
    setSavingTask(true);
    try {
      const res = await fetch("/api/tasks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: formTitle,
          description: formDescription || null,
          sourceType: formSourceType,
          sourceLetterId:
            formSourceType === "SURAT_MASUK" ? formSourceLetterId || null : null,
          categoryId: formCategoryId || null,
          priority: formPriority,
          deadline: formDeadline || null,
          assigneeIds: formAssignees,
          subTasks: formSubTasks
            .filter((s) => s.title.trim().length > 0)
            .map((s) => ({
              title: s.title.trim(),
              assigneeId: s.assigneeId || null,
            })),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal membuat tugas.");

      setCreateOpen(false);
      showToast("success", "Disposisi / tugas baru berhasil dibuat.");
      await fetchTasks();
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "Gagal menyimpan tugas.");
    } finally {
      setSavingTask(false);
    }
  }

  function requestStatusChange(task: TaskListItem, nextStatus: TaskStatus) {
    if (!canEditTask(task) || task.status === nextStatus) return;

    // Soft confirmation when moving to SELESAI without any FINAL document
    const hasFinalDoc = task.attachments.some((a) => a.docStage === "FINAL");
    if (nextStatus === "SELESAI" && !hasFinalDoc) {
      setConfirmFinishTask(task);
      return;
    }

    void executeStatusChange(task.id, nextStatus);
  }

  async function executeStatusChange(taskId: string, nextStatus: TaskStatus) {
    // Optimistic UI update
    const prevTasks = tasks;
    setTasks((curr) =>
      curr.map((t) => (t.id === taskId ? { ...t, status: nextStatus } : t))
    );

    try {
      const res = await fetch(`/api/tasks/${taskId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal memperbarui status.");
      showToast("success", "Status tugas diperbarui.");
    } catch (err) {
      setTasks(prevTasks);
      showToast(
        "error",
        err instanceof Error ? err.message : "Gagal memperbarui status."
      );
    }
  }

  // Drag-and-Drop Handlers (Desktop Kanban)
  function handleDragStart(e: DragEvent, task: TaskListItem) {
    if (!canEditTask(task)) return;
    setDraggingTaskId(task.id);
    e.dataTransfer.setData("text/plain", task.id);
    e.dataTransfer.effectAllowed = "move";
  }

  function handleDragOver(e: DragEvent, status: TaskStatus) {
    if (isReadOnly) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    if (dragOverStatus !== status) setDragOverStatus(status);
  }

  function handleDrop(e: DragEvent, targetStatus: TaskStatus) {
    e.preventDefault();
    setDragOverStatus(null);
    const taskId = e.dataTransfer.getData("text/plain") || draggingTaskId;
    setDraggingTaskId(null);
    if (!taskId) return;
    const task = tasks.find((t) => t.id === taskId);
    if (task && task.status !== targetStatus) {
      requestStatusChange(task, targetStatus);
    }
  }

  const hasActiveFilters = Boolean(
    searchQuery.trim() ||
      statusFilter ||
      assigneeFilter ||
      sourceFilter ||
      categoryFilter ||
      dateFrom ||
      dateTo ||
      mineOnly
  );

  function resetFilters() {
    setSearchQuery("");
    setStatusFilter("");
    setAssigneeFilter("");
    setSourceFilter("");
    setCategoryFilter("");
    setDateFrom("");
    setDateTo("");
    setMineOnly(false);
  }

  function getExportUrl(): string {
    const params = new URLSearchParams();
    params.set("year", yearFilter);
    if (statusFilter && viewMode === "list") params.set("status", statusFilter);
    if (mineOnly) params.set("mine", "1");
    else if (assigneeFilter) params.set("assigneeId", assigneeFilter);
    if (sourceFilter) params.set("sourceType", sourceFilter);
    if (categoryFilter) params.set("categoryId", categoryFilter);
    if (searchQuery.trim()) params.set("search", searchQuery.trim());
    return `/api/tasks/export?${params.toString()}`;
  }

  const yearOptions = [defaultYear + 1, defaultYear, defaultYear - 1, defaultYear - 2];

  return (
    <>
      <div className="space-y-5">
        {/* Header */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
              Disposisi &amp; Monitoring Tugas
            </h1>
            <p className="mt-0.5 text-xs sm:text-sm text-slate-500">
              Pantau progres penugasan dari surat masuk maupun tugas non-surat tim Sub
              Perencanaan.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <a
              href={getExportUrl()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 shadow-xs hover:bg-slate-50 transition"
            >
              <Download className="h-3.5 w-3.5 text-slate-500" />
              Ekspor CSV
            </a>

            {/* View Toggle */}
            <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 shadow-xs">
              <button
                type="button"
                onClick={() => setViewMode("kanban")}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition",
                  viewMode === "kanban"
                    ? "bg-blue-600 text-white"
                    : "text-slate-600 hover:text-slate-900"
                )}
              >
                <LayoutGrid className="h-3.5 w-3.5" />
                Papan
              </button>
              <button
                type="button"
                onClick={() => setViewMode("list")}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition",
                  viewMode === "list"
                    ? "bg-blue-600 text-white"
                    : "text-slate-600 hover:text-slate-900"
                )}
              >
                <List className="h-3.5 w-3.5" />
                Daftar
              </button>
            </div>

            {!isReadOnly && (
              <button
                type="button"
                onClick={openCreateModal}
                className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs sm:text-sm font-semibold text-white shadow-xs hover:bg-blue-700 transition"
              >
                <Plus className="h-4 w-4" />
                Buat Disposisi / Tugas
              </button>
            )}
          </div>
        </div>

        {/* Quick Filter Chip: Tugas Saya + Filter Bar */}
        <div className="rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-xs space-y-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setMineOnly((prev) => !prev);
                setAssigneeFilter("");
              }}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition",
                mineOnly
                  ? "border-blue-600 bg-blue-600 text-white shadow-xs"
                  : "border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100"
              )}
            >
              <UserCheck className="h-3.5 w-3.5" />
              Tugas Saya
              <span
                className={cn(
                  "rounded-full px-1.5 py-0.5 text-[10px] font-bold",
                  mineOnly ? "bg-white/20 text-white" : "bg-blue-100 text-blue-800"
                )}
              >
                {mineCount}
              </span>
            </button>

            <div className="relative flex-1 min-w-[200px]">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari judul tugas, nomor surat, atau perihal..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50/70 py-1.5 pl-9 pr-3 text-sm text-slate-800 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
            <select
              value={yearFilter}
              onChange={(e) => setYearFilter(e.target.value)}
              className="rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 focus:border-blue-500 focus:outline-none"
            >
              <option value="all">Semua Tahun</option>
              {yearOptions.map((y) => (
                <option key={y} value={String(y)}>
                  Tahun {y}
                </option>
              ))}
            </select>

            <select
              value={sourceFilter}
              onChange={(e) => setSourceFilter(e.target.value)}
              className="rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 focus:border-blue-500 focus:outline-none"
            >
              <option value="">Semua Sumber</option>
              <option value="SURAT_MASUK">Surat Masuk</option>
              <option value="NON_SURAT">Non-Surat</option>
            </select>

            <select
              value={mineOnly ? "" : assigneeFilter}
              disabled={mineOnly}
              onChange={(e) => setAssigneeFilter(e.target.value)}
              className="rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 focus:border-blue-500 focus:outline-none disabled:opacity-50"
            >
              <option value="">Semua PIC / Staf</option>
              {teamUsers.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.fullName}
                </option>
              ))}
            </select>

            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 focus:border-blue-500 focus:outline-none"
            >
              <option value="">Semua Kategori</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>

            {viewMode === "list" ? (
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 focus:border-blue-500 focus:outline-none"
              >
                <option value="">Semua Status</option>
                <option value="BARU">Baru</option>
                <option value="DIKERJAKAN">Dikerjakan</option>
                <option value="REVISI">Revisi</option>
                <option value="SELESAI">Selesai</option>
              </select>
            ) : (
              <div className="col-span-2 flex flex-wrap items-center gap-1.5">
                <input
                  type="date"
                  aria-label="Deadline dari"
                  title="Filter Deadline Dari"
                  value={dateFrom}
                  onChange={(e) => setDateFrom(e.target.value)}
                  className="flex-1 min-w-[115px] rounded-xl border border-slate-200 bg-slate-50/70 px-2 py-1.5 text-xs text-slate-700 focus:border-blue-500 focus:bg-white focus:outline-none"
                />
                <span className="text-[11px] text-slate-400">s/d</span>
                <input
                  type="date"
                  aria-label="Deadline sampai"
                  title="Filter Deadline Sampai"
                  value={dateTo}
                  min={dateFrom || undefined}
                  onChange={(e) => setDateTo(e.target.value)}
                  className="flex-1 min-w-[115px] rounded-xl border border-slate-200 bg-slate-50/70 px-2 py-1.5 text-xs text-slate-700 focus:border-blue-500 focus:bg-white focus:outline-none"
                />
              </div>
            )}

            {viewMode === "list" && (
              <div className="flex items-center gap-1.5">
                <input
                  type="date"
                  aria-label="Deadline dari"
                  title="Filter Deadline Dari"
                  value={dateFrom}
                  onChange={(e) => setDateFrom(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-2 py-1.5 text-xs text-slate-700 focus:border-blue-500 focus:bg-white focus:outline-none"
                />
              </div>
            )}
          </div>

          {hasActiveFilters && (
            <div className="flex items-center justify-between border-t border-slate-100 pt-2">
              <span className="text-[11px] text-slate-500">
                Menampilkan <strong>{tasks.length}</strong> tugas
              </span>
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-slate-500 hover:bg-slate-100 hover:text-slate-800 transition"
              >
                <X className="h-3.5 w-3.5" />
                Reset Filter
              </button>
            </div>
          )}
        </div>

        {/* Main Content: Kanban or List */}
        {loading ? (
          <div className="flex items-center justify-center rounded-2xl border border-slate-200 bg-white py-20 text-slate-500">
            <Loader2 className="h-5 w-5 animate-spin mr-2 text-blue-600" />
            <span className="text-sm">Memuat daftar tugas...</span>
          </div>
        ) : viewMode === "kanban" ? (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
            {KANBAN_COLUMNS.map((col) => {
              const colTasks = tasks.filter((t) => t.status === col.status);
              const isDropTarget = dragOverStatus === col.status;

              return (
                <div
                  key={col.status}
                  onDragOver={(e) => handleDragOver(e, col.status)}
                  onDragLeave={() => setDragOverStatus(null)}
                  onDrop={(e) => handleDrop(e, col.status)}
                  className={cn(
                    "flex flex-col rounded-2xl border bg-slate-50/70 transition min-h-[260px]",
                    isDropTarget
                      ? "border-blue-400 bg-blue-50/40 ring-2 ring-blue-200"
                      : "border-slate-200/80"
                  )}
                >
                  {/* Column Header */}
                  <div
                    className={cn(
                      "flex items-center justify-between rounded-t-2xl border-b px-3.5 py-2.5",
                      col.headerBg
                    )}
                  >
                    <div className="flex items-center gap-2">
                      <span className={cn("h-2.5 w-2.5 rounded-full", col.dotColor)} />
                      <h2 className="text-xs font-bold uppercase tracking-wider text-slate-800">
                        {col.label}
                      </h2>
                    </div>
                    <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-bold text-slate-600 shadow-2xs">
                      {colTasks.length}
                    </span>
                  </div>

                  {/* Cards */}
                  <div className="flex-1 space-y-2.5 p-2.5">
                    {colTasks.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-slate-200 py-8 px-3 text-center text-xs text-slate-400">
                        Belum ada tugas
                      </div>
                    ) : (
                      colTasks.map((task) => {
                        const totalSubs = task.subTasks.length;
                        const doneSubs = task.subTasks.filter((s) => s.isDone).length;
                        const pct =
                          totalSubs > 0 ? Math.round((doneSubs / totalSubs) * 100) : 0;
                        const hasFinal = task.attachments.some(
                          (a) => a.docStage === "FINAL"
                        );
                        const urgent = isDeadlineUrgent(task.deadline, task.status);
                        const prio = PRIORITY_STYLE[task.priority];
                        const mine = isMyTask(task);
                        const editable = canEditTask(task);

                        return (
                          <div
                            key={task.id}
                            draggable={editable}
                            onDragStart={(e) => handleDragStart(e, task)}
                            onDragEnd={() => {
                              setDraggingTaskId(null);
                              setDragOverStatus(null);
                            }}
                            className={cn(
                              "group rounded-xl border border-slate-200/90 bg-white p-3.5 shadow-2xs hover:border-blue-300 hover:shadow-sm transition",
                              mine && "border-l-4 border-l-blue-600",
                              draggingTaskId === task.id && "opacity-50"
                            )}
                          >
                            {/* Top Meta */}
                            <div className="flex items-start justify-between gap-1.5 mb-1.5">
                              <div className="flex flex-wrap items-center gap-1">
                                {mine && (
                                  <span className="rounded-md bg-blue-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                                    Tugas Anda
                                  </span>
                                )}
                                <span
                                  className={cn(
                                    "inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-semibold",
                                    task.sourceType === "SURAT_MASUK"
                                      ? "bg-blue-50 text-blue-700"
                                      : "bg-slate-100 text-slate-600"
                                  )}
                                >
                                  {task.sourceType === "SURAT_MASUK" ? (
                                    <>
                                      <Mail className="h-2.5 w-2.5" />
                                      {task.sourceLetter
                                        ? `#${task.sourceLetter.letterNumber}`
                                        : "Surat Masuk"}
                                    </>
                                  ) : (
                                    "Non-Surat"
                                  )}
                                </span>
                                {task.priority !== "NORMAL" && (
                                  <span
                                    className={cn(
                                      "rounded-md px-1.5 py-0.5 text-[10px] font-semibold",
                                      prio.className
                                    )}
                                  >
                                    {prio.label}
                                  </span>
                                )}
                              </div>

                              {editable && (
                                <GripVertical className="h-3.5 w-3.5 text-slate-300 group-hover:text-slate-500 cursor-grab shrink-0 hidden md:block" />
                              )}
                            </div>

                            {/* Title Link */}
                            <Link
                              href={`/tugas/${task.id}`}
                              className="block text-sm font-semibold text-slate-900 leading-snug hover:text-blue-600 transition line-clamp-2"
                            >
                              {task.title}
                            </Link>

                            {/* Subtasks Progress */}
                            {totalSubs > 0 && (
                              <div className="mt-2.5">
                                <div className="flex items-center justify-between text-[11px] text-slate-500 mb-1">
                                  <span>Sub-Tugas / Bab</span>
                                  <span className="font-semibold">
                                    {doneSubs}/{totalSubs}
                                  </span>
                                </div>
                                <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                                  <div
                                    className="h-full rounded-full bg-blue-600 transition-all"
                                    style={{ width: `${pct}%` }}
                                  />
                                </div>
                              </div>
                            )}

                            {/* Footer Meta: Avatars, Deadline, Badges */}
                            <div className="mt-3 flex items-center justify-between gap-2">
                              <div className="flex -space-x-1.5">
                                {task.assignees.slice(0, 3).map((a) => (
                                  <span
                                    key={a.user.id}
                                    title={a.user.fullName}
                                    className="inline-flex h-6 w-6 items-center justify-center rounded-full border-2 border-white bg-blue-600 text-[9px] font-bold text-white"
                                  >
                                    {getInitials(a.user.fullName)}
                                  </span>
                                ))}
                                {task.assignees.length > 3 && (
                                  <span className="inline-flex h-6 w-6 items-center justify-center rounded-full border-2 border-white bg-slate-200 text-[9px] font-bold text-slate-700">
                                    +{task.assignees.length - 3}
                                  </span>
                                )}
                                {task.assignees.length === 0 && (
                                  <span className="text-[11px] text-slate-400">
                                    Belum ada PIC
                                  </span>
                                )}
                              </div>

                              <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
                                {hasFinal && (
                                  <span
                                    title="Sudah ada Dokumen Final"
                                    className="inline-flex items-center gap-0.5 rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700"
                                  >
                                    <FileCheck2 className="h-3 w-3" />
                                    Final
                                  </span>
                                )}
                                {task.attachments.length > 0 && (
                                  <span className="inline-flex items-center gap-0.5">
                                    <Paperclip className="h-3 w-3" />
                                    {task.attachments.length}
                                  </span>
                                )}
                                {task._count.logs > 0 && (
                                  <span className="inline-flex items-center gap-0.5">
                                    <MessageSquare className="h-3 w-3" />
                                    {task._count.logs}
                                  </span>
                                )}
                              </div>
                            </div>

                            {/* Deadline + Quick Status Dropdown (mobile-friendly) */}
                            <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-slate-100 pt-2">
                              {task.deadline ? (
                                <span
                                  className={cn(
                                    "inline-flex items-center gap-1 text-[11px] font-medium",
                                    urgent ? "text-red-600 font-semibold" : "text-slate-500"
                                  )}
                                >
                                  <Clock className="h-3 w-3" />
                                  {formatDateId(task.deadline)}
                                </span>
                              ) : (
                                <span className="text-[11px] text-slate-400">
                                  Tanpa deadline
                                </span>
                              )}

                              {editable ? (
                                <select
                                  aria-label="Ubah status cepat"
                                  value={task.status}
                                  onChange={(e) =>
                                    requestStatusChange(task, e.target.value as TaskStatus)
                                  }
                                  className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-semibold text-slate-700 focus:border-blue-500 focus:bg-white focus:outline-none"
                                >
                                  <option value="BARU">Baru</option>
                                  <option value="DIKERJAKAN">Dikerjakan</option>
                                  <option value="REVISI">Revisi</option>
                                  <option value="SELESAI">Selesai</option>
                                </select>
                              ) : (
                                <span
                                  title="Hanya PIC, Katimja, atau Admin yang dapat mengubah status"
                                  className={cn(
                                    "rounded-full border px-2 py-0.5 text-[10px] font-semibold",
                                    col.badgeClass
                                  )}
                                >
                                  {col.label}
                                </span>
                              )}
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          /* List Mode */
          <div className="rounded-2xl border border-slate-200/80 bg-white shadow-sm overflow-hidden">
            {tasks.length === 0 ? (
              <div className="py-16 px-6 text-center">
                <ClipboardList className="mx-auto h-10 w-10 text-slate-300" />
                <h3 className="mt-3 text-sm font-bold text-slate-800">
                  Belum ada tugas ditemukan
                </h3>
                <p className="mt-1 text-xs text-slate-500">
                  Buat disposisi baru atau ubah filter pencarian Anda.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                      <th className="py-3 pl-5 pr-3">Tugas &amp; Sumber</th>
                      <th className="px-3 py-3">PIC / Staf</th>
                      <th className="px-3 py-3">Progres Bab</th>
                      <th className="px-3 py-3">Deadline</th>
                      <th className="py-3 pl-3 pr-5 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {tasks.map((task) => {
                      const totalSubs = task.subTasks.length;
                      const doneSubs = task.subTasks.filter((s) => s.isDone).length;
                      const urgent = isDeadlineUrgent(task.deadline, task.status);
                      const prio = PRIORITY_STYLE[task.priority];
                      const mine = isMyTask(task);
                      const editable = canEditTask(task);
                      const statusCol =
                        KANBAN_COLUMNS.find((c) => c.status === task.status) ??
                        KANBAN_COLUMNS[0];

                      return (
                        <tr
                          key={task.id}
                          className={cn(
                            "hover:bg-slate-50/60 transition",
                            mine && "bg-blue-50/20"
                          )}
                        >
                          <td className="py-3.5 pl-5 pr-3 max-w-md">
                            <div className="flex flex-wrap items-center gap-1.5 mb-1">
                              {mine && (
                                <span className="rounded-md bg-blue-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                                  Tugas Anda
                                </span>
                              )}
                              <span
                                className={cn(
                                  "rounded-md px-1.5 py-0.5 text-[10px] font-semibold",
                                  task.sourceType === "SURAT_MASUK"
                                    ? "bg-blue-50 text-blue-700"
                                    : "bg-slate-100 text-slate-600"
                                )}
                              >
                                {task.sourceType === "SURAT_MASUK"
                                  ? `Surat Masuk${task.sourceLetter ? ` #${task.sourceLetter.letterNumber}` : ""}`
                                  : "Non-Surat"}
                              </span>
                              {task.priority !== "NORMAL" && (
                                <span
                                  className={cn(
                                    "rounded-md px-1.5 py-0.5 text-[10px] font-semibold",
                                    prio.className
                                  )}
                                >
                                  {prio.label}
                                </span>
                              )}
                              {task.category && (
                                <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                                  {task.category.name}
                                </span>
                              )}
                            </div>
                            <Link
                              href={`/tugas/${task.id}`}
                              className="font-semibold text-slate-900 hover:text-blue-600 transition"
                            >
                              {task.title}
                            </Link>
                          </td>

                          <td className="px-3 py-3.5 whitespace-nowrap">
                            {task.assignees.length === 0 ? (
                              <span className="text-xs text-slate-400">-</span>
                            ) : (
                              <div className="flex flex-wrap gap-1">
                                {task.assignees.map((a) => (
                                  <span
                                    key={a.user.id}
                                    className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700"
                                  >
                                    {a.user.fullName}
                                  </span>
                                ))}
                              </div>
                            )}
                          </td>

                          <td className="px-3 py-3.5 whitespace-nowrap text-xs text-slate-600">
                            {totalSubs > 0 ? `${doneSubs}/${totalSubs} Bab` : "-"}
                          </td>

                          <td className="px-3 py-3.5 whitespace-nowrap">
                            {task.deadline ? (
                              <span
                                className={cn(
                                  "text-xs font-medium",
                                  urgent ? "text-red-600 font-semibold" : "text-slate-600"
                                )}
                              >
                                {formatDateId(task.deadline)}
                              </span>
                            ) : (
                              <span className="text-xs text-slate-400">-</span>
                            )}
                          </td>

                          <td className="py-3.5 pl-3 pr-5 text-right whitespace-nowrap">
                            {!editable ? (
                              <span
                                title="Hanya PIC, Katimja, atau Admin yang dapat mengubah status"
                                className={cn(
                                  "inline-flex rounded-full border px-2.5 py-1 text-xs font-semibold",
                                  statusCol.badgeClass
                                )}
                              >
                                {statusCol.label}
                              </span>
                            ) : (
                              <select
                                value={task.status}
                                onChange={(e) =>
                                  requestStatusChange(task, e.target.value as TaskStatus)
                                }
                                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 focus:border-blue-500 focus:outline-none"
                              >
                                <option value="BARU">Baru</option>
                                <option value="DIKERJAKAN">Dikerjakan</option>
                                <option value="REVISI">Revisi</option>
                                <option value="SELESAI">Selesai</option>
                              </select>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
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

      {/* Soft Confirmation Modal: Selesai tanpa Dokumen Final */}
      {confirmFinishTask && (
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
                  Tugas <strong>&ldquo;{confirmFinishTask.title}&rdquo;</strong> belum
                  memiliki lampiran berlabel <strong>Dokumen Final</strong>. Apakah Anda
                  tetap ingin menandainya <strong>Selesai</strong>?
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-3">
              <button
                type="button"
                onClick={() => setConfirmFinishTask(null)}
                className="rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
              >
                Batal
              </button>
              <Link
                href={`/tugas/${confirmFinishTask.id}`}
                onClick={() => setConfirmFinishTask(null)}
                className="rounded-xl border border-blue-200 bg-blue-50 px-3.5 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-100"
              >
                Upload Final Dulu
              </Link>
              <button
                type="button"
                onClick={() => {
                  const target = confirmFinishTask;
                  setConfirmFinishTask(null);
                  void executeStatusChange(target.id, "SELESAI");
                }}
                className="rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
              >
                Tetap Selesai
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Buat Disposisi / Tugas */}
      {createOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/60 p-3 sm:p-4 backdrop-blur-xs">
          <div className="flex max-h-[92vh] w-full max-w-2xl flex-col rounded-2xl bg-white shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Buat Disposisi / Tugas Baru
                </h2>
                <p className="text-xs text-slate-500">
                  Mendukung penugasan 1 staf atau multi-staf beserta pembagian Sub-Tugas /
                  Bab.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form
              onSubmit={handleCreateTask}
              className="flex-1 overflow-y-auto px-5 py-4 space-y-4"
            >
              {/* Sumber Tugas */}
              <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() => setFormSourceType("SURAT_MASUK")}
                  className={cn(
                    "rounded-lg py-2 text-xs font-semibold transition",
                    formSourceType === "SURAT_MASUK"
                      ? "bg-white text-blue-700 shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  )}
                >
                  Dari Surat Masuk
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setFormSourceType("NON_SURAT");
                    setFormSourceLetterId("");
                  }}
                  className={cn(
                    "rounded-lg py-2 text-xs font-semibold transition",
                    formSourceType === "NON_SURAT"
                      ? "bg-white text-blue-700 shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  )}
                >
                  Tugas Non-Surat
                </button>
              </div>

              {formSourceType === "SURAT_MASUK" && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Pilih Surat Masuk Sumber
                  </label>
                  <select
                    value={formSourceLetterId}
                    onChange={(e) => handleSelectSourceLetter(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                  >
                    <option value="">-- Pilih Surat Masuk --</option>
                    {incomingLetters.map((l) => (
                      <option key={l.id} value={l.id}>
                        [{l.letterNumber}] {l.subject} ({l.senderOrRecipient})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Judul Tugas / Disposisi <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={formTitle}
                  onChange={(e) => setFormTitle(e.target.value)}
                  placeholder="Contoh: Penyusunan Laporan Kinerja (LKJ) Tahun 2026"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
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
                    Prioritas
                  </label>
                  <select
                    value={formPriority}
                    onChange={(e) => setFormPriority(e.target.value as TaskPriority)}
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
                    value={formDeadline}
                    onChange={(e) => setFormDeadline(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Instruksi / Uraian Tugas
                </label>
                <textarea
                  rows={2}
                  value={formDescription}
                  onChange={(e) => setFormDescription(e.target.value)}
                  placeholder="Catatan instruksi Katimja atau uraian pekerjaan..."
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                />
              </div>

              {/* Multi-PIC Selector */}
              <div>
                <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 mb-1.5">
                  <Users className="h-3.5 w-3.5 text-blue-600" />
                  Tugaskan ke PIC / Staf ({formAssignees.length} dipilih)
                </label>
                <div className="max-h-36 overflow-y-auto rounded-xl border border-slate-200 divide-y divide-slate-100">
                  {teamUsers.map((u) => {
                    const checked = formAssignees.includes(u.id);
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
                            className="h-4 w-4 rounded border-slate-300 text-blue-600"
                          />
                          <span className="font-semibold text-slate-800 truncate">
                            {u.fullName}
                          </span>
                        </div>
                        <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                          {ROLE_LABELS[u.role]}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>

              {/* Optional Sub-Tasks / Bab */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-2.5">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs font-bold text-slate-800">
                      Pembagian Sub-Tugas / Bab (Opsional)
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Cocok untuk dokumen tim seperti LKJ (Bab I, Bab II, Bab III, dst.).
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={addSubTaskRow}
                    className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-white px-2.5 py-1 text-xs font-semibold text-blue-700 hover:bg-blue-50"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Tambah Bab
                  </button>
                </div>

                {formSubTasks.length > 0 && (
                  <div className="space-y-2">
                    {formSubTasks.map((st, idx) => (
                      <div
                        key={st.tempId}
                        className="flex flex-col gap-1.5 sm:flex-row sm:items-center"
                      >
                        <input
                          type="text"
                          value={st.title}
                          onChange={(e) =>
                            setFormSubTasks((prev) =>
                              prev.map((item) =>
                                item.tempId === st.tempId
                                  ? { ...item, title: e.target.value }
                                  : item
                              )
                            )
                          }
                          placeholder={`Contoh: Bab ${idx + 1} — Pendahuluan`}
                          className="flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs focus:border-blue-500 focus:outline-none"
                        />
                        <select
                          value={st.assigneeId}
                          onChange={(e) =>
                            setFormSubTasks((prev) =>
                              prev.map((item) =>
                                item.tempId === st.tempId
                                  ? { ...item, assigneeId: e.target.value }
                                  : item
                              )
                            )
                          }
                          className="sm:w-44 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs text-slate-700 focus:border-blue-500 focus:outline-none"
                        >
                          <option value="">PIC Bab (Opsional)</option>
                          {teamUsers.map((u) => (
                            <option key={u.id} value={u.id}>
                              {u.fullName}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={() =>
                            setFormSubTasks((prev) =>
                              prev.filter((item) => item.tempId !== st.tempId)
                            )
                          }
                          className="self-end sm:self-auto rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-3">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingTask}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-5 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60 transition"
                >
                  {savingTask && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  Simpan Tugas
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
