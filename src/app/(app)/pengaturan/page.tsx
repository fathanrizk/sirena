import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { SettingsClient } from "@/components/settings/SettingsClient";

export default async function PengaturanPage() {
  const currentUser = await getCurrentUser();
  if (!currentUser) redirect("/login");
  if (currentUser.role !== "ADMIN" && currentUser.role !== "KATIMJA") {
    redirect("/");
  }

  const [users, categories, settingsRows] = await Promise.all([
    prisma.user.findMany({
      orderBy: [{ isActive: "desc" }, { role: "asc" }, { fullName: "asc" }],
      select: {
        id: true,
        username: true,
        fullName: true,
        position: true,
        role: true,
        isActive: true,
        createdAt: true,
      },
    }),
    prisma.category.findMany({
      orderBy: [{ scope: "asc" }, { name: "asc" }],
    }),
    prisma.systemSetting.findMany(),
  ]);

  const settingsMap: Record<string, string> = {};
  for (const row of settingsRows) {
    settingsMap[row.key] = row.value;
  }

  const googleDriveConfigured = Boolean(
    process.env.GOOGLE_CLIENT_ID &&
      process.env.GOOGLE_CLIENT_SECRET &&
      process.env.GOOGLE_REFRESH_TOKEN
  );

  return (
    <SettingsClient
      currentUserId={currentUser.id}
      isAdmin={currentUser.role === "ADMIN"}
      initialUsers={users.map((u) => ({
        ...u,
        createdAt: u.createdAt.toISOString(),
      }))}
      initialCategories={categories.map((c) => ({
        ...c,
        createdAt: c.createdAt.toISOString(),
      }))}
      initialSettings={{
        pimpinanRoleEnabled: settingsMap.pimpinan_role_enabled === "true",
        unitName:
          settingsMap.unit_name || "Sub Perencanaan — Balitbangda Provinsi Lampung",
        googleDriveConfigured,
      }}
    />
  );
}
