import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { trashDriveFile } from "@/lib/google-drive";

const updateDocSchema = z.object({
  title: z.string().trim().min(2).max(250).optional(),
  description: z.string().trim().max(2000).nullable().optional(),
  tags: z.string().trim().max(300).nullable().optional(),
  year: z.number().int().min(2000).max(2100).optional(),
  categoryId: z.string().trim().nullable().optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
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

  const { id } = await context.params;
  const existing = await prisma.knowledgeDocument.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json({ error: "Dokumen tidak ditemukan." }, { status: 404 });
  }

  const canModify =
    currentUser.role === "ADMIN" ||
    currentUser.role === "KATIMJA" ||
    existing.uploadedById === currentUser.id;

  if (!canModify) {
    return NextResponse.json(
      { error: "Anda hanya dapat mengubah dokumen yang Anda unggah sendiri." },
      { status: 403 }
    );
  }

  try {
    const body = await request.json();
    const parsed = updateDocSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.errors[0]?.message || "Input tidak valid." },
        { status: 400 }
      );
    }

    const doc = await prisma.knowledgeDocument.update({
      where: { id },
      data: {
        ...(parsed.data.title !== undefined ? { title: parsed.data.title } : {}),
        ...(parsed.data.description !== undefined
          ? { description: parsed.data.description || null }
          : {}),
        ...(parsed.data.tags !== undefined ? { tags: parsed.data.tags || null } : {}),
        ...(parsed.data.year !== undefined ? { year: parsed.data.year } : {}),
        ...(parsed.data.categoryId !== undefined
          ? { categoryId: parsed.data.categoryId || null }
          : {}),
      },
      include: {
        category: { select: { id: true, name: true } },
        uploadedBy: { select: { id: true, fullName: true } },
      },
    });

    return NextResponse.json({ document: doc });
  } catch (error) {
    console.error("Update bank-data error:", error);
    return NextResponse.json(
      { error: "Gagal memperbarui dokumen Bank Data." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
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

  const { id } = await context.params;
  const doc = await prisma.knowledgeDocument.findUnique({ where: { id } });
  if (!doc) {
    return NextResponse.json({ error: "Dokumen tidak ditemukan." }, { status: 404 });
  }

  const canDelete =
    currentUser.role === "ADMIN" ||
    currentUser.role === "KATIMJA" ||
    doc.uploadedById === currentUser.id;

  if (!canDelete) {
    return NextResponse.json(
      { error: "Anda hanya dapat menghapus dokumen yang Anda unggah sendiri." },
      { status: 403 }
    );
  }

  // Only trash Google Drive file if no other Attachment or KnowledgeDocument shares it
  if (doc.storageType === "GDRIVE" && doc.driveFileId) {
    const [otherAttachments, otherDocs] = await Promise.all([
      prisma.attachment.count({ where: { driveFileId: doc.driveFileId } }),
      prisma.knowledgeDocument.count({
        where: { driveFileId: doc.driveFileId, id: { not: doc.id } },
      }),
    ]);
    if (otherAttachments === 0 && otherDocs === 0) {
      await trashDriveFile(doc.driveFileId);
    }
  }

  await prisma.knowledgeDocument.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
