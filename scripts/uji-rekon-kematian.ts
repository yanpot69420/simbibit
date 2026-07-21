// Membuktikan loop: kematian di log pemeliharaan membuat milestone berikutnya
// menjadi SEIMBANG. Semai 5000 - kematian 200 = 4800 -> sambung masuk 4800 balance.
import "dotenv/config";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "../src/db/schema";
import { eq } from "drizzle-orm";

async function main() {
  const db = drizzle(postgres(process.env.DATABASE_URL!, { max: 1 }), { schema });
  const { hitungRekonsiliasi } = await import("../src/lib/milestone");

  // Bedeng A-15 (bersih).
  const [bd] = await db.select({ id: schema.bedeng.id })
    .from(schema.bedeng).innerJoin(schema.blok, eq(schema.blok.id, schema.bedeng.blokId))
    .where(eq(schema.bedeng.nomor, "15")).limit(1);
  const bedengId = bd.id;

  // Bersihkan sisa uji sebelumnya.
  await db.delete(schema.catatanTahap).where(eq(schema.catatanTahap.bedengId, bedengId));
  await db.delete(schema.kematianBibit).where(eq(schema.kematianBibit.bedengId, bedengId));

  // 1. Semai 5000 pada 2026-06-01 (keluar = 5000).
  const [bt] = await db.insert(schema.batch).values({ kode: `UJI-${bedengId}-${Date.now()}`, bedengAwalId: bedengId, sumberData: "form" }).returning();
  await db.insert(schema.catatanTahap).values({
    bedengId, batchId: bt.id, tahap: "semai", tanggalAktivitas: "2026-06-01",
    jumlahMasuk: 5000, jumlahKeluar: 5000, sumberData: "form",
  });

  // 2. Kematian 200 pada 2026-06-15 (di antara semai dan sambung).
  await db.insert(schema.kematianBibit).values({
    bedengId, tanggalAktivitas: "2026-06-15", jumlah: 200, penyebab: "uji",
  });

  // 3. Hitung rekonsiliasi untuk sambung masuk=4800 pada 2026-07-01.
  const r = await hitungRekonsiliasi(bedengId, "sambung", 4800, "2026-07-01");
  console.log("Keluar semai      :", r.keluarSebelumnya);
  console.log("Kematian antara   :", r.kematianAntara);
  console.log("Diharapkan (masuk):", r.diharapkan, "= 5000 - 200");
  console.log("Masuk aktual      : 4800");
  console.log("Seimbang          :", r.seimbang);

  // Uji tandingan: masuk 4700 harus TIDAK seimbang.
  const r2 = await hitungRekonsiliasi(bedengId, "sambung", 4700, "2026-07-01");
  console.log("---");
  console.log("Masuk 4700 seimbang:", r2.seimbang, "(harus false)");

  console.log(r.seimbang && !r2.seimbang
    ? "\nLOOP TERBUKTI: kematian diperhitungkan; 4800 balance, 4700 tidak."
    : "\nGAGAL");

  // Bersihkan.
  await db.delete(schema.catatanTahap).where(eq(schema.catatanTahap.bedengId, bedengId));
  await db.delete(schema.kematianBibit).where(eq(schema.kematianBibit.bedengId, bedengId));
  await db.delete(schema.batch).where(eq(schema.batch.id, bt.id));
  process.exit(0);
}
main().catch((e) => { console.error(String(e).slice(0, 300)); process.exit(1); });
