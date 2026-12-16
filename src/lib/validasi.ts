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

/**
 * Tanggal berformat YYYY-MM-DD yang benar-benar ada di kalender, tanpa
 * batasan lampau/depan. Untuk tanggal RENCANA (trip yang belum berangkat,
 * BAST yang disiapkan lebih dulu) dan parameter URL laporan.
 */
export function tanggalSah(s: unknown): s is string {
  return typeof s === "string" && POLA_TANGGAL.test(s) && tanggalNyata(s);
}

export function tanggalNyata(s: string): boolean {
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

/**
 * Tanggal rencana: YYYY-MM-DD dan nyata, boleh di masa depan.
 *
 * Dulu tanggal BAST dan trip hanya diperiksa "tidak kosong", sehingga
 * "2026-02-31" lolos sampai Postgres menolaknya dengan galat mentah (500).
 */
export const zTanggal = (label = "Tanggal") =>
  z
    .string()
    .regex(POLA_TANGGAL, `${label} tidak sah (format YYYY-MM-DD)`)
    .refine(tanggalNyata, `${label} bukan tanggal yang nyata`);

/** Batas atas kolom `integer` (int4) Postgres — semua kolom id memakainya. */
export const MAKS_ID = 2_147_483_647;

/**
 * Id baris dari parameter URL atau isian form, atau `null` bila tidak sah.
 *
 * `Number.isInteger` saja tidak cukup: "99999999999" lolos sebagai bilangan
 * bulat tetapi melampaui int4, dan Postgres menolaknya dengan galat yang
 * menjadi halaman 500 — padahal yang benar adalah 404 atau pesan "tidak sah".
 * Hanya digit yang diterima, jadi "1e3", "0x10", "-1", dan "1.0" ikut ditolak.
 */
export function idSah(nilai: unknown): number | null {
  if (typeof nilai !== "string" && typeof nilai !== "number") return null;
  const s = String(nilai).trim();
  if (!/^\d{1,10}$/.test(s)) return null;
  const n = Number(s);
  return n >= 1 && n <= MAKS_ID ? n : null;
}
