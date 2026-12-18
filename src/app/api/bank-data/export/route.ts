import { NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";

function csvCell(value: string | number | null | undefined): string {
  const str = value == null ? "" : String(value);
  return `"${str.replace(/"/g, '""')}"`;
}

export async function GET(request: Request) {
  const currentUser = await getCurrentUser();
  if (!currentUser) {
    return NextResponse.json({ error: "Tidak terautentikasi" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const yearParam = searchParams.get("year");
  const categoryId = searchParams.get("categoryId") || undefined;
  const search = searchParams.get("search")?.trim() || undefined;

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

  const docs = await prisma.knowledgeDocument.findMany({
    where,
    orderBy: [{ year: "desc" }, { createdAt: "desc" }],
    include: {
      category: { select: { name: true } },
      uploadedBy: { select: { fullName: true } },
    },
  });

  const headers = [
    "No",
    "Tahun",
    "Judul Dokumen",
    "Kategori",
    "Kata Kunci / Tags",
    "Nama File",
    "Tipe Penyimpanan",
    "Diunggah Oleh",
    "Tanggal Unggah",
    "Deskripsi",
  ];

  const rows = docs.map((d, idx) => [
    idx + 1,
    d.year,
    d.title,
    d.category?.name || "-",
    d.tags || "",
    d.fileName,
    d.storageType === "GDRIVE" ? "Google Drive" : "Link Eksternal",
    d.uploadedBy.fullName,
    d.createdAt.toISOString().slice(0, 10),
    d.description || "",
  ]);

  const csvContent =
    "\uFEFF" +
    [headers, ...rows].map((row) => row.map(csvCell).join(",")).join("\r\n");

  const fileName = `SIRENA-bank-data-${validYear || "semua"}.csv`;

  return new NextResponse(csvContent, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${fileName}"`,
    },
  });
}
