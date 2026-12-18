import { NextResponse } from "next/server";
import { TaskSourceType, TaskStatus, type Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";

function csvCell(value: string | number | null | undefined): string {
  const str = value == null ? "" : String(value);
  return `"${str.replace(/"/g, '""')}"`;
}

export async function GET(request: Request) {
  const currentUser = await getCurrentUser();
  if (!currentUser) {
    return NextResponse.json({ error: "Tidak terautentikasi" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const yearParam = searchParams.get("year");
  const statusParam = searchParams.get("status") as TaskStatus | null;
  const sourceTypeParam = searchParams.get("sourceType") as TaskSourceType | null;
  const categoryId = searchParams.get("categoryId") || undefined;
  const assigneeId = searchParams.get("assigneeId") || undefined;
  const mineOnly = searchParams.get("mine") === "1";
  const search = searchParams.get("search")?.trim() || undefined;

  const year = yearParam && yearParam !== "all" ? Number(yearParam) : undefined;
  const validYear = year && Number.isInteger(year) ? year : undefined;
  const targetAssigneeId = mineOnly ? currentUser.id : assigneeId;

  const where: Prisma.TaskWhereInput = {
    ...(validYear ? { year: validYear } : {}),
    ...(statusParam && Object.values(TaskStatus).includes(statusParam)
      ? { status: statusParam }
      : {}),
    ...(sourceTypeParam && Object.values(TaskSourceType).includes(sourceTypeParam)
      ? { sourceType: sourceTypeParam }
      : {}),
    ...(categoryId ? { categoryId } : {}),
    ...(targetAssigneeId
      ? {
          OR: [
            { assignees: { some: { userId: targetAssigneeId } } },
            { subTasks: { some: { assigneeId: targetAssigneeId } } },
          ],
        }
      : {}),
    ...(search
      ? {
          AND: [
            {
              OR: [
                { title: { contains: search, mode: "insensitive" } },
                { description: { contains: search, mode: "insensitive" } },
                {
                  sourceLetter: {
                    letterNumber: { contains: search, mode: "insensitive" },
                  },
                },
              ],
            },
          ],
        }
      : {}),
  };

  const tasks = await prisma.task.findMany({
    where,
    orderBy: [{ deadline: "asc" }, { createdAt: "desc" }],
    include: {
      category: { select: { name: true } },
      sourceLetter: { select: { letterNumber: true, senderOrRecipient: true } },
      assignees: { select: { user: { select: { fullName: true } } } },
      subTasks: { select: { isDone: true } },
      attachments: { select: { docStage: true } },
      createdBy: { select: { fullName: true } },
    },
  });

  const headers = [
    "No",
    "Tahun",
    "Judul Tugas",
    "Sumber",
    "Nomor Surat Sumber",
    "Kategori",
    "Prioritas",
    "Status",
    "PIC / Staf",
    "Progres Sub-Tugas",
    "Dokumen Final",
    "Deadline",
    "Selesai Pada",
    "Dibuat Oleh",
  ];

  const rows = tasks.map((t, idx) => {
    const totalSubs = t.subTasks.length;
    const doneSubs = t.subTasks.filter((s) => s.isDone).length;
    const hasFinal = t.attachments.some((a) => a.docStage === "FINAL");
    return [
      idx + 1,
      t.year,
      t.title,
      t.sourceType === "SURAT_MASUK" ? "Surat Masuk" : "Non-Surat",
      t.sourceLetter?.letterNumber || "-",
      t.category?.name || "-",
      t.priority,
      t.status,
      t.assignees.map((a) => a.user.fullName).join("; ") || "-",
      totalSubs > 0 ? `${doneSubs}/${totalSubs}` : "-",
      hasFinal ? "Ada" : "Belum",
      t.deadline ? t.deadline.toISOString().slice(0, 10) : "-",
      t.completedAt ? t.completedAt.toISOString().slice(0, 10) : "-",
      t.createdBy.fullName,
    ];
  });

  const csvContent =
    "\uFEFF" +
    [headers, ...rows].map((row) => row.map(csvCell).join(",")).join("\r\n");

  const fileName = `SIRENA-daftar-tugas-${validYear || "semua"}.csv`;

  return new NextResponse(csvContent, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${fileName}"`,
    },
  });
}
