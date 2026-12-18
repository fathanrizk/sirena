# SIRENA — Sistem Informasi & Arsip Perencanaan

Aplikasi web responsif (PWA-ready) untuk **Sub Perencanaan, Balitbangda Provinsi Lampung** guna mengelola:
- **Arsip Surat Masuk & Keluar** (termasuk foto langsung dari kamera HP untuk surat fisik Sekretariat)
- **Disposisi & Monitoring Progress Tugas** (Single PIC maupun Multi-PIC dengan pembagian Sub-Tugas/Bab seperti LKJ)
- **Bank Data (Knowledge Base)** dokumen final non-disposisi untuk seluruh staf
- **Manajemen Pengguna & Pengaturan** (Role `Admin`, `Katimja`, `Staf`, dan `Pimpinan` Read-Only yang bisa diaktifkan/dinonaktifkan)

---

## Tech Stack (Arsitektur Zero-Budget)
- **Framework:** Next.js 15 (App Router, TypeScript)
- **UI & Styling:** Tailwind CSS + Lucide Icons (*Clean Gov Modern*)
- **Database & ORM:** Neon PostgreSQL + Prisma ORM
- **Autentikasi:** Username & Password (`bcryptjs` + JWT HTTP-Only Cookie via `jose`)
- **Penyimpanan File:** Google Drive API v3 (Direct Resumable Upload — bebas batas 4,5 MB Vercel)
- **Hosting:** GitHub + Vercel (Free Tier)

---

## Dokumentasi Proyek
- [Product Requirements Document (PRD)](docs/PRD.md) — Ruang lingkup, alur kerja, hak akses, ERD database, dan roadmap pengembangan.
- [Panduan Setup & Deployment (Neon, Google Drive, Vercel)](docs/PANDUAN_SETUP.md) — Panduan langkah demi langkah dari nol hingga Go-Live.

---

## Quick Start (Lokal)

```bash
# 1. Masuk ke folder proyek
cd d:\Fathan\Project\sirena

# 2. Instal dependensi (di PowerShell Windows gunakan npm.cmd jika npm diblokir policy)
npm install

# 3. Salin .env.example menjadi .env lalu isi DATABASE_URL (Neon) & AUTH_SECRET
copy .env.example .env

# 4. Sinkronkan tabel database & isi data awal (Admin + Kategori)
npm run db:push
npm run db:seed

# 5. Jalankan server development
npm run dev
```

Buka `http://localhost:3000` dan login menggunakan akun awal:
- **Username:** `admin`
- **Password:** `Sirena2026!` *(segera ganti setelah login pertama)*
