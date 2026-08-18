/**
 * Uji import riwayat milestone — MEMBUTUHKAN database berisi data:
 *
 *   npx tsx --conditions=react-server scripts/uji-import-milestone.ts
 *
 * Tiga sifat yang dijaga, dan ketiganya tidak bisa dibuktikan tanpa database:
 *
 *  1. MENAMBAH, bukan menimpa. Berkas ini mengisi riwayat; catatan yang sudah
 *     ada — termasuk potret dari import baseline — harus tetap hidup.
 *  2. IDEMPOTEN pada kunci (bedeng, tahap, tanggal). Mengunggah berkas yang
 *     sama dua kali tidak boleh menggandakan riwayat.
 *  3. IMPORT BASELINE TIDAK MENYAPU RIWAYAT INI. Penghapusan di sana dibatasi
 *     penanda `nomorForm`; tanpa batas itu, satu import baseline ulang akan
 *     menghapus seluruh riwayat yang baru dimasukkan operator.
 *
 * Skrip ini menulis lalu MEMBERSIHKAN jejaknya sendiri.
 */
import "dotenv/config";
import { db } from "../src/db";
import { batch, bedeng, blok, catatanTahap } from "../src/db/schema";
import { and, eq, sql } from "drizzle-orm";
import { parseMilestone } from "../src/lib/excel/milestone-massal";
import { PENANDA_IMPORT_BASELINE } from "../src/lib/excel/baseline";
import ExcelJS from "exceljs";

const PENANDA_UJI = "__uji-milestone__";

let gagal = 0;
function periksa(nama: string, syarat: boolean, detail = "") {
  if (syarat) console.log(`  ok    ${nama}`);
  else {
    gagal++;
    console.log(`  GAGAL ${nama}${detail ? ` — ${detail}` : ""}`);
  }
}

async function berkas(baris: (string | number)[][]): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Milestone");
  ws.addRow([
    "Blok", "No. Bedeng", "Tahap", "Tanggal (YYYY-MM-DD)",
    "Jumlah", "Jumlah 2 (gagal/sisa)", "Klon Entres (tahap sambung)",
    "Nomor Form", "Catatan",
  ]);
  baris.forEach((b) => ws.addRow(b));
  return Buffer.from(await wb.xlsx.writeBuffer());
}

/** Tiru commitMilestone untuk satu baris (jalur upsert-nya). */
async function tulis(bedengId: number, tahap: string, tanggal: string, jumlah: number) {
  const [ada] = await db
    .select({ id: catatanTahap.id })
    .from(catatanTahap)
    .where(
      and(
        eq(catatanTahap.bedengId, bedengId),
        eq(catatanTahap.tahap, tahap as "semai"),
        eq(catatanTahap.tanggalAktivitas, tanggal),
      ),
    )
    .limit(1);
  if (ada) {
    await db.update(catatanTahap).set({ jumlahMasuk: jumlah }).where(eq(catatanTahap.id, ada.id));
    return "update";
  }
  const [bt] = await db.select().from(batch).where(eq(batch.bedengAwalId, bedengId)).limit(1);
  await db.insert(catatanTahap).values({
    bedengId,
    batchId: bt?.id,
    tahap: tahap as "semai",
    tanggalAktivitas: tanggal,
    jumlahMasuk: jumlah,
    sumberData: "baseline",
    catatan: PENANDA_UJI,
  });
  return "insert";
}

const hitung = async (bedengId: number) => {
  const [r] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(catatanTahap)
    .where(eq(catatanTahap.bedengId, bedengId));
  return Number(r.n);
};

async function main() {
  const [bl] = await db.select().from(blok).where(eq(blok.kode, "A")).limit(1);
  const [bd] = await db
    .select()
    .from(bedeng)
    .where(and(eq(bedeng.blokId, bl.id), eq(bedeng.nomor, "07")))
    .limit(1);
  console.log(`Bedeng uji A-07 (id ${bd.id})`);

  await db
    .delete(catatanTahap)
    .where(and(eq(catatanTahap.bedengId, bd.id), eq(catatanTahap.catatan, PENANDA_UJI)));
  const awal = await hitung(bd.id);
  console.log(`   catatan awal: ${awal}\n`);

  console.log("1. PARSER");
  const buf = await berkas([
    ["A", "07", "kesiapan_batang_bawah", "2026-05-20", 6800, 200, "", "", ""],
    ["A", "07", "sambung", "2026-06-01", 6600, 200, "MCC 02", "", ""],
    ["A", "07", "tahap_ngawur", "2026-06-01", 100, "", "", "", ""],
    ["A", "07", "monitoring", "", 100, "", "", "", ""],
  ]);
  const p = await parseMilestone(buf);
  periksa("dua baris sah terbaca", p.valid.length === 2, `${p.valid.length}`);
  periksa("tahap ngawur ditolak", p.galat.some((g) => /Tahap/.test(g.pesan)));
  periksa("tanggal kosong ditolak", p.galat.some((g) => /Tanggal/.test(g.pesan)));

  console.log("\n2. MENAMBAH, BUKAN MENIMPA");
  const a1 = await tulis(bd.id, "kesiapan_batang_bawah", "2026-05-20", 6800);
  const a2 = await tulis(bd.id, "sambung", "2026-06-01", 6600);
  periksa("dua catatan baru disisipkan", a1 === "insert" && a2 === "insert");
  periksa(
    `catatan lama tetap hidup (${awal} -> ${await hitung(bd.id)})`,
    (await hitung(bd.id)) === awal + 2,
  );

  console.log("\n3. IDEMPOTEN (unggah ulang berkas yang sama)");
  const b1 = await tulis(bd.id, "kesiapan_batang_bawah", "2026-05-20", 6750);
  periksa("baris berulang MEMPERBARUI, bukan menyisipkan", b1 === "update");
  periksa("jumlah catatan tidak bertambah", (await hitung(bd.id)) === awal + 2);
  const [dicek] = await db
    .select({ j: catatanTahap.jumlahMasuk })
    .from(catatanTahap)
    .where(
      and(
        eq(catatanTahap.bedengId, bd.id),
        eq(catatanTahap.tahap, "kesiapan_batang_bawah"),
        eq(catatanTahap.tanggalAktivitas, "2026-05-20"),
      ),
    );
  periksa("angkanya ikut terkoreksi (6800 -> 6750)", Number(dicek.j) === 6750, `${dicek.j}`);

  console.log("\n4. IMPORT BASELINE TIDAK MENYAPU RIWAYAT INI");
  await db.insert(catatanTahap).values({
    bedengId: bd.id,
    tahap: "semai",
    tanggalAktivitas: "2026-01-05",
    jumlahMasuk: 7000,
    sumberData: "baseline",
    nomorForm: PENANDA_IMPORT_BASELINE,
    catatan: PENANDA_UJI,
  });
  const sebelumSapu = await hitung(bd.id);
  // Persis kueri penghapusan milik commitImport.
  await db
    .delete(catatanTahap)
    .where(
      and(
        eq(catatanTahap.bedengId, bd.id),
        eq(catatanTahap.sumberData, "baseline"),
        eq(catatanTahap.nomorForm, PENANDA_IMPORT_BASELINE),
      ),
    );
  const sesudahSapu = await hitung(bd.id);
  periksa(
    `hanya potret baseline yang terhapus (${sebelumSapu} -> ${sesudahSapu})`,
    sesudahSapu === sebelumSapu - 1,
  );
  periksa("riwayat milestone selamat", sesudahSapu === awal + 2);

  await db
    .delete(catatanTahap)
    .where(and(eq(catatanTahap.bedengId, bd.id), eq(catatanTahap.catatan, PENANDA_UJI)));
  periksa("jejak uji terhapus seluruhnya", (await hitung(bd.id)) === awal);

  console.log(`\n${gagal === 0 ? "SEMUA LULUS" : `${gagal} PERIKSAAN GAGAL`}`);
  process.exit(gagal > 0 ? 1 : 0);
}

main();
