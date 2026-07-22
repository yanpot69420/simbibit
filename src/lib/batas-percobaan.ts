import "server-only";

/**
 * Pembatas percobaan masuk.
 *
 * Sistem ini akan berada di URL publik dengan nama pengguna yang mudah ditebak
 * (`admin`, `operator`, `ppk`, `bpsb`), sehingga tanpa pembatasan seseorang
 * bisa mencoba sandi tanpa henti. bcrypt memang lambat, tetapi kelambatan itu
 * memperlambat penyerang sekaligus server — bukan pengganti pembatasan.
 *
 * Disimpan di MEMORI, bukan database. Alasannya sepadan dengan skalanya:
 * aplikasi ini satu instance dengan segelintir pengguna, dan menulis tiap
 * percobaan gagal ke database justru memberi penyerang cara membebani disk.
 * Konsekuensinya jujur disebut: hitungan ini hilang saat aplikasi di-deploy
 * ulang atau restart — dapat diterima, karena penyerang tidak bisa memicu
 * restart itu sendiri.
 */

const MAKS_GAGAL = 5;
const JENDELA_MS = 15 * 60 * 1000; // percobaan gagal "kedaluwarsa" setelah 15 menit
const KUNCI_MS = 15 * 60 * 1000; // lama terkunci setelah melewati batas

type Catatan = { gagal: number; sejak: number; terkunciSampai?: number };
const catatan = new Map<string, Catatan>();

/** Bersihkan entri lama agar Map tidak tumbuh tanpa batas. */
function sapu(sekarang: number) {
  if (catatan.size < 500) return;
  for (const [k, c] of catatan) {
    const kedaluwarsa =
      (c.terkunciSampai ?? 0) < sekarang && sekarang - c.sejak > JENDELA_MS;
    if (kedaluwarsa) catatan.delete(k);
  }
}

export type StatusBatas = { boleh: true } | { boleh: false; detikLagi: number };

/** Periksa apakah kunci (mis. username) masih boleh mencoba. */
export function periksaBatas(kunci: string): StatusBatas {
  const sekarang = Date.now();
  const c = catatan.get(kunci);
  if (!c) return { boleh: true };

  if (c.terkunciSampai && c.terkunciSampai > sekarang) {
    return { boleh: false, detikLagi: Math.ceil((c.terkunciSampai - sekarang) / 1000) };
  }
  // Jendela lewat -> mulai dari nol lagi.
  if (sekarang - c.sejak > JENDELA_MS) {
    catatan.delete(kunci);
  }
  return { boleh: true };
}

/** Catat satu percobaan gagal; mengunci bila melewati batas. */
export function catatGagal(kunci: string): StatusBatas {
  const sekarang = Date.now();
  sapu(sekarang);

  const c = catatan.get(kunci);
  if (!c || sekarang - c.sejak > JENDELA_MS) {
    catatan.set(kunci, { gagal: 1, sejak: sekarang });
    return { boleh: true };
  }

  c.gagal += 1;
  if (c.gagal >= MAKS_GAGAL) {
    c.terkunciSampai = sekarang + KUNCI_MS;
    c.gagal = 0;
    c.sejak = sekarang;
    return { boleh: false, detikLagi: Math.ceil(KUNCI_MS / 1000) };
  }
  return { boleh: true };
}

/** Berhasil masuk -> hapus hitungan. */
export function resetBatas(kunci: string) {
  catatan.delete(kunci);
}
