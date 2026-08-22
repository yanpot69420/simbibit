"use server";

/**
 * Satu-satunya pintu "urungkan".
 *
 * Semua aksi memakai aksi ini, bukan pembatal masing-masing: yang diurungkan
 * adalah rupa-sebelum yang sudah direkam mesin di `lib/urung.ts`, jadi tidak
 * ada logika per-aksi yang bisa tertinggal saat aksinya berubah.
 *
 * Yang dikirim peramban hanya NOMOR entri audit. Isi barisnya tetap di server;
 * pratinjau yang dikirim ke klien selalu bisa disunting sebelum kembali, dan
 * undo yang mempercayainya berarti siapa pun bisa menulis apa saja ke tabel
 * mana saja.
 *
 * Berkas ini sengaja tipis: seluruh penjagaan — pemilik, usia, sudah pernah
 * diurungkan, tabrakan — tinggal di `urungkanEntri()` supaya bisa diuji skrip
 * tanpa memalsukan kuki sesi (lihat `scripts/uji-urung.ts`).
 */

import { revalidatePath } from "next/cache";
import { sesiUntukAksi } from "@/lib/guard";
import { kabarUrungTertunda, urungkanEntri } from "@/lib/urung";
import type { HasilAksi, TokenUrung } from "@/lib/hasil-aksi";

export async function urungkan(
  _prev: HasilAksi,
  formData: FormData,
): Promise<HasilAksi> {
  let sesi;
  try {
    sesi = await sesiUntukAksi();
  } catch (e) {
    return { galat: (e as Error).message };
  }

  const hasil = await urungkanEntri(sesi, Number(formData.get("auditId")));
  for (const j of hasil.jalur ?? []) segarkan(j);
  return { galat: hasil.galat, sukses: hasil.sukses };
}

/**
 * Menyegarkan satu path.
 *
 * Rute dinamis disimpan apa adanya dengan kurung siku (`/bedeng/[id]`) dan
 * disegarkan sebagai tipe "page"; tanpa itu Next hanya menyegarkan path
 * harfiah yang tidak pernah cocok dengan halaman mana pun.
 */
function segarkan(jalur: string): void {
  if (jalur.includes("[")) revalidatePath(jalur, "page");
  else revalidatePath(jalur);
}

/**
 * Mengambil kabar yang dititipkan aksi lewat parameter URL `?urung=<id>`.
 *
 * Dipakai aksi yang mengalihkan halaman dari server sehingga hasilnya tidak
 * pernah sampai ke `useActionState` — lihat `kabarUrungTertunda`. Mengembalikan
 * `null` bila tokennya bukan milik pemakai ini, sudah diurungkan, atau sudah
 * kedaluwarsa; snackbar lalu tidak muncul sama sekali.
 */
export async function ambilKabarUrung(
  auditId: number,
): Promise<{ pesan: string; urung: TokenUrung } | null> {
  try {
    const sesi = await sesiUntukAksi();
    return await kabarUrungTertunda(sesi, auditId);
  } catch {
    return null;
  }
}
