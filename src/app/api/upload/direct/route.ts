import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import {
  isGoogleDriveConfigured,
  uploadBufferToDrive,
  type DriveModuleFolder,
} from "@/lib/google-drive";

const ALLOWED_FOLDERS = new Set<DriveModuleFolder>([
  "Surat-Masuk",
  "Surat-Keluar",
  "Hasil-Tugas",
  "Bank-Data",
]);

const MAX_DIRECT_BYTES = 4 * 1024 * 1024; // 4 MB (Vercel safe limit)

export async function POST(request: Request) {
  const currentUser = await getCurrentUser();
  if (!currentUser) {
    return NextResponse.json({ error: "Tidak terautentikasi" }, { status: 401 });
  }
  if (currentUser.role === "PIMPINAN") {
    return NextResponse.json(
      { error: "Akun Pimpinan bersifat Read-Only dan tidak dapat mengunggah file." },
      { status: 403 }
    );
  }
  if (!isGoogleDriveConfigured()) {
    return NextResponse.json(
      { error: "Integrasi Google Drive belum dikonfigurasi." },
      { status: 503 }
    );
  }

  try {
    const formData = await request.formData();
    const file = formData.get("file");
    const yearRaw = formData.get("year");
    const folderRaw = String(formData.get("moduleFolder") || "Surat-Masuk");

    if (!(file instanceof File)) {
      return NextResponse.json({ error: "File tidak ditemukan." }, { status: 400 });
    }
    if (file.size > MAX_DIRECT_BYTES) {
      return NextResponse.json(
        { error: "Ukuran file melebihi batas upload langsung 4 MB." },
        { status: 413 }
      );
    }

    const year = yearRaw ? Number(yearRaw) : new Date().getFullYear();
    const validYear =
      Number.isInteger(year) && year >= 2020 && year <= 2100
        ? year
        : new Date().getFullYear();

    const moduleFolder: DriveModuleFolder = ALLOWED_FOLDERS.has(
      folderRaw as DriveModuleFolder
    )
      ? (folderRaw as DriveModuleFolder)
      : "Surat-Masuk";

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    const uploaded = await uploadBufferToDrive({
      buffer,
      fileName: file.name || "lampiran",
      mimeType: file.type || "application/octet-stream",
      year: validYear,
      moduleFolder,
    });

    return NextResponse.json({
      driveFileId: uploaded.id,
      fileName: uploaded.name,
      mimeType: uploaded.mimeType,
      fileSize: uploaded.size,
      fileUrl: uploaded.webViewLink,
    });
  } catch (error) {
    console.error("Direct upload error:", error);
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Gagal mengunggah file ke Google Drive.",
      },
      { status: 500 }
    );
  }
}
