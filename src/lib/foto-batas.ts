/**
 * Batas unggah foto — dipakai bersama oleh server (validasi di lib/foto.ts)
 * dan klien (komponen IsianFoto), maka TIDAK boleh mengimpor "server-only".
 */

/** Batas jumlah foto per catatan — foto bersifat sampel, bukan wajib (PRD R4). */
export const MAKS_FOTO = 6;

/** Batas ukuran per berkas. Normalnya ±300 KB setelah kompresi di browser;
 * 5 MB memberi ruang bila kompresi gagal dan berkas asli yang terkirim. */
export const MAKS_UKURAN = 5 * 1024 * 1024;

/** Tipe MIME yang diterima server, beserta ekstensi kunci objeknya. */
export const TIPE_BOLEH: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};
