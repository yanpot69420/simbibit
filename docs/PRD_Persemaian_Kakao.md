# Product Requirements Document

# Sistem Informasi Manajemen Persemaian Benih Kakao Sambung Pucuk

**Versi:** 1.2
**Tanggal:** 20 Juli 2026
**Owner:** Kementerian Pertanian Republik Indonesia
**Kontraktor:** CV Bangun Nusa Sejahtera

---

## Daftar Isi

1. [Perubahan dari v1.1](#1-perubahan-dari-v11)
2. [Latar Belakang](#2-latar-belakang)
3. [Tujuan](#3-tujuan)
4. [Filosofi Sistem](#4-filosofi-sistem)
5. [Peran Pengguna & Hak Akses](#5-peran-pengguna--hak-akses)
6. [Model Data Inti](#6-model-data-inti)
7. [Aturan Wajib & Rekonsiliasi](#7-aturan-wajib--rekonsiliasi)
8. [Alur Kerja & Tahapan Produksi](#8-alur-kerja--tahapan-produksi)
9. [Formula & Perhitungan KPI](#9-formula--perhitungan-kpi)
10. [Komponen Aplikasi](#10-komponen-aplikasi)
11. [Modul Penyaluran](#11-modul-penyaluran)
12. [Batasan Scope: MVP vs Roadmap](#12-batasan-scope-mvp-vs-roadmap)
13. [Arsitektur Teknologi](#13-arsitektur-teknologi)
14. [Kebutuhan Non-Fungsional](#14-kebutuhan-non-fungsional)
15. [Success Metrics](#15-success-metrics)
16. [Rencana Fase Pengerjaan](#16-rencana-fase-pengerjaan)
17. [Asumsi & Pertanyaan Terbuka](#17-asumsi--pertanyaan-terbuka)
18. [Lampiran A: Data Sumber & Dokumen Lapangan](#18-lampiran-a-data-sumber--dokumen-lapangan)
19. [Lampiran B: Kapasitas Produksi & Distribusi](#19-lampiran-b-kapasitas-produksi--distribusi)
20. [Lampiran C: Riwayat Keputusan](#20-lampiran-c-riwayat-keputusan)

---

## 1. Perubahan dari v1.1

v1.2 lahir dari review kesesuaian sistem terhadap **use case operator tunggal**, ditambah data kapasitas produksi & distribusi yang baru tersedia.

### 1.1 Penyederhanaan untuk operator tunggal

| # | Perubahan | Alasan |
|---|---|---|
| 1 | **Import Excel/CSV + layar grid** untuk entry massal | Entry baseline 302 bedeng turun dari ±25 jam jadi ±3 jam |
| 2 | Rekonsiliasi jadi **peringatan lunak**; blokir keras hanya di BAST | Blokir keras tanpa jalur eskalasi mendorong operator mengarang angka |
| 3 | **Notifikasi sistem dihapus** dari MVP | Redundan — operator login tiap hari dan sudah punya daftar tunggakan |
| 4 | Foto jadi **opsional/berbasis sampel** + unggah massal | 600+ foto manual tidak realistis untuk satu orang |
| 5 | Aturan koreksi 3 hari **tidak berlaku untuk data baseline** | Mencegah operator terkunci dari datanya sendiri saat entry massal |
| 6 | **Satu** dashboard pemeriksa (dua bagian), bukan dua dashboard | Pemeriksa datang sesekali; dua layar = dua kali beban rawat |
| 7 | Survival rate diperjelas untuk data baseline | Jumlah awal disemai tidak diketahui untuk bedeng existing |
| 8 | Ditambah **dashboard corong (funnel)** | Menampilkan proyeksi capaian sejak dini, bukan kejutan di Desember |

### 1.2 Data baru & konsekuensinya

| Area | v1.1 | v1.2 |
|---|---|---|
| Target salur | belum dikonfirmasi | **2 juta bibit tersalur** s.d. Desember 2026 |
| Armada | 3 truk | **5 truk** |
| Rute feri | asumsi Torobulu–Tampo (lambat) | **Amolengu–Labuan**: 2 kapal, tiap 1,5 jam, muat 6 truk |
| Pematangan | tidak diketahui | **2 bulan** pasca sambung → siap salur |
| Kapasitas sambung | tidak diketahui | **60 penyambung** |
| Trip ↔ kelompok tani | belum ditentukan | **1 trip = 1 kelompok tani** |
| Susut perjalanan | diusulkan dicatat | **Tidak dicatat** (keputusan pemilik proyek) |
| BAST penerima | belum ditentukan | **Ketua kelompok tani + saksi perangkat desa** |
| Arsitektur | Bun + Elysia + React/Vite, **dua deployment** | **Next.js satu deployment**; Eden Treaty & lapisan REST dihapus |

---

## 2. Latar Belakang

Sistem ini mendigitalisasi proses operasional Persemaian Benih Kakao Sambung Pucuk — dari penerimaan dan penyemaian benih hingga serah terima bibit kepada kelompok tani penerima. Tujuannya bukan sekadar mencatat, melainkan menghasilkan laporan dan dashboard yang kredibel serta profesional bagi Kementerian Pertanian, Balai Pengawasan dan Sertifikasi Benih (BPSB), dan Pejabat Pembuat Komitmen (PPK).

Lokasi produksi berada di **Desa Alebo, Kecamatan Konda, Konawe Selatan**, tersebar di blok berpapan nama **A hingga H** (total **302 bedeng**). Setiap bedeng memiliki papan yang mendeskripsikan nomor bedeng, varietas/klon, jumlah, dan tanggal sambung. Struktur papan lapangan ini menjadi dasar kerangka data sistem.

### 2.1 Skala & jadwal

| Aspek | Angka |
|---|---|
| Total populasi bibit | **±2 juta** (100 rb siap salur, 700 rb siap sambung, 1,2 juta siap sambung Agustus) |
| Target tersalur | **2 juta** s.d. Desember 2026 |
| Mulai penyambungan | **Akhir Juli 2026** |
| Pematangan pasca sambung | **2 bulan** |
| Penyaluran perdana | **Agustus 2026** (100 rb yang sudah siap) |
| Penyaluran utama | **Oktober–Desember 2026** |
| Tenaga penyambung | **60 orang** |
| Armada | **5 truk Mitsubishi Fuso**, ±8.000 bibit/trip |
| Tujuan | Kelompok tani di **Buton, Buton Utara, Pulau Kabaena** |
| Varietas | Batang bawah **F1 Hybrida**; klon entres **MCC 02** & **Sulawesi 2** |

> **Temuan kapasitas (Lampiran B):** dengan parameter di atas, capaian realistis s.d. Desember adalah **±1,39 juta bibit (±70% target)**. Pembatasnya adalah **kapasitas penyambungan**, bukan armada. Menambah ±15 penyambung menaikkan capaian ke ±1,7 juta — batas atas yang ditentukan populasi.

---

## 3. Tujuan

- Mendigitalisasi seluruh proses persemaian dan mengurangi pencatatan manual.
- Memonitor progres produksi dan tingkat keberhasilan sambung pucuk **per klon**.
- Menyediakan histori dan audit trail untuk setiap batch bibit sejak Delivery Order asalnya.
- Mempermudah pelaporan resmi mingguan kepada Kementerian Pertanian, BPSB, dan PPK.
- Memonitor **realisasi penyaluran** terhadap target kontrak, **beserta proyeksinya**, sehingga selisih terhadap target terlihat sejak dini.

---

## 4. Filosofi Sistem

- **Paper-first** — orang lapangan bukan pengguna aplikasi. Pencatatan primer dilakukan di form kertas bernomor; form kertas adalah sumber kebenaran, aplikasi adalah cerminan digitalnya.
- **Single-operator** — hanya satu operator (PIC kontraktor sekaligus operatornya sendiri) yang login dan menginput data. **Setiap keputusan desain diuji dengan pertanyaan: "apakah ini menambah beban satu orang tanpa imbalan setara?"**
- **Output-oriented** — nilai utama sistem adalah laporan dan dashboard yang meyakinkan pejabat.
- **Terpusat & terkoneksi** — input dari satu lokasi berkoneksi; offline-first tidak termasuk MVP.

---

## 5. Peran Pengguna & Hak Akses

### 5.1 Peran teknis (akun login)

| Peran | Hak akses |
|---|---|
| **Admin teknis** | Kelola akun, master data, konfigurasi, backup. Bukan pengguna harian. |
| **Operator** | Satu-satunya pengguna harian: input semua data, buat koreksi, cetak laporan & BAST. |
| **Viewer (pemeriksa)** | **Baca-saja** untuk PPK/Kementerian dan BPSB. Minimal satu akun per instansi. |

### 5.2 Peran label (tanpa login, dari master personel)

| Peran | Fungsi dalam laporan |
|---|---|
| **Manager** | Penanda "Mengetahui/Disetujui" di halaman rekap. |
| **Supervisor** | Tercetak sebagai "Dicatat oleh" pada bagian data blok terkait. |

Operator **tidak muncul** di laporan resmi, tetapi **selalu tercatat sebagai penginput di audit log internal**. Integritas laporan bersandar pada form kertas yang ditandatangani supervisor sungguhan.

### 5.3 Dashboard pemeriksa

**Satu** dashboard baca-saja dengan dua bagian berlabel jelas:

- **Realisasi & Kontrak** (fokus PPK/Kementerian) — realisasi penyaluran, proyeksi capaian, rekap BAST per kabupaten/kelompok tani.
- **Mutu & Ketertelusuran** (fokus BPSB) — asal benih per DO, klon entres, success rate per klon, catatan pemeriksaan/sertifikasi.

---

## 6. Model Data Inti

| Entitas | Isi & sifat |
|---|---|
| **Blok** | Master blok A–H. Statis. |
| **Bedeng** | No. bedeng, blok, klon entres, tanggal sambung (selesai), status tahap. 302 bedeng. |
| **MasterVarietas** | Varietas dengan **tipe**: batang bawah (*F1 Hybrida*), klon entres (*MCC 02*, *Sulawesi 2*). |
| **PenerimaanBenih** | Hulu rantai audit: No. DO, tanggal terima, jumlah pesan, **refraksi**, jumlah diterima. |
| **Batch** | Asal-usul bibit: merujuk DO asal, jumlah awal, tanggal semai, `sumber_data`. |
| **CatatanTahap (Milestone)** | Per bedeng per kejadian: tanggal, jml_masuk, jml_keluar, jml_mati/gagal, alasan, foto, status, supervisor, no. form, `sumber_data`, **flag `selisih_belum_dijelaskan`**. |
| **LogPemeliharaan** | Log berulang (tahap 2 & 6): tanggal, kegiatan, catatan, kematian opsional. Tanpa rekonsiliasi. |
| **PerpindahanBibit** | Sortir/pindah antar bedeng: asal, tujuan, jumlah, tanggal. |
| **Koreksi** | Record koreksi ber-alasan: nilai lama→baru, alasan, waktu. Permanen. |
| **MasterPersonel** | Nama, jabatan (Manager/Supervisor/petugas sambung), blok tanggung jawab. |
| **KelompokTani** | Nama kelompok, **ketua**, desa/kecamatan, kabupaten, target alokasi. Dapat ditambah kapan saja oleh operator. |
| **Trip / SuratJalan** | Tanggal, armada (Fuso 1–5), **koridor** (Amolengu–Labuan / Kabaena), kelompok tani tujuan, muatan. |
| **BAST (Distribusi)** | No BAST, tanggal, kelompok tani, **ketua penerima**, **saksi perangkat desa**, status (draft/terbit/batal+alasan), scan ttd. |
| **AlokasiBAST** | Many-to-many: jumlah per batch per BAST. |
| **AuditLog** | Perubahan data, login/akses, cetak/export laporan. |

---

## 7. Aturan Wajib & Rekonsiliasi

### 7.1 Invariant

- **1 bedeng = 1 klon entres.** Satu bedeng seragam pada satu klon. Boleh berisi >1 batch; asal-usul terlacak lewat `PerpindahanBibit`.
- **Jumlah bibit dicatat di `CatatanTahap`, bukan di `Batch`.**
- **Setiap sortir/pindah** dicatat di `PerpindahanBibit`.
- **Penerimaan benih dihitung dari butir diterima (termasuk refraksi).**
- **Nomor BAST tidak didaur ulang.** BAST batal tetap tersimpan dengan alasan.

### 7.2 Rekonsiliasi — peringatan lunak, bukan blokir

Rumus: `masuk milestone-N = keluar milestone sebelumnya − Σ kematian di log antara ± koreksi resmi`

| Situasi | Perlakuan sistem |
|---|---|
| Selisih pada milestone produksi | **Peringatan lunak.** Record tetap tersimpan dengan flag `selisih_belum_dijelaskan`; muncul di daftar tunggakan operator dan di laporan rekonsiliasi. |
| Jumlah pada BAST melebihi stok siap salur | **Blokir keras.** Konsekuensinya barang fisik — tidak boleh menyerahkan bibit yang tidak ada. |
| Log pemeliharaan (tahap 2 & 6) | Tidak tunduk rekonsiliasi. Kematian di log diagregasi jadi penjelasan penyusutan di milestone berikutnya. |

> **Alasan perubahan dari v1.1:** operator tunggal tidak punya jalur eskalasi. Blokir keras memaksa dia mengarang angka agar pekerjaan bisa jalan — persis kebalikan dari tujuannya. Selisih yang **terlihat dan diakui** lebih kredibel di mata BPSB daripada angka rapi yang dipaksakan.

---

## 8. Alur Kerja & Tahapan Produksi

**Form kertas (lapangan) → Operator input ke aplikasi → Dashboard & laporan resmi.**

Alur **boleh berputar**: bibit "perlu perawatan" pada seleksi kembali ke pemeliharaan lalu diseleksi ulang.

| Tahap | Jenis | Data utama |
|---|---|---|
| 1. Penyemaian benih | Milestone | Tanggal, batch, DO asal, jumlah, media tanam, bedeng. |
| 2. Pemeliharaan bibit awal | **Log** | Tanggal, kegiatan, catatan, kematian opsional. |
| 3. Persiapan batang bawah | Milestone (snapshot) | Tinggi & diameter, jumlah siap / belum siap. Tidak mengubah populasi. |
| 4. Sambung pucuk | Milestone | Klon entres, asal entres + no. sertifikat (teks), jumlah disambung, sisa tak disambung + alasan, metode, petugas, foto opsional. |
| 5. Monitoring keberhasilan | Milestone | Jumlah berhasil/gagal, penyebab (H+14 s.d. H+21). |
| 6. Pemeliharaan pasca sambung | **Log** | Siram, pupuk, penyiangan, hama, pemangkasan, kematian opsional. |
| 7. Seleksi bibit | Milestone | Jumlah layak / perlu perawatan / reject + alasan. Pemeriksaan BPSB dicatat ringkas di sini. |
| 8. Distribusi / serah terima | Milestone | Merujuk BAST & trip (§11). |

### 8.1 Aturan record Sambung (tahap 4)

- **Satu bedeng = satu record sambung**, diinput saat bedeng selesai disambung.
- **Tanggal sambung = tanggal selesai** (acuan monitoring). Tanggal mulai opsional.
- Jumlah disambung = total seluruh bedeng, digabung dari semua hari.
- **Sisa batang bawah yang tidak jadi disambung wajib dicatat + alasan.**
- Jika entres satu klon habis di tengah bedeng, sisa **menunggu kiriman klon yang sama**.

### 8.2 Jadwal monitoring

Sistem menghitung otomatis jendela **H+14 s.d. H+21** dari tanggal sambung. Karena jendela selebar 7 hari, satu kali monitoring cukup untuk seluruh bedeng selama penyambungan rampung dalam ±1 minggu. Jatuh tempo muncul di **daftar tunggakan** (bukan notifikasi — lihat §10.4).

---

## 9. Formula & Perhitungan KPI

- **Success rate sambung** (per bedeng/batch) = berhasil pada monitoring H+14–21 ÷ jumlah disambung × 100%.
- **Success rate agregat** = Σ berhasil ÷ Σ disambung (**tertimbang**, bukan rata-rata persentase antar bedeng).
- **Success rate per klon** — dipecah untuk MCC 02 dan Sulawesi 2.
- **Survival rate** = bibit hidup terkini ÷ jumlah benih **disemai** × 100%.
  - ⚠️ **Hanya dihitung untuk batch pasca go-live.** Untuk bedeng baseline, jumlah awal disemai tidak diketahui (angka yang tersedia adalah jumlah sekarang, bukan jumlah semai). Bedeng baseline ditampilkan sebagai *"tidak tersedia — data baseline"*, bukan diisi angka karangan.
- **Realisasi penyaluran** = Σ bibit diserahterimakan (BAST sah) ÷ target kontrak × 100%.

### 9.1 Dashboard corong (funnel)

Selain realisasi, dashboard menampilkan corong dengan **angka aktual dan proyeksi** di tiap tahap:

```
Populasi → Siap sambung → Disambung → Berhasil sambung → Lolos seleksi → Siap salur → Tersalur
```

Proyeksi dihitung dari kapasitas sambung berjalan, success rate aktual, dan kapasitas armada. Tujuannya: **selisih terhadap target terlihat sejak Oktober**, bukan jadi kejutan di laporan akhir Desember.

### 9.2 Cutoff & snapshot

Laporan mingguan memakai **cutoff tanggal aktivitas** (bukan tanggal input). Angka minggu berjalan **terkunci saat laporan dicetak** (snapshot tersimpan) agar laporan yang sudah diserahkan tidak berubah diam-diam.

---

## 10. Komponen Aplikasi

### 10.1 Form Kertas Lapangan (3 formulir)

Kolom form persis sama dengan field aplikasi. Header form = **replika papan bedeng** agar penyalinan tanpa berpikir.

| Kode | Form | Satuan | Penomoran |
|---|---|---|---|
| **F-A** | **Kartu Riwayat Bedeng** | per bedeng, seumur siklus | mengikuti bedeng: `KB-A-07` |
| **F-B** | **Log Pemeliharaan** | per blok, per minggu | urut pre-printed: `F-B-0137` |
| **F-C** | **Muat & Serah Terima** | per trip | urut pre-printed: `F-C-0042` |

**F-A menggabungkan enam pencatatan per-bedeng** yang sebelumnya terpisah — semai, kesiapan batang bawah, sambung, monitoring, seleksi, dan mutasi — karena semuanya membicarakan bedeng yang sama secara berurutan. Satu kartu berisi riwayat lengkap satu bedeng.

Keuntungannya bukan sekadar hemat kertas:

- **Riwayat satu bedeng terbaca dalam satu lembar.** Saat pemeriksa BPSB meminta riwayat bedeng tertentu, cukup diserahkan satu kartu — tidak perlu memburu lembar dari beberapa buku.
- **Header ditulis sekali**, bukan disalin ulang tiap tahap — menghapus sumber kesalahan ketik yang paling sering.
- Supervisor mengetahui posisi tahap sebuah bedeng hanya dengan melihat kartunya.

Setiap bagian kartu memiliki **kotak "□ diinput, tgl ___"** sehingga operator tahu bagian mana yang sudah masuk aplikasi.

F-B tidak digabung ke kartu karena 302 kartu tidak mungkin diisi harian — bentuknya lembar tally per blok. F-C berada di konteks berbeda (dermaga, kelompok tani, BAST) sehingga berdiri sendiri.

**Tautan audit kertas↔digital:** setiap record digital merujuk **nomor kartu + nama bagian** (mis. `KB-A-07 / Sambung`) untuk F-A, atau nomor form urut untuk F-B dan F-C.

**Bahan & penyimpanan:** F-A dicetak pada **kertas karton tebal** dan disimpan dalam map per blok di saung — bukan digantung di bedeng terkena hujan. Kartu lanjutan disediakan bila bagian Seleksi/Mutasi penuh (`KB-A-07 hal. 2`).

### 10.2 Input Cepat & Entry Massal (Operator)

Tiga mode input, semuanya wajib ada di MVP:

| Mode | Untuk apa |
|---|---|
| **Form per-record** | Milestone harian (sambung, monitoring, seleksi). Urutan field mengikuti form kertas, dukung tab-enter, minim klik. |
| **Layar grid** | Log pemeliharaan: satu blok = satu tabel, bedeng sebagai baris. **Hanya isi bedeng yang ada kematian** — tidak perlu isi baris nol. |
| **Import Excel/CSV** | Master bedeng dan posisi baseline. Template unduhan disediakan; validasi sebelum commit; pratinjau selisih sebelum simpan. |

Field **tanggal aktivitas** terpisah dari **waktu input** (default hari ini, bisa mundur).

**Daftar tunggakan** di beranda operator menggantikan fungsi notifikasi: bedeng jatuh tempo monitoring, form belum diinput, selisih belum dijelaskan, trip terjadwal.

### 10.3 Kebijakan Koreksi

| Jenis data | Batas koreksi |
|---|---|
| Data ber-form sejak go-live | **3 hari** setelah input, oleh operator. Lewat itu tetap boleh dengan alasan wajib (masuk audit log). |
| Data `baseline` | **Bebas dikoreksi** sampai Fase 1 ditutup, lalu dibekukan sekaligus dengan penanda "baseline terkunci per [tanggal]". |

### 10.4 Dashboard & Laporan Output

Rekap produksi, success rate (agregat & per klon), survival rate, realisasi penyaluran, dan **corong proyeksi** (§9.1). Laporan rekonsiliasi menampilkan seluruh koreksi dan selisih belum dijelaskan. Export **PDF** dan **Excel**.

> **Notifikasi sistem (email/WA/push) tidak termasuk MVP.** Dengan satu operator yang login setiap hari, daftar tunggakan sudah menjalankan fungsi yang sama tanpa biaya infrastruktur pengiriman.

### 10.5 Alur Form & Dokumentasi Foto

**Pengiriman data dari lapangan ke operator.** Karena Kartu Riwayat Bedeng (F-A) tetap tinggal di lapangan sepanjang siklus, kartu fisik tidak bisa diantar ke operator setiap hari. Alurnya:

1. Supervisor mengisi bagian yang relevan pada kartu dan **menandatanganinya**.
2. Supervisor **memotret bagian yang baru diisi** dan mengirimnya via **WhatsApp** ke operator — kanal yang memang sudah dipakai untuk foto dokumentasi.
3. Operator menginput hari itu juga, lalu mencentang **□ diinput** saat kartu fisik dikumpulkan.
4. Kartu fisik dikumpulkan berkala untuk diarsipkan per blok.

Foto WhatsApp yang bertanggal berfungsi sebagai **cadangan bukti** bila kartu fisik rusak atau hilang. F-B dan F-C tetap diserahkan fisik karena selesai sekali pakai.

**Dokumentasi foto kegiatan:**

- Foto bersifat **opsional dan berbasis sampel** — bukan wajib per bedeng. Panduan: beberapa bedeng representatif per blok per tahap, atau saat ada kejadian khusus (serangan hama, kegagalan massal).
- **Unggah massal** dengan konvensi nama file (mis. `A-07_sebelum.jpg`) untuk penautan otomatis ke bedeng.
- Kompresi sisi klien sebelum unggah.

---

## 11. Modul Penyaluran

### 11.1 Master & alur

- **Master Kelompok Tani** — nama kelompok, **ketua**, desa/kecamatan, kabupaten, target alokasi. **Dapat ditambah operator kapan saja** (jumlah kelompok belum final; menyesuaikan CPCL).
- **Trip pengiriman** — **1 trip = 1 kelompok tani**. Tanggal, armada (Fuso 1–5), koridor, muatan (alokasi per batch) → cetak **surat jalan**.
- **BAST per kelompok tani** — nomor, tanggal, jumlah per batch (many-to-many), status (draft/terbit/batal+alasan), scan ttd.
- **Dashboard penyaluran** — target vs realisasi per kabupaten & kelompok, stok siap salur, **kalender trip berbasis jadwal feri**.

Susut bibit selama perjalanan **tidak dicatat** (keputusan pemilik proyek) — jumlah di surat jalan sama dengan jumlah di BAST.

### 11.2 Koridor & kalender trip

| Koridor | Tujuan | Jadwal feri | Siklus |
|---|---|---|---|
| **Amolengu–Labuan** | Buton & Buton Utara | 2 kapal, tiap 1,5 jam, 4–5 PP/hari, muat 6 truk | ±1,5 hari/trip |
| **Kabaena** | Pulau Kabaena | **3×/minggu, hari tertentu** | ±2,5 hari/trip |

Kalender trip di aplikasi **menjangkar pada jadwal feri**, bukan pada kesiapan gudang. Hari keberangkatan feri Kabaena ditandai khusus karena menjadi batas penjadwalan.

### 11.3 Format BAST

Didesain sendiri (tanpa template baku Kementerian). Blok tanda tangan:

| Pihak | Isi |
|---|---|
| Pihak Pertama | Perwakilan pelaksana/kontraktor |
| Pihak Kedua | **Ketua kelompok tani** penerima |
| Saksi | **Perangkat desa** |
| Mengetahui | Sesuai kebutuhan PPK |

Kerangka layout mengikuti pola BAST referensi: nomor BA, tanggal, para pihak, paragraf pernyataan, grid tanda tangan + stempel.

---

## 12. Batasan Scope: MVP vs Roadmap

| MVP (dikerjakan sekarang) | Roadmap (versi berikutnya) |
|---|---|
| Master Blok–Bedeng–Batch + MasterVarietas | **Notifikasi otomatis** (email/WA) |
| PenerimaanBenih per Delivery Order | Inventory material (pupuk, polybag, dll.) |
| Form kertas (F-A, F-B, F-C) | QR Code per bedeng |
| **Import Excel + layar grid + form per-record** | Tracking histori per-bibit |
| Milestone + rekonsiliasi lunak + log pemeliharaan | Dashboard GIS peta blok |
| Perpindahan bibit + koreksi resmi | Mobile app native |
| Dashboard success rate per klon + **corong proyeksi** | AI prediksi keberhasilan sambung |
| Modul Penyaluran (kelompok tani, trip, BAST) | Integrasi dashboard Kementerian |
| Laporan mingguan PDF/Excel + cetak BAST | SumberEntres penuh + label BPSB terstruktur |
| Satu dashboard view-only PPK & BPSB | Auto-GPS & tanda tangan digital |

---

## 13. Arsitektur Teknologi

Aplikasi dibangun sebagai **satu deployment** (monolit Next.js), bukan backend dan frontend terpisah.

**Alasan:** dengan satu operator dan volume data kecil, batas jaringan antara frontend dan backend hanya menambah lapisan yang harus dijaga — CORS, sinkronisasi tipe, dua build, dua service di Coolify — tanpa imbalan setara. Server actions menghapus kebutuhan lapisan REST API sepenuhnya, sehingga tidak ada lagi tipe yang perlu disinkronkan antar batas. Performa bukan pertimbangan: 302 bedeng dengan satu pengguna tidak akan menekan stack manapun.

| Lapisan | Teknologi | Catatan |
|---|---|---|
| **Hosting** | VPS Hostinger KVM 2 (Singapore) — 2 vCPU, 8 GB RAM, 100 GB NVMe | |
| **Orkestrasi** | Coolify (PaaS self-hosted) — deploy git-push, SSL otomatis, backup | **satu service**, bukan dua |
| **Aplikasi** | **Next.js (App Router) + TypeScript** | Server actions menggantikan REST API |
| **UI** | React + Tailwind + shadcn/ui | komponen disalin ke repo, tanpa kunci vendor |
| **Tabel & grid** | TanStack Table | untuk layar grid entry massal (§10.2) |
| **Validasi** | Zod | dipakai bersama server actions dan form |
| **ORM** | Drizzle | dipertahankan dari keputusan sebelumnya |
| **Database** | PostgreSQL | |
| **Autentikasi** | bcrypt + JWT (`jose`) di cookie httpOnly | ~100 baris sendiri, tanpa pustaka auth. Alasan sama dengan pemilihan satu deployment: tiga peran dan satu pengguna harian tidak menuntut kerangka kerja, dan kode yang bisa dibaca utuh lebih mudah dirawat PIC setelah serah terima |
| **Cetak PDF** | Puppeteer (headless Chrome), HTML→PDF | fidelitas tertinggi untuk BAST & laporan resmi |
| **Excel** | ExcelJS | export laporan + parsing import baseline (§10.2) |
| **Storage** | Object storage S3-compatible | foto dokumentasi |

### 13.1 Catatan penerapan

- **Chromium di dalam image.** Puppeteer memerlukan Chromium terpasang di container; ukuran image bertambah ±400 MB. Render PDF dijalankan **berantre, bukan paralel** — RAM 8 GB dipakai bersama Coolify dan Postgres.
- **Build di VPS.** Build Next.js pada 2 vCPU memakan ±3–6 menit. Bila build kehabisan memori, naikkan `NODE_OPTIONS=--max-old-space-size`.
- **Pasca serah terima.** VPS/Coolify dipegang PIC kontraktor. Satu service, satu berkas variabel lingkungan, satu aliran log — sengaja dipilih agar PIC non-developer bisa merawatnya, dan agar developer pengganti mudah dicari.

---

## 14. Kebutuhan Non-Fungsional

- **Platform:** responsive web (desktop untuk operator; laporan ramah tablet untuk pemeriksa).
- **Keamanan:** RBAC 3 peran (§5), audit log (perubahan data + login/akses + cetak laporan), enkripsi password, manajemen sesi.
- **Performa:** waktu muat < 3 detik. Volume baris kecil (302 bedeng × puluhan record); bottleneck sebenarnya adalah kecepatan input operator dan volume foto.
- **Foto:** kompresi sisi klien + unggah massal (§10.5).
- **Ketersediaan & backup:** pemeriksa bisa memeriksa kapan saja → sistem harus selalu siap. **Backup offsite wajib** (S3 eksternal di luar disk VPS), dengan retensi dan uji restore terjadwal.
- **Ketertelusuran sumber data:** setiap record milestone/batch ditandai **`sumber_data: baseline | form`**. Data baseline (produksi sebelum sistem ada, tanpa form pendukung) dibedakan dari data ber-form bertanda tangan. Laporan mencantumkan cutoff go-live; klaim audit trail penuh berlaku sejak go-live.

---

## 15. Success Metrics

- 100% aktivitas lapangan (via form kertas) terekap secara digital sejak go-live.
- Success rate sambung terhitung otomatis (agregat & per klon) dan dapat diaudit.
- Laporan resmi mingguan dapat dicetak < 5 menit.
- Setiap batch memiliki histori tahap yang balance **atau selisih yang terdokumentasi alasannya** — sejak go-live; data baseline ditandai terpisah.
- Realisasi **dan proyeksi** penyaluran terpantau terhadap target kontrak sejak Oktober.
- **Entry baseline 302 bedeng selesai dalam ±3 jam kerja** melalui import (bukan berhari-hari).

---

## 16. Rencana Fase Pengerjaan

> Rincian lengkap — lingkup, kriteria selesai per fase, jalur minimum bila terlambat — ada di **`Rencana_Pengembangan.md`**. Tabel di bawah hanya ringkasannya.

| Fase | Waktu | Isi | Kriteria selesai utama |
|---|---|---|---|
| **0. Fondasi & kesiapan lapangan** | 20–31 Juli | Cetak & bagikan form kertas, skema database, infrastruktur, deploy kosong | Form di tangan supervisor sebelum penyambungan; backup teruji restore |
| **1. Cetak BAST & serah terima** | 1–15 Agustus | Auth, master data, trip, surat jalan, cetak BAST | Satu BAST asli dicetak & dipakai pada trip nyata |
| **2. Input produksi & baseline** | 16 Agu–5 Sep | Import 302 bedeng, milestone, log grid, koreksi, rekonsiliasi lunak | Tunggakan nol; input harian < 45 menit |
| **3. Laporan & dashboard** | 6–30 September | Laporan mingguan, KPI per klon, corong, dashboard pemeriksa | Laporan mingguan pertama terkirim ke PPK |
| **4. Penyaluran skala penuh** | 25 Sep–20 Okt | Kalender trip, dashboard penyaluran, stok siap salur | Satu minggu penuh penyaluran tanpa catatan manual paralel |
| **5. Masa salur & serah terima** | 21 Okt–31 Des | Pendampingan, perbaikan, laporan akhir, serah terima | PIC berhasil restore backup sendiri |

**Perubahan urutan dari rencana sebelumnya:** cetak BAST dinaikkan dari Fase 3 ke **Fase 1**, karena penyaluran perdana 100 ribu bibit jatuh di Agustus dan kualitas cetak PDF adalah risiko teknis yang belum teruji.

**Catatan kritis:**
- ⚠️ **Cetak BAST & laporan dibangun lebih dulu, mendahului modul input.** Cetakan adalah produk sesungguhnya dari sistem ini, dan kualitas PDF adalah satu-satunya risiko teknis yang belum teruji. Bila pendekatan cetak ternyata tidak menghasilkan dokumen yang layak ditandatangani pejabat, hal itu harus ketahuan di **Juli**, bukan Oktober saat truk sudah berjalan. Prototipe BAST + satu laporan mingguan dengan data contoh menjadi keluaran pertama Fase 0/1.
- Produksi sudah berjalan sejak Desember 2025 → **entry data baseline** (302 bedeng, 3 kohort) dikerjakan operator lewat import Excel di Fase 1.
- **Penyaluran perdana 100 ribu bibit jatuh di Agustus**, bersamaan dengan Fase 1. Modul BAST minimal (cetak + catat) harus sudah bisa dipakai saat itu, mendahului Fase 3 — atau 13 trip pertama dicatat manual lalu di-import belakangan.
- ⚠️ **Sumber daya pengembangan belum tercantum.** PRD ini belum menyebut siapa yang membangun sistem (tim internal / vendor / berapa orang). Timeline Agustus–Oktober hanya valid bila ada kapasitas pengembangan yang memadai — perlu dilengkapi.

---

## 17. Asumsi & Pertanyaan Terbuka

| Item | Status |
|---|---|
| **Laju sambung per orang** | **Asumsi: 300 sambungan/orang/hari, 6 hari kerja.** Seluruh proyeksi Lampiran B memakai angka ini. Perlu diverifikasi — pengaruhnya besar (±320 ribu bibit antara skenario 300×6 dan 350×7). |
| **Yield keseluruhan** | Asumsi 85% (success sambung × lolos seleksi). Akan digantikan angka aktual begitu monitoring pertama masuk. |
| **Hari keberangkatan feri Kabaena** | 3×/minggu, hari belum diketahui. Dibutuhkan untuk kalender trip. |
| **Sumber daya pengembangan** | Siapa yang membangun sistem — belum tercantum (§16). |
| **Target salur vs kapasitas** | Target 2 juta, kapasitas realistis ±1,39 juta. **Perlu dibicarakan dengan PPK** (lihat Lampiran B). |
| **Alokasi per kabupaten** | Proporsi Buton / Buton Utara / Kabaena belum ditentukan; memengaruhi pembagian truk per koridor. |
| **Klon per kelompok/BAST** | Bolehkah satu BAST memuat campuran MCC 02 & Sulawesi 2? |
| **Proporsi target per klon** | Target MCC 02 vs Sulawesi 2. |
| **Sertifikasi entres** | Terbit sekaligus atau terpisah per klon? |
| **SumberEntres terstruktur** | Ditunda; MVP simpan teks + no. sertifikat. Perubahan aditif bila BPSB meminta. |
| **Laporan baku BPSB** | Format laporan mutu yang harus dicetak sistem. |
| **Pelabelan sumber data** | Perlakuan `baseline` vs `form` di mata PPK/BPSB — konfirmasi agar tidak jadi kejutan. |
| **UAT** | Siapa penguji/penerima dari PPK & kapan. |

---

## 18. Lampiran A: Data Sumber & Dokumen Lapangan

### 18.1 Rantai pasok benih

| Item | Keterangan |
|---|---|
| Produsen benih | **PT Perkebunan Hasfarm Sukokulon** — Benih Kakao **F1 Hybrida** |
| Pembelian melalui | **PT Berkah Tani Sultra**, Kendari |
| Contoh PO | `2025/PHS-SO-BK/XII/099` (12 Des 2025) — 100.000 butir @ Rp1.300, franko Bandara Haluoleo |
| Pola pengiriman | Bergelombang per Delivery Order. Contoh `DO-…/099-1` (17 Des 2025): 18.000 butir + **refraksi 2,5%** (450) = **18.450 butir** |

**Refraksi** adalah kelebihan kirim di atas jumlah pesanan. Jumlah disemai dihitung dari **butir diterima** (termasuk refraksi). Karena itu `PenerimaanBenih` menyimpan tiga angka terpisah: jumlah pesan, refraksi, jumlah diterima.

### 18.2 Posisi baseline (Juli 2026)

| Kohort | Jumlah | Posisi |
|---|---|---|
| Siap salur | ±100.000 | Tahap 7 selesai — **disalurkan Agustus** |
| Siap sambung | ±700.000 | Tahap 3 — **disambung mulai akhir Juli** |
| Pemeliharaan semai awal | ±1.200.000 | Tahap 2 — **siap sambung Agustus** |
| **Total** | **±2.000.000** | |

### 18.3 Blok & bedeng

Blok **A–H**, total **302 bedeng**. Rincian per blok belum pasti — pembagian sementara **6 blok × 38 + 2 blok × 37**, dikoreksi saat import baseline. Rata-rata ±6.600 bibit/bedeng.

---

## 19. Lampiran B: Kapasitas Produksi & Distribusi

### 19.1 Parameter

| Parameter | Nilai |
|---|---|
| Populasi | 2.000.000 bibit |
| Target tersalur | 2.000.000 s.d. Desember 2026 |
| Penyambung | 60 orang |
| Laju sambung | **300/orang/hari, 6 hari/minggu** *(asumsi — §17)* |
| Pematangan pasca sambung | 2 bulan |
| Armada | 5 truk × 8.000 bibit/trip |
| Yield keseluruhan | 85% *(asumsi)* |

### 19.2 Jendela penyambungan

Bibit butuh 2 bulan pasca sambung. Agar bisa dikirim sebelum 31 Desember, **penyambungan terakhir harus selesai akhir Oktober**.

**Jendela sambung: akhir Juli – akhir Oktober ≈ 14 minggu.**

Kapasitas sambung: 60 × 300 × 6 = **108.000/minggu** → 14 × 108.000 = **1.512.000 bibit tersambung** dalam jendela.

Apapun yang disambung November–Desember baru siap salur Januari–Februari 2027.

### 19.3 Kapasitas armada

| Koridor | Siklus PP | Trip/minggu per truk |
|---|---|---|
| **Amolengu–Labuan** (Buton + Buton Utara) — feri tiap 1,5 jam, 2 kapal, muat 6 truk | ±1,5 hari | **3,5–4** |
| **Kabaena** — feri 3×/minggu | ±2,5 hari | **±1,5** |

Contoh alokasi 4 truk koridor Amolengu + 1 truk Kabaena: ±16,5 trip/minggu × 13 minggu (Okt–Des) = **±214 trip ≈ 1,71 juta bibit**.

> **Catatan:** karena satu feri memuat 6 truk, Kabaena **tidak** menjadi leher botol — pembatasnya adalah siklus truk, bukan kapasitas kapal. Alternatif efisien: layani Kabaena secara **bergelombang** (beberapa truk sekaligus pada satu pelayaran, lalu kembali ke koridor cepat) daripada menugaskan satu truk permanen.

### 19.4 Batas atas capaian

| Pembatas | Batas |
|---|---|
| **Penyambungan** (60 orang, 14 minggu) → 1,51 jt × 85% + 100 rb siap salur | **±1,39 juta** ← paling mengikat |
| Populasi 2 juta @ yield 85% | ±1,70 juta |
| Armada 5 truk | ±1,71 juta |
| **Target kontrak** | **2,00 juta** |

**Capaian realistis s.d. Desember 2026: ±1,39 juta ≈ 70% target.**

### 19.5 Implikasi

1. **Pembatasnya adalah penyambungan, bukan armada.** Menambah truk tidak menaikkan capaian.
2. **Tuas paling murah: tambah ±15 penyambung** (jadi ±75 orang). Itu menaikkan kapasitas sambung ke ±1,89 juta dalam jendela → capaian ±1,70 juta, menyentuh batas atas yang ditentukan populasi.
3. **2 juta tersalur tidak mungkin dari populasi 2 juta**, karena menuntut yield 100%. Untuk benar-benar 2 juta dibutuhkan populasi ±2,4 juta — tambahan ±400 ribu bibit yang saat ini belum ada.
4. **Selisih ini sebaiknya diangkat ke PPK sekarang**, saat masih bisa dinegosiasikan (tambah tenaga, perpanjang masa salur ke Januari–Februari, atau revisi target), bukan muncul sebagai kegagalan di laporan akhir Desember. Dashboard corong (§9.1) dirancang tepat untuk keperluan ini.

---

## 20. Lampiran C: Riwayat Keputusan

| Ref | Tanggal | Keputusan |
|---|---|---|
| A1 | 16 Jul | Mekanisme koreksi **ada**. Dibuat & disetujui operator sendiri; kontrolnya **visibilitas** — tampil di laporan rekonsiliasi, permanen di audit log. |
| A2 | 16 Jul | Milestone (rekonsiliasi) dipisah dari log pemeliharaan (berulang, tanpa rekonsiliasi). |
| A3 | 16 Jul | Awalnya 1 bedeng = 1 tanggal sambung. **Dicabut oleh Q2.** |
| A4 | 16 Jul | Bedeng tujuan pindah tidak harus kosong; syarat mutlak **satu bedeng satu klon entres**. |
| A5 | 16 Jul | Alur **boleh berputar** — "perlu perawatan" kembali ke pemeliharaan. |
| B6 | 16 Jul | Relasi batch–BAST **many-to-many**. |
| B8 | 16 Jul | BAST bisa dibatalkan; retur setelah serah terima tidak ada. Nomor tidak didaur ulang. |
| C10 | 16 Jul | **Laporan mingguan.** Penyaluran mulai Oktober 2026. |
| D12 | 16 Jul | Kontraktor merancang form kertas; form **bernomor**. |
| D13 | 16 Jul | Operator input **harian**. |
| D14 | 16 Jul | Koreksi maksimal **3 hari** setelah input. *(Dikecualikan untuk data baseline — v1.2.)* |
| D15 | 16 Jul | Foto diambil Supervisor dengan HP, dikirim via WhatsApp. |
| E16 | 16 Jul | Login hanya **satu operator** (plus admin teknis). User = PIC kontraktor sekaligus operator. |
| — | 16 Jul | **Pivot Inventory → Modul Penyaluran.** Inventory material ke roadmap. |
| T1 | 16 Jul | CPCL sudah ada, kontrak belum ditandatangani → target alokasi bisa diubah, dikunci saat kontrak terbit. |
| T5 | 16 Jul | VPS dipegang user setelah serah terima. Backup offsite wajib. |
| T6 | 16 Jul | Entry baseline dikerjakan user sendiri. |
| T7 | 16 Jul | Pelatihan operator tidak perlu. UAT pihak PPK terbuka. |
| P1 | 16 Jul | BAST **desain sendiri**. |
| P3 | 20 Jul | Batang bawah **F1 Hybrida**; klon entres **MCC 02** dan **Sulawesi 2**. |
| P5 | 20 Jul | Pengawas dari **PPK/Kementerian dan BPSB**, bisa memeriksa kapan saja. |
| Q1 | 20 Jul | `SumberEntres` terstruktur **ditunda**; MVP simpan teks + no. sertifikat. |
| Q2 | 20 Jul | **Opsi A** — entres habis di tengah bedeng: sisa menunggu klon yang sama. Aturan "1 bedeng = 1 tanggal" dicabut; "1 bedeng = 1 klon" tetap. |
| Q6 | 20 Jul | Pemeriksaan BPSB dicatat ringkas pada record Seleksi, bukan tahap tersendiri. |
| R1–R8 | 20 Jul | **Delapan penyederhanaan operator tunggal** disetujui (§1.1): import Excel + grid, rekonsiliasi lunak, hapus notifikasi, foto opsional, koreksi baseline bebas, satu dashboard pemeriksa, survival rate baseline diperjelas, dashboard corong. |
| S1 | 20 Jul | Target salur **2 juta tersalur**; armada **5 truk**; pematangan **2 bulan**; **60 penyambung**. |
| S2 | 20 Jul | **1 trip = 1 kelompok tani.** Jumlah kelompok tani fleksibel, ditambah lewat aplikasi. |
| S3 | 20 Jul | **Susut bibit selama perjalanan tidak dicatat.** |
| S4 | 20 Jul | BAST ditandatangani **ketua kelompok tani** dengan saksi **perangkat desa**. |
| S5 | 20 Jul | Buton & Buton Utara sama-sama lewat **Amolengu–Labuan**; feri muat **6 truk**; Kabaena **3×/minggu**. |
| S7 | 20 Jul | **Form kertas dipadatkan dari 8 menjadi 3.** F-01/03/04/05/06/07 digabung jadi **F-A Kartu Riwayat Bedeng** (satu kartu per bedeng, seumur siklus); F-02 → **F-B Log Pemeliharaan**; F-08 → **F-C Muat & Serah Terima**. Penomoran F-A mengikuti bedeng, bukan urut buku. Pengiriman ke operator lewat foto WhatsApp per bagian; kartu fisik diarsipkan berkala. |
| S6 | 20 Jul | **Arsitektur pindah ke Next.js satu deployment.** Elysia, Eden Treaty, dan lapisan REST terpisah dihapus; Drizzle & PostgreSQL dipertahankan. Alasan: menghapus batas jaringan yang tidak perlu, memangkas beban operasional pasca serah terima, dan mempercepat pembangunan dalam tenggat sempit. Cetak PDF lewat Puppeteer, export Excel lewat ExcelJS. |

---

*PRD v1.2 ini menjadi acuan tunggal untuk desain 8 form kertas dan skema database tahap MVP.*
