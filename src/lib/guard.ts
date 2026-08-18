/**
 * Penjaga otorisasi sisi server.
 *
 * `proxy.ts` hanya melakukan pemeriksaan optimistis (ada cookie atau tidak) —
 * dokumentasi Next.js menegaskan proxy bukan solusi otorisasi. Pemeriksaan
 * yang sebenarnya dilakukan di sini, dipanggil dari setiap page dan server action.
 */

import "server-only";
import { redirect } from "next/navigation";
import { bacaSesi, type Sesi } from "./auth";
import type { Peran } from "@/db/schema";

/**
 * `?sesi=habis` memberi tahu proxy bahwa cookie yang mungkin masih menempel
 * di browser sudah TIDAK berlaku — tanda tangan tak sah setelah rotasi
 * AUTH_SECRET, token kedaluwarsa, atau akunnya dinonaktifkan. Tanpa penanda
 * ini proxy memantulkan /login kembali ke / dan terjadi gelung. Lihat
 * `src/proxy.ts`.
 */
const TUJUAN_MASUK = "/login?sesi=habis";

export async function wajibSesi(): Promise<Sesi> {
  const sesi = await bacaSesi();
  if (!sesi) redirect(TUJUAN_MASUK);
  return sesi;
}

export async function wajibPeran(...peran: Peran[]): Promise<Sesi> {
  const sesi = await wajibSesi();
  if (!peran.includes(sesi.peran)) redirect("/tidak-berwenang");
  return sesi;
}

/** Hanya admin dan operator boleh mengubah data. Viewer selalu baca-saja. */
export async function wajibBisaTulis(): Promise<Sesi> {
  return wajibPeran("admin", "operator");
}

export function bisaTulis(sesi: Sesi | null): boolean {
  return sesi?.peran === "admin" || sesi?.peran === "operator";
}

/**
 * Dipakai di server action. Melempar galat alih-alih redirect, karena
 * action mengembalikan hasil ke form, bukan menavigasi halaman.
 */
export async function sesiUntukAksi(): Promise<Sesi> {
  const sesi = await bacaSesi();
  if (!sesi) throw new Error("Sesi berakhir. Silakan masuk kembali.");
  if (!bisaTulis(sesi)) throw new Error("Peran Anda tidak boleh mengubah data.");
  return sesi;
}
