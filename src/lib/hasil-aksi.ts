/**
 * Bentuk hasil server action yang dipakai bersama.
 *
 * Modul ini SENGAJA tanpa `server-only` dan tanpa impor apa pun: snackbar di
 * sisi klien membaca bentuk yang sama dengan yang ditulis aksi di sisi server,
 * dan satu-satunya cara menjamin keduanya tidak menyimpang adalah memakai
 * definisi yang sama persis.
 *
 * Tiap aksi masih boleh punya tipe hasilnya sendiri — yang sudah ada tetap
 * berlaku; ini hanya menamai bagian yang seragam di antara semuanya.
 */

/**
 * Tanda bahwa sebuah aksi bisa diurungkan.
 *
 * Isinya hanya id entri audit dan sebuah label. Rupa-sebelum yang sebenarnya
 * tinggal di `audit_log.detail` di server dan TIDAK pernah dikirim ke
 * peramban: potret baris bisa memuat kolom yang tidak berhak dilihat pemakai,
 * dan apa pun yang dikirim ke klien bisa disunting sebelum kembali.
 */
export type TokenUrung = {
  /** Id `audit_log` yang menyimpan rupa-sebelum. */
  auditId: number;
  /** Kalimat pendek di snackbar, mis. "Hapus personel Andi". */
  label: string;
};

/**
 * Bagian hasil yang dibaca snackbar. Aksi boleh mengembalikan lebih dari ini.
 *
 * `sukses` berupa string dipakai apa adanya sebagai teks snackbar; `true`
 * dipakai form lama yang hanya menandai berhasil tanpa kalimat, dan snackbar
 * memakai teks bawaan untuknya.
 */
export type HasilAksi = {
  galat?: string;
  sukses?: string | boolean;
  peringatan?: string;
  urung?: TokenUrung;
};
