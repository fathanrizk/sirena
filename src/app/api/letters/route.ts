import { NextResponse } from "next/server";
import { z } from "zod";
import { DocStage, LetterType, StorageType, type Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";

const attachmentInputSchema = z.object({
  fileName: z.string().trim().min(1).max(255),
  mimeType: z.string().trim().max(150).nullable().optional(),
  fileSize: z.number().int().nonnegative().nullable().optional(),
  storageType: z.nativeEnum(StorageType).default(StorageType.GDRIVE),
  driveFileId: z.string().trim().nullable().optional(),
  fileUrl: z.string().trim().url("URL file tidak valid"),
  docStage: z.nativeEnum(DocStage).default(DocStage.LAMPIRAN),
});

const createLetterSchema = z.object({
  type: z.nativeEnum(LetterType),
  letterNumber: z.string().trim().min(1, "Nomor surat wajib diisi").max(120),
  letterDate: z.string().min(1, "Tanggal surat wajib diisi"),
  receivedDate: z.string().nullable().optional(),
  senderOrRecipient: z
    .string()
    .trim()
    .min(1, "Pengirim / tujuan wajib diisi")
    .max(200),
  subject: z.string().trim().min(2, "Perihal surat wajib diisi").max(400),
  notes: z.string().trim().max(2000).nullable().optional(),
  categoryId: z.string().trim().nullable().optional(),
  sourceTaskId: z.string().trim().nullable().optional(),
  attachments: z.array(attachmentInputSchema).optional().default([]),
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
  const typeParam = searchParams.get("type") as LetterType | null;
  const yearParam = searchParams.get("year");
  const categoryId = searchParams.get("categoryId") || undefined;
  const search = searchParams.get("search")?.trim() || undefined;
  const dispositionStatus = searchParams.get("dispositionStatus") || "all";
  const dateFromParam = searchParams.get("dateFrom");
  const dateToParam = searchParams.get("dateTo");
  const pageRaw = Number(searchParams.get("page") || "1");
  const pageSizeRaw = Number(searchParams.get("pageSize") || "25");

  const page = Number.isInteger(pageRaw) && pageRaw > 0 ? pageRaw : 1;
  const pageSize =
    Number.isInteger(pageSizeRaw) && pageSizeRaw > 0 && pageSizeRaw <= 100
      ? pageSizeRaw
      : 25;

  const year = yearParam && yearParam !== "all" ? Number(yearParam) : undefined;
  const validYear = year && Number.isInteger(year) ? year : undefined;

  const dateFrom = parseDateInput(dateFromParam);
  const dateTo = parseDateInput(dateToParam);
  if (dateTo) {
    dateTo.setHours(23, 59, 59, 999);
  }

  const where: Prisma.LetterWhereInput = {
    ...(typeParam && Object.values(LetterType).includes(typeParam)
      ? { type: typeParam }
      : {}),
    ...(validYear ? { year: validYear } : {}),
    ...(categoryId ? { categoryId } : {}),
    ...(dateFrom || dateTo
      ? {
          letterDate: {
            ...(dateFrom ? { gte: dateFrom } : {}),
            ...(dateTo ? { lte: dateTo } : {}),
          },
        }
      : {}),
    ...(search
      ? {
          OR: [
            { letterNumber: { contains: search, mode: "insensitive" } },
            { subject: { contains: search, mode: "insensitive" } },
            { senderOrRecipient: { contains: search, mode: "insensitive" } },
            { notes: { contains: search, mode: "insensitive" } },
          ],
        }
      : {}),
    ...(typeParam === "MASUK" && dispositionStatus === "pending"
      ? { dispositions: { none: {} } }
      : {}),
    ...(typeParam === "MASUK" && dispositionStatus === "in_progress"
      ? { dispositions: { some: { status: { not: "SELESAI" } } } }
      : {}),
    ...(typeParam === "MASUK" && dispositionStatus === "done"
      ? {
          dispositions: { some: {} },
          NOT: { dispositions: { some: { status: { not: "SELESAI" } } } },
        }
      : {}),
    ...(typeParam === "MASUK" && dispositionStatus === "disposed"
      ? { dispositions: { some: {} } }
      : {}),
  };

  const countBaseWhere: Prisma.LetterWhereInput = validYear ? { year: validYear } : {};

  const [letters, totalFiltered, masukCount, keluarCount, pendingDisposisiCount] =
    await Promise.all([
      prisma.letter.findMany({
        where,
        orderBy: [{ letterDate: "desc" }, { createdAt: "desc" }],
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: {
          category: { select: { id: true, name: true } },
          createdBy: { select: { id: true, fullName: true } },
          sourceTask: { select: { id: true, title: true } },
          dispositions: {
            orderBy: { createdAt: "desc" },
            select: {
              id: true,
              title: true,
              status: true,
              priority: true,
              deadline: true,
              assignees: {
                select: { user: { select: { id: true, fullName: true } } },
              },
            },
          },
          attachments: {
            orderBy: { createdAt: "asc" },
            select: {
              id: true,
              fileName: true,
              mimeType: true,
              fileSize: true,
              storageType: true,
              driveFileId: true,
              fileUrl: true,
              docStage: true,
              createdAt: true,
            },
          },
        },
      }),
      prisma.letter.count({ where }),
      prisma.letter.count({ where: { ...countBaseWhere, type: "MASUK" } }),
      prisma.letter.count({ where: { ...countBaseWhere, type: "KELUAR" } }),
      prisma.letter.count({
        where: { ...countBaseWhere, type: "MASUK", dispositions: { none: {} } },
      }),
    ]);

  return NextResponse.json({
    letters,
    pagination: {
      page,
      pageSize,
      total: totalFiltered,
      totalPages: Math.max(1, Math.ceil(totalFiltered / pageSize)),
    },
    summary: {
      masukCount,
      keluarCount,
      pendingDisposisiCount,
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
      { error: "Akun Pimpinan bersifat Read-Only dan tidak dapat mencatat surat." },
      { status: 403 }
    );
  }

  try {
    const body = await request.json();
    const parsed = createLetterSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.errors[0]?.message || "Data surat tidak valid." },
        { status: 400 }
      );
    }

    const letterDate = parseDateInput(parsed.data.letterDate);
    if (!letterDate) {
      return NextResponse.json(
        { error: "Format tanggal surat tidak valid." },
        { status: 400 }
      );
    }

    const receivedDate =
      parsed.data.type === "MASUK"
        ? parseDateInput(parsed.data.receivedDate) ?? new Date()
        : null;

    const year = letterDate.getFullYear();

    const letter = await prisma.letter.create({
      data: {
        type: parsed.data.type,
        letterNumber: parsed.data.letterNumber,
        letterDate,
        receivedDate,
        senderOrRecipient: parsed.data.senderOrRecipient,
        subject: parsed.data.subject,
        notes: parsed.data.notes || null,
        year,
        categoryId: parsed.data.categoryId || null,
        sourceTaskId: parsed.data.sourceTaskId || null,
        createdById: currentUser.id,
        attachments:
          parsed.data.attachments.length > 0
            ? {
                create: parsed.data.attachments.map((att) => ({
                  fileName: att.fileName,
                  mimeType: att.mimeType ?? null,
                  fileSize: att.fileSize ?? null,
                  storageType: att.storageType,
                  driveFileId: att.driveFileId ?? null,
                  fileUrl: att.fileUrl,
                  docStage: att.docStage,
                  uploadedById: currentUser.id,
                })),
              }
            : undefined,
      },
      include: {
        category: { select: { id: true, name: true } },
        createdBy: { select: { id: true, fullName: true } },
        sourceTask: { select: { id: true, title: true } },
        dispositions: {
          select: {
            id: true,
            title: true,
            status: true,
            priority: true,
            deadline: true,
            assignees: {
              select: { user: { select: { id: true, fullName: true } } },
            },
          },
        },
        attachments: {
          orderBy: { createdAt: "asc" },
          select: {
            id: true,
            fileName: true,
            mimeType: true,
            fileSize: true,
            storageType: true,
            driveFileId: true,
            fileUrl: true,
            docStage: true,
            createdAt: true,
          },
        },
      },
    });

    return NextResponse.json({ letter }, { status: 201 });
  } catch (error) {
    console.error("Create letter error:", error);
    return NextResponse.json(
      { error: "Gagal menyimpan arsip surat." },
      { status: 500 }
    );
  }
}
