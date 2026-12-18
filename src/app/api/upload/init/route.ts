import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import {
  initDriveResumableUpload,
  isGoogleDriveConfigured,
  type DriveModuleFolder,
} from "@/lib/google-drive";

const initSchema = z.object({
  fileName: z.string().trim().min(1, "Nama file wajib diisi").max(255),
  mimeType: z.string().trim().min(1).max(150).default("application/octet-stream"),
  fileSize: z.number().int().positive().max(100 * 1024 * 1024).optional(), // max 100 MB
  year: z.number().int().min(2020).max(2100).optional(),
  moduleFolder: z
    .enum(["Surat-Masuk", "Surat-Keluar", "Hasil-Tugas", "Bank-Data"])
    .default("Surat-Masuk"),
});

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
    const body = await request.json();
    const parsed = initSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.errors[0]?.message || "Parameter upload tidak valid." },
        { status: 400 }
      );
    }

    const year = parsed.data.year ?? new Date().getFullYear();
    const origin = request.headers.get("origin");

    const { uploadUrl, folderId } = await initDriveResumableUpload({
      fileName: parsed.data.fileName,
      mimeType: parsed.data.mimeType,
      fileSize: parsed.data.fileSize,
      year,
      moduleFolder: parsed.data.moduleFolder as DriveModuleFolder,
      origin,
    });

    return NextResponse.json({ uploadUrl, folderId });
  } catch (error) {
    console.error("Upload init error:", error);
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Gagal memulai sesi upload Google Drive.",
      },
      { status: 500 }
    );
  }
}
