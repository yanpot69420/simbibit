import "server-only";
import { sql } from "drizzle-orm";
import type { db } from "@/db";

/**
 * Kunci transaksi yang sama untuk impor dan form manual. Seluruh pemeriksaan
 * ulang dan penulisan wajib di dalam transaksi SETELAH kunci ini diperoleh.
 * Tidak perlu UNIQUE baru pada data legacy kematian yang mungkin sudah ganda.
 */
export async function kunciTulisPemeliharaan(tx: Pick<typeof db, "execute">): Promise<void> {
  await tx.execute(sql`select pg_advisory_xact_lock(734201, 1)`);
}
