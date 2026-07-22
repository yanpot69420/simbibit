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
 * Batas atas wajar satu isian jumlah bibit. Bedeng terbesar berisi ±9.000
 * bibit dan target seluruh kontrak ±600 ribu; enam digit pada satu isian
 * hampir pasti salah ketik, bukan kenyataan lapangan.
 */
export const MAKS_JUMLAH = 100_000;

export const PESAN_MAKS = `Angka melebihi batas wajar (${MAKS_JUMLAH.toLocaleString("id-ID")}). Periksa kembali — kemungkinan salah ketik.`;

const POLA_TANGGAL = /^\d{4}-\d{2}-\d{2}$/;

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
