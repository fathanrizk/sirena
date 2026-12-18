import { NextResponse } from "next/server";
import { LetterType, type Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";

function csvCell(value: string | number | null | undefined): string {
  const str = value == null ? "" : String(value);
  const escaped = str.replace(/"/g, '""');
  return `"${escaped}"`;
}

function fmtDate(d: Date | null | undefined): string {
  if (!d) return "";
  return d.toISOString().slice(0, 10);
}

export async function GET(request: Request) {
  const currentUser = await getCurrentUser();
  if (!currentUser) {
    return NextResponse.json({ error: "Tidak terautentikasi" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const typeParam = searchParams.get("type") as LetterType | null;
  const yearParam = searchParams.get("year");
  const categoryId = searchParams.get("categoryId") || undefined;
  const search = searchParams.get("search")?.trim() || undefined;
  const dispositionStatus = searchParams.get("dispositionStatus") || "all";
  const dateFromParam = searchParams.get("dateFrom");
  const dateToParam = searchParams.get("dateTo");

  const year = yearParam && yearParam !== "all" ? Number(yearParam) : undefined;
  const validYear = year && Number.isInteger(year) ? year : undefined;

  const dateFrom = dateFromParam ? new Date(dateFromParam) : null;
  const validDateFrom =
    dateFrom && !Number.isNaN(dateFrom.getTime()) ? dateFrom : null;
  const dateTo = dateToParam ? new Date(dateToParam) : null;
  const validDateTo =
    dateTo && !Number.isNaN(dateTo.getTime()) ? dateTo : null;
  if (validDateTo) {
    validDateTo.setHours(23, 59, 59, 999);
  }

  const where: Prisma.LetterWhereInput = {
    ...(typeParam && Object.values(LetterType).includes(typeParam)
      ? { type: typeParam }
      : {}),
    ...(validYear ? { year: validYear } : {}),
    ...(categoryId ? { categoryId } : {}),
    ...(validDateFrom || validDateTo
      ? {
          letterDate: {
            ...(validDateFrom ? { gte: validDateFrom } : {}),
            ...(validDateTo ? { lte: validDateTo } : {}),
          },
        }
      : {}),
    ...(typeParam === "MASUK" && dispositionStatus === "pending"
      ? { dispositions: { none: {} } }
      : {}),
    ...(typeParam === "MASUK" && dispositionStatus === "in_progress"
      ? { dispositions: { some: { status: { not: "SELESAI" } } } }
      : {}),
    ...(typeParam === "MASUK" && dispositionStatus === "done"
      ? {
          dispositions: { some: {} },
          NOT: { dispositions: { some: { status: { not: "SELESAI" } } } },
        }
      : {}),
    ...(typeParam === "MASUK" && dispositionStatus === "disposed"
      ? { dispositions: { some: {} } }
      : {}),
    ...(search
      ? {
          OR: [
            { letterNumber: { contains: search, mode: "insensitive" } },
            { subject: { contains: search, mode: "insensitive" } },
            { senderOrRecipient: { contains: search, mode: "insensitive" } },
            { notes: { contains: search, mode: "insensitive" } },
          ],
        }
      : {}),
  };

  const letters = await prisma.letter.findMany({
    where,
    orderBy: [{ letterDate: "desc" }, { createdAt: "desc" }],
    include: {
      category: { select: { name: true } },
      createdBy: { select: { fullName: true } },
      dispositions: { select: { id: true, status: true } },
      attachments: { select: { id: true, fileName: true } },
    },
  });

  const headers = [
    "No",
    "Jenis",
    "Nomor Surat",
    "Tanggal Surat",
    "Tanggal Diterima",
    typeParam === "KELUAR" ? "Tujuan" : "Pengirim / Tujuan",
    "Perihal",
    "Kategori",
    "Status Disposisi",
    "Jumlah Lampiran",
    "Dicatat Oleh",
    "Catatan",
  ];

  const rows = letters.map((l, idx) => [
    idx + 1,
    l.type === "MASUK" ? "Surat Masuk" : "Surat Keluar",
    l.letterNumber,
    fmtDate(l.letterDate),
    fmtDate(l.receivedDate),
    l.senderOrRecipient,
    l.subject,
    l.category?.name || "-",
    l.type === "MASUK"
      ? l.dispositions.length === 0
        ? "Menunggu Disposisi"
        : l.dispositions.every((d) => d.status === "SELESAI")
          ? `Selesai Ditindaklanjuti (${l.dispositions.length})`
          : `Sedang Ditindaklanjuti (${l.dispositions.length})`
      : "-",
    l.attachments.length,
    l.createdBy.fullName,
    l.notes || "",
  ]);

  const csvContent =
    "\uFEFF" +
    [headers, ...rows].map((row) => row.map(csvCell).join(",")).join("\r\n");

  const label =
    typeParam === "MASUK"
      ? "surat-masuk"
      : typeParam === "KELUAR"
        ? "surat-keluar"
        : "arsip-surat";
  const fileName = `SIRENA-${label}-${validYear || "semua"}.csv`;

  return new NextResponse(csvContent, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${fileName}"`,
    },
  });
}
