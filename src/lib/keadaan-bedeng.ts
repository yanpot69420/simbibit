/**
 * Nama, keterangan, dan warna tiap KEADAAN bibit di dalam satu bedeng.
 *
 * Sengaja TERPISAH dari `komposisi-bedeng.ts`. Modul itu `server-only` karena
 * menyentuh database, sedangkan daftar bedeng menggambar bar komposisi di
 * klien. Menaruh konstanta ini di sana membuat modul klien menariknya lewat
 * jalur yang dilarang; menaruhnya di modul klien membuat halaman server
 * membacanya sebagai `undefined` tanpa satu pun galat — jebakan yang sudah
 * pernah terjadi pada `status-bedeng.ts`.
 */

/** Urut dari hulu ke hilir; urutan ini dipakai juga oleh bar bertumpuk. */
export const KEADAAN = [
  "semai",
  "belum_siap",
  "siap_sambung",
  "tersambung",
  "lolos_monitoring",
  "perlu_perawatan",
  "siap_salur",
] as const;

export type Keadaan = (typeof KEADAAN)[number];

export const LABEL_KEADAAN: Record<Keadaan, string> = {
  semai: "Semai",
  belum_siap: "Belum siap sambung",
  siap_sambung: "Siap sambung",
  tersambung: "Tersambung",
  lolos_monitoring: "Lolos monitoring",
  perlu_perawatan: "Perlu perawatan",
  siap_salur: "Siap salur",
};

export const KET_KEADAAN: Record<Keadaan, string> = {
  semai: "Sudah disemai, kesiapan batang bawahnya belum dinilai.",
  belum_siap: "Sudah dinilai, batang bawahnya belum memenuhi syarat sambung.",
  siap_sambung: "Batang bawah siap, penyambungan belum dikerjakan.",
  tersambung: "Sudah disambung, keberhasilannya belum dimonitor.",
  lolos_monitoring: "Sambungan jadi, seleksi belum dikerjakan.",
  perlu_perawatan: "Lolos seleksi dengan catatan — belum boleh disalurkan.",
  siap_salur: "Lolos seleksi dan siap masuk BAST.",
};

/**
 * Kelas Tailwind untuk bar bertumpuk. Ditulis lengkap, bukan dirangkai
 * (`bg-tahap-${i}`), supaya pemindai Tailwind bisa menemukannya.
 */
export const WARNA_KEADAAN: Record<Keadaan, string> = {
  semai: "bg-tahap-1",
  belum_siap: "bg-tahap-2",
  siap_sambung: "bg-tahap-3",
  tersambung: "bg-tahap-4",
  lolos_monitoring: "bg-tahap-5",
  perlu_perawatan: "bg-tahap-6",
  siap_salur: "bg-tahap-7",
};

/**
 * Warna yang sama, tetapi sebagai nilai CSS — bukan kelas Tailwind.
 *
 * SVG mewarnai lewat atribut `stroke`/`fill`, bukan lewat kelas latar, jadi
 * grafik donat butuh bentuk ini. Dijaga sejajar dengan `WARNA_KEADAAN` di
 * atas: keduanya menunjuk variabel `--color-tahap-*` yang sama, sehingga
 * mengubah tangga warnanya di globals.css cukup sekali.
 */
export const VAR_KEADAAN: Record<Keadaan, string> = {
  semai: "var(--color-tahap-1)",
  belum_siap: "var(--color-tahap-2)",
  siap_sambung: "var(--color-tahap-3)",
  tersambung: "var(--color-tahap-4)",
  lolos_monitoring: "var(--color-tahap-5)",
  perlu_perawatan: "var(--color-tahap-6)",
  siap_salur: "var(--color-tahap-7)",
};

/**
 * Padanan di atas PERMUKAAN GELAP — panel hijau halaman login.
 *
 * Bukan versi lebih terang yang dihitung di tempat, melainkan tangga tersendiri
 * yang diuji terhadap latarnya (lihat globals.css). Memakai tangga terang apa
 * adanya di sana membuat dua tahap terakhir lenyap ke dalam latar.
 */
export const WARNA_KEADAAN_TERANG: Record<Keadaan, string> = {
  semai: "bg-tahap-1-terang",
  belum_siap: "bg-tahap-2-terang",
  siap_sambung: "bg-tahap-3-terang",
  tersambung: "bg-tahap-4-terang",
  lolos_monitoring: "bg-tahap-5-terang",
  perlu_perawatan: "bg-tahap-6-terang",
  siap_salur: "bg-tahap-7-terang",
};

export const VAR_KEADAAN_TERANG: Record<Keadaan, string> = {
  semai: "var(--color-tahap-1-terang)",
  belum_siap: "var(--color-tahap-2-terang)",
  siap_sambung: "var(--color-tahap-3-terang)",
  tersambung: "var(--color-tahap-4-terang)",
  lolos_monitoring: "var(--color-tahap-5-terang)",
  perlu_perawatan: "var(--color-tahap-6-terang)",
  siap_salur: "var(--color-tahap-7-terang)",
};
