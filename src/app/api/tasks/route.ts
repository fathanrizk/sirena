import { NextResponse } from "next/server";
import { z } from "zod";
import {
  TaskPriority,
  TaskSourceType,
  TaskStatus,
  type Prisma,
} from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";

const subTaskInputSchema = z.object({
  title: z.string().trim().min(1, "Judul sub-tugas wajib diisi").max(200),
  assigneeId: z.string().trim().nullable().optional(),
});

const createTaskSchema = z.object({
  title: z.string().trim().min(2, "Judul disposisi/tugas wajib diisi").max(250),
  description: z.string().trim().max(3000).nullable().optional(),
  sourceType: z.nativeEnum(TaskSourceType).default(TaskSourceType.SURAT_MASUK),
  sourceLetterId: z.string().trim().nullable().optional(),
  categoryId: z.string().trim().nullable().optional(),
  priority: z.nativeEnum(TaskPriority).default(TaskPriority.NORMAL),
  deadline: z.string().nullable().optional(),
  assigneeIds: z.array(z.string().trim().min(1)).default([]),
  subTasks: z.array(subTaskInputSchema).optional().default([]),
});

function parseDateInput(val: string | null | undefined): Date | null {
  if (!val) return null;
  const d = new Date(val);
  return Number.isNaN(d.getTime()) ? null : d;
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
  const dateFrom = parseDateInput(searchParams.get("dateFrom"));
  const dateTo = parseDateInput(searchParams.get("dateTo"));
  if (dateTo) {
    dateTo.setHours(23, 59, 59, 999);
  }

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
    ...(dateFrom || dateTo
      ? {
          deadline: {
            ...(dateFrom ? { gte: dateFrom } : {}),
            ...(dateTo ? { lte: dateTo } : {}),
          },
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
                {
                  sourceLetter: {
                    subject: { contains: search, mode: "insensitive" },
                  },
                },
              ],
            },
          ],
        }
      : {}),
  };

  const baseYearWhere: Prisma.TaskWhereInput = validYear ? { year: validYear } : {};

  const [tasks, mineCount] = await Promise.all([
    prisma.task.findMany({
      where,
      orderBy: [{ deadline: "asc" }, { createdAt: "desc" }],
      include: {
        category: { select: { id: true, name: true } },
        createdBy: { select: { id: true, fullName: true } },
        sourceLetter: {
          select: {
            id: true,
            letterNumber: true,
            senderOrRecipient: true,
            subject: true,
          },
        },
        assignees: {
          select: {
            user: { select: { id: true, fullName: true, role: true } },
          },
        },
        subTasks: {
          orderBy: { sortOrder: "asc" },
          select: {
            id: true,
            title: true,
            isDone: true,
            assigneeId: true,
          },
        },
        attachments: {
          select: { id: true, docStage: true },
        },
        _count: {
          select: { logs: true, outputLetters: true },
        },
      },
    }),
    prisma.task.count({
      where: {
        ...baseYearWhere,
        status: { not: "SELESAI" },
        OR: [
          { assignees: { some: { userId: currentUser.id } } },
          { subTasks: { some: { assigneeId: currentUser.id } } },
        ],
      },
    }),
  ]);

  return NextResponse.json({
    tasks,
    summary: {
      mineCount,
      total: tasks.length,
    },
  });
}

export async function POST(request: Request) {
  const currentUser = await getCurrentUser();
  if (!currentUser) {
    return NextResponse.json({ error: "Tidak terautentikasi" }, { status: 401 });
  }
  if (currentUser.role === "PIMPINAN") {
    return NextResponse.json(
      { error: "Akun Pimpinan bersifat Read-Only." },
      { status: 403 }
    );
  }

  try {
    const body = await request.json();
    const parsed = createTaskSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.errors[0]?.message || "Data disposisi tidak valid." },
        { status: 400 }
      );
    }

    let deadlineDate: Date | null = null;
    if (parsed.data.deadline) {
      const d = new Date(parsed.data.deadline);
      if (Number.isNaN(d.getTime())) {
        return NextResponse.json(
          { error: "Format tanggal deadline tidak valid." },
          { status: 400 }
        );
      }
      deadlineDate = d;
    }

    let year = new Date().getFullYear();
    if (parsed.data.sourceLetterId) {
      const sourceLetter = await prisma.letter.findUnique({
        where: { id: parsed.data.sourceLetterId },
        select: { id: true, year: true },
      });
      if (!sourceLetter) {
        return NextResponse.json(
          { error: "Surat sumber tidak ditemukan." },
          { status: 404 }
        );
      }
      year = sourceLetter.year;
    }

    const uniqueAssigneeIds = Array.from(new Set(parsed.data.assigneeIds));
    const cleanSubTasks = parsed.data.subTasks
      .map((s) => ({
        title: s.title.trim(),
        assigneeId: s.assigneeId || null,
      }))
      .filter((s) => s.title.length > 0);

    const task = await prisma.task.create({
      data: {
        title: parsed.data.title,
        description: parsed.data.description || null,
        sourceType: parsed.data.sourceLetterId
          ? TaskSourceType.SURAT_MASUK
          : parsed.data.sourceType,
        sourceLetterId: parsed.data.sourceLetterId || null,
        categoryId: parsed.data.categoryId || null,
        year,
        priority: parsed.data.priority,
        deadline: deadlineDate,
        createdById: currentUser.id,
        assignees:
          uniqueAssigneeIds.length > 0
            ? {
                create: uniqueAssigneeIds.map((userId) => ({ userId })),
              }
            : undefined,
        subTasks:
          cleanSubTasks.length > 0
            ? {
                create: cleanSubTasks.map((st, idx) => ({
                  title: st.title,
                  assigneeId: st.assigneeId,
                  sortOrder: idx,
                })),
              }
            : undefined,
        logs: {
          create: {
            userId: currentUser.id,
            note: parsed.data.sourceLetterId
              ? `Membuat disposisi dari surat masuk${parsed.data.description ? `: ${parsed.data.description}` : "."}`
              : "Membuat tugas baru.",
            statusSnapshot: "BARU",
          },
        },
      },
      include: {
        category: { select: { id: true, name: true } },
        createdBy: { select: { id: true, fullName: true } },
        sourceLetter: {
          select: {
            id: true,
            letterNumber: true,
            senderOrRecipient: true,
            subject: true,
          },
        },
        assignees: {
          select: { user: { select: { id: true, fullName: true, role: true } } },
        },
        subTasks: {
          orderBy: { sortOrder: "asc" },
          select: { id: true, title: true, isDone: true, assigneeId: true },
        },
        attachments: {
          select: { id: true, docStage: true },
        },
        _count: {
          select: { logs: true, outputLetters: true },
        },
      },
    });

    return NextResponse.json({ task }, { status: 201 });
  } catch (error) {
    console.error("Create task error:", error);
    return NextResponse.json(
      { error: "Gagal membuat disposisi / tugas." },
      { status: 500 }
    );
  }
}
