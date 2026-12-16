# Impor riwayat pemeliharaan dan rekap kerja

## Status dan akses uji

Branch gabungan `feat/impor-pemeliharaan-rekap` memuat rekonsiliasi parsial dan fitur pemeliharaan/rekap untuk review. Publikasi kode tidak berarti merge ke main, deployment, atau impor/hitung ulang data operasional. Konteks kelanjutan: [`PROJECT_CONTEXT.md`](../PROJECT_CONTEXT.md).

**Uji manual menggunakan `http://localhost:3001` — sandbox terpisah.** Sandbox berisi salinan backup dev yang sudah lulus verifikasi restore; bukan koneksi ke database dev utama atau produksi. Login memakai akun yang sama seperti dev karena akun turut disalin, tanpa membuat atau membagikan sandi baru. Login normal dan kedua halaman fitur telah diuji menggunakan akun sintetis sementara; akun dan audit pengujiannya sudah dibersihkan.

Sandbox dan akun tersebut hanya ada pada lingkungan pengujian yang telah disiapkan. Clone Git baru tidak menyertakan backup, database, akun atau credential; siapkan target uji sendiri sebelum menjalankan script sandbox.

- Database sandbox: `simbibit_uji_fitur_manual`, PostgreSQL lokal port 5433.
- Database dev utama tetap `simbibit`, aplikasi di `http://127.0.0.1:3000`.
- Jangan memakai database dev utama untuk percobaan kematian fiktif. Tombol **Simpan riwayat** benar-benar menambah riwayat pada database lingkungan yang dibuka.
- Sandbox tidak otomatis direset. Percobaan manual selanjutnya tetap tersimpan di sandbox.
- Untuk menjalankan kembali sandbox: siapkan build dengan `npm run build`, kemudian `node scripts/dev-sandbox-fitur.mjs`. Script hanya menjalankan server ke database sandbox yang sudah ada, tidak menimpa `.env.local`, tidak membuat ulang/reset database, dan tidak melakukan deploy.

## 1. Impor riwayat pemeliharaan

Menu **Pemeliharaan → Impor riwayat** (`/pemeliharaan/import`):

1. Unduh template `.xlsx`.
2. Isi tepat dua sheet; jangan menambah atau mengganti header.
3. Pilih sumber data secara eksplisit: **baseline** untuk rekonstruksi tanpa form asli, **form** untuk catatan asli.
4. Unggah dan tekan **Pratinjau**. Tahap ini tidak menulis data.
5. Periksa baris baru, identik/dilewati, penolakan/konflik, serta dampak kematian per bedeng dan tanggal.
6. Konfirmasikan dampak, lalu **Simpan riwayat**.

### Kontrak workbook

| Sheet | Satuan baris | Kolom |
|---|---|---|
| Kegiatan | Blok + tanggal | Blok; Tanggal (YYYY-MM-DD); Siram; Pupuk; Penyiangan; Pengendalian Hama; Pemangkasan; Nomor Form; Catatan |
| Kematian | Bedeng + tanggal | Blok; No. Bedeng; Tanggal (YYYY-MM-DD); Jumlah Mati; Penyebab |

- Maksimal 5 MB dan 5.000 baris data gabungan. Sheet kematian boleh kosong; workbook tanpa data ditolak.
- Tanggal berupa teks kalender nyata `YYYY-MM-DD`, bukan tanggal masa depan atau formula Excel.
- Kode blok dan nomor bedeng harus teks persis seperti master aktif, termasuk nol awal.
- Semua lima kolom kegiatan wajib **Ya** atau **Tidak** secara eksplisit. Kosong tidak diubah menjadi Tidak.
- Jumlah mati wajib bilangan bulat positif. Nol/kosong bukan kejadian yang akan dibuatkan jumlahnya.
- Nomor form boleh kosong; tidak dikarang. Tidak membuat blok, bedeng, milestone, atau kematian penggenap selisih.
- Kegiatan tidak diulang untuk setiap bedeng. Kematian dicatat sekali per bedeng/tanggal dan ditautkan ke log blok/tanggal jika tersedia, tanpa membuat log kegiatan fiktif.

### Perlindungan data

- Baris identik dengan sumber yang sama dilewati. Perbedaan kegiatan, angka, catatan atau provenance dengan data tersimpan menjadi konflik; termasuk data manual. Data tidak ditimpa otomatis.
- Duplikat kunci dalam workbook ditolak, bukan dijumlahkan. Bila ada penolakan/konflik, seluruh simpan diblokir.
- Saat simpan, server membaca dan memvalidasi ulang workbook; tidak mempercayai ID/status pratinjau dari klien.
- Penyimpanan data dan audit berada dalam satu transaksi. Audit mencatat pelaku, nama/hash berkas, sumber, ID baru, hasil dan dampak. Audit gagal berarti data ikut dibatalkan.
- Form manual, impor, dan undo pemeliharaan memakai kunci transaksi yang sama. Undo log lama ditolak bila akan menghapus kematian baru terkait melalui cascade.
- Viewer tidak boleh mengimpor, meskipun masih mempunyai tampilan form operator lama.

**Tidak tersedia undo impor pemeliharaan atau UI koreksi khusus hasil impornya pada fitur ini.** Jika data keliru, jangan mengunggah angka berbeda untuk menimpanya; perlukan penanganan/koreksi terarah dengan alasan dan jejak audit terpisah. Ini alasan uji fiktif harus dilakukan di sandbox.

Kematian historis masuk perhitungan berdasarkan tanggal aktivitas. Importer **tidak** menghitung ulang massal flag milestone lama, menutup selisih sumber 356, atau mengubah snapshot resmi. Rekonsiliasi catatan terdampak perlu ditinjau terarah terpisah.

## 2. Rekap kerja produksi dan pemeliharaan

Menu **Laporan → Rekap kerja** (`/laporan/rekap`): pilih jenis, tanggal mulai–selesai/cutoff, dan blok/semua blok, lalu **Tampilkan pratinjau**. Tersedia pratinjau HTML dan **Cetak PDF A4 landscape**.

- **Produksi:** semai/sambung dalam periode, capaian kumulatif sampai cutoff, komposisi tahap, hidup bersih, penyaluran, catatan baseline dan selisih; dikelompokkan per blok/klon.
- **Pemeliharaan:** hari kegiatan per blok/jenis, hari tanpa catatan, kematian, dan rincian kegiatan serta kematian per bedeng.
- Filter salah atau blok tak dikenal ditolak, bukan diam-diam berubah menjadi semua blok/periode lain.
- Semai/sambung dijumlahkan sebagai kejadian; kesiapan/monitoring/seleksi memakai penilaian terbaru yang relevan sampai cutoff, bukan penjumlahan semua potret.
- Klon berdasarkan kejadian sambung sebelum cutoff, bukan identitas master yang mungkin baru diketahui kemudian. Stok bedeng campuran tidak dibagi dengan proporsi rekaan dan diberi peringatan.
- Hari tanpa log berarti belum diketahui; bukan bukti kegiatan tidak dilakukan. Kematian tidak digandakan lewat jumlah jenis kegiatan atau bedeng.
- Komposisi tahap memakai formula aplikasi yang sama. **Hidup bersih** turut memperhitungkan kematian/mutasi setelah milestone; rincian tahap belum dialokasikan ulang untuk kehilangan/mutasi yang tidak memiliki atribusi tahap. Jangan menyamakan jumlah kolom tahap dengan hidup bersih tanpa membaca catatan ini.
- Kop/tanda tangan berasal dari master yang tersedia. Identitas yang tidak tersedia tidak dikarang.
- Di layar kecil, dokumen tetap selebar A4 landscape dan dapat digeser di dalam pratinjau; halaman/filter di luarnya tidak meluber.

Semua hasil diberi label **LAPORAN KERJA — TIDAK TERKUNCI**, waktu WITA, periode dan cutoff. Cetak ulang dapat berubah setelah input/koreksi historis. Pratinjau tidak menulis data; cetak PDF menulis audit cetak saja. Tidak membuat nomor resmi, tidak membuat/mengubah/membuka snapshot laporan mingguan resmi. Viewer boleh membaca dan mencetak.

## 3. Verifikasi yang sudah dilakukan

- Parser/template: **23/23** kasus lulus.
- PostgreSQL nyata: impor ulang, konflik manual, kiriman impor bersamaan, race manual/impor, payload palsu, penolakan master nonaktif, rollback saat audit SQL gagal, dan perlindungan cascade undo lulus.
- Rekap: periode/cutoff, potret terbaru, sumber/klon campuran, kematian sekali, komposisi yang sama, transaksi baca-saja, hak cetak semua peran, snapshot lama tetap utuh.
- Browser/HTTP pada database E2E terisolasi: **15/15** skenario lulus; meliputi unggah–pratinjau–simpan, reimport, konflik, penolakan action viewer, filter, PDF kedua jenis, perubahan filter mobile, dan cleanup fixture.
- PDF Chromium nyata diverifikasi sebagai A4 landscape; dokumen panjang 150 baris sintetis melewati delapan halaman, header berulang, baris terakhir dan nomor halaman diperiksa. Gambar hasil render turut diperiksa.
- Build produksi, typecheck, dan lint lulus; tersisa satu warning lama di `scripts/uji-import.ts:62`, bukan error baru.
- Regresi rekonsiliasi sebelumnya **20/20** tetap lulus; perbaikan enam berkas source/docs/tes lama tidak berubah hash.
- Review independen runtime serta penutupan delta dicatat dalam bukti privat. Kelulusan ini untuk uji lokal, bukan sertifikasi produksi.
- Data dev utama diperiksa fingerprint seluruh 21 tabel: tetap 1.547 catatan tahap dan 126 flag tersimpan. Tidak dilakukan hitung ulang flag atau perubahan data aktif.

Bukti privat: `keluaran/fitur-pemeliharaan-rekap/`; hasil akhir terperinci `HASIL_IMPLEMENTASI.md` di folder tersebut. Jangan memasukkan dump, data uji, credential, atau bukti privat ke publikasi Git.

### Perintah uji ulang lokal

```bash
npm run test:pemeliharaan
npm run test:rekap
npm run test:rekonsiliasi -- simbibit_uji_rekon_20261215_parsial --salinan-data
npm run typecheck
npm run lint
npm run build
npm run test:fitur-e2e
```

Prasyarat: dependensi proyek, Chromium, `.env.local` privat, PostgreSQL lokal, serta database uji berskema yang dipagari masing-masing skrip. `test:rekap`/`test:fitur-e2e` mengharuskan fixture mereka bersih; `test:fitur-e2e` juga memerlukan port 3001 kosong. Hentikan server sandbox milik pengujian sebelum memakai port tersebut untuk E2E. Skrip tidak otomatis membuat skema atau mereset database yang tidak kosong. Replay rekonsiliasi `--salinan-data` memerlukan salinan data privat yang tidak termasuk clone Git baru.

Database uji otomatis: `simbibit_uji_pemeliharaan_20261215`, `simbibit_uji_rekap_20261215`, dan `simbibit_uji_fitur_e2e_20261215`. Jangan menjalankan fixture terhadap dev utama/produksi. Commit, push, migrasi/aktivasi produksi dan perhitungan ulang data memerlukan keputusan terpisah.
