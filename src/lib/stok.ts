import "server-only";
import { db } from "@/db";
import { catatanTahap, bast, alokasiBast } from "@/db/schema";
import { eq, ne, sql } from "drizzle-orm";

/**
 * Stok bibit siap salur = Σ jumlah layak dari catatan seleksi
 *   − Σ alokasi pada BAST yang tidak dibatalkan.
 *
 * CATATAN PENTING: sumber angka "layak" adalah milestone Seleksi (tahap 7)
 * yang baru dibangun di Fase 2. Selama data seleksi/baseline belum masuk,
 * fungsi ini mengembalikan `tersedia: null` yang berarti "belum diketahui" —
 * BUKAN nol. Blokir keras BAST melebihi stok baru bisa ditegakkan setelah
 * data produksi ada (PRD §7.2, Rencana Fase 2).
 */
export async function stokSiapSalur(): Promise<{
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
    .where(ne(bast.status, "batal"));

  const layak = seleksi?.total ?? 0;
  const teralokasi = alokasi?.total ?? 0;

  // Belum ada satupun data seleksi -> stok belum diketahui.
  const tersedia = (seleksi?.baris ?? 0) === 0 ? null : layak - teralokasi;

  return { layak, teralokasi, tersedia };
}
