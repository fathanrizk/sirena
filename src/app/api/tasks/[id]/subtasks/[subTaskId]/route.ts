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
  docStage: z.nativeEnum(DocStage).default(DocStage.DRAF),
});

const updateSubTaskSchema = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  assigneeId: z.string().trim().nullable().optional(),
  isDone: z.boolean().optional(),
  newAttachments: z.array(attachmentInputSchema).optional().default([]),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string; subTaskId: string }> }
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

  const { id: taskId, subTaskId } = await context.params;
  const existing = await prisma.subTask.findFirst({
    where: { id: subTaskId, taskId },
    include: { task: { select: { status: true } } },
  });
  if (!existing) {
    return NextResponse.json({ error: "Sub-tugas tidak ditemukan." }, { status: 404 });
  }

  try {
    const body = await request.json();
    const parsed = updateSubTaskSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.errors[0]?.message || "Input tidak valid." },
        { status: 400 }
      );
    }

    const subTask = await prisma.subTask.update({
      where: { id: subTaskId },
      data: {
        ...(parsed.data.title !== undefined ? { title: parsed.data.title } : {}),
        ...(parsed.data.assigneeId !== undefined
          ? { assigneeId: parsed.data.assigneeId || null }
          : {}),
        ...(parsed.data.isDone !== undefined ? { isDone: parsed.data.isDone } : {}),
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
                  taskId,
                  uploadedById: currentUser.id,
                })),
              },
            }
          : {}),
      },
      include: {
        assignee: { select: { id: true, fullName: true, role: true } },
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
            uploadedBy: { select: { id: true, fullName: true } },
          },
        },
      },
    });

    if (
      parsed.data.isDone !== undefined &&
      parsed.data.isDone !== existing.isDone
    ) {
      await prisma.taskLog.create({
        data: {
          taskId,
          userId: currentUser.id,
          note: parsed.data.isDone
            ? `Menandai sub-tugas "${subTask.title}" selesai.`
            : `Membuka kembali sub-tugas "${subTask.title}".`,
          statusSnapshot: existing.task.status,
        },
      });
    } else if (parsed.data.newAttachments.length > 0) {
      await prisma.taskLog.create({
        data: {
          taskId,
          userId: currentUser.id,
          note: `Mengunggah file pada sub-tugas "${subTask.title}": ${parsed.data.newAttachments
            .map((a) => a.fileName)
            .join(", ")}.`,
          statusSnapshot: existing.task.status,
        },
      });
    }

    return NextResponse.json({ subTask });
  } catch (error) {
    console.error("Update subtask error:", error);
    return NextResponse.json(
      { error: "Gagal memperbarui sub-tugas." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string; subTaskId: string }> }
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

  const { id: taskId, subTaskId } = await context.params;
  const subTask = await prisma.subTask.findFirst({
    where: { id: subTaskId, taskId },
    include: { attachments: true },
  });
  if (!subTask) {
    return NextResponse.json({ error: "Sub-tugas tidak ditemukan." }, { status: 404 });
  }

  for (const att of subTask.attachments) {
    if (att.storageType === "GDRIVE" && att.driveFileId) {
      await trashDriveFile(att.driveFileId);
    }
  }

  await prisma.subTask.delete({ where: { id: subTaskId } });
  return NextResponse.json({ ok: true });
}
