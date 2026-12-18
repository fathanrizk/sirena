# Panduan Setup, Konfigurasi & Deployment SIRENA

Panduan ini disusun langkah demi langkah agar mudah diikuti dari nol hingga aplikasi **SIRENA** berjalan secara lokal maupun **Go-Live gratis (Rp 0/bulan)** menggunakan **Neon PostgreSQL**, **Google Drive API**, **GitHub**, dan **Vercel**.

---

## Bagian 1: Setup Database Gratis (Neon PostgreSQL)

1. Buka [https://neon.tech](https://neon.tech) lalu klik **Sign Up** (bisa masuk cepat menggunakan akun GitHub atau Google).
2. Klik **Create Project**:
   - **Project Name:** `sirena-db`
   - **Postgres Version:** default terbaru (16/17)
   - **Region:** pilih **AWS Asia Pacific (Singapore) — `ap-southeast-1`** agar akses dari Lampung/Indonesia paling cepat.
3. Setelah proyek jadi, klik tombol **Connect** → salin **Connection String** (berbentuk seperti berikut):
   ```text
   postgresql://neondb_owner:PASSWORD@ep-xxxx.ap-southeast-1.aws.neon.tech/neondb?sslmode=require
   ```
4. Di folder proyek `d:\Fathan\Project\sirena`, salin file `.env.example` menjadi `.env`.
5. Isi nilai `DATABASE_URL` dengan string dari Neon, dan isi `AUTH_SECRET` dengan teks acak minimal 32 karakter (contoh: `sirena-balitbangda-lampung-rahasia-2026-aman`).

### Sinkronisasi Tabel & Data Awal

Buka terminal di `d:\Fathan\Project\sirena` lalu jalankan:

```powershell
# (Di PowerShell Windows gunakan npm.cmd jika npm diblokir ExecutionPolicy)
npm.cmd run db:push
npm.cmd run db:seed
```

- `db:push` otomatis membuat seluruh tabel (User, Category, Letter, Task, SubTask, Attachment, Bank Data, dll.) di Neon.
- `db:seed` membuat akun Admin awal dan 18 kategori default Sub Perencanaan.
- Untuk melihat isi tabel secara visual seperti Excel, jalankan:
  ```powershell
  npm.cmd run db:studio
  ```

### Login Pertama Kali

Jalankan server lokal:

```powershell
npm.cmd run dev
```

Buka `http://localhost:3000`, lalu masuk dengan akun default:

- **Username:** `admin`
- **Password:** `Sirena2026!`
- _(Segera ubah password melalui klik kartu profil di pojok kiri bawah sidebar, lalu buat akun untuk Katimja dan seluruh staf di menu **Pengguna & Pengaturan**)._

---

## Bagian 2: Setup Google Drive API (Gratis 15 GB, Tanpa Kartu Kredit)

> **Tips Penting:** Disarankan membuat **1 akun Gmail khusus tim** (misalnya `arsip.perencanaan.balitbangda@gmail.com`) agar file arsip kantor tidak tercampur dengan Google Drive pribadi siapa pun, dan seluruh tim punya cadangan folder rapi bila sewaktu-waktu diperlukan.

### Langkah 2.1 — Buat Folder Utama di Google Drive

1. Login ke [https://drive.google.com](https://drive.google.com) menggunakan akun Gmail khusus tim tersebut.
2. Buat 1 folder baru bernama **`SIRENA_ARCHIVE`**.
3. Buka folder tersebut, lalu lihat URL di address bar browser:
   ```text
   https://drive.google.com/drive/folders/1AbCdEfGhIjKlMnOpQrStUvWxYz123456
   ```
   Bagian setelah `/folders/` (`1AbCdEfGhIjKlMnOpQrStUvWxYz123456`) adalah **`GOOGLE_DRIVE_ROOT_FOLDER_ID`**. Simpan dulu.

### Langkah 2.2 — Buat Kredensial OAuth2 di Google Cloud Console

1. Buka [https://console.cloud.google.com](https://console.cloud.google.com) dengan akun Gmail yang sama (gratis, tidak perlu isi kartu kredit).
2. Klik dropdown proyek di kiri atas → **New Project** → beri nama **`SIRENA-Drive`** → klik **Create**.
3. Di menu kiri, buka **APIs & Services → Library**:
   - Cari **`Google Drive API`** → klik → tekan tombol **Enable**.
4. Di menu kiri, buka **APIs & Services → OAuth consent screen** (atau menu **Google Auth Platform → Branding / Audience**):
   - Pilih **External** → isi App Name: `SIRENA`, User support email & Developer email dengan email tim → klik **Save**.
   - Pada bagian **Test users**, tambahkan alamat email Gmail khusus tim tersebut → **Save**.
   - _(Opsional agar token tidak kadaluwarsa tiap 7 hari: ubah status Publishing dari **Testing** menjadi **In Production** — tidak perlu proses verifikasi Google selama hanya dipakai sendiri oleh akun tim)._
5. Di menu kiri, buka **APIs & Services → Credentials** → klik **+ Create Credentials → OAuth client ID**:
   - **Application type:** `Web application`
   - **Name:** `SIRENA Web`
   - **Authorized redirect URIs:** tambahkan:
     ```text
     https://developers.google.com/oauthplayground
     ```
   - Klik **Create**.
   - Salin **`Client ID`** (`GOOGLE_CLIENT_ID`) dan **`Client Secret`** (`GOOGLE_CLIENT_SECRET`).

### Langkah 2.3 — Ambil Refresh Token (Sekali Saja)

1. Buka [https://developers.google.com/oauthplayground](https://developers.google.com/oauthplayground).
2. Klik ikon **Gerigi (Settings)** di pojok kanan atas:
   - Centang **Use your own OAuth credentials**.
   - Tempelkan `OAuth Client ID` dan `OAuth Client secret` dari langkah 2.2 → tutup settings.
3. Di kolom kiri (**Step 1: Select & authorize APIs**), cari **Drive API v3** lalu pilih:
   - `https://www.googleapis.com/auth/drive.file` (atau `https://www.googleapis.com/auth/drive` agar bisa mengelola penuh folder arsip).
   - Klik **Authorize APIs** → login dengan akun Gmail tim → klik _Continue / Allow_ (jika muncul peringatan "Google hasn't verified this app", klik _Advanced → Go to SIRENA (unsafe)_ karena ini aplikasi internal milik Anda sendiri).
4. Di **Step 2: Exchange authorization code for tokens**, klik tombol **Exchange authorization code for tokens**.
5. Salin nilai **`Refresh token`** (`GOOGLE_REFRESH_TOKEN`).

### Langkah 2.4 — Masukkan ke `.env`

Lengkapi file `.env` Anda:

```env
GOOGLE_CLIENT_ID="isi-client-id"
GOOGLE_CLIENT_SECRET="isi-client-secret"
GOOGLE_REFRESH_TOKEN="isi-refresh-token"
GOOGLE_DRIVE_ROOT_FOLDER_ID="isi-folder-id-sirena-archive"
```

Setelah diisi dan server di-restart, status **Integrasi Google Drive** di halaman _Pengguna & Pengaturan_ akan otomatis berubah menjadi **Terhubung**.

---

## Bagian 3: Upload ke GitHub & Deploy Gratis ke Vercel

### Langkah 3.1 — Push Source Code ke GitHub

1. Buat repository baru (bisa diset **Private**) di [https://github.com/new](https://github.com/new), misal bernama `sirena`.
2. Jalankan perintah berikut di `d:\Fathan\Project\sirena`:
   ```powershell
   git init
   git add .
   git commit -m "Initial commit SIRENA"
   git branch -M main
   git remote add origin https://github.com/USERNAME_ANDA/sirena.git
   git push -u origin main
   ```
   _(Tenang, file `.env` sudah masuk di `.gitignore` sehingga password & kunci rahasia tidak akan pernah ter-upload ke GitHub)._

### Langkah 3.2 — Deploy ke Vercel

1. Buka [https://vercel.com](https://vercel.com) → login dengan GitHub.
2. Klik **Add New... → Project** → pilih repository `sirena` → klik **Import**.
3. Sebelum klik Deploy, buka bagian **Environment Variables** dan masukkan seluruh variabel dari file `.env` lokal Anda:
   - `DATABASE_URL`
   - `AUTH_SECRET`
   - `GOOGLE_CLIENT_ID`
   - `GOOGLE_CLIENT_SECRET`
   - `GOOGLE_REFRESH_TOKEN`
   - `GOOGLE_DRIVE_ROOT_FOLDER_ID`
4. Klik **Deploy**. Dalam ±1–2 menit, SIRENA akan aktif online dengan alamat `https://sirena-xxxx.vercel.app` (HTTPS otomatis gratis!).
5. Setiap kali ada pembaruan kode dan Anda melakukan `git push`, Vercel akan otomatis memperbarui aplikasi tanpa perlu deploy manual.

---

## Bagian 4: Tips Pemakaian di HP (Install sebagai Aplikasi / PWA)

Agar staf bisa membuka SIRENA dari layar utama HP seperti aplikasi biasa (sangat praktis untuk memfoto surat disposisi fisik dari Sekretariat):

- **Android (Chrome):** Buka URL SIRENA → klik titik tiga kanan atas → pilih **Tambahkan ke Layar Utama (Add to Home screen)** / **Install app**.
- **iPhone (Safari):** Buka URL SIRENA → klik tombol **Share** di bawah → pilih **Add to Home Screen**.
