// Menguji alur import baseline: buat Excel contoh, parse, commit, lalu commit
// ulang untuk membuktikan idempoten.
import "dotenv/config";
import ExcelJS from "exceljs";

async function main() {
  // 1. Bangun Excel contoh 5 bedeng dengan berbagai status.
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Baseline Bedeng");
  ws.addRow(["Blok", "No. Bedeng", "Klon Entres", "Status", "Jumlah Bibit", "Tgl Sambung (YYYY-MM-DD)"]);
  ws.addRow(["A", "01", "MCC 02", "siap_salur", 6600, "2026-06-01"]);
  ws.addRow(["A", "02", "Sulawesi 2", "tersambung", 6400, "2026-07-10"]);
  ws.addRow(["A", "03", "", "pemeliharaan_awal", 7000, ""]);
  ws.addRow(["B", "01", "MCC 02", "seleksi", 5800, "2026-05-20"]);
  ws.addRow(["Z", "99", "MCC 02", "semai", 100, ""]); // bedeng tak ada -> harus ditolak
  ws.addRow(["A", "04", "MCC 02", "status_ngawur", 500, ""]); // status salah -> format error
  const buf = Buffer.from(await wb.xlsx.writeBuffer());

  // 2. Parse.
  const { parseBaseline } = await import("../src/lib/excel/baseline");
  const parsed = await parseBaseline(buf);
  console.log("Parse: valid=%d, galat=%d", parsed.valid.length, parsed.galat.length);
  parsed.galat.forEach((g) => console.log("  galat baris", g.baris, "-", g.pesan));

  // 3. Cocokkan & commit lewat SQL langsung (meniru commitImport tanpa server action).
  const { drizzle } = await import("drizzle-orm/postgres-js");
  const postgres = (await import("postgres")).default;
  const schema = await import("../src/db/schema");
  const { and, eq } = await import("drizzle-orm");
  const db = drizzle(postgres(process.env.DATABASE_URL!, { max: 1 }), { schema });

  const bedengRows = await db.select({ id: schema.bedeng.id, nomor: schema.bedeng.nomor, kode: schema.blok.kode })
    .from(schema.bedeng).innerJoin(schema.blok, eq(schema.blok.id, schema.bedeng.blokId));
  const peta = new Map(bedengRows.map((b) => [`${b.kode}-${b.nomor}`, b.id]));
  const varietas = await db.select().from(schema.masterVarietas);
  const petaKlon = new Map(varietas.filter((v) => v.tipe === "entres").map((v) => [v.nama.toLowerCase(), v.id]));

  async function commit() {
    let n = 0;
    for (const r of parsed.valid) {
      const bedengId = peta.get(`${r.blok}-${r.nomor}`);
      if (!bedengId) continue;
      const klonId = r.klon ? petaKlon.get(r.klon.toLowerCase()) ?? null : null;
      const kodeBatch = `BL-${r.blok}${r.nomor}`;
      await db.update(schema.bedeng).set({
        klonEntresId: klonId, status: r.status as never, tanggalSambungSelesai: r.tanggalSambung,
      }).where(eq(schema.bedeng.id, bedengId));
      let [ba] = await db.select().from(schema.batch).where(eq(schema.batch.kode, kodeBatch)).limit(1);
      if (!ba) [ba] = await db.insert(schema.batch).values({ kode: kodeBatch, bedengAwalId: bedengId, sumberData: "baseline" }).returning();
      await db.delete(schema.catatanTahap).where(and(eq(schema.catatanTahap.bedengId, bedengId), eq(schema.catatanTahap.sumberData, "baseline")));
      const tahap = r.status === "siap_salur" || r.status === "seleksi" ? "seleksi" : r.status === "tersambung" ? "sambung" : "semai";
      if (r.jumlah !== null) await db.insert(schema.catatanTahap).values({
        bedengId, batchId: ba.id, tahap: tahap as never, tanggalAktivitas: r.tanggalSambung ?? "2026-07-21",
        jumlahMasuk: r.jumlah, ...(tahap === "seleksi" ? { jumlahLayak: r.jumlah } : {}), klonEntresId: klonId, sumberData: "baseline",
      });
      n++;
    }
    return n;
  }

  const n1 = await commit();
  const [c1] = await db.select({ b: schema.batch.id }).from(schema.batch).where(eq(schema.batch.sumberData, "baseline"));
  const cnt = async (t: string) => (await db.execute(`select count(*)::int n from ${t} where sumber_data='baseline'`)) as unknown as { n: number }[];
  const bt1 = (await cnt("batch"))[0].n, ct1 = (await cnt("catatan_tahap"))[0].n;
  console.log("Commit ke-1: %d bedeng | batch baseline=%d, catatan baseline=%d", n1, bt1, ct1);

  const n2 = await commit();
  const bt2 = (await cnt("batch"))[0].n, ct2 = (await cnt("catatan_tahap"))[0].n;
  console.log("Commit ke-2: %d bedeng | batch baseline=%d, catatan baseline=%d", n2, bt2, ct2);
  console.log(bt1 === bt2 && ct1 === ct2 ? "IDEMPOTEN OK — tidak ada penggandaan." : "GAGAL — data menggandा!");

  process.exit(0);
}
main().catch((e) => { console.error(String(e).slice(0, 400)); process.exit(1); });
