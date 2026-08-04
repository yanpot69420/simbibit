/**
 * Pengenal pelanggaran indeks unik dari database.
 *
 * Kenapa ini perlu ada sendiri: drizzle-orm membungkus galat driver menjadi
 * `DrizzleQueryError` yang PESANNYA memuat teks kueri, bukan nama indeks —
 * nama itu hanya tersimpan pada galat asli di `cause.constraint_name`.
 * Pemeriksaan lama `String(e).includes("nama_idx")` karena itu tidak pernah
 * cocok, dan akibatnya tidak kentara:
 *
 *   - Menambah data ganda (kode blok, nama varietas, nomor DO) berakhir
 *     dengan galat 500, bukan pesan yang bisa dibaca operator.
 *   - Loop coba-ulang nomor BAST dan nomor trip TIDAK PERNAH berputar; ia
 *     langsung melempar. Padahal justru itu jaring pengaman "nomor BAST tidak
 *     didaur ulang" (PRD §7.1).
 *
 * Rantai `cause` ditelusuri karena pembungkusnya bisa lebih dari satu lapis,
 * dan `message` tetap ikut diperiksa supaya tetap bekerja bila suatu saat
 * drizzle berhenti membungkus (atau driver-nya diganti).
 */

const MAKS_LAPIS = 5;

export function galatIndeksUnik(e: unknown, namaIndeks: string): boolean {
  let kini: unknown = e;

  for (let lapis = 0; lapis < MAKS_LAPIS && kini != null; lapis++) {
    const g = kini as {
      constraint_name?: unknown;
      message?: unknown;
      cause?: unknown;
    };

    if (g.constraint_name === namaIndeks) return true;
    if (typeof g.message === "string" && g.message.includes(namaIndeks)) {
      return true;
    }
    kini = g.cause;
  }

  return false;
}
