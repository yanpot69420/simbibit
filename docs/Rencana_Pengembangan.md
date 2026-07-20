# Rencana Pengembangan

# Sistem Informasi Manajemen Persemaian Benih Kakao Sambung Pucuk

**Tanggal:** 20 Juli 2026
**Acuan:** `PRD_Persemaian_Kakao.md` v1.2
**Prinsip:** setiap fase diselesaikan tuntas dan **terbukti dipakai**, bukan sekadar dinyatakan selesai.

---

## 0. Prasyarat yang belum terjawab

> ⚠️ **Siapa yang membangun sistem ini belum ditentukan.**
>
> Seluruh jadwal di dokumen ini mengasumsikan ada kapasitas pengembangan yang bekerja penuh sejak akhir Juli. Bila yang membangun adalah PIC sendiri — yang juga merangkap operator tunggal dan penanggung jawab lapangan — maka jadwal ini **tidak realistis** dan harus disusun ulang dengan lingkup yang jauh lebih kecil.
>
> Jawab ini lebih dulu. Rencana yang bagus di atas kapasitas yang tidak ada hanya memindahkan kegagalan ke belakang.

Perkiraan kapasitas yang dibutuhkan untuk jadwal di bawah: **1 pengembang penuh waktu berpengalaman Next.js**, atau 2 orang bila ingin ada ruang aman. Di bawah itu, lingkup harus dipangkas — bukan jadwalnya dipadatkan.

---

## 1. Prinsip pengerjaan

### 1.1 Definisi Selesai (berlaku untuk **setiap** fase)

Sebuah fase tidak boleh dinyatakan selesai sebelum **seluruh** butir ini terpenuhi:

| # | Butir | Kenapa |
|---|---|---|
| 1 | Berjalan di **URL production**, bukan hanya di laptop pengembang | "Jalan di lokal" bukan bukti apa pun |
| 2 | **Operator sungguhan sudah memakainya** untuk pekerjaan nyata minimal 3 hari | Menemukan friksi yang tidak terlihat dari sisi pengembang |
| 3 | Diuji dengan **data asli**, bukan data contoh | Data lapangan selalu lebih kotor dari dugaan |
| 4 | **Backup sudah diuji restore** setelah perubahan skema | Backup yang belum pernah dipulihkan bukan backup |
| 5 | Tidak ada fitur setengah jadi yang terlihat pengguna | Tombol yang tidak berfungsi merusak kepercayaan pada seluruh sistem |
| 6 | Perubahan skema punya **migrasi tercatat**, bisa maju dan mundur | Agar Fase berikutnya tidak membangun di atas pasir |
| 7 | Dicatat di **runbook** (cara pakai + cara perbaiki bila rusak) | PIC harus bisa merawat sendiri setelah serah terima |

### 1.2 Gerbang fase

Fase berikutnya **tidak dimulai** sebelum fase sebelumnya lulus butir 1–7. Bila tergoda menyeberang lebih awal, yang harus dipangkas adalah **lingkup fase**, bukan kriteria selesainya.

### 1.3 Aturan pemangkasan

Ketika waktu menipis, urutan yang dikorbankan: **kenyamanan → keindahan → cakupan fitur**. Yang **tidak boleh** dikorbankan: kebenaran angka, keterlacakan audit, dan kualitas cetak.

---

## 2. Tenggat keras dari lapangan

Jadwal ini tidak ditentukan oleh tim, melainkan oleh apa yang sudah berjalan di kebun.

| Kapan | Peristiwa | Konsekuensi bagi sistem |
|---|---|---|
| **Akhir Juli** | Penyambungan dimulai | **Form kertas harus sudah di tangan supervisor.** Aplikasi boleh menyusul — data ditulis di kertas dulu. |
| **Agustus** | Penyaluran perdana 100 ribu bibit (±13 trip) | **BAST harus bisa dicetak.** Tidak ada serah terima tanpa BAST. |
| **Kapan saja** | Pemeriksa PPK/BPSB bisa datang | Akses baca-saja harus hidup lebih awal dari dugaan |
| **Oktober** | Penyaluran utama dimulai | Modul penyaluran + dashboard harus penuh |
| **Mingguan** | Laporan ke PPK/BPSB | Laporan mingguan siap sebelum permintaan pertama |
| **Desember** | Kontrak berakhir | Laporan akhir + serah terima sistem |

**Keuntungan paper-first:** karena pencatatan primer di kertas, keterlambatan aplikasi **tidak menghentikan lapangan**. Data menumpuk di kertas lalu diinput menyusul. Ini jaring pengaman terpenting proyek ini — jangan dirusak dengan memindahkan pencatatan ke aplikasi sebelum aplikasinya matang.

---

## 3. Fase 0 — Fondasi & Kesiapan Lapangan
**20 – 31 Juli** · *paling mendesak, sebagian di luar urusan koding*

### Lingkup

| Bidang | Pekerjaan |
|---|---|
| **Lapangan** | Cetak F-A/F-B/F-C, uji cetak 1 lembar dulu, bagikan ke supervisor, jelaskan cara mengisi |
| **Data** | Skema database final dari PRD v1.2 + bentuk formulir |
| **Infrastruktur** | VPS, Coolify, PostgreSQL, domain + SSL, object storage S3, backup offsite |
| **Repo** | Repositori git, struktur proyek Next.js, deploy pipeline ke Coolify |
| **Keputusan** | **Siapa yang membangun** (§0) |

### Kriteria selesai

- [ ] Form kertas **tercetak dan sudah dipegang supervisor** sebelum penyambungan dimulai
- [ ] Satu kartu F-A diuji isi oleh supervisor sungguhan; kolom yang terlalu sempit sudah diperbaiki
- [ ] Skema database ditinjau terhadap seluruh invariant §7 PRD dan seluruh kolom ketiga formulir — **tidak ada field di kertas yang tidak punya tempat di database**
- [ ] Aplikasi kosong ter-deploy di URL production dengan SSL aktif
- [ ] Backup otomatis berjalan, **dan satu restore sudah diuji ke database kosong**
- [ ] Runbook v0: cara deploy, cara restore, di mana kredensial disimpan

### Risiko utama

Percetakan lambat. **Mulai cetak hari ini** — ini satu-satunya pekerjaan Fase 0 yang tidak bisa dikejar dengan lembur.

---

## 4. Fase 1 — Cetak BAST & Serah Terima
**1 – 15 Agustus** · *melayani penyaluran perdana*

Dibangun lebih dulu karena dua alasan: penyaluran 100 ribu bibit jatuh Agustus, dan **kualitas cetak PDF adalah satu-satunya risiko teknis yang belum teruji sama sekali**. Bila pendekatan cetak gagal, itu harus ketahuan sekarang.

### Lingkup

- Autentikasi + 3 peran (admin / operator / viewer)
- Master: kelompok tani, personel, armada, varietas, blok
- Trip pengiriman + rincian muatan → cetak surat jalan
- BAST: penomoran, isi, status draft/terbit/batal + alasan, cetak PDF
- Alokasi BAST ke batch (many-to-many)

### Kriteria selesai

- [ ] **Satu BAST asli dicetak, ditandatangani, dan dipakai pada trip nyata** — bukan simulasi
- [ ] Cetakan diperiksa oleh orang yang biasa menangani dokumen resmi, dan dinyatakan layak diserahkan ke pejabat
- [ ] Nomor BAST **tidak bisa duplikat**, diuji dengan sengaja mencoba membuat duplikat
- [ ] BAST dibatalkan tetap tersimpan lengkap dengan alasan; nomornya tidak dipakai ulang
- [ ] Cetak diuji pada printer yang benar-benar dipakai, bukan hanya pratinjau layar
- [ ] Render PDF berantre — dua permintaan cetak bersamaan tidak membuat server tumbang

### Risiko utama

PDF terlihat bagus di layar tetapi buruk saat dicetak: tabel terpotong, margin meleset, huruf terlalu kecil. **Cetak fisik sejak hari pertama**, jangan menilai dari pratinjau.

---

## 5. Fase 2 — Input Produksi & Baseline
**16 Agustus – 5 September**

Setelah ini, tumpukan form kertas sejak akhir Juli harus habis terinput.

### Lingkup

- Import Excel: master bedeng (302) + posisi baseline 3 kohort
- Input milestone: semai, kesiapan batang bawah, sambung, monitoring, seleksi
- Layar grid: log pemeliharaan per blok (isi hanya yang ada kematian)
- Mutasi/pindah bibit
- Koreksi + audit log; pengecualian aturan 3 hari untuk data baseline
- Rekonsiliasi lunak + penanda `selisih_belum_dijelaskan`
- Daftar tunggakan di beranda operator
- Penanda `sumber_data: baseline | form`

### Kriteria selesai

- [ ] **302 bedeng terimport** dan cocok dengan papan lapangan
- [ ] **Seluruh form kertas sejak akhir Juli sudah terinput — tunggakan nol**
- [ ] **Operator menyelesaikan input harian dalam < 45 menit**, diukur, bukan diperkirakan
- [ ] Import diuji dengan file Excel **asli yang berantakan**, bukan template bersih
- [ ] Import punya pratinjau sebelum simpan, dan bisa dibatalkan tanpa menyisakan data separuh
- [ ] Selisih yang tidak balance **tersimpan dengan penanda**, tidak diblokir dan tidak hilang diam-diam
- [ ] Data baseline terkunci di akhir fase dengan penanda tanggal
- [ ] Satu koreksi diuji: nilai lama masih terbaca, alasan tersimpan, muncul di laporan rekonsiliasi

### Risiko utama

Import baseline dianggap pekerjaan sekali jalan. Kenyataannya berulang — data papan lapangan akan berubah dan perlu di-import ulang. **Import harus bisa dijalankan berkali-kali tanpa menggandakan data.**

---

## 6. Fase 3 — Laporan & Dashboard
**6 – 30 September**

### Lingkup

- Laporan mingguan PDF + Excel, cutoff tanggal aktivitas, snapshot terkunci
- Dashboard KPI: success rate agregat & **per klon**, survival rate, realisasi penyaluran
- **Dashboard corong** dengan proyeksi capaian
- Laporan rekonsiliasi: seluruh koreksi + selisih belum dijelaskan
- Dashboard baca-saja pemeriksa (dua bagian: Realisasi & Kontrak / Mutu & Ketertelusuran)

### Kriteria selesai

- [ ] **Laporan mingguan pertama dicetak dan benar-benar dikirim** ke PPK
- [ ] Snapshot terbukti tidak berubah: cetak laporan, masukkan data baru bertanggal mundur, cetak ulang — **angka harus sama**
- [ ] Success rate dihitung **tertimbang** (Σ berhasil ÷ Σ disambung), diuji dengan contoh yang membedakannya dari rata-rata persentase
- [ ] Survival rate menampilkan *"tidak tersedia — data baseline"* untuk bedeng baseline, **bukan angka karangan**
- [ ] Akun viewer diuji oleh **orang di luar tim**: bisa melihat, tidak bisa mengubah apa pun
- [ ] Laporan dicetak < 5 menit dari permintaan
- [ ] Proyeksi corong dibandingkan dengan hitungan tangan Lampiran B dan hasilnya cocok

### Risiko utama

Dashboard tampak benar dengan data contoh lalu ambruk dengan data asli — terutama ketika ada bedeng tanpa monitoring, batch tanpa seleksi, atau angka nol sebagai pembagi. **Uji dengan data yang tidak lengkap sejak awal**, karena begitulah data sungguhan.

---

## 7. Fase 4 — Penyaluran Skala Penuh
**25 September – 20 Oktober** · *sebagian tumpang tindih dengan Fase 3*

> Bila pengembang hanya satu orang, Fase 3 dan 4 **harus berurutan**, dan lingkup Fase 3 dipadatkan ke laporan mingguan + KPI inti saja. Corong dan dashboard pemeriksa boleh menyusul di Fase 5.

### Lingkup

- Kalender trip berjangkar jadwal feri (Amolengu–Labuan sering; Kabaena 3×/minggu, hari tetap)
- Dashboard penyaluran: target vs realisasi per kabupaten & kelompok tani
- Stok bibit siap salur
- Penambahan kelompok tani oleh operator kapan saja
- Blokir keras: BAST tidak boleh melebihi stok siap salur

### Kriteria selesai

- [ ] **Satu minggu penuh penyaluran berjalan lewat sistem tanpa pencatatan manual paralel**
- [ ] Enam trip dalam seminggu tercatat lancar, termasuk hari feri Kabaena
- [ ] Percobaan menerbitkan BAST melebihi stok **ditolak sistem** — diuji dengan sengaja
- [ ] Kelompok tani baru bisa ditambah operator tanpa bantuan pengembang
- [ ] Realisasi penyaluran di dashboard cocok dengan jumlah BAST fisik yang ditandatangani

### Risiko utama

Modul ini baru terbukti saat truk benar-benar jalan. **Jangan jadwalkan pengembang cuti** di dua minggu pertama Oktober.

---

## 8. Fase 5 — Masa Salur & Serah Terima
**21 Oktober – 31 Desember**

### Lingkup

- Pendampingan operasional selama masa salur
- Perbaikan dari pemakaian nyata (bukan penambahan fitur baru)
- Laporan akhir proyek
- Serah terima sistem ke PIC

### Kriteria selesai

- [ ] Laporan mingguan berjalan **12 minggu berturut-turut tanpa gangguan**
- [ ] **PIC berhasil memulihkan backup sendiri** tanpa bantuan pengembang — diuji, bukan dijelaskan
- [ ] Runbook lengkap: deploy, restore, rotasi kredensial, penanganan gangguan umum
- [ ] Laporan akhir proyek tercetak dan diserahkan
- [ ] Daftar utang teknis dan item roadmap diserahkan tertulis

---

## 9. Cara sebuah fase gagal diam-diam

Enam pola yang paling sering membuat proyek terlihat selesai padahal belum:

| Pola | Tanda | Penangkal |
|---|---|---|
| **"Sudah jalan di lokal"** | Belum pernah menyentuh production | Butir 1 Definisi Selesai |
| **Data contoh yang terlalu rapi** | Semua bedeng punya data lengkap | Uji dengan bedeng tanpa monitoring, tanpa seleksi, angka nol |
| **Cetak dinilai dari layar** | Belum pernah keluar dari printer | Cetak fisik sejak hari pertama |
| **Fitur 90%** | Tombol ada tapi belum berfungsi | Sembunyikan sampai benar-benar jalan |
| **Backup belum diuji** | Konfigurasi ada, restore belum pernah | Restore ke database kosong tiap perubahan skema |
| **Operator belum menyentuh** | Hanya pengembang yang pernah memakai | Butir 2 Definisi Selesai |

---

## 10. Jalur minimum bila terlambat

Bila pengembangan meleset jauh, inilah yang **wajib ada** dan apa yang boleh ditunda:

| Prioritas | Wajib | Kapan | Kalau tidak ada |
|---|---|---|---|
| 1 | **Cetak BAST** | Agustus | Penyaluran berhenti — tidak ada serah terima tanpa BAST |
| 2 | **Laporan mingguan** | sebelum permintaan pertama PPK | Kewajiban kontrak tidak terpenuhi |
| 3 | **Input produksi + baseline** | sebelum Oktober | Laporan tidak punya isi |
| 4 | Dashboard corong | boleh Desember | Kehilangan peringatan dini, bukan kehilangan kewajiban |
| 5 | Dashboard pemeriksa | boleh menyusul | Pemeriksa dilayani dengan laporan cetak dulu |

**Cadangan darurat:** untuk ±13 trip bulan Agustus, BAST masih bisa dibuat manual dari template Word lalu diinput ke sistem belakangan. Ini menyelamatkan Agustus, tetapi **tidak boleh jadi kebiasaan** — begitu penyaluran mencapai 6 trip/minggu di Oktober, pencatatan manual akan tertinggal dan angka laporan tidak lagi bisa dipercaya.

---

## 11. Ritme kerja mingguan

Agar tidak ada yang terlewat tanpa perlu rapat panjang:

| Kapan | Kegiatan | Keluaran |
|---|---|---|
| **Senin** | Tinjau daftar tunggakan & selisih belum dijelaskan | Daftar yang harus dikejar minggu ini |
| **Setiap hari** | Sesi input sore operator | Tunggakan nol setiap hari |
| **Jumat** | Cutoff laporan mingguan + cetak snapshot | Laporan terkirim |
| **Akhir fase** | Periksa checklist Definisi Selesai bersama | Gerbang fase dibuka atau ditahan |

---

## 12. Yang masih harus diputuskan

| Item | Dampak bila tertunda |
|---|---|
| **Siapa yang membangun** | Seluruh jadwal ini menggantung |
| Laju sambung per orang per hari | Proyeksi corong memakai asumsi 300/hari |
| Hari keberangkatan feri Kabaena | Kalender trip belum bisa akurat |
| Target salur yang disepakati PPK | Penyebut KPI realisasi belum pasti (kapasitas ±1,39 juta vs target 2 juta) |
| Format laporan baku BPSB | Bisa memunculkan pekerjaan cetak tambahan di Fase 3 |

---

*Rencana ini turunan dari `PRD_Persemaian_Kakao.md` v1.2. Bila keduanya berbeda, PRD yang berlaku dan rencana ini yang diperbarui.*
