# SIMBIBIT

Sistem Informasi Manajemen Persemaian Benih Kakao Sambung Pucuk — Desa Alebo,
Kecamatan Konda, Konawe Selatan.

Mencatat perjalanan bibit dari penerimaan benih per Delivery Order sampai serah
terima ke kelompok tani di Buton, Buton Utara, dan Pulau Kabaena, lalu
menghasilkan laporan dan dashboard untuk Kementerian Pertanian, BPSB, dan PPK.

## Yang perlu diketahui sebelum menyentuh kode

Tiga hal ini menjelaskan hampir semua keputusan desain di repo ini:

- **Paper-first.** Sumber kebenaran adalah form kertas bernomor yang
  ditandatangani supervisor (F-A Kartu Riwayat Bedeng, F-B Log Pemeliharaan,
  F-C Muat & Serah Terima). Aplikasi adalah cerminan digitalnya, bukan
  penggantinya. Karena itu keterlambatan aplikasi tidak menghentikan lapangan.
- **Operator tunggal.** Hanya satu orang menginput semuanya. Setiap fitur diuji
  dengan pertanyaan: apakah ini menambah beban satu orang tanpa imbalan setara?
  Itu sebabnya ada import Excel dan layar grid, rekonsiliasi berupa peringatan
  lunak (bukan blokir), dan tidak ada notifikasi.
- **Keluarannya dokumen.** Produk sesungguhnya adalah PDF dan Excel yang layak
  ditandatangani pejabat. Kebenaran angka, keterlacakan audit, dan kualitas
  cetak tidak boleh dikorbankan demi apa pun.

Selebihnya: [`docs/PRD_Persemaian_Kakao.md`](docs/PRD_Persemaian_Kakao.md) —
acuan tunggal, termasuk model data dan invariant.

## Menjalankan di laptop

Butuh Node 20.12+ dan Docker (untuk Postgres dan MinIO lokal).

```bash
cp .env.example .env.local   # isi nilainya
npm install
npm run db:up                # Postgres di :5433 + MinIO di :9100
npm run db:migrate
SEED_PASSWORD='sandi-kuat-anda' npm run db:seed
npm run dev
```

Buka http://localhost:3000. Akun awal: `admin`, `operator`, `ppk`, `bpsb` —
semuanya memakai `SEED_PASSWORD`. **Ganti sandinya setelah login pertama.**

## Perintah

| Perintah | Guna |
|---|---|
| `npm run dev` | Server pengembangan |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run lint` | ESLint |
| `npm run db:up` / `db:down` | Postgres + MinIO lokal |
| `npm run db:generate` | Buat berkas migrasi dari perubahan skema |
| `npm run db:migrate` | Jalankan migrasi (dipakai juga di produksi) |
| `npm run db:seed` | Master data awal. Aman diulang, butuh `SEED_PASSWORD` |
| `npm run db:cek-contoh` | **Baca-saja.** Periksa apakah data karangan pernah masuk ke database yang dituju |
| `npm run db:seed-realistis` | Data produksi contoh untuk menguji laporan. **Menghapus data transaksional** — butuh `IZINKAN_SEED_DEMO=ya` |

Skrip `scripts/uji-*.ts` adalah pemeriksaan manual per bagian (cetak, import,
rekonsiliasi, periode laporan). Jalankan dengan
`npx tsx --conditions=react-server scripts/<nama>.ts`.

## Bentuk kode

Satu deployment Next.js (App Router), bukan frontend dan backend terpisah.
Server actions menggantikan lapisan REST, jadi tidak ada tipe yang perlu
disinkronkan antar batas jaringan.

```
src/app/(app)/     halaman & server action, dikelompokkan per modul
src/lib/           logika bersama: KPI, rekonsiliasi, cetak, auth, validasi
src/db/            skema Drizzle + skrip seed
scripts/           operasional (.mjs, hanya dependency produksi) & uji manual
drizzle/           berkas migrasi
docs/              PRD, rencana pengembangan, runbook, form kertas
```

Nama tabel, rute, dan variabel berbahasa Indonesia — mengikuti istilah yang
dipakai di lapangan, supaya kode dan form kertas menyebut hal yang sama.

Otorisasi dikerjakan di `src/lib/guard.ts` pada **setiap** page dan server
action. `src/proxy.ts` hanya pemeriksaan optimistis (ada cookie atau tidak) dan
bukan lapisan keamanan.

## Deploy & perawatan

VPS Hostinger + Coolify, satu container berisi Next.js dan Chromium untuk cetak
PDF. Prosedur deploy, backup, restore, dan penanganan gangguan ada di
[`docs/Runbook.md`](docs/Runbook.md) — ditulis untuk dibaca saat sedang panik.

> Versi Next.js di repo ini punya perubahan yang mungkin berbeda dari kebiasaan.
> Baca panduan terkait di `node_modules/next/dist/docs/` sebelum menulis kode
> (lihat [`AGENTS.md`](AGENTS.md)).
