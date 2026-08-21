/**
 * Memeriksa apakah `catatan_tahap` sudah memuat catatan ganda pada kunci
 * (bedeng, tahap, tanggal) — kunci yang kini dijaga di jalur form.
 *
 * Dijalankan sebelum memasang unique index, bila kelak diputuskan demikian:
 * index akan GAGAL dibuat bila duplikat masih ada, dan lebih baik daftarnya
 * dilihat lebih dulu daripada migrasi berhenti di tengah.
 *
 *   npx tsx --conditions=react-server scripts/cek-duplikat-catatan.ts
 */
import "dotenv/config";
import { db } from "../src/db";
import { sql } from "drizzle-orm";

async function main() {
  const rows = (await db.execute(sql`
    select bl.kode || '-' || b.nomor label, ct.tahap::text tahap,
           ct.tanggal_aktivitas::text tgl, count(*)::int n,
           array_agg(ct.id order by ct.id) ids
    from catatan_tahap ct
    join bedeng b on b.id = ct.bedeng_id
    join blok bl on bl.id = b.blok_id
    group by 1, 2, 3
    having count(*) > 1
    order by n desc, 1, 3
  `)) as unknown as { label: string; tahap: string; tgl: string; n: number; ids: number[] }[];

  if (rows.length === 0) {
    console.log("Tidak ada catatan ganda. Kunci (bedeng, tahap, tanggal) sudah unik.");
  } else {
    console.log(`Ditemukan ${rows.length} kunci berganda:\n`);
    for (const r of rows) {
      console.log(`  ${r.label.padEnd(8)} ${r.tahap.padEnd(24)} ${r.tgl}  ${r.n}x  id ${r.ids}`);
    }
    console.log("\nRapikan lewat Koreksi angka sebelum memasang unique index.");
  }
  process.exit(0);
}
main();
