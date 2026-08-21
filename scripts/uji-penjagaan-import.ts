/**
 * Menguji penjagaan pada IMPORT riwayat milestone.
 *
 * Bagian A murni: validasi tanggal di parser. Bagian B menyentuh database dan
 * seluruhnya DIBATALKAN — ia membuktikan hal yang tidak bisa dibuktikan dengan
 * cara lain: rekonsiliasi yang dijalankan di dalam transaksi harus MELIHAT
 * baris yang baru ditulis transaksi itu, dan dari luar transaksi ia tidak
 * melihatnya. Tanpa sifat itu, import akan menghitung selisih terhadap keadaan
 * sebelum berkasnya masuk, dan hasilnya salah untuk setiap berkas yang memuat
 * lebih dari satu tahap pada bedeng yang sama.
 *
 *   npx tsx --conditions=react-server scripts/uji-penjagaan-import.ts
 */

import "dotenv/config";
import ExcelJS from "exceljs";
import { db } from "../src/db";
import { catatanTahap } from "../src/db/schema";
import { sql } from "drizzle-orm";
import { parseMilestone, KOLOM_MILESTONE } from "../src/lib/excel/milestone-massal";
import { hitungRekonsiliasi, type Pelaksana } from "../src/lib/milestone";
import { hariIni, tambahHari } from "../src/lib/utils";

let gagal = 0;
const cek = (nama: string, benar: boolean, ket = "") => {
  console.log(`  ${benar ? "OK  " : "GAGAL"} ${nama}${ket ? " — " + ket : ""}`);
  if (!benar) gagal++;
};

/** Bangun berkas milestone di memori, mengikuti urutan kolom template. */
async function berkas(baris: (string | number)[][]): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Milestone");
  ws.addRow(KOLOM_MILESTONE.map((k) => k.judul));
  // Sel ditulis sebagai TEKS, bukan tanggal Excel: justru sel teks yang bisa
  // memuat "2026-02-31", dan itulah yang harus tertangkap.
  baris.forEach((b) => ws.addRow(b));
  return Buffer.from(await wb.xlsx.writeBuffer());
}

async function bagianA() {
  console.log("\nA. Validasi tanggal di parser");

  const besok = tambahHari(hariIni(), 1);
  const buf = await berkas([
    ["A", "01", "kesiapan_batang_bawah", "2026-02-31", 1000, "", "", "", ""],
    ["A", "02", "kesiapan_batang_bawah", besok, 1000, "", "", "", ""],
    ["A", "03", "kesiapan_batang_bawah", "2026-13-01", 1000, "", "", "", ""],
    ["A", "04", "kesiapan_batang_bawah", "2026-06-10", 1000, "", "", "", ""],
  ]);
  const { valid, galat } = await parseMilestone(buf);

  const pesan = galat.map((g) => g.pesan).join(" | ");
  cek("31 Februari ditolak", pesan.includes("bukan tanggal yang nyata"), pesan);
  cek("tanggal besok ditolak", pesan.includes("di masa depan"), "");
  cek("bulan 13 ditolak", galat.length >= 3, `${galat.length} galat`);
  cek("tanggal wajar diterima", valid.length === 1 && valid[0].nomor === "04");
}

async function bagianB() {
  console.log("\nB. Rekonsiliasi di dalam transaksi");
  if (!process.env.DATABASE_URL) {
    console.log("  DILEWATI — DATABASE_URL tidak diset.");
    return;
  }

  // Bedeng yang belum punya satu pun catatan: tanpa itu, catatan lama bedeng
  // tersebut ikut jadi acuan dan hasil ujinya tidak lagi menguji apa pun.
  let kandidat: { id: number } | undefined;
  try {
    [kandidat] = (await db.execute(sql`
      select b.id
      from bedeng b
      where b.aktif
        and not exists (select 1 from catatan_tahap c where c.bedeng_id = b.id)
      limit 1
    `)) as unknown as { id: number }[];
  } catch (e) {
    console.log(
      `  DILEWATI — database tidak terjangkau (${(e as Error).message.split("\n")[0]}).`,
    );
    return;
  }

  if (!kandidat) {
    console.log("  DILEWATI — tidak ada bedeng tanpa catatan untuk dipakai uji.");
    return;
  }
  const bedengId = Number(kandidat.id);
  console.log(`  memakai bedeng #${bedengId} (tanpa catatan)`);

  let hasil: {
    dalamSeimbang?: boolean;
    dalamKeluar?: number | null;
    dalamTidakSeimbang?: boolean;
    luarKeluar?: number | null;
  } = {};

  try {
    await db.transaction(async (tx) => {
      await tx.insert(catatanTahap).values({
        bedengId,
        tahap: "kesiapan_batang_bawah",
        tanggalAktivitas: "2026-01-10",
        jumlahMasuk: 1000,
        jumlahSiap: 1000,
        jumlahKeluar: 1000,
        sumberData: "baseline",
      });

      // DI DALAM transaksi: baris di atas harus terlihat.
      const dalam = await hitungRekonsiliasi(
        bedengId,
        "sambung",
        1000,
        "2026-01-20",
        tx as Pelaksana,
      );
      const dalamTimpang = await hitungRekonsiliasi(
        bedengId,
        "sambung",
        900,
        "2026-01-20",
        tx as Pelaksana,
      );

      // DI LUAR transaksi (memakai `db` biasa): baris itu belum di-commit,
      // jadi seharusnya TIDAK terlihat. Inilah alasan pelaksana perlu dialirkan.
      const luar = await hitungRekonsiliasi(bedengId, "sambung", 1000, "2026-01-20");

      hasil = {
        dalamSeimbang: dalam.seimbang,
        dalamKeluar: dalam.keluarSebelumnya,
        dalamTidakSeimbang: dalamTimpang.seimbang,
        luarKeluar: luar.keluarSebelumnya,
      };

      // Dibatalkan dengan sengaja: uji ini tidak boleh meninggalkan jejak.
      throw new Error("__batalkan__");
    });
  } catch (e) {
    if ((e as Error).message !== "__batalkan__") throw e;
  }

  cek("di dalam tx: acuan tahap sebelumnya terlihat", hasil.dalamKeluar === 1000,
    `keluarSebelumnya=${hasil.dalamKeluar}`);
  cek("di dalam tx: 1000 vs 1000 -> seimbang", hasil.dalamSeimbang === true);
  cek("di dalam tx: 900 vs 1000 -> TIDAK seimbang", hasil.dalamTidakSeimbang === false);
  cek("di luar tx: baris belum di-commit TIDAK terlihat", hasil.luarKeluar === null,
    `keluarSebelumnya=${hasil.luarKeluar}`);

  const [sisa] = (await db.execute(sql`
    select count(*)::int n from catatan_tahap where bedeng_id = ${bedengId}
  `)) as unknown as { n: number }[];
  cek("transaksi dibatalkan — tidak ada jejak tersisa", Number(sisa.n) === 0,
    `${sisa.n} baris`);
}

async function main() {
  await bagianA();
  await bagianB();
  console.log(gagal === 0 ? "\nSEMUA LULUS.\n" : `\n${gagal} GAGAL.\n`);
  process.exit(gagal === 0 ? 0 : 1);
}
main();
