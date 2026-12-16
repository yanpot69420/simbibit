import "server-only";
import { db } from "@/db";
import { catatanTahap } from "@/db/schema";
import { eq } from "drizzle-orm";
import {
  hitungKeluar, hitungRekonsiliasi, jumlahMasukRekonsiliasi,
  peringatanKonsistensiMilestone, type Pelaksana,
} from "./milestone";
import type { Tahap } from "@/db/schema";

/** Kolom angka milestone yang boleh dikoreksi. */
export const KOLOM_KOREKSI = {
  jumlahMasuk: "Jumlah masuk",
  jumlahDisambung: "Jumlah disambung",
  jumlahBerhasil: "Jumlah berhasil",
  jumlahLayak: "Jumlah layak",
  jumlahMatiGagal: "Jumlah mati/gagal",
} as const;

export type KolomKoreksi = keyof typeof KOLOM_KOREKSI;

/**
 * Hitung ulang flag `selisihBelumDijelaskan` sebuah catatan berdasarkan data
 * terkini, lalu simpan. Dipanggil setelah koreksi angka agar flag menyusul
 * kenyataan (mis. koreksi yang membuat seimbang otomatis menghapus flag).
 */
export async function hitungUlangSelisih(
  catatanId: number,
  pelaksana: Pelaksana = db,
): Promise<boolean> {
  const [rec] = await pelaksana.select().from(catatanTahap).where(eq(catatanTahap.id, catatanId)).limit(1);
  if (!rec) return false;

  const rekon = await hitungRekonsiliasi(
    rec.bedengId,
    rec.tahap as Tahap,
    jumlahMasukRekonsiliasi(rec.tahap, rec),
    rec.tanggalAktivitas,
    pelaksana,
    rec.id,
  );

  // Perbarui juga jumlahKeluar agar konsisten dengan angka baru.
  const keluar = hitungKeluar(rec.tahap as Tahap, rec);
  const seimbang = rekon.seimbang && !peringatanKonsistensiMilestone(rec.tahap, rec);

  await pelaksana
    .update(catatanTahap)
    .set({ selisihBelumDijelaskan: !seimbang, jumlahKeluar: keluar })
    .where(eq(catatanTahap.id, catatanId));

  return seimbang;
}

/**
 * Penandaan impor setelah seluruh upsert. Baca record final lewat tx yang sama,
 * bukan payload: jumlahMasuk eksplisit dan kolom di luar template tetap berlaku.
 * Normalisasi dan konsistensi memakai jalur yang sama dengan hitung ulang.
 */
export async function rekonsiliasiImpor(
  tersentuh: readonly { id: number }[],
  tx: Pelaksana,
): Promise<number> {
  let berselisih = 0;
  for (const t of tersentuh) {
    if (!await hitungUlangSelisih(t.id, tx)) berselisih++;
  }
  return berselisih;
}
