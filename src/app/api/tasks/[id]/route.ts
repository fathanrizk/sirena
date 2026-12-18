import { NextResponse } from "next/server";
import { z } from "zod";
import {
  DocStage,
  StorageType,
  TaskPriority,
  TaskStatus,
} from "@prisma/client";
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

const updateTaskSchema = z.object({
  title: z.string().trim().min(2).max(250).optional(),
  description: z.string().trim().max(3000).nullable().optional(),
  categoryId: z.string().trim().nullable().optional(),
  priority: z.nativeEnum(TaskPriority).optional(),
  status: z.nativeEnum(TaskStatus).optional(),
  statusNote: z.string().trim().max(1000).optional(),
  deadline: z.string().nullable().optional(),
  assigneeIds: z.array(z.string().trim().min(1)).optional(),
  newAttachments: z.array(attachmentInputSchema).optional().default([]),
});

const STATUS_LABELS: Record<TaskStatus, string> = {
  BARU: "Baru",
  DIKERJAKAN: "Dikerjakan",
  REVISI: "Revisi",
  SELESAI: "Selesai",
};

const TASK_DETAIL_INCLUDE = {
  category: { select: { id: true, name: true } },
  createdBy: { select: { id: true, fullName: true, role: true } },
  sourceLetter: {
    select: {
      id: true,
      letterNumber: true,
      letterDate: true,
      receivedDate: true,
      senderOrRecipient: true,
      subject: true,
      notes: true,
      attachments: {
        orderBy: { createdAt: "asc" as const },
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
  },
  outputLetters: {
    orderBy: { createdAt: "desc" as const },
    select: {
      id: true,
      letterNumber: true,
      letterDate: true,
      senderOrRecipient: true,
      subject: true,
      attachments: {
        orderBy: { createdAt: "asc" as const },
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
  },
  assignees: {
    select: {
      user: { select: { id: true, fullName: true, position: true, role: true } },
    },
  },
  subTasks: {
    orderBy: { sortOrder: "asc" as const },
    include: {
      assignee: { select: { id: true, fullName: true, role: true } },
      attachments: {
        orderBy: { createdAt: "asc" as const },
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
  },
  attachments: {
    where: { subTaskId: null },
    orderBy: { createdAt: "desc" as const },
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
  logs: {
    orderBy: { createdAt: "desc" as const },
    include: {
      user: { select: { id: true, fullName: true, role: true } },
    },
  },
};

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const currentUser = await getCurrentUser();
  if (!currentUser) {
    return NextResponse.json({ error: "Tidak terautentikasi" }, { status: 401 });
  }

  const { id } = await context.params;
  const task = await prisma.task.findUnique({
    where: { id },
    include: TASK_DETAIL_INCLUDE,
  });

  if (!task) {
    return NextResponse.json({ error: "Tugas tidak ditemukan." }, { status: 404 });
  }

  return NextResponse.json({ task });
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
  const existing = await prisma.task.findUnique({
    where: { id },
    include: {
      assignees: { select: { userId: true } },
      subTasks: { select: { assigneeId: true } },
    },
  });
  if (!existing) {
    return NextResponse.json({ error: "Tugas tidak ditemukan." }, { status: 404 });
  }

  const isAssignedPic =
    existing.assignees.some((a) => a.userId === currentUser.id) ||
    existing.subTasks.some((s) => s.assigneeId === currentUser.id);
  const canUpdateTask =
    currentUser.role === "ADMIN" ||
    currentUser.role === "KATIMJA" ||
    isAssignedPic;

  if (!canUpdateTask) {
    return NextResponse.json(
      {
        error:
          "Hanya Admin, Katimja, atau PIC yang ditunjuk yang dapat mengubah status atau progres tugas ini.",
      },
      { status: 403 }
    );
  }

  try {
    const body = await request.json();
    const parsed = updateTaskSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.errors[0]?.message || "Input tidak valid." },
        { status: 400 }
      );
    }

    let nextDeadline: Date | null | undefined;
    if (parsed.data.deadline !== undefined) {
      if (!parsed.data.deadline) {
        nextDeadline = null;
      } else {
        const d = new Date(parsed.data.deadline);
        if (Number.isNaN(d.getTime())) {
          return NextResponse.json(
            { error: "Format tanggal deadline tidak valid." },
            { status: 400 }
          );
        }
        nextDeadline = d;
      }
    }

    const statusChanged =
      parsed.data.status !== undefined && parsed.data.status !== existing.status;
    const nextStatus = parsed.data.status ?? existing.status;

    const completedAtUpdate =
      statusChanged && nextStatus === "SELESAI"
        ? new Date()
        : statusChanged && existing.status === "SELESAI"
          ? null
          : undefined;

    const logsToCreate: Array<{
      userId: string;
      note: string;
      statusSnapshot: TaskStatus;
    }> = [];

    if (statusChanged) {
      const noteText = parsed.data.statusNote?.trim()
        ? `Mengubah status dari ${STATUS_LABELS[existing.status]} ke ${STATUS_LABELS[nextStatus]}: ${parsed.data.statusNote.trim()}`
        : `Mengubah status dari ${STATUS_LABELS[existing.status]} ke ${STATUS_LABELS[nextStatus]}.`;
      logsToCreate.push({
        userId: currentUser.id,
        note: noteText,
        statusSnapshot: nextStatus,
      });
    }

    if (parsed.data.newAttachments.length > 0) {
      const stageNames = parsed.data.newAttachments
        .map((a) => `${a.fileName} (${a.docStage})`)
        .join(", ");
      logsToCreate.push({
        userId: currentUser.id,
        note: `Mengunggah dokumen: ${stageNames}.`,
        statusSnapshot: nextStatus,
      });
    }

    const uniqueAssignees =
      parsed.data.assigneeIds !== undefined
        ? Array.from(new Set(parsed.data.assigneeIds))
        : undefined;

    const task = await prisma.task.update({
      where: { id },
      data: {
        ...(parsed.data.title !== undefined ? { title: parsed.data.title } : {}),
        ...(parsed.data.description !== undefined
          ? { description: parsed.data.description || null }
          : {}),
        ...(parsed.data.categoryId !== undefined
          ? { categoryId: parsed.data.categoryId || null }
          : {}),
        ...(parsed.data.priority !== undefined
          ? { priority: parsed.data.priority }
          : {}),
        ...(parsed.data.status !== undefined ? { status: parsed.data.status } : {}),
        ...(completedAtUpdate !== undefined ? { completedAt: completedAtUpdate } : {}),
        ...(nextDeadline !== undefined ? { deadline: nextDeadline } : {}),
        ...(uniqueAssignees !== undefined
          ? {
              assignees: {
                deleteMany: {},
                create: uniqueAssignees.map((userId) => ({ userId })),
              },
            }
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
        ...(logsToCreate.length > 0
          ? {
              logs: {
                create: logsToCreate,
              },
            }
          : {}),
      },
      include: TASK_DETAIL_INCLUDE,
    });

    return NextResponse.json({ task });
  } catch (error) {
    console.error("Update task error:", error);
    return NextResponse.json(
      { error: "Gagal memperbarui tugas." },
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

  const { id } = await context.params;
  const task = await prisma.task.findUnique({
    where: { id },
    include: {
      attachments: true,
      subTasks: { include: { attachments: true } },
    },
  });

  if (!task) {
    return NextResponse.json({ error: "Tugas tidak ditemukan." }, { status: 404 });
  }

  const canDelete =
    currentUser.role === "ADMIN" ||
    currentUser.role === "KATIMJA" ||
    (task.sourceType === "NON_SURAT" && task.createdById === currentUser.id);

  if (!canDelete) {
    return NextResponse.json(
      { error: "Hanya Admin atau Katimja yang dapat menghapus disposisi/tugas ini." },
      { status: 403 }
    );
  }

  // Move all attached Drive files (task & sub-tasks) to Trash
  const allAttachments = [
    ...task.attachments,
    ...task.subTasks.flatMap((s) => s.attachments),
  ];
  for (const att of allAttachments) {
    if (att.storageType === "GDRIVE" && att.driveFileId) {
      await trashDriveFile(att.driveFileId);
    }
  }

  await prisma.task.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
