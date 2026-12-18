import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";

const updateSettingsSchema = z.object({
  pimpinan_role_enabled: z.boolean().optional(),
  unit_name: z.string().trim().min(2).max(120).optional(),
});

export async function GET() {
  const currentUser = await getCurrentUser();
  if (!currentUser) {
    return NextResponse.json({ error: "Tidak terautentikasi" }, { status: 401 });
  }

  const rows = await prisma.systemSetting.findMany();
  const map: Record<string, string> = {};
  for (const r of rows) {
    map[r.key] = r.value;
  }

  const googleDriveConfigured = Boolean(
    process.env.GOOGLE_CLIENT_ID &&
      process.env.GOOGLE_CLIENT_SECRET &&
      process.env.GOOGLE_REFRESH_TOKEN
  );

  return NextResponse.json({
    settings: {
      pimpinan_role_enabled: map.pimpinan_role_enabled === "true",
      unit_name: map.unit_name || "Sub Perencanaan — Balitbangda Provinsi Lampung",
      googleDriveConfigured,
    },
  });
}

export async function PATCH(request: Request) {
  const currentUser = await getCurrentUser();
  if (!currentUser) {
    return NextResponse.json({ error: "Tidak terautentikasi" }, { status: 401 });
  }
  if (currentUser.role !== "ADMIN") {
    return NextResponse.json({ error: "Hanya Admin yang dapat mengubah pengaturan." }, { status: 403 });
  }

  try {
    const body = await request.json();
    const parsed = updateSettingsSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.errors[0]?.message || "Input tidak valid" },
        { status: 400 }
      );
    }

    if (parsed.data.pimpinan_role_enabled !== undefined) {
      await prisma.systemSetting.upsert({
        where: { key: "pimpinan_role_enabled" },
        update: { value: String(parsed.data.pimpinan_role_enabled) },
        create: {
          key: "pimpinan_role_enabled",
          value: String(parsed.data.pimpinan_role_enabled),
        },
      });
    }

    if (parsed.data.unit_name !== undefined) {
      await prisma.systemSetting.upsert({
        where: { key: "unit_name" },
        update: { value: parsed.data.unit_name },
        create: {
          key: "unit_name",
          value: parsed.data.unit_name,
        },
      });
    }

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Update settings error:", error);
    return NextResponse.json({ error: "Gagal memperbarui pengaturan." }, { status: 500 });
  }
}
