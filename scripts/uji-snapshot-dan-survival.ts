/**
 * Uji dua sifat yang menentukan kepercayaan angka laporan — MEMBUTUHKAN
 * database (jalankan `npm run db:up` dan `npm run db:migrate` lebih dulu):
 *
 *   npx tsx --conditions=react-server scripts/uji-snapshot-dan-survival.ts
 *
 *  1. SNAPSHOT TERKUNCI. Sekali dikunci, angka laporan tidak boleh berubah
 *     oleh data bertanggal mundur yang masuk belakangan (Rencana §6), dan dua
 *     cutoff yang jatuh di pekan ISO sama harus menunjuk snapshot yang sama
 *     BESERTA periodenya — bukan angka pekan lain berjudul pekan ini.
 *
 *  2. CUTOFF SURVIVAL RATE mengikat kedua sisi rasio: batch yang baru disemai
 *     setelah tanggal cutoff tidak boleh muncul di penyebutnya (PRD §9.2).
 *
 * Skrip ini MENULIS ke database lalu membersihkan jejaknya sendiri. Ia hanya
 * menyentuh baris yang ia buat: satu snapshot pada pekan yang belum terpakai,
 * dan satu catatan tahap bertanda khusus.
 */
import "dotenv/config";
import { db } from "../src/db";
import { catatanTahap, laporanSnapshot } from "../src/db/schema";
import { and, eq, sql } from "drizzle-orm";
import {
  ambilAtauKunciSnapshot,
  bacaSnapshot,
  nomorLaporanMingguan,
  periodeLaporan,
} from "../src/lib/laporan-mingguan";
import { survivalRate } from "../src/lib/kpi";

const PENANDA_UJI = "__uji-snapshot__";

let gagal = 0;
function periksa(nama: string, syarat: boolean, detail = "") {
  if (syarat) console.log(`  ok    ${nama}`);
  else {
    gagal++;
    console.log(`  GAGAL ${nama}${detail ? ` — ${detail}` : ""}`);
  }
}

const hitungSnapshot = async () => {
  const [r] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(laporanSnapshot);
  return Number(r.n);
};

async function ujiSnapshot() {
  console.log("\n1. SNAPSHOT TERKUNCI");

  // Pekan uji yang jauh dari data seed, supaya tidak menabrak snapshot nyata.
  const { mulai, selesai } = periodeLaporan("2027-03-10");
  const nomor = nomorLaporanMingguan(selesai);
  console.log(`   pekan uji ${nomor}: ${mulai}..${selesai}`);

  const [adaDulu] = await db
    .select({ id: laporanSnapshot.id })
    .from(laporanSnapshot)
    .where(eq(laporanSnapshot.nomorLaporan, nomor));
  if (adaDulu) {
    console.log("   (snapshot pekan uji sudah ada dari jalan sebelumnya, dihapus)");
    await db.delete(laporanSnapshot).where(eq(laporanSnapshot.nomorLaporan, nomor));
  }

  // --- membaca tidak boleh mengunci ---
  const sebelum = await hitungSnapshot();
  const kosong = await bacaSnapshot(selesai);
  periksa("bacaSnapshot pekan belum terkunci -> null", kosong === null);
  periksa(
    "bacaSnapshot TIDAK membuat baris",
    (await hitungSnapshot()) === sebelum,
  );

  // --- mengunci ---
  const pertama = await ambilAtauKunciSnapshot(mulai, selesai, null);
  periksa("penguncian pertama menandai baruDikunci", pertama.baruDikunci);
  periksa(
    "tepat satu baris snapshot bertambah",
    (await hitungSnapshot()) === sebelum + 1,
  );

  // --- cutoff lain DI PEKAN YANG SAMA menunjuk snapshot yang sama ---
  // Inti bug lama: pemilih tanggal menerima rentang bebas sementara kuncinya
  // hanya nomor pekan, jadi periode yang berbeda diam-diam saling menimpa.
  const rabu = periodeLaporan("2027-03-10"); // Rabu di pekan yang sama
  const jumat = periodeLaporan("2027-03-12"); // Jumat di pekan yang sama
  periksa(
    "Rabu dan Jumat menghasilkan periode identik",
    rabu.mulai === jumat.mulai && rabu.selesai === jumat.selesai,
    `${rabu.mulai}..${rabu.selesai} vs ${jumat.mulai}..${jumat.selesai}`,
  );
  const kedua = await ambilAtauKunciSnapshot(jumat.mulai, jumat.selesai, null);
  periksa("panggilan kedua tidak mengunci ulang", !kedua.baruDikunci);
  periksa(
    "periode tersimpan tetap periode yang sama",
    kedua.data.periodeMulai === pertama.data.periodeMulai &&
      kedua.data.periodeSelesai === pertama.data.periodeSelesai,
    `${kedua.data.periodeMulai}..${kedua.data.periodeSelesai}`,
  );
  periksa(
    "tidak ada baris snapshot tambahan",
    (await hitungSnapshot()) === sebelum + 1,
  );

  // --- data bertanggal mundur tidak boleh menggeser angka beku ---
  const [bedengContoh] = await db.execute(sql`select id from bedeng limit 1`);
  const bedengId = Number((bedengContoh as { id: number }).id);
  const disambungSebelum = pertama.data.corong.disambung;

  await db.insert(catatanTahap).values({
    bedengId,
    tahap: "sambung",
    tanggalAktivitas: mulai, // DI DALAM periode yang sudah dikunci
    jumlahDisambung: 999_99,
    catatan: PENANDA_UJI,
    sumberData: "form",
  });

  const setelahSisip = await bacaSnapshot(selesai);
  periksa(
    "angka beku tidak berubah oleh data bertanggal mundur",
    setelahSisip?.corong.disambung === disambungSebelum,
    `${setelahSisip?.corong.disambung} != ${disambungSebelum}`,
  );

  // --- bersih-bersih ---
  await db
    .delete(catatanTahap)
    .where(and(eq(catatanTahap.catatan, PENANDA_UJI)));
  await db.delete(laporanSnapshot).where(eq(laporanSnapshot.nomorLaporan, nomor));
  periksa(
    "jejak uji terhapus seluruhnya",
    (await hitungSnapshot()) === sebelum,
  );
}

async function ujiSurvivalCutoff() {
  console.log("\n2. CUTOFF SURVIVAL RATE");

  const [rentang] = await db.execute(sql`
    select min(tanggal_semai)::text mn, max(tanggal_semai)::text mx
    from batch where tanggal_semai is not null and jumlah_awal is not null`);
  const { mn, mx } = rentang as { mn: string | null; mx: string | null };
  if (!mn || !mx || mn === mx) {
    console.log("  LEWAT — data tidak punya rentang tanggal semai yang memadai.");
    return;
  }
  console.log(`   tanggal semai batch terhitung: ${mn} .. ${mx}`);

  // Cutoff di tengah rentang supaya ada batch di kedua sisinya.
  const [tengahRow] = await db.execute(sql`
    select (min(tanggal_semai) + (max(tanggal_semai) - min(tanggal_semai))/2)::text tgl
    from batch where tanggal_semai is not null and jumlah_awal is not null`);
  const cutoff = (tengahRow as { tgl: string }).tgl;
  console.log(`   cutoff uji: ${cutoff}`);

  const penuh = await survivalRate();
  const dipotong = await survivalRate(cutoff);

  // Angka acuan dihitung langsung lewat SQL, bukan dari fungsi yang diuji.
  const [acuan] = await db.execute(sql`
    select
      coalesce(sum(jumlah_awal),0)::int  disemai,
      count(*)::int                       batch
    from batch
    where jumlah_awal is not null and jumlah_awal > 0
      and tanggal_semai is not null and tanggal_semai <= ${cutoff}`);
  const a = acuan as { disemai: number; batch: number };

  periksa(
    `disemai bercutoff cocok dengan hitungan SQL (${dipotong.disemai})`,
    dipotong.disemai === Number(a.disemai),
    `fungsi ${dipotong.disemai} vs SQL ${a.disemai}`,
  );
  periksa(
    `batch terhitung cocok (${dipotong.batchTerhitung})`,
    dipotong.batchTerhitung === Number(a.batch),
    `fungsi ${dipotong.batchTerhitung} vs SQL ${a.batch}`,
  );

  // Inti bug lama: cutoff tidak mengikat penyebut sama sekali, sehingga angka
  // bercutoff identik dengan angka penuh.
  periksa(
    `cutoff benar-benar mengikat (${dipotong.disemai} < ${penuh.disemai})`,
    dipotong.disemai < penuh.disemai,
    "disemai bercutoff sama dengan tanpa cutoff — cutoff diabaikan",
  );
  periksa(
    "batch yang disemai setelah cutoff tidak pindah ke takTersedia",
    dipotong.takTersedia <= penuh.takTersedia,
    `${dipotong.takTersedia} > ${penuh.takTersedia}`,
  );
  periksa(
    "persen tetap terdefinisi bila ada penyebut",
    dipotong.disemai === 0 || dipotong.persen !== null,
  );

  console.log(
    `   tanpa cutoff : ${penuh.batchTerhitung} batch · ${penuh.disemai.toLocaleString("id-ID")} disemai · ${penuh.takTersedia} N/A`,
  );
  console.log(
    `   dengan cutoff: ${dipotong.batchTerhitung} batch · ${dipotong.disemai.toLocaleString("id-ID")} disemai · ${dipotong.takTersedia} N/A`,
  );
}

async function main() {
  await ujiSnapshot();
  await ujiSurvivalCutoff();
  console.log(`\n${gagal === 0 ? "SEMUA LULUS" : `${gagal} PERIKSAAN GAGAL`}`);
  if (gagal > 0) process.exitCode = 1;
  process.exit(gagal > 0 ? 1 : 0);
}

main();
