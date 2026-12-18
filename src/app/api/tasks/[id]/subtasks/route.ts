import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";

const createSubTaskSchema = z.object({
  title: z.string().trim().min(1, "Judul sub-tugas/bab wajib diisi").max(200),
  assigneeId: z.string().trim().nullable().optional(),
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
    select: { id: true, status: true, _count: { select: { subTasks: true } } },
  });
  if (!task) {
    return NextResponse.json({ error: "Tugas tidak ditemukan." }, { status: 404 });
  }

  try {
    const body = await request.json();
    const parsed = createSubTaskSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.errors[0]?.message || "Input tidak valid." },
        { status: 400 }
      );
    }

    const subTask = await prisma.subTask.create({
      data: {
        taskId,
        title: parsed.data.title,
        assigneeId: parsed.data.assigneeId || null,
        sortOrder: task._count.subTasks,
      },
      include: {
        assignee: { select: { id: true, fullName: true, role: true } },
        attachments: true,
      },
    });

    await prisma.taskLog.create({
      data: {
        taskId,
        userId: currentUser.id,
        note: `Menambahkan sub-tugas: "${subTask.title}".`,
        statusSnapshot: task.status,
      },
    });

    return NextResponse.json({ subTask }, { status: 201 });
  } catch (error) {
    console.error("Create subtask error:", error);
    return NextResponse.json(
      { error: "Gagal menambahkan sub-tugas." },
      { status: 500 }
    );
  }
}
