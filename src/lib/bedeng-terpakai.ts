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

  /*
   * Nama tabel ditulis LENGKAP (`bedeng.id`), bukan lewat `${bedeng.id}` di
   * dalam `db.select`.
   *
   * Ini bukan selera. Di dalam template `sql`, Drizzle merender kolom sebagai
   * `"id"` polos tanpa kualifikasi tabel, sehingga `where bedeng_awal_id =
   * "id"` di dalam subkueri justru menunjuk `batch.id` — kolom milik tabel
   * yang sedang dihitung, bukan bedeng di baris luar. Kuerinya tetap sah di
   * mata Postgres dan tidak melempar galat apa pun; ia cuma selalu menjawab
   * nol, sehingga SETIAP bedeng tampak belum terpakai dan aman dihapus.
   * Kegagalan sediam itu tidak boleh diulang: subkueri korelasi ditulis
   * apa adanya agar yang dirujuk terbaca langsung.
   */
  const rows = (await db.execute(sql`
    select
      bedeng.id,
      (select count(*) from batch             where bedeng_awal_id = bedeng.id)::int  batch,
      (select count(*) from catatan_tahap     where bedeng_id      = bedeng.id)::int  tahap,
      (select count(*) from kematian_bibit    where bedeng_id      = bedeng.id)::int  kematian,
      (select count(*) from perpindahan_bibit
         where bedeng_asal_id = bedeng.id or bedeng_tujuan_id = bedeng.id)::int       mutasi,
      (select count(*) from trip_muatan       where bedeng_id      = bedeng.id)::int  muatan,
      (select count(*) from alokasi_bast      where bedeng_id      = bedeng.id)::int  alokasi
    from bedeng
    where ${inArray(bedeng.id, ids)}
  `)) as unknown as (RincianPakai & { id: number })[];

  for (const r of rows) {
    peta.set(Number(r.id), {
      batch: Number(r.batch), tahap: Number(r.tahap),
      kematian: Number(r.kematian), mutasi: Number(r.mutasi),
      muatan: Number(r.muatan), alokasi: Number(r.alokasi),
    });
  }
  // id yang tidak ada di tabel bedeng sama sekali: tidak ada yang bisa
  // dihapus, jadi nol adalah jawaban yang benar — bukan penyembunyian galat.
  for (const id of ids) if (!peta.has(id)) peta.set(id, { ...KOSONG });

  return peta;
}
