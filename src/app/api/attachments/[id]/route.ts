import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { trashDriveFile } from "@/lib/google-drive";

export async function DELETE(
  _request: Request,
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
  const attachment = await prisma.attachment.findUnique({ where: { id } });
  if (!attachment) {
    return NextResponse.json({ error: "Lampiran tidak ditemukan." }, { status: 404 });
  }

  const canDelete =
    currentUser.role === "ADMIN" ||
    currentUser.role === "KATIMJA" ||
    attachment.uploadedById === currentUser.id;

  if (!canDelete) {
    return NextResponse.json(
      { error: "Anda tidak memiliki izin untuk menghapus lampiran ini." },
      { status: 403 }
    );
  }

  if (attachment.storageType === "GDRIVE" && attachment.driveFileId) {
    await trashDriveFile(attachment.driveFileId);
  }

  await prisma.attachment.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
