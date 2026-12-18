import { NextResponse } from "next/server";
import { z } from "zod";
import { StorageType, type Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";

const createDocSchema = z.object({
  title: z.string().trim().min(2, "Judul dokumen minimal 2 karakter").max(250),
  description: z.string().trim().max(2000).nullable().optional(),
  tags: z.string().trim().max(300).nullable().optional(),
  year: z.number().int().min(2000).max(2100).optional(),
  categoryId: z.string().trim().nullable().optional(),
  storageType: z.nativeEnum(StorageType).default(StorageType.GDRIVE),
  driveFileId: z.string().trim().nullable().optional(),
  fileUrl: z.string().trim().url("URL file tidak valid"),
  fileName: z.string().trim().min(1, "Nama file wajib diisi").max(255),
  mimeType: z.string().trim().max(150).nullable().optional(),
  fileSize: z.number().int().nonnegative().nullable().optional(),
});

export async function GET(request: Request) {
  const currentUser = await getCurrentUser();
  if (!currentUser) {
    return NextResponse.json({ error: "Tidak terautentikasi" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const yearParam = searchParams.get("year");
  const categoryId = searchParams.get("categoryId") || undefined;
  const search = searchParams.get("search")?.trim() || undefined;
  const pageRaw = Number(searchParams.get("page") || "1");
  const pageSizeRaw = Number(searchParams.get("pageSize") || "24");

  const page = Number.isInteger(pageRaw) && pageRaw > 0 ? pageRaw : 1;
  const pageSize =
    Number.isInteger(pageSizeRaw) && pageSizeRaw > 0 && pageSizeRaw <= 100
      ? pageSizeRaw
      : 24;

  const year = yearParam && yearParam !== "all" ? Number(yearParam) : undefined;
  const validYear = year && Number.isInteger(year) ? year : undefined;

  const where: Prisma.KnowledgeDocumentWhereInput = {
    ...(validYear ? { year: validYear } : {}),
    ...(categoryId ? { categoryId } : {}),
    ...(search
      ? {
          OR: [
            { title: { contains: search, mode: "insensitive" } },
            { description: { contains: search, mode: "insensitive" } },
            { tags: { contains: search, mode: "insensitive" } },
            { fileName: { contains: search, mode: "insensitive" } },
          ],
        }
      : {}),
  };

  const [documents, total] = await Promise.all([
    prisma.knowledgeDocument.findMany({
      where,
      orderBy: [{ year: "desc" }, { createdAt: "desc" }],
      skip: (page - 1) * pageSize,
      take: pageSize,
      include: {
        category: { select: { id: true, name: true } },
        uploadedBy: { select: { id: true, fullName: true } },
      },
    }),
    prisma.knowledgeDocument.count({ where }),
  ]);

  return NextResponse.json({
    documents,
    pagination: {
      page,
      pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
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
      { error: "Akun Pimpinan bersifat Read-Only dan tidak dapat mengunggah Bank Data." },
      { status: 403 }
    );
  }

  try {
    const body = await request.json();
    const parsed = createDocSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.errors[0]?.message || "Data dokumen tidak valid." },
        { status: 400 }
      );
    }

    const doc = await prisma.knowledgeDocument.create({
      data: {
        title: parsed.data.title,
        description: parsed.data.description || null,
        tags: parsed.data.tags || null,
        year: parsed.data.year ?? new Date().getFullYear(),
        categoryId: parsed.data.categoryId || null,
        storageType: parsed.data.storageType,
        driveFileId: parsed.data.driveFileId || null,
        fileUrl: parsed.data.fileUrl,
        fileName: parsed.data.fileName,
        mimeType: parsed.data.mimeType || null,
        fileSize: parsed.data.fileSize ?? null,
        uploadedById: currentUser.id,
      },
      include: {
        category: { select: { id: true, name: true } },
        uploadedBy: { select: { id: true, fullName: true } },
      },
    });

    return NextResponse.json({ document: doc }, { status: 201 });
  } catch (error) {
    console.error("Create bank-data error:", error);
    return NextResponse.json(
      { error: "Gagal menyimpan dokumen ke Bank Data." },
      { status: 500 }
    );
  }
}
