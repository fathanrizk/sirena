import { NextResponse } from "next/server";
import { z } from "zod";
import { DocStage, StorageType } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { trashDriveFile } from "@/lib/google-drive";

const attachmentInputSchema = z.object({
  fileName: z.string().trim().min(1).max(255),
  mimeType: z.string().trim().max(150).nullable().optional(),
  fileSize: z.number().int().nonnegative().nullable().optional(),
  storageType: z.nativeEnum(StorageType).default(StorageType.GDRIVE),
  driveFileId: z.string().trim().nullable().optional(),
  fileUrl: z.string().trim().url("URL file tidak valid"),
  docStage: z.nativeEnum(DocStage).default(DocStage.LAMPIRAN),
});

const updateLetterSchema = z.object({
  letterNumber: z.string().trim().min(1).max(120).optional(),
  letterDate: z.string().optional(),
  receivedDate: z.string().nullable().optional(),
  senderOrRecipient: z.string().trim().min(1).max(200).optional(),
  subject: z.string().trim().min(2).max(400).optional(),
  notes: z.string().trim().max(2000).nullable().optional(),
  categoryId: z.string().trim().nullable().optional(),
  sourceTaskId: z.string().trim().nullable().optional(),
  newAttachments: z.array(attachmentInputSchema).optional().default([]),
});

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const currentUser = await getCurrentUser();
  if (!currentUser) {
    return NextResponse.json({ error: "Tidak terautentikasi" }, { status: 401 });
  }

  const { id } = await context.params;
  const letter = await prisma.letter.findUnique({
    where: { id },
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
      },
    },
  });

  if (!letter) {
    return NextResponse.json({ error: "Surat tidak ditemukan." }, { status: 404 });
  }

  return NextResponse.json({ letter });
}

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
  const existing = await prisma.letter.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json({ error: "Surat tidak ditemukan." }, { status: 404 });
  }

  const canEdit =
    currentUser.role === "ADMIN" ||
    currentUser.role === "KATIMJA" ||
    existing.createdById === currentUser.id;

  if (!canEdit) {
    return NextResponse.json(
      { error: "Anda hanya dapat mengubah surat yang Anda catat sendiri." },
      { status: 403 }
    );
  }

  try {
    const body = await request.json();
    const parsed = updateLetterSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.errors[0]?.message || "Data tidak valid." },
        { status: 400 }
      );
    }

    let nextLetterDate: Date | undefined;
    let nextYear: number | undefined;
    if (parsed.data.letterDate) {
      const d = new Date(parsed.data.letterDate);
      if (Number.isNaN(d.getTime())) {
        return NextResponse.json(
          { error: "Format tanggal surat tidak valid." },
          { status: 400 }
        );
      }
      nextLetterDate = d;
      nextYear = d.getFullYear();
    }

    let nextReceivedDate: Date | null | undefined;
    if (parsed.data.receivedDate !== undefined) {
      if (parsed.data.receivedDate === null || parsed.data.receivedDate === "") {
        nextReceivedDate = null;
      } else {
        const d = new Date(parsed.data.receivedDate);
        if (!Number.isNaN(d.getTime())) nextReceivedDate = d;
      }
    }

    const letter = await prisma.letter.update({
      where: { id },
      data: {
        ...(parsed.data.letterNumber !== undefined
          ? { letterNumber: parsed.data.letterNumber }
          : {}),
        ...(nextLetterDate ? { letterDate: nextLetterDate, year: nextYear } : {}),
        ...(nextReceivedDate !== undefined ? { receivedDate: nextReceivedDate } : {}),
        ...(parsed.data.senderOrRecipient !== undefined
          ? { senderOrRecipient: parsed.data.senderOrRecipient }
          : {}),
        ...(parsed.data.subject !== undefined ? { subject: parsed.data.subject } : {}),
        ...(parsed.data.notes !== undefined ? { notes: parsed.data.notes || null } : {}),
        ...(parsed.data.categoryId !== undefined
          ? { categoryId: parsed.data.categoryId || null }
          : {}),
        ...(parsed.data.sourceTaskId !== undefined
          ? { sourceTaskId: parsed.data.sourceTaskId || null }
          : {}),
        ...(parsed.data.newAttachments.length > 0
          ? {
              attachments: {
                create: parsed.data.newAttachments.map((att) => ({
                  fileName: att.fileName,
                  mimeType: att.mimeType ?? null,
                  fileSize: att.fileSize ?? null,
                  storageType: att.storageType,
                  driveFileId: att.driveFileId ?? null,
                  fileUrl: att.fileUrl,
                  docStage: att.docStage,
                  uploadedById: currentUser.id,
                })),
              },
            }
          : {}),
      },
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
    });

    return NextResponse.json({ letter });
  } catch (error) {
    console.error("Update letter error:", error);
    return NextResponse.json(
      { error: "Gagal memperbarui data surat." },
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
  if (currentUser.role !== "ADMIN" && currentUser.role !== "KATIMJA") {
    return NextResponse.json(
      { error: "Hanya Admin atau Katimja yang dapat menghapus arsip surat." },
      { status: 403 }
    );
  }

  const { id } = await context.params;
  const letter = await prisma.letter.findUnique({
    where: { id },
    include: { attachments: true },
  });

  if (!letter) {
    return NextResponse.json({ error: "Surat tidak ditemukan." }, { status: 404 });
  }

  // Move all attached Google Drive files to Trash (recoverable for 30 days)
  for (const att of letter.attachments) {
    if (att.storageType === "GDRIVE" && att.driveFileId) {
      await trashDriveFile(att.driveFileId);
    }
  }

  await prisma.letter.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
