# Perbaikan rekonsiliasi penyambungan parsial

## Lingkup dan status

Perbaikan awal dikerjakan di `fix/rekonsiliasi-sambung-parsial` dari `87662ef`,
lalu digabungkan bersama fitur pemeliharaan/rekap dalam branch publikasi
`feat/impor-pemeliharaan-rekap`. Konteks lengkap: [`PROJECT_CONTEXT.md`](../PROJECT_CONTEXT.md).

Patch memperbaiki perhitungan rekonsiliasi pada impor riwayat milestone, input
formulir, dan hitung ulang setelah koreksi. Tidak ada migrasi skema, perubahan
workbook produksi, penghapusan data, atau pembetulan angka sumber. Publikasi
kode di branch fitur tidak mengaktifkan hitung ulang data atau deployment.

**Flag lama tidak berubah otomatis karena kode diperbaiki.** Penerapan hitung
ulang pada data dev atau produksi memerlukan izin tersendiri, backup, audit,
dan pembacaan ulang target yang sama. Jangan reset atau mengimpor ulang baseline
hanya untuk menghilangkan peringatan.

## Aturan perhitungan

- Semai dan sambung adalah kejadian incremental; acuan tahap berikutnya memakai
  seluruh kejadian yang telah terjadi sampai tanggal target.
- Kesiapan, monitoring, dan seleksi adalah potret. Pilih potret terakhir menurut
  tanggal aktivitas lalu ID; jangan menjumlahkan penilaian berulang.
- Sambung berikutnya memakai saldo kesiapan/semai setelah mengurangi sambung
  terdahulu, bukan membandingkan setiap fragmen dengan kesiapan penuh.
- Perhitungan historis tidak boleh membaca catatan masa depan.
- Untuk sambung tersimpan, pemanggil menyertakan ID target. Di tanggal yang sama,
  hanya sambung ber-ID lebih kecil yang merupakan pendahulu; catatan sendiri
  dan catatan sesudahnya tidak ikut dikurangi. Form sebelum insert belum punya
  ID dan menganggap seluruh sambung yang sudah tersimpan pada tanggal itu
  sebagai pendahulu. Urutan lintas tahap pada tanggal sama mengikuti urutan
  tahap, bukan urutan ID, agar input hulu susulan tetap sah.
- Kematian dan mutasi dihitung pada interval `(tanggal acuan, tanggal target]`.
  Untuk acuan incremental, interval dimulai dari kejadian pertama; untuk potret,
  dimulai dari potret terbaru agar kehilangan yang sudah terserap potret tidak
  dikurangkan lagi.

`jumlahMasukRekonsiliasi()` menyamakan normalisasi form, impor, dan koreksi:
jumlah disambung+sisa, berhasil+gagal, atau layak+perlu perawatan+reject.
Jumlah masuk eksplisit tetap dihormati; kesiapan tetap mendahulukan jumlah siap
seperti kontrak form sebelumnya. Nol berbeda dari nilai yang belum diketahui.
Pada form baru, nilai acuan ini juga mengisi kolom jumlah masuk. Pada impor,
jumlah masuk yang sengaja nullable **tetap nullable**; normalisasi hanya menjadi
input perhitungan agar tidak mengubah semantik KPI impor.

Penjagaan konsistensi antarkolom sambung, monitoring, dan lolos BPSB dipakai
bersama oleh form, impor setelah upsert, dan hitung ulang. Koreksi tidak boleh menghapus flag hanya
karena jumlah masuk catatan impor kosong atau karena pemeriksaan internal
terlewati.

### Perbaikan blocker R1: record final setelah upsert

Impor sambung/monitoring/seleksi tidak menimpa `jumlahMasuk` eksplisit catatan
form lama. Kolom yang tidak ada di template juga tetap dipertahankan. Karena
itu, payload impor bukan sumber kebenaran untuk flag. Setelah seluruh upsert,
loop produksi `rekonsiliasiImpor()` menerima ID target dan memanggil
`hitungUlangSelisih(id, tx)`: record final dibaca dalam transaksi yang sama,
dinormalisasi dengan `jumlahMasukRekonsiliasi()`, dan diperiksa dengan
`peringatanKonsistensiMilestone()`. Hitungan baris berselisih mengikuti hasil
gabungan itu. `jumlahMasuk` yang nullable pada impor baru tidak diisi otomatis.

Contoh regresi R1: kesiapan 100, sambung terdahulu 90, lalu catatan form
ber-`jumlahMasuk=20` diperbarui menjadi disambung 10 dan sisa 0. Payload 10
memang sama dengan saldo 10, tetapi record final tetap tidak konsisten dan
harus berflag. Hitung ulang tanpa mengubah angka tidak boleh mengubah hasil.

## Menjalankan pengujian

Gunakan dependensi yang sudah terkunci dalam proyek; tidak menambah framework.
Siapkan **database lokal terpisah** dengan skema hasil migrasi, bukan database
dev yang sedang dipakai dan bukan produksi. Nama wajib berawalan
`simbibit_uji_rekon_`. Sumber host/kredensial dibaca dari environment atau
`.env.local`, lalu nama database diganti hanya di proses pengujian. Host
non-loopback ditolak sebelum koneksi. Jangan cetak connection string.

```bash
npm run test:rekonsiliasi -- simbibit_uji_rekon_contoh
npm run typecheck
npm run lint
```

Mode standar menjalankan 19 kasus mandiri dan tidak membutuhkan Excel privat
atau data master seed. Setiap kasus menyisipkan fixture dalam transaksi lalu
membatalkannya, termasuk ketika assertion gagal. Sequence database uji dapat
maju; ini bukan inspeksi baca-saja.

Untuk uji tambahan pada **salinan terisolasi** dataset dua file yang sudah
berisi 1.547 catatan dan 126 flag:

```bash
npm run test:rekonsiliasi -- simbibit_uji_rekon_contoh --salinan-data
```

Mode ini menambahkan kasus ke-20: hitung ulang 1.176 milestone melalui fungsi
koreksi asli di dalam transaksi, bandingkan seluruh kolom sebelum/sesudah,
lalu batalkan transaksi. Salinan privat tidak disertakan di Git dan tidak
tersedia dari clone baru. Mode ini bukan perintah pembaruan massal.

## Bukti eksekusi lokal

Pada PostgreSQL terisolasi, 20/20 kasus lulus. Reproduksi bug dilakukan dengan
siklus RED→GREEN: saldo fragmen kedua, agregat sambung untuk seleksi, kontaminasi
tanggal masa depan, urutan ID pada tanggal sama, kehilangan antarfragmen,
akumulasi semai, koreksi catatan nullable, normalisasi input, serta penjagaan
konsistensi setelah koreksi.

Untuk R1, tes ditulis terlebih dahulu, lalu loop importer diekstrak secara
mekanis tanpa perubahan algoritme (kesamaan loop diverifikasi). Eksekusi RED
menghasilkan **17/18 lulus**, dengan regresi baru gagal karena flag menjadi
`false`, bukan `true`. Setelah loop memakai pembacaan record final melalui
helper bersama, eksekusi GREEN pertama **18/18 lulus**. Dua cakupan tambahan
R1 kemudian memeriksa konsistensi BPSB yang dipertahankan meski normalisasi
seimbang, serta normalisasi perawatan tersimpan tanpa mengisi jumlah masuk
nullable; hasil akhir **20/20 lulus**. Dua kasus tambahan tersebut adalah
cakupan setelah GREEN, bukan klaim siklus RED baru.

Regresi memanggil loop produksi yang juga dipanggil action importer, dengan
fixture update pada cabang upsert dan transaksi PostgreSQL asli. Ini bukan
pengujian unggah Excel, autentikasi, pembentukan seluruh payload, atau server
action Next secara end-to-end. Log RED/GREEN dan hash sumber disimpan terpisah
di artefak privat `keluaran/verifikasi-rekonsiliasi-branch/r1/`; snapshot dan
verdict review sebelumnya tidak diubah. Penutupan R1 telah lulus review
independen; persetujuan itu hanya berlaku untuk hash sumber yang ditinjau,
bukan izin memperbarui data operasional atau merge/deploy.

Hasil uji salinan dataset:

| Pemeriksaan | Hasil |
|---|---:|
| Flag sebelum hitung ulang | 126 |
| Flag sesudah hitung ulang dalam transaksi uji | 1 |
| Selisih sumber yang tetap terdeteksi | 356 |
| Jumlah siap salur | 2.079.124 |
| Kolom selain flag berubah | 0 |

Pembacaan setelah rollback membuktikan salinan kembali memiliki 1.547 catatan,
126 flag, dan fingerprint isi seluruh 21 tabel public sama dengan sebelum uji;
angka satu di atas bukan klaim bahwa data dev aktif sudah diperbarui.
Typecheck lulus; lint tanpa error, dengan satu warning lama di
`scripts/uji-import.ts` mengenai variabel `c1`.

## Batas model dan pekerjaan terpisah

- Log kematian/mutasi hanya menyebut bedeng, bukan tranche atau keadaan bibit.
  Patch mempertahankan akuntansi bedeng berbasis tanggal; tidak mengklaim dapat
  menentukan kehilangan terjadi pada bibit belum disambung atau sudah disambung.
  Waktu intrahari tidak tersedia; kehilangan pada tanggal potret diasumsikan
  sudah tercakup potret, sesuai batas interval yang dipakai sebelumnya.
- Potret kesiapan diperlakukan sebagai potret bedeng, bukan tambahan kesiapan.
  Bila pencatatan lapangan sebenarnya memakai saldo tersisa, kontraknya harus
  diluruskan terlebih dahulu, bukan mencampur kedua arti.
- Tidak ada migrasi unique constraint atau pembersihan duplikat warisan.
  Impor tetap memakai kunci bedeng+tahap+tanggal; duplikat historis harus
  diperiksa tersendiri sebelum operasi massal. Identitas target tidak membuat
  duplikat menjadi sah atau menggabungkannya otomatis.
- Mengubah catatan hulu tidak otomatis menghitung ulang seluruh catatan hilir.
  Patch ini tidak menambahkan propagasi koreksi atau job pembaruan massal.
- Jumlah masuk yang sudah tersimpan diperlakukan sebagai acuan tersendiri,
  termasuk yang diturunkan saat menyimpan form. Koreksi komponen (misalnya
  jumlah layak) tidak otomatis menulis ulang jumlah masuk; operator perlu
  meninjau kedua kolom agar tidak menyamarkan perbedaan yang masih sah.
- Kesiapan mendahulukan jumlah siap. UI koreksi saat ini belum menawarkan
  kolom jumlah siap; koreksi jumlah masuk saja tidak otomatis memperbaiki
  potret kesiapan. Penyelarasan UI tersebut merupakan pekerjaan terpisah.
- Selisih sumber tidak boleh ditutup dengan reject/kematian karangan atau
  mematikan semua flag. Penempatan selisih pada suatu bedeng hasil rekonstruksi
  dev bukan bukti lokasi asal selisih lapangan.
- Penataan placeholder master, perhitungan ulang flag dev aktif dan deployment
  produksi bukan konsekuensi otomatis dari publikasi branch ini.
