/**
 * Satu definisi tunggal tentang apa artinya sebuah bedeng "terpakai".
 *
 * Sebelumnya jawaban itu ditulis ulang di tiga tempat: layar detail blok
 * (menentukan tombol Hapus muncul atau tidak), `hapusBedeng` (menolak di
 * server), dan sekarang penghapusan massal. Tiga salinan aturan yang sama
 * adalah tiga kesempatan untuk berbeda — dan bila layar mengizinkan sesuatu
 * yang server tolak, atau sebaliknya, yang hilang adalah riwayat produksi
 * yang jadi dasar laporan ke BPSB.
 *
 * Enam tabel di bawah adalah seluruh jejak yang merujuk sebuah bedeng. Bila
 * kelak ada tabel baru yang menunjuk `bedeng.id`, ia ditambahkan DI SINI dan
 * ketiga pemakainya ikut benar dengan sendirinya.
 */

import "server-only";
import { db } from "@/db";
import { bedeng } from "@/db/schema";
import { inArray, sql } from "drizzle-orm";

export type RincianPakai = {
  batch: number;
  tahap: number;
  kematian: number;
  mutasi: number;
  muatan: number;
  alokasi: number;
};

const KOSONG: RincianPakai = {
  batch: 0, tahap: 0, kematian: 0, mutasi: 0, muatan: 0, alokasi: 0,
};

/** Label yang dibaca operator, berpasangan dengan kunci `RincianPakai`. */
const LABEL: Record<keyof RincianPakai, string> = {
  batch: "batch",
  tahap: "catatan tahap",
  kematian: "catatan kematian",
  mutasi: "mutasi bibit",
  muatan: "baris muatan trip",
  alokasi: "alokasi BAST",
};

/** Total rujukan; 0 berarti bedeng boleh dihapus. */
export function totalPakai(r: RincianPakai): number {
  return r.batch + r.tahap + r.kematian + r.mutasi + r.muatan + r.alokasi;
}

/**
 * Rincian dibacakan per jenis, bukan sebagai satu angka gabungan: operator
 * perlu tahu APA yang menahan supaya bisa memutuskan langkah berikutnya.
 */
export function teksPakai(r: RincianPakai): string {
  return (Object.keys(LABEL) as (keyof RincianPakai)[])
    .filter((k) => r[k] > 0)
    .map((k) => `${r[k]} ${LABEL[k]}`)
    .join(", ");
}

/**
 * Rincian rujukan untuk sekumpulan bedeng, satu kueri untuk semuanya.
 * Bedeng yang tidak punya rujukan tetap muncul di peta dengan nilai nol,
 * sehingga pemanggil tidak perlu membedakan "nol" dari "tidak ada".
 */
export async function rincianPakaiBedeng(
  ids: number[],
): Promise<Map<number, RincianPakai>> {
  const peta = new Map<number, RincianPakai>();
  if (ids.length === 0) return peta;

  const rows = await db
    .select({
      id: bedeng.id,
      batch: sql<number>`(select count(*) from batch where bedeng_awal_id = ${bedeng.id})::int`,
      tahap: sql<number>`(select count(*) from catatan_tahap where bedeng_id = ${bedeng.id})::int`,
      kematian: sql<number>`(select count(*) from kematian_bibit where bedeng_id = ${bedeng.id})::int`,
      mutasi: sql<number>`(select count(*) from perpindahan_bibit where bedeng_asal_id = ${bedeng.id} or bedeng_tujuan_id = ${bedeng.id})::int`,
      muatan: sql<number>`(select count(*) from trip_muatan where bedeng_id = ${bedeng.id})::int`,
      alokasi: sql<number>`(select count(*) from alokasi_bast where bedeng_id = ${bedeng.id})::int`,
    })
    .from(bedeng)
    .where(inArray(bedeng.id, ids));

  for (const r of rows) {
    peta.set(r.id, {
      batch: Number(r.batch), tahap: Number(r.tahap),
      kematian: Number(r.kematian), mutasi: Number(r.mutasi),
      muatan: Number(r.muatan), alokasi: Number(r.alokasi),
    });
  }
  // id yang tidak ada di database sama sekali: anggap tanpa rujukan, pemanggil
  // yang memutuskan bagaimana memperlakukan bedeng yang sudah lenyap.
  for (const id of ids) if (!peta.has(id)) peta.set(id, { ...KOSONG });

  return peta;
}
