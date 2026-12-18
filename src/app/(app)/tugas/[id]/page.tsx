import { notFound, redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { isGoogleDriveConfigured } from "@/lib/google-drive";
import {
  TaskDetailClient,
  type DetailTask,
} from "@/components/tugas/TaskDetailClient";

export default async function TaskDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const { id } = await params;

  const [task, taskCategories, letterCategories, bankDataCategories, teamUsers] =
    await Promise.all([
    prisma.task.findUnique({
      where: { id },
      include: {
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
        },
        outputLetters: {
          orderBy: { createdAt: "desc" },
          select: {
            id: true,
            letterNumber: true,
            letterDate: true,
            senderOrRecipient: true,
            subject: true,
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
        },
        assignees: {
          select: {
            user: { select: { id: true, fullName: true, position: true, role: true } },
          },
        },
        subTasks: {
          orderBy: { sortOrder: "asc" },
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
        },
        attachments: {
          where: { subTaskId: null },
          orderBy: { createdAt: "desc" },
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
          orderBy: { createdAt: "desc" },
          include: {
            user: { select: { id: true, fullName: true, role: true } },
          },
        },
      },
    }),
    prisma.category.findMany({
      where: { scope: "TUGAS", isActive: true },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
    prisma.category.findMany({
      where: { scope: "SURAT", isActive: true },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
    prisma.category.findMany({
      where: { scope: "BANK_DATA", isActive: true },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
    prisma.user.findMany({
      where: { isActive: true, role: { in: ["ADMIN", "KATIMJA", "STAF"] } },
      orderBy: { fullName: "asc" },
      select: { id: true, fullName: true, position: true, role: true },
    }),
  ]);

  if (!task) notFound();

  const serializedTask: DetailTask = {
    ...task,
    deadline: task.deadline ? task.deadline.toISOString() : null,
    completedAt: task.completedAt ? task.completedAt.toISOString() : null,
    createdAt: task.createdAt.toISOString(),
    sourceLetter: task.sourceLetter
      ? {
          ...task.sourceLetter,
          letterDate: task.sourceLetter.letterDate.toISOString(),
          receivedDate: task.sourceLetter.receivedDate
            ? task.sourceLetter.receivedDate.toISOString()
            : null,
          attachments: task.sourceLetter.attachments.map((a) => ({
            ...a,
            createdAt: a.createdAt.toISOString(),
          })),
        }
      : null,
    outputLetters: task.outputLetters.map((ol) => ({
      ...ol,
      letterDate: ol.letterDate.toISOString(),
      attachments: ol.attachments.map((a) => ({
        ...a,
        createdAt: a.createdAt.toISOString(),
      })),
    })),
    subTasks: task.subTasks.map((st) => ({
      id: st.id,
      title: st.title,
      assigneeId: st.assigneeId,
      isDone: st.isDone,
      sortOrder: st.sortOrder,
      assignee: st.assignee,
      attachments: st.attachments.map((a) => ({
        ...a,
        createdAt: a.createdAt.toISOString(),
      })),
    })),
    attachments: task.attachments.map((a) => ({
      ...a,
      createdAt: a.createdAt.toISOString(),
    })),
    logs: task.logs.map((l) => ({
      id: l.id,
      note: l.note,
      statusSnapshot: l.statusSnapshot,
      createdAt: l.createdAt.toISOString(),
      user: l.user,
    })),
  };

  return (
    <TaskDetailClient
      currentUser={{
        id: user.id,
        fullName: user.fullName,
        role: user.role,
      }}
      initialTask={serializedTask}
      taskCategories={taskCategories}
      letterCategories={letterCategories}
      bankDataCategories={bankDataCategories}
      teamUsers={teamUsers}
      googleDriveConfigured={isGoogleDriveConfigured()}
    />
  );
}
