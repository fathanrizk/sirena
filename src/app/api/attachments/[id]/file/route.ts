import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { fetchDriveFileContent } from "@/lib/google-drive";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const currentUser = await getCurrentUser();
  if (!currentUser) {
    return NextResponse.json({ error: "Tidak terautentikasi" }, { status: 401 });
  }

  const { id } = await context.params;
  const attachment = await prisma.attachment.findUnique({
    where: { id },
  });

  if (!attachment) {
    return NextResponse.json({ error: "Lampiran tidak ditemukan." }, { status: 404 });
  }

  if (attachment.storageType === "EXTERNAL_LINK" || !attachment.driveFileId) {
    return NextResponse.redirect(attachment.fileUrl);
  }

  try {
    const driveRes = await fetchDriveFileContent(attachment.driveFileId);
    const { searchParams } = new URL(request.url);
    const isDownload = searchParams.get("download") === "1";
    const isRaw = searchParams.get("raw") === "1";

    const contentType = isRaw
      ? "application/octet-stream"
      : attachment.mimeType ||
        driveRes.headers.get("content-type") ||
        "application/octet-stream";

    const safeFileName = attachment.fileName.replace(/["\r\n]/g, "_");
    const asciiFallback = safeFileName.replace(/[^\x20-\x7E]/g, "_");
    const disposition = isDownload
      ? `attachment; filename="${asciiFallback}"; filename*=UTF-8''${encodeURIComponent(safeFileName)}`
      : `inline; filename="${asciiFallback}"; filename*=UTF-8''${encodeURIComponent(safeFileName)}`;

    const headers = new Headers();
    headers.set("Content-Type", contentType);
    if (!isRaw) {
      headers.set("Content-Disposition", disposition);
    }
    headers.set("X-Content-Type-Options", "nosniff");
    headers.set("Cache-Control", "private, max-age=300");

    const contentLength = driveRes.headers.get("content-length");
    if (contentLength) {
      headers.set("Content-Length", contentLength);
    }

    return new NextResponse(driveRes.body, {
      status: 200,
      headers,
    });
  } catch (error) {
    console.error("Proxy attachment file error:", error);
    return NextResponse.json(
      { error: "Gagal memuat file lampiran dari Google Drive." },
      { status: 502 }
    );
  }
}
