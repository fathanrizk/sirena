import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";

const createLogSchema = z.object({
  note: z.string().trim().min(2, "Catatan minimal 2 karakter").max(2000),
});

export async function POST(
  request: Request,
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

  const { id: taskId } = await context.params;
  const task = await prisma.task.findUnique({
    where: { id: taskId },
    select: { id: true, status: true },
  });
  if (!task) {
    return NextResponse.json({ error: "Tugas tidak ditemukan." }, { status: 404 });
  }

  try {
    const body = await request.json();
    const parsed = createLogSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.errors[0]?.message || "Catatan tidak valid." },
        { status: 400 }
      );
    }

    const log = await prisma.taskLog.create({
      data: {
        taskId,
        userId: currentUser.id,
        note: parsed.data.note,
        statusSnapshot: task.status,
      },
      include: {
        user: { select: { id: true, fullName: true, role: true } },
      },
    });

    return NextResponse.json({ log }, { status: 201 });
  } catch (error) {
    console.error("Create task log error:", error);
    return NextResponse.json(
      { error: "Gagal menyimpan catatan revisi." },
      { status: 500 }
    );
  }
}
