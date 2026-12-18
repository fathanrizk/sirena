import { Suspense } from "react";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { TugasClient, type TaskListItem } from "@/components/tugas/TugasClient";

export default async function TugasPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const currentYear = new Date().getFullYear();

  const [tasks, mineCount, categories, teamUsers, incomingLetters] =
    await Promise.all([
      prisma.task.findMany({
        where: { year: currentYear },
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
          year: currentYear,
          status: { not: "SELESAI" },
          OR: [
            { assignees: { some: { userId: user.id } } },
            { subTasks: { some: { assigneeId: user.id } } },
          ],
        },
      }),
      prisma.category.findMany({
        where: { scope: "TUGAS", isActive: true },
        orderBy: { name: "asc" },
        select: { id: true, name: true },
      }),
      prisma.user.findMany({
        where: { isActive: true, role: { in: ["ADMIN", "KATIMJA", "STAF"] } },
        orderBy: { fullName: "asc" },
        select: { id: true, fullName: true, position: true, role: true },
      }),
      prisma.letter.findMany({
        where: { type: "MASUK", year: currentYear },
        orderBy: { letterDate: "desc" },
        take: 50,
        select: {
          id: true,
          letterNumber: true,
          subject: true,
          senderOrRecipient: true,
        },
      }),
    ]);

  const serializedTasks: TaskListItem[] = tasks.map((t) => ({
    ...t,
    deadline: t.deadline ? t.deadline.toISOString() : null,
    completedAt: t.completedAt ? t.completedAt.toISOString() : null,
    createdAt: t.createdAt.toISOString(),
  }));

  return (
    <Suspense fallback={null}>
      <TugasClient
        currentUser={{
          id: user.id,
          fullName: user.fullName,
          role: user.role,
        }}
        initialTasks={serializedTasks}
        initialMineCount={mineCount}
        categories={categories}
        teamUsers={teamUsers}
        incomingLetters={incomingLetters}
        defaultYear={currentYear}
      />
    </Suspense>
  );
}
