import { PrismaClient, Role, CategoryScope } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  console.log("Menjalankan seed data awal SIRENA...");

  // 1. Buat akun Admin default jika belum ada
  const adminPasswordHash = await bcrypt.hash("Sirena2026!", 10);
  await prisma.user.upsert({
    where: { username: "admin" },
    update: {},
    create: {
      username: "admin",
      passwordHash: adminPasswordHash,
      fullName: "Administrator Sub Perencanaan",
      position: "Admin Sistem",
      role: Role.ADMIN,
      isActive: true,
    },
  });

  // 2. Pengaturan sistem default
  await prisma.systemSetting.upsert({
    where: { key: "pimpinan_role_enabled" },
    update: {},
    create: {
      key: "pimpinan_role_enabled",
      value: "false",
    },
  });

  await prisma.systemSetting.upsert({
    where: { key: "unit_name" },
    update: {},
    create: {
      key: "unit_name",
      value: "Sub Perencanaan — Balitbangda Provinsi Lampung",
    },
  });

  // 3. Master Kategori default
  const defaultCategories: { name: string; scope: CategoryScope }[] = [
    // Surat
    { name: "Undangan", scope: CategoryScope.SURAT },
    { name: "Permintaan Data / Laporan", scope: CategoryScope.SURAT },
    { name: "Surat Edaran / Regulasi", scope: CategoryScope.SURAT },
    { name: "Nota Dinas", scope: CategoryScope.SURAT },
    { name: "Surat Tugas", scope: CategoryScope.SURAT },
    { name: "Lainnya", scope: CategoryScope.SURAT },

    // Tugas
    { name: "Disposisi Surat", scope: CategoryScope.TUGAS },
    { name: "Penyusunan Dokumen Perencanaan (Renstra/Renja/RKA)", scope: CategoryScope.TUGAS },
    { name: "Laporan Kinerja (LKJ / LKPJ / LPPD)", scope: CategoryScope.TUGAS },
    { name: "Evaluasi & Pelaporan", scope: CategoryScope.TUGAS },
    { name: "Notulen & Kegiatan Rapat", scope: CategoryScope.TUGAS },
    { name: "Tugas Rutin Lainnya", scope: CategoryScope.TUGAS },

    // Bank Data
    { name: "Regulasi & Peraturan", scope: CategoryScope.BANK_DATA },
    { name: "Renstra & Renja", scope: CategoryScope.BANK_DATA },
    { name: "LKJ & Laporan Tahunan", scope: CategoryScope.BANK_DATA },
    { name: "Pedoman & Petunjuk Teknis", scope: CategoryScope.BANK_DATA },
    { name: "Materi Rapat & Paparan", scope: CategoryScope.BANK_DATA },
    { name: "Template Dokumen", scope: CategoryScope.BANK_DATA },
  ];

  for (const cat of defaultCategories) {
    await prisma.category.upsert({
      where: {
        name_scope: {
          name: cat.name,
          scope: cat.scope,
        },
      },
      update: {},
      create: cat,
    });
  }

  console.log("Seed selesai! Login default: admin / Sirena2026!");
}

main()
  .catch((e) => {
    console.error("Gagal menjalankan seed:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
