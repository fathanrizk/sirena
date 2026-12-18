import Link from "next/link";
import {
  Camera,
  FolderPlus,
  ClipboardList,
  AlertTriangle,
  CheckCircle2,
  Clock,
  ArrowRight,
  FileText,
  FolderOpen,
} from "lucide-react";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { formatDateId } from "@/lib/utils";

const STATUS_BADGE: Record<string, { label: string; className: string }> = {
  BARU: { label: "Baru", className: "bg-slate-100 text-slate-700 border-slate-200" },
  DIKERJAKAN: { label: "Dikerjakan", className: "bg-sky-50 text-sky-700 border-sky-200" },
  REVISI: { label: "Revisi", className: "bg-amber-50 text-amber-700 border-amber-200" },
  SELESAI: { label: "Selesai", className: "bg-emerald-50 text-emerald-700 border-emerald-200" },
};

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export default async function DashboardPage() {
  const user = await getCurrentUser();
  const currentYear = new Date().getFullYear();
  const now = new Date();
  const threeDaysFromNow = new Date(now.getTime() + 3 * 24 * 60 * 60 * 1000);

  const [
    activeTasksCount,
    revisiTasksCount,
    completedTasksCount,
    nearDeadlineCount,
    pendingLettersCount,
    priorityTasks,
    teamUsers,
    recentLogs,
  ] = await Promise.all([
    prisma.task.count({
      where: { year: currentYear, status: { in: ["BARU", "DIKERJAKAN"] } },
    }),
    prisma.task.count({
      where: { year: currentYear, status: "REVISI" },
    }),
    prisma.task.count({
      where: { year: currentYear, status: "SELESAI" },
    }),
    prisma.task.count({
      where: {
        year: currentYear,
        status: { not: "SELESAI" },
        deadline: { lte: threeDaysFromNow },
      },
    }),
    prisma.letter.count({
      where: { type: "MASUK", dispositions: { none: {} } },
    }),
    prisma.task.findMany({
      where: { year: currentYear, status: { not: "SELESAI" } },
      orderBy: [{ deadline: "asc" }, { createdAt: "desc" }],
      take: 6,
      include: {
        sourceLetter: { select: { letterNumber: true, senderOrRecipient: true } },
        assignees: {
          include: { user: { select: { id: true, fullName: true } } },
        },
        subTasks: { select: { id: true, isDone: true } },
      },
    }),
    prisma.user.findMany({
      where: { isActive: true, role: { in: ["STAF", "KATIMJA", "ADMIN"] } },
      orderBy: { fullName: "asc" },
      select: {
        id: true,
        fullName: true,
        taskAssignments: {
          where: { task: { year: currentYear } },
          select: { task: { select: { status: true } } },
        },
      },
    }),
    prisma.taskLog.findMany({
      orderBy: { createdAt: "desc" },
      take: 5,
      include: {
        user: { select: { fullName: true } },
        task: { select: { id: true, title: true } },
      },
    }),
  ]);

  const isReadOnly = user?.role === "PIMPINAN";

  return (
    <div className="space-y-6">
      {/* Welcome Banner */}
      <section className="rounded-2xl border border-slate-200/80 bg-gradient-to-r from-white via-white to-blue-50/70 p-6 shadow-sm">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
              Selamat Datang, {user?.fullName || "Tim Perencanaan"}
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Balitbangda Provinsi Lampung · Saat ini terdapat{" "}
              <span className="font-semibold text-slate-900">
                {activeTasksCount + revisiTasksCount} tugas berjalan
              </span>{" "}
              dan{" "}
              <span className="font-semibold text-blue-700">
                {pendingLettersCount} surat masuk menunggu disposisi
              </span>
              .
            </p>
          </div>

          {!isReadOnly && (
            <div className="flex flex-wrap items-center gap-2.5">
              <Link
                href="/surat?new=1"
                className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs sm:text-sm font-semibold text-slate-700 shadow-xs hover:bg-slate-50 transition"
              >
                <Camera className="h-4 w-4 text-blue-600" />
                + Catat Surat Masuk
              </Link>
              <Link
                href="/bank-data?new=1"
                className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs sm:text-sm font-semibold text-slate-700 shadow-xs hover:bg-slate-50 transition"
              >
                <FolderPlus className="h-4 w-4 text-emerald-600" />
                + Upload Bank Data
              </Link>
            </div>
          )}
        </div>
      </section>

      {/* 4 KPI Stat Cards */}
      <section className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs font-medium text-slate-500">Tugas Aktif</p>
              <p className="mt-2 text-3xl font-bold text-slate-900">{activeTasksCount}</p>
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
              <ClipboardList className="h-5 w-5" />
            </div>
          </div>
          <p className="mt-2 text-xs text-slate-500">Status Baru &amp; Dikerjakan</p>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs font-medium text-slate-500">Perlu Revisi</p>
              <p className="mt-2 text-3xl font-bold text-slate-900">{revisiTasksCount}</p>
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
              <AlertTriangle className="h-5 w-5" />
            </div>
          </div>
          <p className="mt-2 text-xs text-slate-500">Menunggu perbaikan draf staf</p>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs font-medium text-slate-500">Selesai ({currentYear})</p>
              <p className="mt-2 text-3xl font-bold text-slate-900">{completedTasksCount}</p>
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
              <CheckCircle2 className="h-5 w-5" />
            </div>
          </div>
          <p className="mt-2 text-xs text-slate-500">Terarsip &amp; dapat diakses tim</p>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs font-medium text-slate-500">Mendekati Deadline</p>
              <p className="mt-2 text-3xl font-bold text-slate-900">{nearDeadlineCount}</p>
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-red-50 text-red-600">
              <Clock className="h-5 w-5" />
            </div>
          </div>
          <p className="mt-2 text-xs text-slate-500">Jatuh tempo ≤ 3 hari / lewat</p>
        </div>
      </section>

      {/* Main 2-Column Grid */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left 8 cols: Priority Tasks */}
        <div className="lg:col-span-8 rounded-2xl border border-slate-200/80 bg-white p-5 sm:p-6 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Disposisi &amp; Tugas Prioritas
              </h2>
              <p className="text-xs text-slate-500">
                Daftar tugas aktif yang membutuhkan pemantauan segera
              </p>
            </div>
            <Link
              href="/tugas"
              className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-700"
            >
              Lihat Semua
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {priorityTasks.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 py-12 px-4 text-center">
              <ClipboardList className="mx-auto h-9 w-9 text-slate-300" />
              <p className="mt-3 text-sm font-semibold text-slate-700">
                Belum ada tugas aktif pada tahun {currentYear}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Mulai dengan mencatat Surat Masuk atau membuat Disposisi / Tugas baru.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {priorityTasks.map((task) => {
                const totalSubs = task.subTasks.length;
                const doneSubs = task.subTasks.filter((s) => s.isDone).length;
                const pct = totalSubs > 0 ? Math.round((doneSubs / totalSubs) * 100) : 0;
                const badge = STATUS_BADGE[task.status] ?? STATUS_BADGE.BARU;

                return (
                  <Link
                    key={task.id}
                    href={`/tugas/${task.id}`}
                    className="block py-4 first:pt-1 last:pb-1 hover:bg-slate-50/70 -mx-2 px-2 rounded-xl transition"
                  >
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2 mb-1">
                          <span className="inline-flex items-center rounded-md bg-blue-50 px-2 py-0.5 text-[11px] font-medium text-blue-700">
                            {task.sourceType === "SURAT_MASUK"
                              ? `Surat Masuk${task.sourceLetter ? ` #${task.sourceLetter.letterNumber}` : ""}`
                              : "Non-Surat"}
                          </span>
                          {task.priority === "MENDESAK" && (
                            <span className="inline-flex items-center rounded-md bg-red-50 px-2 py-0.5 text-[11px] font-medium text-red-700">
                              Mendesak
                            </span>
                          )}
                        </div>
                        <p className="font-semibold text-sm text-slate-900 truncate">
                          {task.title}
                        </p>
                        {totalSubs > 0 && (
                          <div className="mt-2 flex items-center gap-2 max-w-xs">
                            <div className="h-1.5 flex-1 rounded-full bg-slate-100 overflow-hidden">
                              <div
                                className="h-full rounded-full bg-blue-600"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                            <span className="text-[11px] font-medium text-slate-500">
                              {doneSubs}/{totalSubs} Bab
                            </span>
                          </div>
                        )}
                      </div>

                      <div className="flex items-center gap-2.5 shrink-0">
                        {/* PIC Avatars */}
                        <div className="flex -space-x-2">
                          {task.assignees.slice(0, 3).map((a) => (
                            <span
                              key={a.id}
                              title={a.user.fullName}
                              className="inline-flex h-7 w-7 items-center justify-center rounded-full border-2 border-white bg-blue-600 text-[10px] font-bold text-white"
                            >
                              {getInitials(a.user.fullName)}
                            </span>
                          ))}
                          {task.assignees.length > 3 && (
                            <span className="inline-flex h-7 w-7 items-center justify-center rounded-full border-2 border-white bg-slate-200 text-[10px] font-bold text-slate-700">
                              +{task.assignees.length - 3}
                            </span>
                          )}
                        </div>

                        {task.deadline && (
                          <span className="rounded-lg bg-slate-100 px-2 py-1 text-[11px] font-medium text-slate-600">
                            {formatDateId(task.deadline)}
                          </span>
                        )}

                        <span
                          className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${badge.className}`}
                        >
                          {badge.label}
                        </span>
                      </div>
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </div>

        {/* Right 4 cols: Team Progress + Recent Activity */}
        <div className="lg:col-span-4 space-y-6">
          {/* Team Progress */}
          <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-sm font-bold text-slate-900">
                Progres Tim ({teamUsers.length} Personel)
              </h2>
              <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
                {currentYear}
              </span>
            </div>

            {teamUsers.length === 0 ? (
              <p className="text-xs text-slate-500">Belum ada anggota tim terdaftar.</p>
            ) : (
              <div className="space-y-3">
                {teamUsers.slice(0, 10).map((member, idx) => {
                  const total = member.taskAssignments.length;
                  const done = member.taskAssignments.filter(
                    (t) => t.task.status === "SELESAI"
                  ).length;
                  const pct = total > 0 ? Math.round((done / total) * 100) : 0;

                  return (
                    <div key={member.id}>
                      <div className="flex items-center justify-between text-xs mb-1">
                        <span className="font-medium text-slate-700 truncate pr-2">
                          {idx + 1}. {member.fullName}
                        </span>
                        <span className="font-semibold text-slate-500 shrink-0">
                          {total === 0 ? "0 tugas" : `${done}/${total} (${pct}%)`}
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-emerald-500 transition-all"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Recent Activity */}
          <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
            <h2 className="text-sm font-bold text-slate-900 mb-4">Aktivitas Terbaru</h2>
            {recentLogs.length === 0 ? (
              <div className="flex items-center gap-3 text-xs text-slate-500">
                <FolderOpen className="h-4 w-4 text-slate-400 shrink-0" />
                <span>Aktivitas disposisi &amp; unggahan dokumen akan muncul di sini.</span>
              </div>
            ) : (
              <div className="space-y-3.5">
                {recentLogs.map((log) => (
                  <Link
                    key={log.id}
                    href={`/tugas/${log.task.id}`}
                    className="flex items-start gap-2.5 group"
                  >
                    <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
                      <FileText className="h-3.5 w-3.5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs text-slate-700 leading-snug">
                        <span className="font-semibold text-slate-900">
                          {log.user.fullName}
                        </span>{" "}
                        — {log.note}
                      </p>
                      <p className="mt-0.5 text-[11px] text-slate-400 truncate group-hover:text-blue-600">
                        {log.task.title} · {formatDateId(log.createdAt)}
                      </p>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
