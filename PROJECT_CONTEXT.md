# Konteks proyek SIMBIBIT — branch gabungan

Dokumen ini adalah titik awal untuk melanjutkan pekerjaan tanpa membaca percakapan atau membuka data privat. Baca juga [README](README.md), [AGENTS](AGENTS.md), dan [PRD](docs/PRD_Persemaian_Kakao.md).

## Branch dan batas publikasi

- Branch gabungan: **`feat/impor-pemeliharaan-rekap`**.
- Basis pengembangan: `87662ef34e2e39e89fb98ed3623016f27ea69cac`.
- Branch memuat **seluruh perubahan rekonsiliasi parsial dan fitur impor pemeliharaan/rekap**, bukan hanya fitur baru. Patch rekonsiliasi sebelumnya berasal dari branch lokal `fix/rekonsiliasi-sambung-parsial` yang belum mempunyai commit tersendiri.
- Publikasi branch diminta pengguna. **Jangan merge ke `main`, mengaktifkan auto-merge, menjalankan deployment, atau menghitung ulang data operasional tanpa persetujuan terpisah.**
- Tidak ada migrasi skema baru dalam perubahan ini. Menjalankan kode baru tidak otomatis mengubah flag rekonsiliasi lama.
- Repository publik: credential, dump/backup, dokumen dan workbook lapangan, serta artefak `keluaran/` tidak disertakan. Clone baru bukan salinan database lokal.

## Arsitektur ringkas

Next.js App Router 16.2.10 dan React 19; server components/actions untuk UI serta mutasi, Drizzle ORM + PostgreSQL, ExcelJS untuk impor, Chromium/Puppeteer untuk PDF. Ini satu aplikasi, bukan frontend/backend terpisah.

- `src/app/(app)/`: halaman, form dan server action.
- `src/lib/guard.ts`: penjaga sesi/peran pada setiap permukaan server. Proxy bukan pengganti otorisasi.
- `src/db/schema.ts`: model data; `drizzle/` migrasi yang sudah ada.
- `src/lib/milestone.ts`, `koreksi.ts`, `komposisi-bedeng.ts`: perhitungan bersama.
- `src/lib/pdf.ts`: renderer PDF berantre yang dipakai ulang; jangan meluncurkan Chromium paralel tanpa batas.

Ikuti panduan Next.js yang terpasang di `node_modules/next/dist/docs/` sesuai `AGENTS.md` sebelum mengubah pola server/client atau route.

## Perubahan yang digabungkan

### 1. Rekonsiliasi sambung parsial

Acuan perhitungan incremental berbeda dari snapshot: semai/sambung diakumulasi, sementara kesiapan/monitoring/seleksi memakai potret terbaru sampai tanggal target. Sambung lanjutan dibandingkan saldo, bukan kesiapan penuh. Tanggal dan ID target mencegah pembacaan catatan sendiri/masa depan.

Normalisasi dan penjagaan konsistensi dibagi antara form, impor dan koreksi. Setelah upsert, importer merekonsiliasi **record final di dalam transaksi**, termasuk field lama yang sengaja dipertahankan, bukan hanya payload Excel.

Detail kontrak dan batas: [Perbaikan Rekonsiliasi Parsial](docs/Perbaikan_Rekonsiliasi_Parsial.md).

### 2. Impor riwayat pemeliharaan

Menu `/pemeliharaan/import` dan template `/pemeliharaan/import/template`.

- Workbook `.xlsx` maksimal 5 MB, 5.000 baris gabungan, tepat dua sheet: **Kegiatan** (blok+tanggal) dan **Kematian** (bedeng+tanggal).
- Sumber wajib dipilih `baseline` atau `form`. Nilai kegiatan Ya/Tidak eksplisit; tanggal nyata bukan masa depan; master harus dikenal dan aktif; kematian positif dan tidak dibuat dari sel kosong.
- Identik dilewati; konflik/duplikat diblokir tanpa overwrite atau penyimpanan parsial. Preview tidak menulis; commit membaca ulang workbook dan menyimpan data serta audit secara atomik.
- Form manual, impor, dan undo pemeliharaan memakai advisory lock transaksi yang sama. Undo log tidak boleh menghapus kematian yang ditautkan kemudian melalui cascade.
- Tidak tersedia undo impor atau UI koreksi khusus hasil impor. Tidak melakukan hitung ulang massal flag milestone lama.
- Pengendalian penyakit belum mempunyai kolom khusus; bila sumber memuatnya, simpan keterangannya di Catatan, bukan mengubahnya menjadi jenis kegiatan lain.

Sumber utama: `src/lib/excel/pemeliharaan.ts`, `impor-pemeliharaan.ts`, `pemeliharaan-manual.ts`, `pemeliharaan-kunci.ts`, serta route/actions pemeliharaan.

### 3. Rekap kerja produksi dan pemeliharaan

Menu `/laporan/rekap`, filter `jenis`, `mulai`, `selesai`, dan `blok` (kode atau kosong untuk semua); route `/laporan/rekap/cetak`, `html=1` untuk HTML tanpa audit cetak.

Pisahkan aktivitas periode, capaian kumulatif dan posisi sampai cutoff. Jangan SUM potret penilaian, menggandakan kematian lewat join, memakai klon master masa depan, atau menganggap hari tanpa log sebagai kegiatan tidak dilakukan. Beberapa klon dalam satu bedeng tidak dibagi dengan proporsi rekaan.

Semua angka dibaca pada snapshot transaksi repeatable-read/read-only yang sama. Formula komposisi lama digunakan ulang lewat executor opsional, bukan disalin. PDF A4 landscape berlabel **LAPORAN KERJA — TIDAK TERKUNCI**, dengan periode, waktu WITA, sumber, subtotal/total dan penanda tangan dari master yang tersedia. Cetak mencatat audit, tidak membuat/mengubah/membuka snapshot mingguan resmi.

Gunakan anchor biasa untuk unduhan biner dan PDF; prefetch Next Link dapat memicu request unduhan/audit tanpa tindakan pengguna. Pratinjau layar kecil mempertahankan lebar dokumen A4 dalam iframe yang dapat digeser; CSS print tetap terpisah.

Detail penggunaan: [Impor Pemeliharaan dan Rekap Kerja](docs/Impor_Pemeliharaan_dan_Rekap_Kerja.md).

## Pengujian dan prasyarat

Gunakan dependensi terkunci dengan `npm ci`. Isi `.env.local` sendiri dari template tanpa mempublikasikan nilainya. PostgreSQL lokal dipublikasikan pada `127.0.0.1:5433`; Chromium harus tersedia, dengan `PUPPETEER_EXECUTABLE_PATH` bila diperlukan. MinIO diperlukan untuk foto, bukan pengujian impor/rekap tanpa foto.

Database berikut **harus disiapkan dengan skema dari migrasi pada target terisolasi**, bukan diarahkan ke dev utama. Skrip tidak otomatis membuat database atau menimpa data yang tidak kosong:

| Pengujian | Target |
|---|---|
| Impor pemeliharaan | `simbibit_uji_pemeliharaan_20261215` |
| Rekap | `simbibit_uji_rekap_20261215` |
| HTTP/browser E2E | `simbibit_uji_fitur_e2e_20261215` |
| Rekonsiliasi standar | Nama eksplisit berawalan `simbibit_uji_rekon_` |

Skrip mengubah nama database hanya di dalam proses, memverifikasi loopback/port/`current_database()`, dan tidak menulis ulang `.env.local`. Fixture DB menulis ke target uji dan dibersihkan/di-rollback; sequence dapat maju. Jangan menyebutnya inspeksi baca-saja.

Folder keluaran lokal yang diperlukan tes rekap perlu tersedia pada clone baru:

```bash
mkdir -p keluaran/fitur-pemeliharaan-rekap/rekap
npm run test:pemeliharaan
npm run test:rekap
npm run test:rekonsiliasi -- simbibit_uji_rekon_contoh
npm run typecheck
npm run lint
npm run build
npm run test:fitur-e2e
```

`test:rekap` membentuk fixture JSON yang kemudian dibaca tes dokumen/UI; gunakan runner gabungan di atas, bukan menjalankan tes dokumen sendirian tanpa fixture. `test:fitur-e2e` memerlukan build sukses, database E2E bersih dan **port 3001 kosong**; jangan menghentikan server pengguna hanya untuk mengulangnya. E2E membuat akun sintetis, melakukan unggah/pratinjau/simpan, menguji action viewer dengan sesi yang berubah, memeriksa PDF/mobile dan membersihkan fixture.

Mode rekonsiliasi `--salinan-data` adalah replay opsional pada salinan privat yang dipersiapkan terpisah. Mode standar tidak memerlukan dataset operasional. Data dan output privat tidak ikut clone.

### Bukti yang telah diperoleh

Pada sumber runtime yang ditinjau: parser 23/23, rekonsiliasi standar 19/19 dan mode salinan 20/20; tes PostgreSQL untuk konflik/idempotensi/concurrency/rollback audit/cascade undo; E2E HTTP/browser 15/15; PDF nyata dua jenis dan stress 150 baris lintas delapan halaman; build/typecheck lulus, lint 0 error dengan satu warning lama `scripts/uji-import.ts:62`. Review independen dan penutupan delta mencocokkan hash sumber. Ini bukti pengujian lokal, **bukan hasil CI GitHub atau sertifikasi produksi**.

Log, hash review, PDF uji dan rincian pemeriksaan privat berada di folder ignored `keluaran/`; tidak disertakan dalam publikasi. Jika sumber berubah, lakukan verifikasi ulang dan jangan memakai verdict lama untuk hash yang berbeda.

## Sandbox manual dan data privat

`scripts/dev-sandbox-fitur.mjs` hanya menjalankan build lokal pada port 3001 ke `simbibit_uji_fitur_manual` yang **sudah ada**. Script tidak menyiapkan/mereset database. Sandbox lokal pengembang dibuat dari backup yang diverifikasi dan diperiksa terpisah; data, akun dan sandinya tidak tersedia dari clone Git.

Berkas impor lapangan yang disusun dari dokumen pemeliharaan tetap lokal, diberi penanda rekonstruksi/baseline dan belum disimpan otomatis oleh agen. Jangan menganggap tanggal rekonstruksi sebagai bukti realisasi harian, mengarang kematian/nomor form, atau menjadikan data SDM sebagai kejadian pemeliharaan.

## Batas dan pekerjaan terpisah

- Perbaikan kode tidak mengaktifkan ulang flag lama; hitung ulang data harus dibatasi target, di-backup, diaudit dan dibaca ulang dengan izin terpisah.
- Koreksi hulu belum mempropagasi seluruh rekonsiliasi hilir; jumlah masuk eksplisit tetap mempunyai makna tersendiri. UI koreksi kesiapan belum menawarkan seluruh komponen.
- Kehilangan/mutasi berlevel bedeng tidak mempunyai atribusi tranche/tahap. Hidup bersih dan rincian tahap dapat berbeda; jangan mengarang alokasi atau menyembunyikan catatan batas model.
- Pengujian overlap undo/impor dalam dua urutan lock merupakan penguatan lanjutan; perlindungan undo sekuensial dan race impor/manual sudah diuji.
- Tidak ada perubahan skema/cleanup duplikat warisan, reset/import dev utama, penyesuaian angka sumber, merge main, atau perintah deployment dalam scope publikasi branch.
- Foto/MinIO, Docker image di host produksi, dan pengaturan webhook/deployment eksternal tidak dinyatakan terverifikasi oleh tes fitur ini.
