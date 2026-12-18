# Product Requirements Document (PRD)
## SIRENA — Sistem Informasi & Arsip Perencanaan

**Unit Kerja:** Sub Perencanaan, Balitbangda Provinsi Lampung  
**Versi Dokumen:** 1.1 (Final — Selaras dengan Desain UI Google Stitch)  
**Target Pengguna:** ±10 Personel (Admin, Katimja, Staf, dan opsional Pimpinan)  
**Platform:** Web Responsif / PWA (Desktop & Mobile Browser)  
**Model Infrastruktur:** Zero-Budget (GitHub + Vercel + Neon PostgreSQL + Google Drive API)

---

## 1. Latar Belakang & Tujuan

### 1.1 Permasalahan Saat Ini
1. Pengarsipan surat/data masuk & keluar serta disposisi dari Katimja ke staf belum terdokumentasi secara terpusat.
2. Surat disposisi dari Sekretariat umumnya masuk dalam bentuk **fisik (kertas)** sehingga perlu cara cepat untuk mendigitalkannya.
3. Hasil pekerjaan staf masih tersimpan di perangkat masing-masing (tercecer), menyulitkan saat dokumen dibutuhkan kembali.
4. Pencarian dokumen milik rekan kerja lain mengharuskan komunikasi manual terlebih dahulu, memakan waktu, dan rawan hilang.
5. Dokumen referensi non-disposisi (regulasi, Renstra, Renja, pedoman, materi) belum memiliki satu wadah bacaan bersama yang tertata.

### 1.2 Tujuan Produk
- Menyediakan satu pusat pencatatan **Surat Masuk & Surat Keluar** yang rapi dan mudah ditelusuri.
- Memantau **Disposisi & Progress Tugas** (baik dari surat maupun non-surat) mulai dari penugasan, pengerjaan, revisi, hingga dokumen final terarsip.
- Membuka **transparansi dokumen** bagi seluruh staf Sub Perencanaan agar dokumen lama maupun hasil kerja tim dapat ditemukan dalam hitungan detik.
- Menyediakan **Bank Data (Knowledge Base)** untuk menyimpan dokumen final non-disposisi sebagai referensi dan pembelajaran bersama.

---

## 2. Peran Pengguna (Role) & Hak Akses

| Role | Deskripsi | Hak Akses Utama |
|---|---|---|
| **Admin** | Pengelola sistem (dapat merangkap staf/Katimja) | Kelola akun user (buat, edit, reset password, aktif/nonaktif), kelola kategori, aktif/nonaktifkan role Pimpinan, serta akses penuh seluruh modul. |
| **Katimja** | Ketua Tim Kerja Perencanaan | Buat/edit surat masuk & keluar, buat disposisi/tugas ke 1 atau banyak staf, pantau seluruh progress, ubah status/revisi/setujui tugas, akses & upload Bank Data. |
| **Staf** | Anggota tim Sub Perencanaan | Lihat & unduh seluruh arsip surat, tugas, dan Bank Data; update progress, catatan revisi, dan upload draf/final pada tugas; buat tugas non-surat; kontribusi upload ke Bank Data. |
| **Pimpinan** *(Opsional / Toggleable)* | Sekretaris / Kepala Badan | Mode **Read-Only**: melihat Dashboard monitoring, daftar surat, progress tugas, dan mengunduh dokumen final/Bank Data. Dapat diaktifkan/dinonaktifkan dari menu Pengaturan. |

> Seluruh pengguna yang telah login dapat melihat dan mengunduh dokumen lintas pekerjaan tanpa pembatasan antar-staf.

---

## 3. Alur Kerja Utama (User Flows)

```mermaid
flowchart TD
    A["Surat / Data Masuk (Fisik / Digital)"] --> B["Catat di Arsip Surat Masuk + Foto Kamera / Upload PDF"]
    B --> C["Katimja Buat Disposisi / Tugas"]
    D["Tugas Non-Surat (Notulen, Rapat, Rutin)"] --> C
    C --> E{"Jenis Penugasan"}
    E -- "1 Staf (Umum)" --> F["Status: BARU -> DIKERJAKAN"]
    E -- "Multi-Staf (Misal: LKJ)" --> G["Pecah Sub-Tugas per Bab / Bagian"]
    G --> F
    F --> H["Koordinasi Fisik / Review Katimja"]
    H -- "Perlu Perbaikan" --> I["Status: REVISI + Catatan & Upload Draf Baru"]
    I --> F
    H -- "Disetujui / OK" --> J["Upload Dokumen Final & Status: SELESAI"]
    J --> K{"Menghasilkan Surat Keluar?"}
    K -- "Ya" --> L["Tautkan / Catat di Arsip Surat Keluar"]
    K -- "Tidak" --> M["Terarsip & Dapat Diakses Seluruh Tim"]
    L --> M
```

### Alur Staf Mengerjakan & Melaporkan Tugas
1. Staf dapat membuka tugasnya dari **3 pintu masuk**: Menu `Disposisi & Tugas` (mode Kanban/Daftar + filter cepat **"Tugas Saya"**), `Dashboard` (Tugas Prioritas), atau tautan di `Arsip Surat`.
2. Di halaman **Detail Tugas (`/tugas/[id]`)**, staf dapat:
   - Melihat pratinjau langsung foto/PDF surat fisik & lembar disposisi.
   - Mencentang Sub-Tugas/Bab (jika ada) dan mengunggah file khusus bab tersebut.
   - Mengunggah laporan dengan label **`Draf`** atau **`Dokumen Final`** (atau tempel link Drive).
   - Memperbarui status (`Baru` → `Dikerjakan` → `Revisi` → `Selesai`) dan menulis catatan hasil koordinasi/revisi dengan Katimja.
   - Mencatat output tugas langsung sebagai **Surat Keluar** (opsional).

---

## 4. Spesifikasi Fitur Fungsional

### Modul 1: Autentikasi, Profil & Manajemen Pengguna
- Login sederhana menggunakan **Username & Password** (tanpa pendaftaran mandiri).
- **Ganti Password Mandiri:** Setiap pengguna dapat mengganti passwordnya sendiri melalui kartu profil di pojok kiri bawah sidebar.
- Manajemen User oleh Admin di menu **Pengguna & Pengaturan**: tambah user, edit, reset password, aktif/nonaktifkan akun.
- **Pengaturan Sistem**: Toggle aktif/nonaktif **Role Pimpinan (Read-Only)**, Master Kategori (`Surat`, `Tugas`, `Bank Data`), dan status integrasi Google Drive.

### Modul 2: Dashboard Monitoring
- Filter global berdasarkan **Tahun** (default: tahun berjalan).
- Banner sambutan dengan tombol pintas (`+ Catat Surat Masuk`, `+ Upload Bank Data`).
- 4 kartu KPI: **Tugas Aktif**, **Perlu Revisi**, **Selesai**, dan **Mendekati Deadline**.
- Daftar **Disposisi & Tugas Prioritas**, ringkasan **Progres Tim (10 Staf)**, dan **Aktivitas Terbaru**.

### Modul 3: Arsip Surat (Masuk & Keluar)
- Dua tab: **Surat Masuk** dan **Surat Keluar** + tombol **Ekspor Excel/CSV**.
- **Digitalisasi Surat Fisik (Mobile-Friendly):** Mendukung tombol **"Ambil Foto Kamera"** langsung di HP maupun **"Upload PDF / Gambar"** (multi-halaman).
- **Kompresi Foto Otomatis:** Foto kamera HP dikompresi ringan di browser (~300–500 KB, teks tetap tajam) sebelum diunggah ke Google Drive agar kuota 15 GB hemat.
- **Modal Preview Dokumen:** Pratinjau foto & PDF langsung di dalam aplikasi (bisa zoom) tanpa perlu unduh.
- Tombol cepat **"Buat Disposisi"** dari Surat Masuk, dan tautan **Surat Keluar ↔ Tugas**.

### Modul 4: Disposisi & Monitoring Tugas
- Dua mode tampilan: **Daftar (List)** dan **Papan (Kanban)** 4 kolom (`Baru`, `Dikerjakan`, `Revisi`, `Selesai`).
- Filter lengkap: Pencarian judul/nomor surat, Tahun, Status, PIC/Staf, Sumber (`Semua` / `Surat Masuk` / `Non-Surat`), Rentang Tanggal, serta chip filter cepat **"Tugas Saya"**.
- Modal/Drawer `+ Buat Disposisi / Tugas` dengan dukungan 1 PIC atau Multi-PIC, Sub-Tugas/Bab opsional, dan Prioritas/Deadline opsional.
- Halaman Detail Tugas lengkap dengan timeline catatan revisi dan lampiran `Draf` vs `Dokumen Final`.

### Modul 5: Bank Data (Knowledge Base)
- Penyimpanan dokumen final non-disposisi (Regulasi, Renstra, Renja, LKJ, Pedoman, Materi Rapat, Template).
- **Semua staf** dapat mengunggah, melihat preview, dan mengunduh dokumen.
- Pencarian hero bar + filter chip kategori + filter tahun.

### Modul 6: Desain Responsif & PWA
- Tema **Clean Gov Modern**: Sidebar navy gelap (`#0F172A`), aksen Royal Blue (`#2563EB`), kartu putih bersih di atas latar `#F8FAFC`.
- Pada perangkat HP, sidebar otomatis menjadi **Menu Drawer** disertai **Navigasi Bawah Ringkas** (*Dashboard, Surat, Tugas, Bank Data*).

---

## 5. Arsitektur Teknis & Strategi Upload File Besar

### 5.1 Solusi Upload > 4,5 MB di Vercel
Vercel Free Tier membatasi ukuran request API sebesar 4,5 MB. SIRENA menggunakan **Google Drive Direct Resumable Upload**:
1. Browser mengirim metadata file ke `/api/upload/init`.
2. Backend Next.js membuat *Resumable Upload Session URL* menggunakan OAuth2 Refresh Token akun Gmail khusus tim.
3. Browser mengunggah file langsung ke Google Drive (mendukung file 20–50+ MB dengan progress bar).
4. Setelah selesai, `driveFileId` dan tautan file disimpan ke PostgreSQL (Neon).

### 5.2 Struktur Folder Otomatis di Google Drive
```text
SIRENA_ARCHIVE/
├── 2026/
│   ├── Surat-Masuk/
│   ├── Surat-Keluar/
│   ├── Hasil-Tugas/
│   └── Bank-Data/
└── 2027/
    └── ...
```

---

## 6. Desain Database (ERD)

```mermaid
erDiagram
    User ||--o{ Letter : "creates"
    User ||--o{ Task : "creates"
    User ||--o{ TaskAssignee : "assigned_to"
    User ||--o{ SubTask : "pic_of"
    User ||--o{ TaskLog : "writes"
    User ||--o{ KnowledgeDocument : "uploads"
    User ||--o{ Attachment : "uploads"

    Category ||--o{ Letter : "categorizes"
    Category ||--o{ Task : "categorizes"
    Category ||--o{ KnowledgeDocument : "categorizes"

    Letter ||--o{ Task : "triggers_disposition"
    Task ||--o{ Letter : "produces_outgoing_letter"
    Task ||--o{ TaskAssignee : "has_pics"
    Task ||--o{ SubTask : "has_subtasks"
    Task ||--o{ TaskLog : "has_logs"
    Task ||--o{ Attachment : "has_files"
    SubTask ||--o{ Attachment : "has_files"
    Letter ||--o{ Attachment : "has_files"
```

*(Definisi skema lengkap tersedia di [`prisma/schema.prisma`](../prisma/schema.prisma)).*

---

## 7. Roadmap Pengembangan

| Fase | Ruang Lingkup | Status |
|---|---|---|
| **Fase 1** | Setup Next.js + Prisma + Neon, Auth Username/Password, Layout Clean Gov Modern, Dashboard, Manajemen User & Pengaturan | **Selesai** |
| **Fase 2** | Integrasi Google Drive API (Resumable Upload), Kompresi Foto Kamera HP, Modal Preview, & Modul Arsip Surat Masuk/Keluar | **Selesai** |
| **Fase 3** | Modul Disposisi & Monitoring Tugas (Kanban/List, Filter "Tugas Saya", Modal Buat Tugas, Detail Tugas, Sub-Tugas LKJ, Draf/Final) | **Selesai** |
| **Fase 4** | Modul Bank Data (Knowledge Base), Pencarian Global Lintas Modul, & Ekspor Excel/CSV | **Selesai** |
| **Fase 5** | Polishing Mobile/PWA, Optimasi Performa (`sin1`, Pagination, Skeleton), UAT, & Go-Live di Vercel | **Siap Go-Live** |
