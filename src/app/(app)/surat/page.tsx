import { Suspense } from "react";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { isGoogleDriveConfigured } from "@/lib/google-drive";
import { SuratClient, type LetterItem } from "@/components/surat/SuratClient";

export default async function SuratPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const currentYear = new Date().getFullYear();
  const PAGE_SIZE = 25;

  const [letters, masukCount, keluarCount, pendingDisposisiCount, categories, teamUsers] =
    await Promise.all([
      prisma.letter.findMany({
        where: { type: "MASUK", year: currentYear },
        orderBy: [{ letterDate: "desc" }, { createdAt: "desc" }],
        take: PAGE_SIZE,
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
      prisma.letter.count({ where: { type: "MASUK", year: currentYear } }),
      prisma.letter.count({ where: { type: "KELUAR", year: currentYear } }),
      prisma.letter.count({
        where: { type: "MASUK", year: currentYear, dispositions: { none: {} } },
      }),
      prisma.category.findMany({
        where: { scope: "SURAT", isActive: true },
        orderBy: { name: "asc" },
        select: { id: true, name: true },
      }),
      prisma.user.findMany({
        where: { isActive: true, role: { in: ["ADMIN", "KATIMJA", "STAF"] } },
        orderBy: { fullName: "asc" },
        select: { id: true, fullName: true, position: true, role: true },
      }),
    ]);

  const serializedLetters: LetterItem[] = letters.map((l) => ({
    ...l,
    letterDate: l.letterDate.toISOString(),
    receivedDate: l.receivedDate ? l.receivedDate.toISOString() : null,
    createdAt: l.createdAt.toISOString(),
    dispositions: l.dispositions.map((d) => ({
      ...d,
      deadline: d.deadline ? d.deadline.toISOString() : null,
    })),
    attachments: l.attachments.map((a) => ({
      ...a,
      createdAt: a.createdAt.toISOString(),
    })),
  }));

  return (
    <Suspense fallback={null}>
      <SuratClient
        currentUser={{
          id: user.id,
          fullName: user.fullName,
          role: user.role,
        }}
        initialLetters={serializedLetters}
        initialPagination={{
          page: 1,
          pageSize: PAGE_SIZE,
          total: masukCount,
          totalPages: Math.max(1, Math.ceil(masukCount / PAGE_SIZE)),
        }}
        initialSummary={{
          masukCount,
          keluarCount,
          pendingDisposisiCount,
        }}
        categories={categories}
        teamUsers={teamUsers}
        googleDriveConfigured={isGoogleDriveConfigured()}
        defaultYear={currentYear}
      />
    </Suspense>
  );
}
