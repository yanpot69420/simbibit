import "server-only";
import { db } from "@/db";
import { catatanTahap } from "@/db/schema";
import { eq } from "drizzle-orm";
import { hitungKeluar, hitungRekonsiliasi } from "./milestone";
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
export async function hitungUlangSelisih(catatanId: number): Promise<boolean> {
  const [rec] = await db.select().from(catatanTahap).where(eq(catatanTahap.id, catatanId)).limit(1);
  if (!rec) return false;

  const rekon = await hitungRekonsiliasi(
    rec.bedengId,
    rec.tahap as Tahap,
    rec.jumlahMasuk,
    rec.tanggalAktivitas,
  );

  // Perbarui juga jumlahKeluar agar konsisten dengan angka baru.
  const keluar = hitungKeluar(rec.tahap as Tahap, rec);

  await db
    .update(catatanTahap)
    .set({ selisihBelumDijelaskan: !rekon.seimbang, jumlahKeluar: keluar })
    .where(eq(catatanTahap.id, catatanId));

  return rekon.seimbang;
}
