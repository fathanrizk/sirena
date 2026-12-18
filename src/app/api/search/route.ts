import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";

export async function GET(request: Request) {
  const currentUser = await getCurrentUser();
  if (!currentUser) {
    return NextResponse.json({ error: "Tidak terautentikasi" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const q = searchParams.get("q")?.trim() || "";
  const yearParam = searchParams.get("year");
  const year = yearParam && yearParam !== "all" ? Number(yearParam) : undefined;
  const validYear = year && Number.isInteger(year) ? year : undefined;

  if (q.length < 2) {
    return NextResponse.json({
      query: q,
      letters: [],
      tasks: [],
      documents: [],
    });
  }

  const [letters, tasks, documents] = await Promise.all([
    prisma.letter.findMany({
      where: {
        ...(validYear ? { year: validYear } : {}),
        OR: [
          { letterNumber: { contains: q, mode: "insensitive" } },
          { subject: { contains: q, mode: "insensitive" } },
          { senderOrRecipient: { contains: q, mode: "insensitive" } },
          { notes: { contains: q, mode: "insensitive" } },
        ],
      },
      orderBy: { letterDate: "desc" },
      take: 20,
      select: {
        id: true,
        type: true,
        letterNumber: true,
        letterDate: true,
        senderOrRecipient: true,
        subject: true,
        year: true,
        category: { select: { name: true } },
        _count: { select: { attachments: true, dispositions: true } },
      },
    }),
    prisma.task.findMany({
      where: {
        ...(validYear ? { year: validYear } : {}),
        OR: [
          { title: { contains: q, mode: "insensitive" } },
          { description: { contains: q, mode: "insensitive" } },
          {
            sourceLetter: {
              letterNumber: { contains: q, mode: "insensitive" },
            },
          },
        ],
      },
      orderBy: { updatedAt: "desc" },
      take: 20,
      select: {
        id: true,
        title: true,
        status: true,
        priority: true,
        sourceType: true,
        deadline: true,
        year: true,
        category: { select: { name: true } },
        assignees: { select: { user: { select: { fullName: true } } } },
      },
    }),
    prisma.knowledgeDocument.findMany({
      where: {
        ...(validYear ? { year: validYear } : {}),
        OR: [
          { title: { contains: q, mode: "insensitive" } },
          { description: { contains: q, mode: "insensitive" } },
          { tags: { contains: q, mode: "insensitive" } },
          { fileName: { contains: q, mode: "insensitive" } },
        ],
      },
      orderBy: { createdAt: "desc" },
      take: 20,
      select: {
        id: true,
        title: true,
        description: true,
        tags: true,
        year: true,
        fileName: true,
        mimeType: true,
        fileSize: true,
        storageType: true,
        driveFileId: true,
        fileUrl: true,
        category: { select: { name: true } },
        uploadedBy: { select: { fullName: true } },
      },
    }),
  ]);

  return NextResponse.json({
    query: q,
    letters,
    tasks,
    documents,
  });
}
