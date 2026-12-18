import { NextResponse } from "next/server";
import { z } from "zod";
import { CategoryScope } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";

const createCategorySchema = z.object({
  name: z.string().trim().min(2, "Nama kategori minimal 2 karakter").max(80),
  scope: z.nativeEnum(CategoryScope),
});

export async function GET(request: Request) {
  const currentUser = await getCurrentUser();
  if (!currentUser) {
    return NextResponse.json({ error: "Tidak terautentikasi" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const scopeParam = searchParams.get("scope") as CategoryScope | null;
  const includeInactive = searchParams.get("includeInactive") === "true";

  const categories = await prisma.category.findMany({
    where: {
      ...(scopeParam && Object.values(CategoryScope).includes(scopeParam)
        ? { scope: scopeParam }
        : {}),
      ...(includeInactive ? {} : { isActive: true }),
    },
    orderBy: [{ scope: "asc" }, { name: "asc" }],
  });

  return NextResponse.json({ categories });
}

export async function POST(request: Request) {
  const currentUser = await getCurrentUser();
  if (!currentUser) {
    return NextResponse.json({ error: "Tidak terautentikasi" }, { status: 401 });
  }
  if (currentUser.role !== "ADMIN" && currentUser.role !== "KATIMJA") {
    return NextResponse.json(
      { error: "Hanya Admin atau Katimja yang dapat menambah kategori." },
      { status: 403 }
    );
  }

  try {
    const body = await request.json();
    const parsed = createCategorySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.errors[0]?.message || "Input tidak valid" },
        { status: 400 }
      );
    }

    const existing = await prisma.category.findUnique({
      where: {
        name_scope: {
          name: parsed.data.name,
          scope: parsed.data.scope,
        },
      },
    });
    if (existing) {
      return NextResponse.json({ error: "Kategori tersebut sudah ada." }, { status: 409 });
    }

    const category = await prisma.category.create({
      data: parsed.data,
    });

    return NextResponse.json({ category }, { status: 201 });
  } catch (error) {
    console.error("Create category error:", error);
    return NextResponse.json({ error: "Gagal menambah kategori." }, { status: 500 });
  }
}
