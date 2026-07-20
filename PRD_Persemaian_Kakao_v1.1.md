# Product Requirements Document

# Sistem Informasi Manajemen Persemaian Benih Kakao Sambung Pucuk

**Versi:** 1.1
**Tanggal:** 20 Juli 2026
**Owner:** Kementerian Pertanian Republik Indonesia
**Kontraktor:** CV Bangun Nusa Sejahtera
**Basis:** Konsolidasi PRD Final 1.0 + `keputusan-planning.md` (16–20 Juli 2026)

---

## Daftar Isi

1. [Perubahan dari v1.0](#1-perubahan-dari-v10)
2. [Latar Belakang](#2-latar-belakang)
3. [Tujuan](#3-tujuan)
4. [Filosofi Sistem](#4-filosofi-sistem)
5. [Peran Pengguna & Hak Akses](#5-peran-pengguna--hak-akses)
6. [Model Data Inti](#6-model-data-inti)
7. [Aturan Wajib (Invariant)](#7-aturan-wajib-invariant)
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
19. [Lampiran B: Kapasitas Distribusi](#19-lampiran-b-kapasitas-distribusi)
20. [Lampiran C: Riwayat Keputusan](#20-lampiran-c-riwayat-keputusan)

---

## 1. Perubahan dari v1.0

Tabel ini merangkum keputusan yang mengubah PRD Final 1.0. Detailnya tersebar di bagian terkait.

| Area | v1.0 | v1.1 (berlaku) |
|---|---|---|
| Invariant bedeng | 1 bedeng = 1 batch = 1 varietas | **1 bedeng = 1 klon entres**; boleh >1 batch per bedeng, terlacak via PerpindahanBibit |
| Pencatatan tahap | Satu CatatanTahap per tahap per batch | **Milestone** (dengan rekonsiliasi) dipisah dari **Log Pemeliharaan** (berulang, tanpa rekonsiliasi) |
| Record sambung | (implisit satu tanggal) | Satu record per bedeng, **tanggal = tanggal selesai**; penyambungan boleh memakan beberapa hari |
| Varietas | tidak dispesifikasi | Batang bawah **F1 Hybrida**; klon entres **MCC 02** dan **Sulawesi 2** |
| Modul Inventory | Inventory material di MVP | **Diganti Modul Penyaluran** (kelompok tani, trip, BAST); inventory material → roadmap |
| Hulu data | mulai dari semai | Ditambah **PenerimaanBenih per Delivery Order** sebagai hulu rantai audit |
| Peran/akses | RBAC penuh vs single-operator (kontradiktif) | **3 peran minimal**: admin teknis, operator, viewer (pemeriksa) |
| Pemeriksa | — | Akses baca-saja untuk **PPK/Kementerian dan BPSB** |
| Koreksi | "sistem menolak yang tidak balance" | Ada mekanisme **koreksi resmi** ber-alasan, permanen di audit log, tampil di laporan rekonsiliasi |
| Laporan | tidak dispesifikasi periodenya | **Mingguan**, snapshot terkunci saat dicetak; cutoff berdasarkan tanggal aktivitas |
| Formula KPI | tidak tertulis | Success rate, survival rate, realisasi penyaluran **didefinisikan eksplisit** |
| Ketertelusuran sumber | — | Setiap record ditandai **`sumber_data: baseline \| form`** (lihat §14) |

---

## 2. Latar Belakang

Sistem ini mendigitalisasi proses operasional Persemaian Benih Kakao Sambung Pucuk — dari penerimaan dan penyemaian benih hingga serah terima bibit kepada kelompok tani penerima. Tujuannya bukan sekadar mencatat, melainkan menghasilkan laporan dan dashboard yang kredibel serta profesional bagi Kementerian Pertanian, Balai Pengawasan dan Sertifikasi Benih (BPSB), dan Pejabat Pembuat Komitmen (PPK).

Lokasi produksi berada di Konda, Konawe Selatan, tersebar di blok berpapan nama **A hingga H** (total **302 bedeng**). Setiap bedeng memiliki papan yang mendeskripsikan nomor bedeng, varietas/klon, jumlah, dan tanggal sambung. Struktur papan lapangan ini menjadi dasar kerangka data sistem.

**Konteks skala & waktu (penting untuk desain):**

- Benih **F1 Hybrida** dari PT Perkebunan Hasfarm Sukokulon (via PT Berkah Tani Sultra, Kendari) tiba **bergelombang per Delivery Order** sejak Desember 2025 — jauh sebelum sistem ada.
- Posisi baseline saat ini: **±1,2 juta** bibit dalam pemeliharaan semai awal, **±700 ribu** siap sambung (menunggu sertifikasi entres), **±100 ribu** siap salur. Total **±2 juta bibit**.
- Kontrak berdurasi 6 bulan; **penyaluran mulai Oktober 2026**. Klon entres yang dipakai: **MCC 02** dan **Sulawesi 2** (sertifikasi entres sedang berjalan).
- Tujuan penyaluran: kelompok tani di **Buton Utara, Buton, dan Pulau Kabaena** — seluruhnya melalui penyeberangan laut, armada 3 truk Mitsubishi Fuso (±8.000 bibit/trip).

---

## 3. Tujuan

- Mendigitalisasi seluruh proses persemaian dan mengurangi pencatatan manual.
- Memonitor progres produksi dan tingkat keberhasilan sambung pucuk **per klon**.
- Menyediakan histori dan audit trail lengkap untuk setiap batch bibit sejak Delivery Order asalnya.
- Mempermudah pelaporan resmi mingguan kepada Kementerian Pertanian, BPSB, dan PPK.
- Memonitor dan melaporkan **realisasi penyaluran** bibit ke kelompok tani terhadap target kontrak.

---

## 4. Filosofi Sistem

Empat prinsip berikut menentukan seluruh keputusan desain:

- **Paper-first** — orang lapangan bukan pengguna aplikasi. Pencatatan primer dilakukan di form kertas bernomor; form kertas adalah sumber kebenaran, aplikasi adalah cerminan digitalnya. Perancangan 8 form kertas termasuk scope kontraktor.
- **Single-operator** — hanya satu operator (PIC kontraktor sekaligus operatornya sendiri) yang login dan menginput data. Alur input dioptimalkan untuk kecepatan satu orang.
- **Output-oriented** — nilai utama sistem adalah laporan dan dashboard yang meyakinkan pejabat. Prioritas: rekap produksi, success rate sambung, survival rate, dan realisasi penyaluran/BAST.
- **Terpusat & terkoneksi** — input dari satu lokasi berkoneksi; fungsi offline-first tidak termasuk MVP.

---

## 5. Peran Pengguna & Hak Akses

v1.0 memuat kontradiksi (RBAC penuh vs single-operator). v1.1 menyelesaikannya menjadi **tiga peran teknis minimal**, plus **peran label** yang muncul di laporan tanpa akun login.

### 5.1 Peran teknis (akun login)

| Peran | Hak akses |
|---|---|
| **Admin teknis** | Kelola akun, master data, konfigurasi sistem, backup. Bukan pengguna harian. |
| **Operator** | Satu-satunya pengguna harian: input semua data dari form kertas, buat koreksi, cetak laporan & BAST. |
| **Viewer (pemeriksa)** | **Baca-saja**. Untuk PPK/Kementerian dan BPSB. Tidak bisa mengubah data. Minimal satu akun per instansi. |

### 5.2 Peran label (tanpa login, dari master personel)

| Peran | Fungsi dalam laporan |
|---|---|
| **Manager** | Pemilik ringkasan & dashboard KPI; penanda "Mengetahui/Disetujui" di halaman rekap. |
| **Supervisor** | Penanggung jawab data lapangan per blok; tercetak sebagai "Dicatat oleh" di bagian data terkait. |

Operator **tidak muncul** di laporan resmi, tetapi **selalu tercatat sebagai penginput di audit log internal**. Integritas laporan bersandar pada form kertas yang ditandatangani supervisor sungguhan — sistem merepresentasikan struktur organisasi yang nyata, bukan mengarangnya.

### 5.3 Dua sudut pandang pemeriksa

Dashboard viewer menyediakan dua profil, karena minat pemeriksa berbeda:

- **PPK/Kementerian** — realisasi penyaluran, serapan target kontrak, rekap BAST per kabupaten/kelompok tani.
- **BPSB** — mutu & ketertelusuran: asal benih per DO, klon entres, success rate sambung per klon, catatan pemeriksaan/sertifikasi.

---

## 6. Model Data Inti

Pemisahan **identitas (statis)** dari **catatan aktivitas (berubah tiap tahap)** adalah kunci agar Survival Rate dan Success Rate dapat dihitung otomatis dan diaudit.

| Entitas | Isi & sifat |
|---|---|
| **Blok** | Master blok A–H (dari papan lapangan). Statis. |
| **Bedeng** | No. bedeng, blok, **klon entres** yang ditugaskan, tanggal sambung (selesai), status tahap. 302 bedeng. |
| **MasterVarietas** | Daftar varietas dengan **tipe**: batang bawah (*F1 Hybrida*) dan klon entres (*MCC 02*, *Sulawesi 2*). |
| **PenerimaanBenih** | Hulu rantai audit: No. DO, tanggal terima, jumlah pesan, **refraksi**, jumlah diterima. Batch semai merujuk ke DO asalnya. |
| **Batch** | Identitas asal-usul bibit: merujuk DO asal, jumlah awal, tanggal semai. Dibuat sekali. |
| **CatatanTahap (Milestone)** | Satu baris per bedeng per kejadian milestone: tanggal, jml_masuk, jml_keluar, jml_mati/gagal, alasan, foto, status, supervisor penanggung jawab. Sumber Survival/Success Rate. |
| **LogPemeliharaan** | Log aktivitas berulang (tahap 2 & 6): tanggal, jenis kegiatan, catatan, **kolom kematian opsional** per bedeng. Tanpa rekonsiliasi. |
| **PerpindahanBibit** | Sortir/pindah bibit antar bedeng: asal, tujuan, jumlah, tanggal. Menjaga jumlah balance & asal-usul terlacak. |
| **Koreksi** | Record koreksi resmi ber-alasan: record yang dikoreksi, nilai lama→baru, alasan, waktu. Permanen, tampil di laporan rekonsiliasi. |
| **MasterPersonel** | Nama, jabatan (Manager/Supervisor/petugas sambung), blok tanggung jawab (untuk supervisor). |
| **KelompokTani** | Nama kelompok, ketua, desa/kecamatan, kabupaten (Buton Utara/Buton/Kabaena), target alokasi bibit. |
| **Trip / SuratJalan** | Tanggal, armada (Fuso 1/2/3), rute & penyeberangan, muatan (alokasi per batch). Sumber cetak surat jalan. |
| **BAST (Distribusi)** | No BAST, tanggal, kelompok tani penerima, status (draft/terbit/batal+alasan), dokumen scan ttd. |
| **AlokasiBAST** | Tabel penghubung many-to-many: jumlah per batch per BAST (satu BAST bisa banyak batch; satu batch bisa banyak BAST). |
| **AuditLog** | Semua perubahan data produksi, login/akses, dan cetak/export laporan. |

---

## 7. Aturan Wajib (Invariant)

- **1 bedeng = 1 klon entres.** Satu bedeng seragam pada satu klon (semua MCC 02 **atau** semua Sulawesi 2, tidak dicampur). Satu bedeng boleh berisi lebih dari satu batch; asal-usul tetap terlacak lewat `PerpindahanBibit`.
- **Jumlah bibit dicatat di `CatatanTahap`, bukan di `Batch`,** karena menyusut (mati, gagal sambung, reject).
- **Rekonsiliasi antar milestone:** `jml_masuk` milestone-N = `jml_keluar` milestone sebelumnya − Σ kematian di log pemeliharaan di antaranya ± koreksi resmi. Sistem menolak record milestone yang tidak balance.
- **Setiap sortir/pindah** dicatat di `PerpindahanBibit` agar jumlah tetap balance.
- **Penerimaan benih dihitung dari butir diterima (termasuk refraksi),** bukan dari jumlah pesanan.
- **Nomor BAST tidak didaur ulang.** BAST yang dibatalkan tetap tersimpan dengan status batal + alasan.
- **Rekonsiliasi hanya berlaku untuk milestone.** Log pemeliharaan (tahap 2 & 6) tidak tunduk rekonsiliasi jumlah; kematian yang dicatat di sana diagregasi otomatis sebagai penjelasan penyusutan di milestone berikutnya.

---

## 8. Alur Kerja & Tahapan Produksi

**Form kertas (lapangan) → Operator input ke aplikasi → Aplikasi menghasilkan dashboard & laporan resmi.**

Alur **boleh berputar**: bibit kategori "perlu perawatan" pada seleksi kembali ke pemeliharaan lalu diseleksi ulang (bukan linear murni).

Delapan tahap, dipisah menjadi **milestone** (dengan rekonsiliasi jumlah) dan **log** (berulang, tanpa rekonsiliasi):

| Tahap | Jenis | Data utama |
|---|---|---|
| 1. Penyemaian benih | Milestone | Tanggal, batch, DO asal, jumlah, media tanam, lokasi bedeng. |
| 2. Pemeliharaan bibit awal | **Log** | Tanggal, kegiatan (siram/pupuk/hama), catatan, kematian opsional. |
| 3. Persiapan batang bawah | Milestone (snapshot) | Tinggi & diameter, jumlah siap sambung / belum siap. Tidak mengubah populasi. |
| 4. Sambung pucuk | Milestone | **Klon entres**, asal entres + no. sertifikat (teks), jumlah disambung, sisa tak disambung + alasan, metode, petugas, foto sebelum/sesudah. |
| 5. Monitoring keberhasilan | Milestone | Jumlah berhasil/gagal, penyebab (H+14 s.d. H+21 pasca sambung). |
| 6. Pemeliharaan pasca sambung | **Log** | Siram, pupuk, penyiangan, hama, pemangkasan, kematian opsional. |
| 7. Seleksi bibit | Milestone | Jumlah layak / perlu perawatan / reject + alasan. **Pemeriksaan BPSB dicatat ringkas di sini** (tanggal, petugas/instansi, no. sertifikat/label, jumlah lolos). |
| 8. Distribusi / serah terima | Milestone | Merujuk BAST & trip (lihat §11). |

### 8.1 Aturan record Sambung (tahap 4)

Konsekuensi keputusan bahwa penyambungan satu bedeng boleh memakan beberapa hari:

- **Satu bedeng = satu record sambung**, diinput saat bedeng selesai disambung.
- **Tanggal sambung = tanggal selesai** (acuan jadwal monitoring). Tanggal mulai opsional.
- Jumlah disambung = total seluruh bedeng (digabung dari semua hari).
- **Sisa batang bawah yang tidak jadi disambung wajib dicatat + alasan** agar balance.
- Jika entres satu klon habis di tengah bedeng, sisa batang bawah **menunggu kiriman klon yang sama** — menjaga invariant "1 bedeng = 1 klon".

### 8.2 Jadwal monitoring

Sistem menghitung otomatis jendela monitoring **H+14 s.d. H+21** dari tanggal sambung (selesai) per bedeng → sumber notifikasi "monitoring jatuh tempo". Karena jendela selebar 7 hari, satu kali monitoring cukup untuk seluruh bedeng selama penyambungan rampung dalam ±1 minggu.

---

## 9. Formula & Perhitungan KPI

Definisi resmi (dikunci di v1.1):

- **Success rate sambung** (per bedeng/batch) = jumlah berhasil pada monitoring H+14–21 ÷ jumlah disambung × 100%.
- **Success rate agregat** (blok/keseluruhan) = Σ berhasil ÷ Σ disambung (**tertimbang**, bukan rata-rata persentase antar bedeng).
- **Success rate per klon** — success rate agregat dipecah untuk MCC 02 dan Sulawesi 2 secara terpisah (datanya sudah tersedia; daya sambung antar klon biasanya berbeda).
- **Survival rate** = jumlah bibit hidup terkini ÷ jumlah benih **disemai** × 100%. Angka berjalan dari catatan terakhir.
- **Realisasi penyaluran** = Σ bibit diserahterimakan (BAST sah) ÷ target kontrak × 100%. **KPI utama laporan mingguan mulai Oktober.**

**Cutoff & snapshot:** laporan mingguan memakai **cutoff tanggal aktivitas** (bukan tanggal input), mis. s.d. Jumat. Angka minggu berjalan **terkunci saat laporan dicetak** (snapshot tersimpan) agar laporan yang sudah diserahkan tidak berubah diam-diam.

---

## 10. Komponen Aplikasi

### 10.1 Form Kertas Lapangan (8 form bernomor)

Kolom form dirancang persis sama dengan field aplikasi. Header setiap form = **replika papan bedeng** (blok, no bedeng, klon, tanggal sambung). Penomoran urut **pre-printed per buku form** (mis. `F-04-0137`); operator menyalin nomor form ke aplikasi sebagai tautan audit kertas↔digital.

| Kode | Form | Kapan dipakai |
|---|---|---|
| F-01 | Penerimaan & Semai Benih | per DO / per bedeng semai; kolom No. DO, refraksi |
| F-02 | Log Pemeliharaan | per blok, harian/mingguan; kolom kematian per bedeng |
| F-03 | Kesiapan Batang Bawah | per bedeng, menjelang sambung |
| F-04 | Sambung Pucuk | per bedeng; klon entres, petugas, referensi foto |
| F-05 | Monitoring Keberhasilan | per bedeng, H+14 / H+21 |
| F-06 | Seleksi Bibit | per bedeng: layak / perlu perawatan / reject + catatan BPSB |
| F-07 | Pindah Bibit | per kejadian pindah: asal → tujuan |
| F-08 | Muat & Serah Terima | per trip Fuso; lampiran BAST |

### 10.2 Layar Input Cepat (Operator)

Diprioritaskan kecepatan: urutan field mengikuti form kertas, mendukung tab-enter, minim klik, validasi otomatis menolak jumlah tidak balance. Field **tanggal aktivitas** terpisah dari **waktu input** (default hari ini, bisa mundur). Dashboard operator menampilkan **daftar tunggakan**: bedeng jatuh tempo monitoring dan form yang belum diinput.

### 10.3 Dashboard & Laporan Output

Rekap produksi, success rate (agregat & per klon), survival rate, dan realisasi penyaluran. Dua sudut pandang pemeriksa (§5.3). Laporan rekonsiliasi menampilkan seluruh koreksi. Export **PDF** (BAST & laporan resmi) dan **Excel**.

### 10.4 Notifikasi Sistem

Peringatan otomatis: monitoring sambung jatuh tempo (H+14/H+21), bibit siap tahap berikutnya, distribusi/trip terjadwal, dan form tertunggak.

---

## 11. Modul Penyaluran

Menggantikan modul Inventory material (yang turun ke roadmap). **Penerimaan benih per DO tetap dicatat** karena itu hulu rantai audit, bukan inventaris.

- **Master Kelompok Tani** — nama kelompok, ketua, desa/kecamatan, kabupaten, **target alokasi bibit** (dari kontrak/CPCL; bisa diubah, dikunci saat kontrak terbit).
- **Trip pengiriman** — tanggal, armada (Fuso 1/2/3), rute & penyeberangan, muatan (alokasi jumlah per batch) → cetak **surat jalan**.
- **BAST per kelompok tani** — nomor, tanggal, penerima, jumlah per batch (many-to-many via AlokasiBAST), status (draft/terbit/batal+alasan), dokumen scan ttd. **BAST bisa dibatalkan sebelum/saat proses; retur setelah serah terima tidak ada.**
- **Dashboard penyaluran** — target vs realisasi per kabupaten & per kelompok, stok bibit siap salur, kalender trip.

Layout cetak BAST didesain sendiri (tanpa template baku Kementerian saat ini), memakai pola BAST referensi (para pihak, "diketahui", paragraf pernyataan, grid ttd + stempel) sebagai kerangka.

---

## 12. Batasan Scope: MVP vs Roadmap

| MVP (dikerjakan sekarang) | Roadmap (versi berikutnya) |
|---|---|
| Master Blok–Bedeng–Batch + MasterVarietas | Inventory material (pupuk, polybag, dll.) |
| PenerimaanBenih per Delivery Order | QR Code per bedeng (scan, bukan ketik) |
| Form kertas (F-01–F-08) + layar input cepat | Tracking histori per-bibit |
| Milestone + rekonsiliasi + log pemeliharaan | Dashboard GIS peta blok |
| Perpindahan bibit + koreksi resmi | Mobile app native (Android/iOS) |
| Dashboard success rate (per klon) & produksi | AI prediksi keberhasilan sambung |
| Modul Penyaluran (kelompok tani, trip, BAST) | Integrasi dashboard Kementerian |
| Laporan mingguan PDF/Excel + cetak BAST | Entitas SumberEntres penuh + label BPSB terstruktur |
| Akses view-only PPK & BPSB | Auto-GPS & tanda tangan digital |

---

## 13. Arsitektur Teknologi

Satu bahasa (TypeScript) dari backend hingga frontend, type otomatis tersinkron. Infrastruktur dikelola via Coolify.

| Lapisan | Teknologi |
|---|---|
| **Hosting** | VPS Hostinger KVM 2 (Singapore) — 2 vCPU, 8 GB RAM, 100 GB NVMe. |
| **Orkestrasi** | Coolify (PaaS self-hosted) — deploy git-push, SSL otomatis, backup, reverse proxy. |
| **Backend** | Bun + Elysia (REST API, TypeScript) + Drizzle ORM. |
| **Frontend** | React + Vite + Tailwind (TypeScript), type-safe via Eden Treaty. |
| **Database** | PostgreSQL. |
| **Storage** | Object storage (S3-compatible) untuk foto dokumentasi. |
| **Export** | PDF (BAST & laporan resmi) dan Excel. |

**Catatan pasca serah terima:** VPS/Coolify tetap dipegang PIC kontraktor (user) setelah serah terima. Kesederhanaan operasional dan kualitas cetak PDF/Excel adalah faktor penentu, bukan optimasi performa.

---

## 14. Kebutuhan Non-Fungsional

- **Platform:** responsive web (desktop untuk operator; tampilan laporan ramah tablet untuk pemeriksa).
- **Keamanan:** RBAC 3 peran (§5), audit log (perubahan data + login/akses + cetak laporan), enkripsi password, manajemen sesi.
- **Performa:** waktu muat < 3 detik. Volume data baris relatif kecil (302 bedeng × puluhan record); bottleneck sebenarnya adalah kecepatan input satu operator dan volume **foto**.
- **Foto:** unggah dengan batas ukuran wajar + **kompresi sisi klien** (bukan sekadar "maks 10 MB"), karena ribuan foto pada storage terbatas. Setiap foto ditautkan ke bedeng/batch + nomor form.
- **Ketersediaan & backup:** karena pemeriksa (PPK/BPSB) bisa memeriksa **kapan saja**, sistem harus selalu siap. **Backup offsite wajib** (S3 eksternal di luar disk VPS), dengan retensi dan uji restore terjadwal.
- **Ketertelusuran sumber data:** setiap record milestone/batch ditandai **`sumber_data: baseline | form`**. Data baseline (produksi yang sudah berjalan sebelum sistem ada, tanpa form kertas pendukung) dibedakan dari data ber-form bertanda tangan. Laporan mencantumkan cutoff go-live; klaim audit trail penuh berlaku sejak go-live. *(Perlakuan pelabelan ini dikonfirmasi ke PPK/BPSB — lihat §17.)*

---

## 15. Success Metrics

- 100% aktivitas lapangan (via form kertas) terekap secara digital sejak go-live.
- Success rate sambung terhitung otomatis (agregat & per klon) dan dapat diaudit dari data per tahap.
- Laporan resmi mingguan untuk Kementerian/BPSB/PPK dapat dicetak < 5 menit.
- Setiap batch memiliki histori tahap dengan jumlah balance (audit trail lengkap) — sejak go-live; data baseline ditandai terpisah.
- Realisasi penyaluran terpantau terhadap target kontrak; BAST terekap rapi dan siap diverifikasi.

---

## 16. Rencana Fase Pengerjaan

Kontrak 6 bulan; penyaluran mulai Oktober 2026.

| Fase | Waktu | Isi |
|---|---|---|
| **0. Pemantapan** | Juli | PRD v1.1 (dokumen ini), desain 8 form kertas + kerangka BAST, lalu skema database |
| **1. Fondasi input** | Agustus | Master data (blok/bedeng/personel/varietas/kelompok tani), penerimaan benih per DO, input milestone + log, **entry data baseline** |
| **2. Output** | September | Rekonsiliasi + koreksi, dashboard KPI, laporan mingguan PDF/Excel |
| **3. Penyaluran** | Sep–Okt | Modul kelompok tani, trip, surat jalan, cetak BAST |
| **4. Masa salur** | Okt–Des | Pendampingan, perbaikan, laporan akhir proyek |

**Catatan kritis:** produksi sudah berjalan sejak Desember 2025. **Entry data baseline** (±302 bedeng dalam 3 kohort tahap berbeda) dikerjakan user sendiri sebagai operator — pekerjaan nyata di Fase 1, bukan gratis.

---

## 17. Asumsi & Pertanyaan Terbuka

Tidak ada yang memblokir desain skema. Item berikut dapat dijawab paralel; jawaban akan menyempurnakan detail, bukan mengubah bentuk data inti.

| # | Item | Status / rekomendasi |
|---|---|---|
| **Target salur kontrak** | Berapa bibit yang harus tersalur s.d. Desember? Denominator KPI realisasi penyaluran. | **Belum terjawab.** Armada 3 truk realistis ±620 rb–930 rb bibit dalam jendela Okt–Des; total 2 jt tidak mungkin tersalur seluruhnya. |
| **RBAC final** | Kunci 3 peran (admin/operator/viewer). | Sudah mengerucut; tinggal dikonfirmasi formal. |
| **Klon per kelompok/BAST** | Bolehkah satu BAST/kelompok menerima campuran MCC 02 & Sulawesi 2? | Menentukan apakah alokasi BAST dipecah per klon. |
| **Proporsi target per klon** | Target MCC 02 vs Sulawesi 2. | Mengikuti kontrak/CPCL atau ketersediaan entres. |
| **Sertifikasi entres** | Terbit sekaligus atau terpisah per klon? | Menentukan apakah penyambungan mulai bertahap per klon. |
| **SumberEntres terstruktur (eks Q1)** | Entitas asal-sertifikat entres penuh. | **Ditunda.** MVP simpan sebagai teks + no. sertifikat; perubahan aditif bila BPSB meminta. |
| **Laporan baku BPSB (eks Q7)** | Format laporan pemeriksaan/mutu yang harus dicetak sistem. | Terbuka; modul output saat ini fokus laporan mingguan + BAST. |
| **Keterbukaan data ke pemeriksa (eks Q9)** | Pemeriksa lihat laporan jadi saja, atau termasuk data mentah & riwayat koreksi? | Rekomendasi: buka koreksi ke pemeriksa — memperkuat kredibilitas. |
| **Pelabelan sumber data** | Perlakuan `baseline` vs `form` di mata PPK/BPSB. | Konfirmasi agar tidak jadi kejutan saat diperiksa. |
| **UAT** | Siapa penguji/penerima dari PPK/Kementerian & kapan. | Terbuka (pemeriksa bisa sewaktu-waktu). |

---

## 18. Lampiran A: Data Sumber & Dokumen Lapangan

### 18.1 Rantai pasok benih

| Item | Keterangan |
|---|---|
| Produsen benih | **PT Perkebunan Hasfarm Sukokulon** — Benih Kakao **F1 Hybrida** |
| Pembelian melalui | **PT Berkah Tani Sultra**, Kendari |
| Contoh PO | `2025/PHS-SO-BK/XII/099` (12 Des 2025) — 100.000 butir @ Rp1.300, franko Bandara Haluoleo |
| Pola pengiriman | **Bergelombang per Delivery Order.** Contoh `DO-…/099-1` (17 Des 2025): 18.000 butir + **refraksi 2,5%** (450) = **18.450 butir** |
| Catatan | PO 100.000 butir hanya **salah satu** dari banyak pengiriman; total baseline jauh lebih besar (§18.2) |

**Refraksi** adalah kelebihan kirim di atas jumlah pesanan. Jumlah disemai dihitung dari **butir diterima** (termasuk refraksi), bukan dari jumlah pesanan. Ini alasan entitas `PenerimaanBenih` menyimpan ketiganya terpisah: jumlah pesan, refraksi, jumlah diterima.

### 18.2 Posisi baseline (per Juli 2026)

| Kohort | Jumlah | Posisi tahap |
|---|---|---|
| Pemeliharaan semai awal | ±1.200.000 | Tahap 2 |
| Siap sambung | ±700.000 | Tahap 3 (menunggu sertifikasi entres) |
| Siap salur | ±100.000 | Tahap 7 selesai |
| **Total** | **±2.000.000** | 3 kohort berbeda tahap |

### 18.3 Blok & bedeng

Blok **A–H**, total **302 bedeng**. Rincian per blok belum pasti — pembagian sementara **6 blok × 38 + 2 blok × 37** sebagai placeholder, dikoreksi saat entry baseline. Rata-rata ±6.600 bibit/bedeng.

> **Implikasi desain:** master bedeng harus mudah diedit massal saat rincian pasti tersedia.

### 18.4 Referensi format BAST

Tidak ada template baku dari PPK/Kementerian — BAST **didesain sendiri**. Pola dokumen referensi yang dipakai sebagai kerangka layout: nomor BA, tanggal, Pihak Pertama/Kedua (atas nama, nama, jabatan), bagian "Diketahui", paragraf pernyataan pekerjaan, grid tanda tangan + stempel.

---

## 19. Lampiran B: Kapasitas Distribusi

**Parameter:** kapasitas **8.000 bibit/truk/trip**, armada **3 truk Mitsubishi Fuso 6 roda**. Rute Konda (Konawe Selatan) → Buton Utara / Buton / Kabaena — **seluruhnya melalui penyeberangan laut**, asumsi 1 trip = 2–3 hari pulang-pergi.

Kapasitas armada: 3 truk × ±2 trip/minggu = **±6 trip/minggu**.

| Target tersalur | Jumlah trip | Perkiraan waktu jalan |
|---|---|---|
| 50.000 | 7 | ±1–2 minggu |
| 100.000 | 13 | ±2–3 minggu |
| 200.000 | 25 | ±4–5 minggu |
| 620.000 | 78 | ±13 minggu (**batas jendela Okt–Des**) |
| 2.000.000 | ±250 | ±10 bulan — **melampaui masa kontrak** |

> ### ⚠ Temuan kapasitas
>
> Jendela penyaluran Okt–Des ≈ 13 minggu → armada hanya sanggup **±78 trip ≈ 620.000 bibit** (optimis 3 trip/minggu → ±930.000). **Seluruh 2 juta bibit tidak mungkin tersalur dalam masa kontrak dengan 3 truk.**
>
> Konsekuensinya salah satu dari: (a) target salur kontrak memang hanya sebagian dari 2 juta, (b) perlu armada tambahan, atau (c) masa salur diperpanjang. **Angka target ini belum dikonfirmasi** dan menjadi denominator KPI realisasi penyaluran (§17).
>
> **Bottleneck sebenarnya bukan armada,** melainkan kesiapan bibit lolos seleksi dan penjadwalan BAST dengan kelompok tani. Karena itu modul penyaluran menonjolkan "stok siap salur" dan kalender trip, bukan optimasi truk.

---

## 20. Lampiran C: Riwayat Keputusan

Rekam jejak keputusan pemilik proyek selama fase pemantapan (Juli 2026), disimpan agar alasan di balik aturan sistem tetap terlacak.

| Ref | Tanggal | Keputusan |
|---|---|---|
| A1 | 16 Jul | Mekanisme koreksi **ada**. Dibuat & disetujui operator sendiri; kontrolnya **visibilitas** — semua koreksi tampil di laporan rekonsiliasi dan permanen di audit log, tidak bisa disembunyikan/dihapus. |
| A2 | 16 Jul | Milestone (dengan rekonsiliasi) dipisah dari log pemeliharaan (berulang, tanpa rekonsiliasi). Kematian di log diagregasi jadi penjelasan penyusutan di milestone berikutnya. |
| A3 | 16 Jul | Awalnya: 1 bedeng = 1 record sambung = 1 tanggal (serentak, sesuai papan). **Dicabut sebagian oleh Q2.** |
| A4 | 16 Jul | Bedeng tujuan pindah **tidak harus kosong**; syarat mutlak **satu bedeng satu klon entres**. Konsekuensi: satu bedeng boleh berisi >1 batch. |
| A5 | 16 Jul | Alur **boleh berputar** — bibit "perlu perawatan" kembali ke pemeliharaan lalu diseleksi ulang. |
| B6 | 16 Jul | Relasi batch–BAST **many-to-many**. |
| B8 | 16 Jul | BAST **bisa dibatalkan** sebelum/saat proses; **retur setelah serah terima tidak ada**. Nomor BAST tidak didaur ulang. |
| C10 | 16 Jul | **Laporan mingguan.** Kontrak 6 bulan; penyaluran mulai **Oktober 2026**. |
| D12 | 16 Jul | Kontraktor merancang form kertas; form **bernomor** (pre-printed per buku). |
| D13 | 16 Jul | Operator input **harian**. |
| D14 | 16 Jul | Koreksi record maksimal **3 hari** setelah diinput, oleh operator sendiri. Backdating >3 hari tetap boleh tapi wajib alasan (masuk audit log) — tidak diblokir keras karena form kertas bisa telat sampai. |
| D15 | 16 Jul | Foto diambil **Supervisor** dengan HP, dikirim via **WhatsApp** ke operator. |
| E16 | 16 Jul | Login hanya **satu operator** (plus admin teknis). User adalah **PIC kontraktor sekaligus operator tunggal**. |
| — | 16 Jul | **Pivot modul Inventory** → Modul Penyaluran. Inventory material turun ke roadmap; penerimaan benih per DO tetap dicatat (hulu audit, bukan inventaris). |
| T1 | 16 Jul | CPCL **sudah ada, kontrak belum ditandatangani** → target alokasi per kelompok tani disimpan sebagai master yang bisa diubah, dikunci saat kontrak terbit. |
| T5 | 16 Jul | VPS tetap dipegang user (PIC kontraktor) setelah serah terima. Backup offsite wajib (S3 eksternal). |
| T6 | 16 Jul | Entry data baseline dikerjakan user sendiri sebagai operator. |
| T7 | 16 Jul | Pelatihan operator tidak perlu — user sendiri operatornya. UAT pihak PPK masih terbuka. |
| P1 | 16 Jul | BAST **desain sendiri**, tetap cari referensi dokumen serupa. |
| P3 | 20 Jul | Batang bawah **F1 Hybrida**; klon entres **MCC 02** dan **Sulawesi 2**. |
| P5 | 20 Jul | Pengawas dari **PPK/Kementerian dan BPSB**, bisa memeriksa **kapan saja** → sistem harus selalu siap + akses view-only. |
| Q1 | 20 Jul | Entitas `SumberEntres` terstruktur **ditunda**; MVP simpan asal entres sebagai teks + no. sertifikat. Aman ditunda karena perubahannya aditif. |
| Q2 | 20 Jul | **Opsi A** — entres habis di tengah bedeng: sisa batang bawah **menunggu klon yang sama**, disambung beberapa hari kemudian di bedeng yang sama. Aturan "1 bedeng = 1 tanggal" (A3) **dicabut**; aturan "1 bedeng = 1 klon" **tetap**. Alasan: menjaga aplikasi sederhana untuk operator tunggal. |
| Q6 | 20 Jul | Pemeriksaan BPSB **tidak** jadi tahap tersendiri — dicatat ringkas pada record Seleksi (tahap 7). Alur tetap 8 tahap. |

---

*PRD v1.1 ini menjadi acuan tunggal untuk desain 8 form kertas dan skema database tahap MVP. Menggantikan PRD Final 1.0, `klarifikasi-prd.md`, dan `keputusan-planning.md` yang seluruh isinya telah dikonsolidasikan ke dokumen ini.*
