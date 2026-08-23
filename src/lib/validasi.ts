/**
 * Penjaga isian bersama untuk server action.
 *
 * Prinsipnya mengikuti PRD §7.2: blokir keras hanya untuk data yang benar-benar
 * cacat (format rusak, rujukan fiktif); angka yang "mencurigakan tapi mungkin"
 * cukup peringatan lunak — operator tunggal yang diblokir akan mengarang angka.
 */

import { z } from "zod";
import { hariIni } from "./utils";

/**
 * Batas atas wajar satu isian jumlah bibit.
 *
 * Bedeng terbesar di lapangan (Blok C, panjang 100 m) berisi 10.000 bibit,
 * sedangkan seluruh populasi ±1,83 juta tersebar di 302 bedeng. Enam digit
 * pada SATU isian karena itu hampir pasti salah ketik, bukan kenyataan.
 *
 * Batasnya dibiarkan longgar sepuluh kali lipat bedeng terbesar: tujuannya
 * menangkap salah ketik yang kebablasan, bukan menghakimi angka lapangan yang
 * tidak terduga. Angka mencurigakan-tapi-mungkin ditangani peringatan lunak.
 */
export const MAKS_JUMLAH = 100_000;

export const PESAN_MAKS = `Angka melebihi batas wajar (${MAKS_JUMLAH.toLocaleString("id-ID")}). Periksa kembali — kemungkinan salah ketik.`;

const POLA_TANGGAL = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Alasan tanggal ditolak, atau `null` bila sah.
 *
 * Diekspor supaya jalur IMPORT memakai pemeriksa yang sama dengan form. Import
 * riwayat milestone dulu hanya mencocokkan polanya, sehingga "2026-02-31" lolos
 * lalu ditolak Postgres dengan galat mentah di tengah proses, dan tanggal di
 * masa depan lolos sepenuhnya. Aturan yang ditulis dua kali adalah aturan yang
 * akan menyimpang; satu definisi menutup kemungkinan itu.
 */
export function alasanTanggalTidakSah(s: string): string | null {
  if (!POLA_TANGGAL.test(s)) return "bukan format YYYY-MM-DD";
  if (!tanggalNyata(s)) return "bukan tanggal yang nyata";
  if (s > hariIni()) return "di masa depan";
  return null;
}

function tanggalNyata(s: string): boolean {
  const [th, bl, tg] = s.split("-").map(Number);
  const d = new Date(th, bl - 1, tg);
  // "2026-02-31" digulung JS menjadi 3 Maret — komponen berubah berarti bukan
  // tanggal nyata. Dibandingkan per komponen lokal, bukan toISOString (UTC),
  // supaya tidak bergeser sehari di zona waktu +.
  return (
    d.getFullYear() === th && d.getMonth() === bl - 1 && d.getDate() === tg
  );
}

/**
 * Tanggal kejadian: YYYY-MM-DD, nyata, dan tidak di masa depan.
 * Backdating sah — operator menyalin dari kartu fisik; tanggal maju hampir
 * pasti salah ketik dan merusak urutan rekonsiliasi.
 */
export const zTanggalLampau = (label = "Tanggal") =>
  z
    .string()
    .regex(POLA_TANGGAL, `${label} tidak sah (format YYYY-MM-DD)`)
    .refine(tanggalNyata, `${label} bukan tanggal yang nyata`)
    .refine((s) => s <= hariIni(), `${label} tidak boleh di masa depan`);
