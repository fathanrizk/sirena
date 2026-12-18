import { Suspense } from "react";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { isGoogleDriveConfigured } from "@/lib/google-drive";
import {
  BankDataClient,
  type BankDataItem,
} from "@/components/bank-data/BankDataClient";

const PAGE_SIZE = 24;

export default async function BankDataPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const currentYear = new Date().getFullYear();

  const [documents, total, categories] = await Promise.all([
    prisma.knowledgeDocument.findMany({
      orderBy: [{ year: "desc" }, { createdAt: "desc" }],
      take: PAGE_SIZE,
      include: {
        category: { select: { id: true, name: true } },
        uploadedBy: { select: { id: true, fullName: true } },
      },
    }),
    prisma.knowledgeDocument.count(),
    prisma.category.findMany({
      where: { scope: "BANK_DATA", isActive: true },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
  ]);

  const serialized: BankDataItem[] = documents.map((d) => ({
    ...d,
    createdAt: d.createdAt.toISOString(),
  }));

  return (
    <Suspense fallback={null}>
      <BankDataClient
        currentUser={{
          id: user.id,
          fullName: user.fullName,
          role: user.role,
        }}
        initialDocuments={serialized}
        initialPagination={{
          page: 1,
          pageSize: PAGE_SIZE,
          total,
          totalPages: Math.max(1, Math.ceil(total / PAGE_SIZE)),
        }}
        categories={categories}
        googleDriveConfigured={isGoogleDriveConfigured()}
        defaultYear={currentYear}
      />
    </Suspense>
  );
}
