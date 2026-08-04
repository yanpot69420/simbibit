import "server-only";
import { db } from "@/db";
import { catatanTahap, bast, alokasiBast } from "@/db/schema";
import { and, eq, ne, sql } from "drizzle-orm";

/**
 * Stok bibit siap salur = Σ jumlah layak dari catatan seleksi
 *   − Σ alokasi pada BAST yang tidak dibatalkan.
 *
 * CATATAN PENTING: sumber angka "layak" adalah milestone Seleksi (tahap 7)
 * yang baru dibangun di Fase 2. Selama data seleksi/baseline belum masuk,
 * fungsi ini mengembalikan `tersedia: null` yang berarti "belum diketahui" —
 * BUKAN nol. Blokir keras BAST melebihi stok baru bisa ditegakkan setelah
 * data produksi ada (PRD §7.2, Rencana Fase 2).
 *
 * `kecualiBastId` WAJIB diisi saat memeriksa sebuah BAST yang hendak
 * diterbitkan. Alokasi BAST draft sudah ikut terhitung di `teralokasi`, jadi
 * tanpa pengecualian ini jumlahnya dikurangkan dua kali: stok layak 1.000
 * dengan draft 600 menghasilkan `tersedia` 400, lalu penerbitan 600 ditolak
 * padahal jelas cukup. Setiap BAST yang lebih dari separuh stok akan tertolak.
 * Untuk menampilkan sisa stok (bukan memeriksa penerbitan), biarkan kosong.
 */
export async function stokSiapSalur(kecualiBastId?: number): Promise<{
  layak: number;
  teralokasi: number;
  tersedia: number | null;
}> {
  const [seleksi] = await db
    .select({
      total: sql<number>`coalesce(sum(${catatanTahap.jumlahLayak}), 0)::int`,
      baris: sql<number>`count(*)::int`,
    })
    .from(catatanTahap)
    .where(eq(catatanTahap.tahap, "seleksi"));

  const [alokasi] = await db
    .select({
      total: sql<number>`coalesce(sum(${alokasiBast.jumlah}), 0)::int`,
    })
    .from(alokasiBast)
    .innerJoin(bast, eq(bast.id, alokasiBast.bastId))
    .where(
      kecualiBastId
        ? and(ne(bast.status, "batal"), ne(bast.id, kecualiBastId))
        : ne(bast.status, "batal"),
    );

  const layak = seleksi?.total ?? 0;
  const teralokasi = alokasi?.total ?? 0;

  // Belum ada satupun data seleksi -> stok belum diketahui.
  const tersedia = (seleksi?.baris ?? 0) === 0 ? null : layak - teralokasi;

  return { layak, teralokasi, tersedia };
}
