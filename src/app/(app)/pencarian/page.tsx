import Link from "next/link";
import { redirect } from "next/navigation";
import {
  Search,
  Mail,
  ClipboardList,
  FolderOpen,
  ArrowRight,
  Download,
} from "lucide-react";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { formatDateId } from "@/lib/utils";

export default async function PencarianGlobalPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; year?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const params = await searchParams;
  const q = (params.q || "").trim();
  const yearParam = params.year || "all";
  const parsedYear = yearParam !== "all" ? Number(yearParam) : undefined;
  const validYear =
    parsedYear && Number.isInteger(parsedYear) ? parsedYear : undefined;

  const [letters, tasks, documents] =
    q.length >= 2
      ? await Promise.all([
          prisma.letter.findMany({
            where: {
              ...(validYear ? { year: validYear } : {}),
              OR: [
                { letterNumber: { contains: q, mode: "insensitive" } },
                { subject: { contains: q, mode: "insensitive" } },
                { senderOrRecipient: { contains: q, mode: "insensitive" } },
                { notes: { contains: q, mode: "insensitive" } },
              ],
            },
            orderBy: { letterDate: "desc" },
            take: 25,
            include: { category: { select: { name: true } } },
          }),
          prisma.task.findMany({
            where: {
              ...(validYear ? { year: validYear } : {}),
              OR: [
                { title: { contains: q, mode: "insensitive" } },
                { description: { contains: q, mode: "insensitive" } },
                {
                  sourceLetter: {
                    letterNumber: { contains: q, mode: "insensitive" },
                  },
                },
              ],
            },
            orderBy: { updatedAt: "desc" },
            take: 25,
            include: {
              assignees: { select: { user: { select: { fullName: true } } } },
            },
          }),
          prisma.knowledgeDocument.findMany({
            where: {
              ...(validYear ? { year: validYear } : {}),
              OR: [
                { title: { contains: q, mode: "insensitive" } },
                { description: { contains: q, mode: "insensitive" } },
                { tags: { contains: q, mode: "insensitive" } },
                { fileName: { contains: q, mode: "insensitive" } },
              ],
            },
            orderBy: { createdAt: "desc" },
            take: 25,
            include: { category: { select: { name: true } } },
          }),
        ])
      : [[], [], []];

  const totalResults = letters.length + tasks.length + documents.length;
  const currentYear = new Date().getFullYear();

  return (
    <div className="space-y-6">
      {/* Search Header */}
      <div className="rounded-2xl border border-slate-200/80 bg-white p-5 sm:p-6 shadow-sm">
        <h1 className="text-xl font-bold text-slate-900">
          Pencarian Global Lintas Modul
        </h1>
        <p className="mt-0.5 text-xs sm:text-sm text-slate-500">
          Cari sekaligus di Arsip Surat, Disposisi &amp; Tugas, dan Bank Data.
        </p>

        <form
          action="/pencarian"
          method="GET"
          className="mt-4 flex flex-col gap-2.5 sm:flex-row"
        >
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              name="q"
              defaultValue={q}
              placeholder="Ketik kata kunci (nomor surat, judul tugas, Renstra, LKJ, pengirim)..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50/70 py-2.5 pl-10 pr-4 text-sm text-slate-800 focus:border-blue-500 focus:bg-white focus:outline-none"
            />
          </div>
          <select
            name="year"
            defaultValue={yearParam}
            className="sm:w-40 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-700"
          >
            <option value="all">Semua Tahun</option>
            {[currentYear + 1, currentYear, currentYear - 1, currentYear - 2].map(
              (y) => (
                <option key={y} value={String(y)}>
                  Tahun {y}
                </option>
              )
            )}
          </select>
          <button
            type="submit"
            className="rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 transition"
          >
            Cari
          </button>
        </form>

        {q.length >= 2 && (
          <p className="mt-3 text-xs text-slate-500">
            Ditemukan <strong>{totalResults}</strong> hasil untuk{" "}
            <strong className="text-slate-800">&ldquo;{q}&rdquo;</strong>
            {validYear ? ` pada tahun ${validYear}` : " di semua tahun"}.
          </p>
        )}
      </div>

      {q.length < 2 ? (
        <div className="rounded-2xl border border-dashed border-slate-200 bg-white py-14 px-6 text-center text-sm text-slate-500">
          Masukkan minimal 2 karakter kata kunci untuk mulai mencari lintas modul.
        </div>
      ) : totalResults === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white py-14 px-6 text-center">
          <Search className="mx-auto h-10 w-10 text-slate-300" />
          <p className="mt-3 text-sm font-bold text-slate-800">
            Tidak ditemukan hasil untuk &ldquo;{q}&rdquo;
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Coba kata kunci lain atau ubah filter tahun ke &ldquo;Semua Tahun&rdquo;.
          </p>
        </div>
      ) : (
        <div className="space-y-5">
          {/* 1. Hasil Arsip Surat */}
          {letters.length > 0 && (
            <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <Mail className="h-4 w-4 text-blue-600" />
                  <h2 className="text-sm font-bold text-slate-900">
                    Arsip Surat ({letters.length})
                  </h2>
                </div>
                <Link
                  href="/surat"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:underline"
                >
                  Buka Arsip Surat <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
              <div className="divide-y divide-slate-100">
                {letters.map((l) => (
                  <Link
                    key={l.id}
                    href="/surat"
                    className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between py-2.5 hover:bg-slate-50 -mx-2 px-2 rounded-lg transition"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="rounded bg-blue-50 px-1.5 py-0.5 text-[10px] font-bold text-blue-700">
                          {l.type === "MASUK" ? "Surat Masuk" : "Surat Keluar"}
                        </span>
                        <span className="text-xs font-bold text-slate-800">
                          {l.letterNumber}
                        </span>
                      </div>
                      <p className="mt-0.5 text-sm font-semibold text-slate-900 truncate">
                        {l.subject}
                      </p>
                      <p className="text-xs text-slate-500">
                        {l.senderOrRecipient} · {formatDateId(l.letterDate)}
                      </p>
                    </div>
                  </Link>
                ))}
              </div>
            </section>
          )}

          {/* 2. Hasil Disposisi & Tugas */}
          {tasks.length > 0 && (
            <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <ClipboardList className="h-4 w-4 text-sky-600" />
                  <h2 className="text-sm font-bold text-slate-900">
                    Disposisi &amp; Tugas ({tasks.length})
                  </h2>
                </div>
                <Link
                  href="/tugas"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:underline"
                >
                  Buka Modul Tugas <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
              <div className="divide-y divide-slate-100">
                {tasks.map((t) => (
                  <Link
                    key={t.id}
                    href={`/tugas/${t.id}`}
                    className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between py-2.5 hover:bg-slate-50 -mx-2 px-2 rounded-lg transition"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 truncate">
                        {t.title}
                      </p>
                      <p className="text-xs text-slate-500">
                        PIC:{" "}
                        {t.assignees.length > 0
                          ? t.assignees.map((a) => a.user.fullName).join(", ")
                          : "-"}
                        {t.deadline ? ` · Deadline: ${formatDateId(t.deadline)}` : ""}
                      </p>
                    </div>
                    <span className="shrink-0 self-start sm:self-center rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
                      {t.status}
                    </span>
                  </Link>
                ))}
              </div>
            </section>
          )}

          {/* 3. Hasil Bank Data */}
          {documents.length > 0 && (
            <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <FolderOpen className="h-4 w-4 text-emerald-600" />
                  <h2 className="text-sm font-bold text-slate-900">
                    Bank Data ({documents.length})
                  </h2>
                </div>
                <Link
                  href="/bank-data"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:underline"
                >
                  Buka Bank Data <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
              <div className="divide-y divide-slate-100">
                {documents.map((d) => (
                  <div
                    key={d.id}
                    className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between py-2.5"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 truncate">
                        {d.title}
                      </p>
                      <p className="text-xs text-slate-500">
                        {d.year}
                        {d.category ? ` · ${d.category.name}` : ""} · {d.fileName}
                      </p>
                    </div>
                    <a
                      href={
                        d.storageType === "EXTERNAL_LINK"
                          ? d.fileUrl
                          : `/api/bank-data/${d.id}/file?download=1`
                      }
                      target={d.storageType === "EXTERNAL_LINK" ? "_blank" : undefined}
                      rel={
                        d.storageType === "EXTERNAL_LINK"
                          ? "noopener noreferrer"
                          : undefined
                      }
                      className="shrink-0 self-start sm:self-center inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Unduh
                    </a>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
