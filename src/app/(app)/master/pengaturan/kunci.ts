/**
 * Kunci pengaturan yang boleh diubah lewat aplikasi, beserta bentuk nilainya.
 *
 * Berkas ini SENGAJA terpisah dari actions.ts: modul bertanda "use server"
 * hanya boleh mengekspor fungsi async, sehingga konstanta yang diekspor dari
 * sana tidak pernah sampai ke komponen klien — bug yang tidak memunculkan
 * galat, hanya membuat form tampil kosong.
 *
 * Daftar putih ini juga menjadi pembatas: `pengaturan` adalah tabel kunci-nilai
 * bebas, dan tanpa daftar ini satu salah ketik nama kunci akan membuat baris
 * baru yang tidak pernah dibaca siapa pun.
 */
export type JenisPengaturan = "angka" | "desimal" | "persen" | "teks" | "tanggal";

export const KUNCI_DIIZINKAN: Record<
  string,
  { label: string; jenis: JenisPengaturan; satuan?: string }
> = {
  target_salur_kontrak: { label: "Target salur kontrak", jenis: "angka", satuan: "bibit" },
  proyeksi_capaian: { label: "Proyeksi capaian s.d. Desember", jenis: "angka", satuan: "bibit" },
  jumlah_penyambung: { label: "Jumlah penyambung", jenis: "angka", satuan: "orang" },
  laju_sambung_per_orang: { label: "Laju sambung per orang", jenis: "angka", satuan: "sambungan/hari" },
  hari_kerja_per_minggu: { label: "Hari kerja per minggu", jenis: "angka", satuan: "hari" },
  jendela_sambung_minggu: { label: "Jendela penyambungan", jenis: "angka", satuan: "minggu" },
  yield_keseluruhan: { label: "Yield keseluruhan", jenis: "desimal", satuan: "0–1" },
  bulan_pematangan: { label: "Pematangan pasca sambung", jenis: "angka", satuan: "bulan" },
  kapasitas_truk: { label: "Kapasitas truk", jenis: "angka", satuan: "bibit/trip" },
  tanggal_go_live: { label: "Tanggal go-live", jenis: "tanggal" },
  nama_kontraktor: { label: "Nama kontraktor", jenis: "teks" },
  // Rekap pemeliharaan: blok ditandai terlambat bila kegiatan terakhir lebih lama dari selang ini.
  selang_pupuk_hari: { label: "Selang maksimum pemupukan", jenis: "angka", satuan: "hari" },
  selang_penyiangan_hari: { label: "Selang maksimum penyiangan", jenis: "angka", satuan: "hari" },
  selang_hama_hari: { label: "Selang maksimum pengendalian hama", jenis: "angka", satuan: "hari" },
  selang_penyakit_hari: { label: "Selang maksimum pengendalian penyakit", jenis: "angka", satuan: "hari" },
  kata_kunci_penyakit: { label: "Kata kunci pengendalian penyakit di catatan", jenis: "teks", satuan: "pisahkan dengan koma" },
  batas_kematian_bulanan: { label: "Batas laju kematian", jenis: "persen", satuan: "% per 30 hari" },
  // Peta bedeng & kurva populasi: bedeng ditandai bila survival-nya di bawah angka ini.
  target_survival: { label: "Target survival bedeng", jenis: "persen", satuan: "% hidup dari disemai" },
  // Beranda & Kurva S pemeriksa: tenggat kontrak dan taksiran kapasitas armada.
  batas_kontrak: { label: "Batas akhir penyaluran kontrak", jenis: "tanggal" },
  mulai_salur: { label: "Awal rencana penyaluran (Kurva S)", jenis: "tanggal" },
  siklus_trip_hari: { label: "Siklus satu trip truk", jenis: "desimal", satuan: "hari" },
};
