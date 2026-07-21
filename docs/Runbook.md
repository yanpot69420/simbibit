# Runbook SIMBIBIT

# Sistem Informasi Manajemen Persemaian Benih Kakao Sambung Pucuk

**Versi:** v0
**Untuk:** PIC kontraktor (pemegang VPS setelah serah terima)
**Acuan:** `PRD_Persemaian_Kakao.md` §13–14, `Rencana_Pengembangan.md` §3

> Dokumen ini ditulis untuk dibaca **saat sedang panik**. Karena itu perintahnya
> ditulis lengkap dan bisa disalin apa adanya — bukan diringkas jadi petunjuk.
>
> Bila dokumen ini dan kenyataan di server berbeda, **perbarui dokumen ini**.
> Runbook yang tidak lagi cocok lebih berbahaya daripada tidak ada runbook.

---

## Daftar Isi

1. [Bentuk sistem](#1-bentuk-sistem)
2. [Kredensial: di mana disimpan](#2-kredensial-di-mana-disimpan)
3. [Deploy](#3-deploy)
4. [Backup](#4-backup)
5. [Restore](#5-restore)
6. [Gangguan umum](#6-gangguan-umum)
7. [Pemeriksaan berkala](#7-pemeriksaan-berkala)

---

## 1. Bentuk sistem

**Satu** service, sengaja. Bukan backend dan frontend terpisah (PRD S6) supaya
yang harus dirawat cuma satu aliran log dan satu berkas variabel lingkungan.

| Lapisan | Isi |
|---|---|
| VPS | Hostinger KVM 2 (Singapore) — 2 vCPU, 8 GB RAM, 100 GB NVMe |
| Orkestrasi | Coolify (PaaS self-hosted), deploy dari git push, SSL otomatis |
| Aplikasi | Next.js (App Router) + Chromium untuk cetak PDF — satu container |
| Database | PostgreSQL (disediakan Coolify) |
| Object storage | S3-compatible, **di luar disk VPS** — foto + backup |

Chromium ikut di dalam image (±400 MB) karena cetak BAST & laporan memakai
Puppeteer. Render PDF **berantre, tidak paralel** — dua Chromium sekaligus
cukup untuk menumbangkan RAM 8 GB yang dipakai bersama Coolify dan Postgres.

---

## 2. Kredensial: di mana disimpan

**Sumber kebenaran: variabel lingkungan di Coolify** (Project → SIMBIBIT →
Environment Variables). Bukan di dalam repo. Berkas `.env` di repo hanya untuk
laptop pengembang dan **tidak boleh** berisi nilai produksi.

| Variabel | Isi | Bila bocor |
|---|---|---|
| `DATABASE_URL` | `postgres://user:sandi@host:5432/simbibit` | Ganti sandi Postgres, perbarui variabel, redeploy |
| `AUTH_SECRET` | Kunci penandatangan sesi (32 byte base64) | Ganti → **semua pengguna ter-logout**, tidak ada kerusakan data |
| `S3_ENDPOINT` | URL object storage | — |
| `S3_BUCKET` | Nama bucket | — |
| `S3_ACCESS_KEY_ID` | Kunci akses S3 | Rotasi di panel storage, perbarui variabel |
| `S3_SECRET_ACCESS_KEY` | Rahasia S3 | Sama seperti di atas |
| `SEED_PASSWORD` | Sandi awal akun seed. **Hanya dipakai sekali** saat seed | Ganti sandi akun lewat aplikasi |
| `PUPPETEER_EXECUTABLE_PATH` | `/usr/bin/chromium-browser` (sudah diset di Dockerfile) | — |

Membuat `AUTH_SECRET` baru:

```bash
openssl rand -base64 32
```

**Aturan yang tidak boleh dilanggar:** jangan pernah commit nilai produksi ke
git. Bila terlanjur, anggap kredensial itu bocor dan rotasi — riwayat git tidak
bisa dipercaya bersih hanya karena commit-nya dihapus.

---

## 3. Deploy

### 3.1 Deploy rutin

```bash
git push origin main
```

Coolify menangkap push lalu build otomatis. Build memakan **±3–6 menit** di 2 vCPU.
Pantau di Coolify → Deployments → Logs.

### 3.2 Setelah perubahan skema database

Migrasi **tidak** jalan sendiri saat deploy. Jalankan manual setelah deploy sukses:

```bash
# dari terminal Coolify pada container aplikasi
npm run db:migrate
```

> ⚠️ **Sebelum migrasi produksi, ambil backup lebih dulu** (§4.2) dan pastikan
> restore-nya pernah diuji (§5.1). Definisi Selesai butir 4.

### 3.3 Seed pertama kali (hanya sekali, saat server baru)

```bash
npm run db:migrate     # buat seluruh tabel
npm run db:seed        # blok A–H, 302 bedeng, varietas, armada, 4 akun, pengaturan
```

Seed **aman diulang** (semua pakai `onConflictDoNothing`), tetapi tidak perlu.

Sandi awal seluruh akun = `SEED_PASSWORD`. **Ganti segera setelah login pertama.**

> `npm run db:seed-realistis` adalah data CONTOH untuk menguji laporan &
> dashboard. **Jangan pernah dijalankan di produksi** — ia menghapus seluruh
> data transaksional lalu menggantinya dengan data karangan.

### 3.4 Kembali ke versi sebelumnya

Coolify → Deployments → pilih deployment yang sehat → **Redeploy**.
Bila kegagalan disebabkan migrasi, kembalikan database dari backup (§5.2)
sebelum me-redeploy versi lama.

---

## 4. Backup

### 4.1 Prasyarat (sekali pasang di VPS)

```bash
apt-get update && apt-get install -y postgresql-client awscli
```

### 4.2 Backup manual

```bash
./scripts/backup.sh
```

Yang dilakukan: `pg_dump` format custom → unggah ke
`s3://$S3_BUCKET/backup/simbibit-<tanggal>-<jam>.dump` → **verifikasi objeknya
benar-benar ada** → hapus backup lebih tua dari `RETENSI_HARI` (bawaan 30 hari).

Dump **tidak ditinggal di VPS**. Backup yang ikut hilang bersama disk VPS
bukan backup (PRD §14).

Skrip menolak mengunggah dump di bawah 10 KB — itu menangkap kasus dump kosong
karena kredensial salah padahal `pg_dump` tetap keluar dengan status sukses.

### 4.3 Backup otomatis (cron)

```bash
crontab -e
```

```cron
# Backup SIMBIBIT tiap hari 02:15 WITA
15 2 * * * cd /path/ke/simbibit && ./scripts/backup.sh >> /var/log/simbibit-backup.log 2>&1
```

Periksa log-nya setiap Senin (§7). Cron yang gagal diam-diam adalah cara paling
umum kehilangan data.

---

## 5. Restore

### 5.1 Uji restore (rutin — lakukan tiap bulan & tiap ganti skema)

```bash
./scripts/restore.sh latest
```

Ini memulihkan backup terbaru ke database **terpisah** (`simbibit_uji_restore`),
lalu mencetak jumlah baris tiap tabel. **Produksi tidak disentuh** — jadi
perintah ini aman dijalankan kapan saja.

Restore dianggap lulus bila jumlah barisnya masuk akal dibanding produksi.

### 5.2 Restore darurat ke produksi

> ⚠️ Seluruh data yang masuk **setelah** backup diambil akan hilang.
> Tempuh ini hanya bila database produksi memang sudah rusak.

```bash
./scripts/restore.sh latest --ke-produksi
```

Skrip akan meminta Anda mengetik persis `PULIHKAN PRODUKSI`. Ini disengaja.

Restore dari backup tertentu (bukan yang terbaru):

```bash
./scripts/restore.sh simbibit-20260921-021500.dump --ke-produksi
```

Setelah restore: hentikan aplikasi, jalankan restore, lalu redeploy agar
tidak ada koneksi lama yang menempel.

### 5.3 Catatan uji restore

Isi tabel ini setiap kali §5.1 dijalankan. Kolom yang kosong berarti bulan itu
**tidak** ada bukti backup bisa dipulihkan.

| Tanggal uji | Berkas backup | Hasil | Diuji oleh |
|---|---|---|---|
| 2026-07-21 | dump lokal pengembangan | **Lulus** — 302 bedeng, 260 batch, 492 catatan tahap, 8 BAST, 4 users; identik dengan sumber | Pengembang (pra-produksi) |
| | | | |

---

## 6. Gangguan umum

### 6.1 Build gagal: kehabisan memori

Gejala: build berhenti tanpa pesan jelas, atau `JavaScript heap out of memory`.

Tambahkan variabel lingkungan di Coolify:

```
NODE_OPTIONS=--max-old-space-size=3072
```

### 6.2 Cetak PDF gagal / halaman berputar terus

Gejala: klik Cetak, lalu menggantung atau 500.

1. Lihat log aplikasi di Coolify. Cari `puppeteer` atau `chromium`.
2. Pastikan `PUPPETEER_EXECUTABLE_PATH=/usr/bin/chromium-browser`.
3. Bila `Failed to launch the browser process`, Chromium tidak ikut ter-build —
   redeploy tanpa cache.
4. Bila RAM penuh: restart aplikasi. Render **berantre**, jadi menumpuknya
   permintaan cetak seharusnya tidak terjadi — kalau terjadi, laporkan.

Cek cepat tanpa menunggu Chromium: tambahkan `?html=1` pada URL cetak untuk
melihat versi HTML-nya. Bila HTML tampil benar tetapi PDF gagal, masalahnya di
Chromium, bukan di data.

### 6.3 Aplikasi tidak bisa konek database

1. Periksa `DATABASE_URL` di Coolify.
2. Pastikan service Postgres hidup (Coolify → Databases).
3. Bila `too many connections`: restart aplikasi. Aplikasi memakai kumpulan
   koneksi maksimal 10.

### 6.4 Lupa sandi admin

Belum ada layar reset sandi. Buat hash baru lalu tulis langsung ke database:

```bash
# di container aplikasi
node -e "console.log(require('bcryptjs').hashSync('sandi-baru-anda', 12))"
```

```sql
-- di psql
update users set password_hash = '<hash-hasil-di-atas>' where username = 'admin';
```

### 6.5 Angka laporan mingguan "salah"

Kemungkinan besar **bukan** salah hitung:

- Laporan yang sudah pernah dicetak **terkunci** (snapshot). Data yang diinput
  belakangan, walau bertanggal mundur, sengaja **tidak** mengubahnya (PRD §9.2).
  Angka live bisa dilihat di `/dashboard`.
- Cutoff memakai **tanggal aktivitas**, bukan tanggal input.
- Success rate agregat dihitung **tertimbang** (Σ berhasil ÷ Σ disambung), jadi
  wajar berbeda dari rata-rata persen antar bedeng.
- Survival rate bedeng baseline memang **"tidak tersedia"** — jumlah semainya
  tidak diketahui, dan sistem menolak mengarang angka.

### 6.6 Pemeriksa (PPK/BPSB) tidak bisa masuk

Akun pemeriksa berperan `viewer`. Bila ia melihat "Tidak berwenang" saat membuka
Master data atau Pemeliharaan, **itu benar** — viewer baca-saja. Arahkan ke
menu **Pemeriksa** dan **Laporan**.

---

## 7. Pemeriksaan berkala

| Kapan | Periksa |
|---|---|
| **Senin** | Log backup (§4.3) — pastikan backup semalam sukses. Daftar tunggakan & selisih belum dijelaskan di beranda. |
| **Jumat** | Cutoff laporan mingguan, cetak, kirim ke PPK. |
| **Bulanan** | **Uji restore** (§5.1) dan catat hasilnya di §5.3. |
| **Tiap ganti skema** | Backup → migrasi → uji restore. |
| **Tiap 6 bulan** | Rotasi kredensial S3 dan `AUTH_SECRET`. |

---

## 8. Yang belum ada (utang teknis)

Ditulis di sini supaya tidak hilang saat serah terima:

- **Kalender trip berjangkar jadwal feri** — ditunda; penjadwalan Kabaena masih
  manual lewat isian "tanggal feri". Perlu jawaban **hari keberangkatan feri
  Kabaena** (PRD §17) sebelum dibangun.
- **Tahap Seleksi tidak ikut direkonsiliasi.** Form milestone Seleksi tidak
  punya isian "jumlah masuk", sehingga `hitungRekonsiliasi` melewatinya dan
  selisih pada tahap seleksi tidak pernah terdeteksi lewat aplikasi. Tahap
  lain (semai, kesiapan, sambung, monitoring) direkonsiliasi normal.
  Perbaikannya kecil: tambahkan satu isian "jumlah berhasil (acuan)" pada
  bagian Seleksi di `bedeng/[id]/milestone-form.tsx`.
- **Menonaktifkan akun tidak langsung memutus sesi.** Sesi berupa JWT dan
  `bacaSesi()` hanya memeriksa tanda tangannya, tidak menengok kolom `aktif`
  di database. Akun yang dinonaktifkan masih bisa dipakai **sampai token
  kedaluwarsa (maks. 12 jam)**. Bila perlu memutus akses seketika: ganti
  `AUTH_SECRET` lalu redeploy — seluruh sesi langsung batal.
  Jangan **menghapus** baris user yang sesinya mungkin masih hidup: audit log
  merujuk `user_id`, sehingga logout-nya akan gagal dengan galat foreign key.
  Nonaktifkan (`aktif = false`), jangan dihapus.
- **Layar reset sandi** — sementara lewat SQL (§6.4).
- **Migrasi otomatis saat deploy** — sekarang manual (§3.2), disengaja agar
  perubahan skema tidak pernah jalan tanpa backup.
- **Notifikasi otomatis** — memang di luar MVP (PRD §10.4).

---

*Runbook v0 — disusun saat Fase 3 selesai secara kode, sebelum produksi berdiri.
Perbarui begitu VPS, Coolify, dan bucket backup benar-benar hidup.*
