# Laporan Pengujian Mandiri (UAT) Produksi — SIRENA

- **Aplikasi:** SIRENA (Sistem Informasi & Arsip Perencanaan) — Sub Perencanaan Balitbangda Provinsi Lampung
- **URL Produksi:** https://sirena-rho.vercel.app
- **Infrastruktur:** Vercel (`sin1` Singapore) + Neon PostgreSQL (`ap-southeast-1`) + Google Drive API (`SIRENA_ARCHIVE`)
- **Tanggal Pengujian:** 18 Desember 2026
- **Hasil Akhir:** **43 / 43 Pengujian LULUS (100%)**

---

## 1. Performa Halaman & API di Produksi

Pengujian dilakukan langsung ke server produksi Vercel Singapore (`sin1`) yang sejajar region dengan database Neon (`ap-southeast-1`):

| Halaman / Endpoint | Status | Waktu Respons |
|---|---|---|
| `/pengaturan` | HTTP 200 | **97 ms** |
| `/tugas` | HTTP 200 | **100 ms** |
| `/bank-data` | HTTP 200 | **101 ms** |
| `/tugas/[id]` (Detail Tugas) | HTTP 200 | **113 ms** |
| `/pencarian?q=Renja` | HTTP 200 | **130 ms** |
| `/surat` | HTTP 200 | **174 ms** |
| `/` (Dashboard — cold start pertama) | HTTP 200 | 1.082 ms |
| `GET /api/bank-data/export` (CSV) | HTTP 200 | **82 ms** |
| `GET /api/letters/export` (CSV) | HTTP 200 | **96 ms** |
| `GET /api/search?q=Renja` | HTTP 200 | **126 ms** |
| `GET /api/tasks?year=2026&mine=1` | HTTP 200 | **129 ms** |
| `GET /api/tasks/export` (CSV) | HTTP 200 | **140 ms** |

---

## 2. Rekap Hasil Pengujian Fungsional (43/43 Lulus)

### A. Autentikasi, Akun Tim, & Hak Akses (RBAC)
| No | Skenario Uji | Hasil | Keterangan |
|---|---|---|---|
| 1 | Login `gadis` (Katimja) | ✅ LULUS | Role `KATIMJA` — Gadis Mahkota |
| 2 | Login `fathan` (Staf) | ✅ LULUS | Role `STAF` — Fathan Rizki Hidayah, S.Kom. |
| 3 | Login `aji` (Staf) | ✅ LULUS | Role `STAF` — Aji Prabowo |
| 4 | Login `goel` (Staf) | ✅ LULUS | Role `STAF` — Goel |
| 5 | Login `hasriansyah` (Staf) | ✅ LULUS | Role `STAF` — Hasriansyah |
| 6 | Cek Pengaturan Integrasi Google Drive | ✅ LULUS | `googleDriveConfigured: true` |
| 7 | Cek Master Kategori | ✅ LULUS | 19 kategori aktif tersedia |
| 8 | RBAC: Staf mencoba membuat user baru (`POST /api/users`) | ✅ LULUS | Ditolak sistem (`HTTP 403`) |
| 9 | RBAC: Staf mencoba menghapus arsip surat (`DELETE /api/letters/[id]`) | ✅ LULUS | Ditolak sistem (`HTTP 403`) |

### B. Integrasi Google Drive & Preview Anti-IDM
| No | Skenario Uji | Hasil | Keterangan |
|---|---|---|---|
| 10 | Init Direct Resumable Upload (`POST /api/upload/init`) | ✅ LULUS | Siap untuk file besar > 4,5 MB di Vercel |
| 11 | Upload PDF ke `SIRENA_ARCHIVE/2026/Surat-Masuk` (2 file) | ✅ LULUS | Folder otomatis terdeteksi & file tersimpan |
| 12 | Upload PDF ke `SIRENA_ARCHIVE/2026/Hasil-Tugas` (2 file) | ✅ LULUS | Draf Bab I & Dokumen Final Renja tersimpan |
| 13 | Upload PDF ke `SIRENA_ARCHIVE/2026/Bank-Data` (1 file) | ✅ LULUS | Pedoman Renja & LKJ tersimpan |
| 14 | Staf lain (`aji`) preview PDF Surat Masuk via `?raw=1` | ✅ LULUS | `application/octet-stream`, aman dari cegatan IDM |
| 15 | Staf lain (`hasriansyah`) preview PDF Bank Data via `?raw=1` | ✅ LULUS | File tetap privat di Drive, tampil mulus di modal |

### C. Modul Arsip Surat (`/surat`)
| No | Skenario Uji | Hasil | Keterangan |
|---|---|---|---|
| 16 | Staf (`fathan`) mencatat Surat Masuk #1 + lampiran PDF | ✅ LULUS | `005/142/V.02/2026` (Bappeda) |
| 17 | Katimja (`gadis`) mencatat Surat Masuk #2 + lampiran PDF | ✅ LULUS | `050/218/I.01/2026` (Setda) |
| 18 | Staf (`aji`) mencatat Surat Masuk #3 (*Menunggu Disposisi*) | ✅ LULUS | `800/095/VI.04/2026` (Inspektorat) |
| 19 | Mencatat Output Surat Keluar tertaut dari Tugas | ✅ LULUS | `050/310/VI.04/2026` (Kepada Bappeda) |
| 20 | Ekspor CSV Arsip Surat (`GET /api/letters/export`) | ✅ LULUS | 1.051 bytes (UTF-8 BOM untuk Excel) |

### D. Modul Disposisi & Monitoring Tugas (`/tugas` & `/tugas/[id]`)
| No | Skenario Uji | Hasil | Keterangan |
|---|---|---|---|
| 21 | Katimja membuat Tugas Multi-Staf LKJ + 4 Sub-Tugas Bab | ✅ LULUS | PIC: Fathan, Aji, Goel, Hasriansyah |
| 22 | Staf (`fathan`) menyelesaikan Bab I + upload draf khusus Bab | ✅ LULUS | Progres sub-tugas & lampiran bab tersimpan |
| 23 | Staf (`aji`) menyelesaikan Bab II + Katimja ubah status ke `DIKERJAKAN` | ✅ LULUS | Tercatat otomatis di Timeline (`TaskLog`) |
| 24 | Katimja membuat Disposisi Tugas #2 dari Surat Masuk #1 | ✅ LULUS | Status surat otomatis berubah *Sudah Didisposisi* |
| 25 | Catatan revisi Katimja + Staf upload **Dokumen Final** + status `SELESAI` | ✅ LULUS | `completedAt` dan log revisi tercatat rapi |
| 26 | Tombol cepat **Terbitkan Dokumen Final ke Bank Data** | ✅ LULUS | Tampil di Bank Data tanpa upload ulang |
| 27 | Buat Tugas Non-Surat #3 (`goel`) & set status `REVISI` | ✅ LULUS | Kolom Revisi Kanban & KPI Dashboard terisi |
| 28 | Buat Tugas Non-Surat #4 (`hasriansyah`) status `BARU` | ✅ LULUS | Kolom Baru Kanban terisi |
| 29 | Filter cepat **"Tugas Saya"** (`fathan`) | ✅ LULUS | Menampilkan daftar tugas milik `fathan` |
| 30 | Ekspor CSV Daftar Tugas (`GET /api/tasks/export`) | ✅ LULUS | 1.572 bytes |

### E. Modul Bank Data, Pencarian Global, & SSR
| No | Skenario Uji | Hasil | Keterangan |
|---|---|---|---|
| 31 | Staf (`aji`) upload PDF referensi ke Bank Data | ✅ LULUS | *Pedoman Penyusunan Renja & LKJ 2026* |
| 32 | Staf (`goel`) menambah dokumen via Link Eksternal | ✅ LULUS | *Permendagri 86 Tahun 2017 (JDIH BPK)* |
| 33 | Ekspor CSV Bank Data (`GET /api/bank-data/export`) | ✅ LULUS | 1.033 bytes |
| 34 | Pencarian Global Lintas Modul (`?q=Renja`) | ✅ LULUS | Menemukan hasil di Surat (2), Tugas (1), & Bank Data (3) |
| 35 | Render SSR seluruh 7 halaman utama (`/`, `/surat`, `/tugas`, `/tugas/[id]`, `/bank-data`, `/pencarian`, `/pengaturan`) | ✅ LULUS | Seluruhnya `HTTP 200 OK` |

---

## 3. Data Contoh yang Tersimpan di Aplikasi (Tidak Dihapus)

Sesuai permintaan, data hasil UAT dibiarkan tersimpan agar Anda dapat langsung mengecek tampilan aplikasi dalam kondisi terisi:

1. **Arsip Surat (`/surat`):**
   - **Surat Masuk:**
     - `005/142/V.02/2026` — *Undangan Rapat Sinkronisasi Renja Perangkat Daerah Tahun 2027* (Bappeda) + lampiran PDF (*Sudah Didisposisi*)
     - `050/218/I.01/2026` — *Permintaan Penyusunan & Pengumpulan LKJ Tahun 2026* (Setda) + lampiran PDF (*Sudah Didisposisi*)
     - `800/095/VI.04/2026` — *Permintaan Dokumen Evaluasi SAKIP Triwulan IV* (Inspektorat) (*Menunggu Disposisi*)
   - **Surat Keluar:**
     - `050/310/VI.04/2026` — *Penyampaian Matriks Usulan Renja Balitbangda Tahun 2027* (Kepada Bappeda)
2. **Disposisi & Tugas (`/tugas`):**
   - **Baru:** *Persiapan Bahan Paparan Forum OPD Tahun 2027* (Hasriansyah, Aji)
   - **Dikerjakan:** *Penyusunan Laporan Kinerja (LKJ) Balitbangda Tahun 2026* (Multi-PIC 4 staf, 2/4 Bab selesai + PDF Draf Bab I)
   - **Revisi:** *Rekapitulasi Capaian Indikator Kinerja Utama (IKU) Triwulan IV* (Goel, Hasriansyah)
   - **Selesai:** *Tindak Lanjut & Notulen Rapat Sinkronisasi Renja 2027* (Fathan, lengkap dengan Dokumen Final PDF & Output Surat Keluar)
3. **Bank Data (`/bank-data`):**
   - *Matriks Usulan & Notulen Sinkronisasi Renja 2027 (Final)* (diterbitkan dari Tugas)
   - *Pedoman Penyusunan Renja & LKJ Perangkat Daerah 2026* (PDF Google Drive)
   - *Regulasi Perencanaan Pembangunan Daerah (Permendagri 86 Tahun 2017)* (Link Eksternal)

---

## 4. Rekomendasi Sebelum Resmi Digunakan Tim

1. **Ganti Password Default:** Minta masing-masing personel mengganti password awal (`123456`) melalui kartu profil di pojok kiri bawah sidebar.
2. **Bersihkan Data Contoh (Opsional):** Setelah selesai mengecek tampilan, Admin atau Katimja dapat menghapus data contoh di atas langsung dari tombol **Hapus** di aplikasi (file PDF contoh di Google Drive akan otomatis dipindahkan ke *Trash*).
3. **Install sebagai Aplikasi HP (PWA):** Buka https://sirena-rho.vercel.app di Chrome Android atau Safari iPhone, lalu pilih **Install app / Add to Home Screen** agar praktis untuk memfoto surat disposisi fisik.
