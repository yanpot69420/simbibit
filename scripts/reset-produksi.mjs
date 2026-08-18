/**
 * Reset DATA PRODUKSI bibit ke keadaan kosong — BAST & trip DIPERTAHANKAN.
 *
 * Dijalankan dari terminal Coolify pada container aplikasi, pola yang sama
 * dengan migrate.mjs dan seed.mjs (Runbook §3.2–3.3):
 *
 *   1. node scripts/reset-produksi.mjs                     -> laporan, tidak menyentuh apa pun
 *   2. SIMULASI=ya node scripts/reset-produksi.mjs         -> hapus lalu BATALKAN, membuktikan SQL-nya jalan
 *   3. IZINKAN_RESET=<nama-db> ALASAN="..." node scripts/reset-produksi.mjs
 *
 * Ditulis .mjs polos yang hanya memakai `postgres` — alasan sama dengan
 * migrate.mjs: `tsx` dan `drizzle-kit` devDependency dan tidak ikut ke image.
 *
 * YANG DIHAPUS (jejak pergerakan bibit):
 *   catatan_tahap, kematian_bibit, log_pemeliharaan, perpindahan_bibit,
 *   koreksi, dan batch yang TIDAK dirujuk BAST/trip.
 *
 * YANG DIPERTAHANKAN, dan alasannya:
 *   - BAST, alokasi, trip, muatan. Nomor BAST karenanya tidak terulang; PRD §7
 *     melarang pendauran nomor, dan dokumen yang sudah ditandatangani kelompok
 *     tani tidak boleh punya kembaran.
 *   - Batch yang masih dirujuk BAST atau muatan trip. Menghapusnya memutus
 *     ketertelusuran dokumen serah terima ke asal bibitnya — inti rantai audit
 *     PRD §6. Karena itu penghapusan batch bersifat SELEKTIF, bukan borongan.
 *   - laporan_snapshot: bukti angka yang sudah diserahkan ke PPK. Bahwa data di
 *     baliknya kini kosong tidak membatalkan apa yang pernah dikirim (PRD §9.2).
 *   - audit_log, seluruh master data, dan seluruh akun.
 *
 * Bedeng dikembalikan ke status `kosong` dengan klon & tanggal sambung
 * dikosongkan; barisnya sendiri tidak dihapus.
 */

import postgres from "postgres";
import { muatEnv, urlDatabase, hostDari } from "./lingkungan.mjs";

muatEnv();
const url = urlDatabase();
const sql = postgres(url, { max: 1 });

const izin = process.env.IZINKAN_RESET;
const simulasi = process.env.SIMULASI === "ya";
const alasan = (process.env.ALASAN ?? "").trim();

const n = (x) => Number(x).toLocaleString("id-ID");
const baris = (label, nilai, ket = "") =>
  console.log(`  ${label.padEnd(22)}${n(nilai).padStart(9)}${ket ? "  " + ket : ""}`);

/** Urutan penghapusan mengikuti foreign key: anak dulu, batch paling akhir. */
async function jalankanPenghapusan(tx) {
  const hasil = {};
  hasil.koreksi = (await tx`delete from koreksi returning 1`).length;
  hasil.kematian = (await tx`delete from kematian_bibit returning 1`).length;
  hasil.log = (await tx`delete from log_pemeliharaan returning 1`).length;
  hasil.mutasi = (await tx`delete from perpindahan_bibit returning 1`).length;
  hasil.catatan = (await tx`delete from catatan_tahap returning 1`).length;
  hasil.batch = (
    await tx`
      delete from batch b
      where not exists (select 1 from alokasi_bast a where a.batch_id = b.id)
        and not exists (select 1 from trip_muatan t where t.batch_id = b.id)
      returning 1`
  ).length;
  hasil.bedeng = (
    await tx`
      update bedeng
         set status = 'kosong', klon_entres_id = null, tanggal_sambung_selesai = null
       where status <> 'kosong'
          or klon_entres_id is not null
          or tanggal_sambung_selesai is not null
      returning 1`
  ).length;
  return hasil;
}

try {
  const [{ db: namaDb }] = await sql`select current_database() db`;
  console.log(`\nDatabase : ${namaDb} @ ${hostDari(url)}`);
  console.log("═".repeat(62));

  const [h] = await sql`
    select
      (select count(*) from catatan_tahap)     ::int catatan,
      (select count(*) from kematian_bibit)    ::int kematian,
      (select count(*) from log_pemeliharaan)  ::int log,
      (select count(*) from perpindahan_bibit) ::int mutasi,
      (select count(*) from koreksi)           ::int koreksi,
      (select count(*) from batch)             ::int batch_total,
      (select count(*) from batch b
        where exists (select 1 from alokasi_bast a where a.batch_id = b.id)
           or exists (select 1 from trip_muatan t where t.batch_id = b.id))::int batch_dirujuk,
      (select count(*) from bedeng)            ::int bedeng,
      (select count(*) from bedeng where status <> 'kosong')::int bedeng_isi,
      (select count(*) from bast)              ::int bast,
      (select count(*) from bast where status='terbit')::int bast_terbit,
      (select count(*) from trip)              ::int trip,
      (select count(*) from laporan_snapshot)  ::int snapshot,
      (select count(*) from audit_log)         ::int audit`;

  const batchHapus = h.batch_total - h.batch_dirujuk;

  console.log("\nAKAN DIHAPUS");
  baris("catatan tahap", h.catatan);
  baris("kematian bibit", h.kematian);
  baris("log pemeliharaan", h.log);
  baris("perpindahan bibit", h.mutasi);
  baris("koreksi", h.koreksi, "merujuk catatan yang dihapus");
  baris("batch", batchHapus, `dari ${n(h.batch_total)}`);
  baris("bedeng direset", h.bedeng_isi, `dari ${n(h.bedeng)} -> status kosong`);

  console.log("\nDIPERTAHANKAN");
  baris("BAST", h.bast, `${n(h.bast_terbit)} terbit — nomor tidak terulang`);
  baris("trip", h.trip);
  baris("batch dirujuk BAST", h.batch_dirujuk, "ketertelusuran utuh");
  baris("snapshot laporan", h.snapshot, "bukti yang sudah dikirim ke PPK");
  baris("audit log", h.audit);
  console.log("═".repeat(62));

  /* ---------------- 1. Laporan saja ---------------- */
  if (!izin && !simulasi) {
    console.log("\nLAPORAN SAJA — tidak ada yang diubah.\n");
    console.log("Langkah berikutnya:");
    console.log("  a) Buktikan SQL-nya jalan tanpa mengubah apa pun:");
    console.log("       SIMULASI=ya node scripts/reset-produksi.mjs");
    console.log("  b) Baru menghapus sungguhan:");
    console.log(`       IZINKAN_RESET=${namaDb} ALASAN="..." node scripts/reset-produksi.mjs`);
    console.log("\nPastikan backup sudah dibuat DAN diuji restore (Runbook §4–5).\n");
    await sql.end();
    process.exit(0);
  }

  /* ---------------- 2. Simulasi: hapus lalu batalkan ---------------- */
  if (simulasi) {
    console.log("\nSIMULASI — penghapusan dijalankan sungguhan lalu DIBATALKAN.\n");
    let hasil;
    try {
      await sql.begin(async (tx) => {
        hasil = await jalankanPenghapusan(tx);
        // Membatalkan dengan sengaja: seluruh transaksi mundur.
        throw new Error("__batalkan_simulasi__");
      });
    } catch (e) {
      if (e?.message !== "__batalkan_simulasi__") throw e;
    }
    console.log("Baris yang TERSENTUH bila dijalankan sungguhan:");
    baris("koreksi", hasil.koreksi);
    baris("kematian bibit", hasil.kematian);
    baris("log pemeliharaan", hasil.log);
    baris("perpindahan bibit", hasil.mutasi);
    baris("catatan tahap", hasil.catatan);
    baris("batch", hasil.batch);
    baris("bedeng direset", hasil.bedeng);

    const [cek] = await sql`select (select count(*) from catatan_tahap)::int c`;
    console.log(
      `\nTransaksi dibatalkan. catatan_tahap masih ${n(cek.c)} — tidak ada yang berubah.`,
    );
    console.log("Urutan penghapusan & foreign key terbukti sah.\n");
    await sql.end();
    process.exit(0);
  }

  /* ---------------- 3. Sungguhan ---------------- */
  if (izin !== namaDb) {
    console.error(`\nDIBATALKAN: IZINKAN_RESET="${izin}" bukan nama database ini ("${namaDb}").`);
    console.error("Ketik ulang nama database yang benar-benar ingin dikosongkan.\n");
    await sql.end();
    process.exit(1);
  }
  if (alasan.length < 10) {
    console.error("\nDIBATALKAN: ALASAN wajib, minimal 10 karakter.");
    console.error("Ia jadi satu-satunya keterangan di audit log kenapa data dikosongkan.\n");
    await sql.end();
    process.exit(1);
  }

  console.log(`\nMENGHAPUS — alasan: ${alasan}\n`);

  let hasil;
  await sql.begin(async (tx) => {
    hasil = await jalankanPenghapusan(tx);
    // Ditulis DI DALAM transaksi: reset dan catatannya berhasil atau gagal bersama.
    await tx`
      insert into audit_log (aksi, tabel, ringkasan)
      values ('hapus', null, ${
        `Reset data produksi (BAST & trip dipertahankan): ` +
        `${hasil.catatan} catatan tahap, ${hasil.kematian} kematian, ${hasil.log} log, ` +
        `${hasil.mutasi} mutasi, ${hasil.koreksi} koreksi, ${hasil.batch} batch, ` +
        `${hasil.bedeng} bedeng direset. Alasan: ${alasan}`
      })`;
  });

  const [sisa] = await sql`
    select
      (select count(*) from catatan_tahap)::int catatan,
      (select count(*) from batch)::int batch,
      (select count(*) from bast)::int bast,
      (select count(*) from bedeng where status <> 'kosong')::int bedeng_isi`;

  console.log("SELESAI. Keadaan sekarang:");
  baris("catatan tahap", sisa.catatan);
  baris("batch tersisa", sisa.batch, "yang dirujuk BAST/trip");
  baris("BAST", sisa.bast, "utuh");
  baris("bedeng berstatus", sisa.bedeng_isi);
  console.log("\nBerikutnya: Blok → Import baseline, lalu Import riwayat milestone.\n");
} catch (e) {
  console.error("\nGAGAL — tidak ada perubahan yang tersimpan (transaksi mundur):");
  console.error([e?.code, e instanceof Error ? e.message : String(e)].filter(Boolean).join(" — "));
  process.exitCode = 1;
} finally {
  await sql.end();
}
