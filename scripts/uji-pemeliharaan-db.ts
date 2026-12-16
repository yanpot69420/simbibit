/** DB tunggal terpagari; fixture sendiri dibersihkan, sentinel lain dipertahankan. */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { parse as parseEnv } from "dotenv";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { eq, inArray, sql } from "drizzle-orm";
import ExcelJS from "exceljs";

async function main() {
  const env = parseEnv(await readFile(".env.local"));
  const url = new URL(env.DATABASE_URL);
  url.pathname = "/simbibit_uji_pemeliharaan_20261215";
  assert.equal(url.hostname, "127.0.0.1", "Wajib host loopback 127.0.0.1");
  assert.equal(url.port, "5433");
  assert.equal(url.pathname, "/simbibit_uji_pemeliharaan_20261215");
  assert.ok(url.pathname.startsWith("/simbibit_uji_"));
  process.env.DATABASE_URL = url.toString(); // sebelum import aplikasi, tidak menulis .env
  const client = postgres(process.env.DATABASE_URL, { max: 10, connection: { application_name: "uji-pemeliharaan" } });
  const schema = await import("../src/db/schema");
  const koneksi = drizzle(client, { schema });
  const { blok, bedeng, users, auditLog, logPemeliharaan, kematianBibit } = schema;
  let userId: number | undefined; let snapshotId: number | undefined; let blokIds: number[] = []; let bedengIds: number[] = [];
  try {
    const [target] = await client`select current_database() db`;
    assert.equal(target.db, "simbibit_uji_pemeliharaan_20261215");
    console.log(`TARGET ${target.db} @ 127.0.0.1:5433`);
    const tag = `P${Math.random().toString(36).slice(2, 7)}`.toUpperCase();
    const [u] = await koneksi.insert(users).values({ username: `uji-pemeliharaan-${tag}`, nama: tag, passwordHash: "bukan-login", peran: "operator" }).returning(); userId = u.id;
    const bs = await koneksi.insert(blok).values([{ kode: tag }, { kode: `${tag}N`, aktif: false }]).returning(); blokIds = bs.map(r => r.id);
    const beds = await koneksi.insert(bedeng).values([{ blokId: bs[0].id, nomor: "01" }, { blokId: bs[0].id, nomor: "02", aktif: false }]).returning(); bedengIds = beds.map(r => r.id);
    await koneksi.insert(schema.catatanTahap).values({ bedengId: beds[0].id, tahap: "semai", tanggalAktivitas: "2026-01-01", jumlahMasuk: 1000, selisihBelumDijelaskan: true, sumberData: "baseline", catatan: "Selisih sumber 356 tidak boleh ditutup" });
    const [snapshot] = await koneksi.insert(schema.laporanSnapshot).values({ nomorLaporan: `UJI-PEM-${tag}`, periodeMulai: "2026-01-01", periodeSelesai: "2026-01-10", cutoffTanggal: "2026-01-10", data: { stokResmi: 1000, selisihSumber: 356 } }).returning(); snapshotId = snapshot.id;
    const sentinel = await client`select row_to_json(t) data from laporan_snapshot t order by id`;
    const sumberSentinel = await client`select row_to_json(t) data from catatan_tahap t order by id`;
    const m = await import("../src/lib/impor-pemeliharaan").catch((e) => {
      if (e.code === "MODULE_NOT_FOUND" || e.code === "ERR_MODULE_NOT_FOUND") return null;
      throw e;
    });
    assert.ok(m, "Layanan transaksi impor pemeliharaan belum tersedia");
    const excel = await import("../src/lib/excel/pemeliharaan");
    async function berkas(kegiatan: unknown[][] = [], kematian: unknown[][] = []) {
      const wb = new ExcelJS.Workbook();
      wb.addWorksheet("Kegiatan").addRows([Array.from(excel.HEADER_KEGIATAN), ...kegiatan]);
      wb.addWorksheet("Kematian").addRows([Array.from(excel.HEADER_KEMATIAN), ...kematian]);
      return Buffer.from(await wb.xlsx.writeBuffer());
    }
    const kegiatan = [tag, "2026-01-02", "Ya", "Tidak", "Tidak", "Ya", "Tidak", "0001", "Sumber asli"];
    const file = await berkas([kegiatan], [[tag, "01", "2026-01-02", 3, "kering"]]);
    const preview = await m.pratinjauImporPemeliharaan(file, "baseline", koneksi);
    assert.deepEqual(preview.ringkas, { baru: 2, dilewati: 0, ditolak: 0, total: 2 });
    assert.equal(preview.dampak.totalKematianBaru, 3);
    assert.deepEqual(preview.dampak.perBedengTanggal, [{ blok: tag, nomor: "01", tanggal: "2026-01-02", jumlah: 3 }]);
    assert.match(preview.peringatan.join(" "), /stok.*tanggal|tanggal.*stok/i);
    assert.match(preview.peringatan.join(" "), /rekonsiliasi.*terpisah/i);
    assert.equal((await koneksi.select().from(logPemeliharaan).where(inArray(logPemeliharaan.blokId, blokIds))).length, 0);
    assert.equal((await koneksi.select().from(auditLog).where(eq(auditLog.userId, u.id))).length, 0);
    for (const sumber of ["", undefined, "otomatis"]) await assert.rejects(m.pratinjauImporPemeliharaan(file, sumber, koneksi), /sumber/i);
    const tidakDikenal = await m.pratinjauImporPemeliharaan(await berkas([["TIDAKADA", ...kegiatan.slice(1)]], [[tag, "02", "2026-01-02", 3, ""], [`${tag}N`, "01", "2026-01-02", 1, ""]]), "form", koneksi);
    assert.equal(tidakDikenal.ringkas.ditolak, 3);
    console.log("PASS preview nyata: grain, dampak bertanggal, sumber eksplisit, master aktif, tanpa mutasi");
    assert.equal(typeof m.commitImporPemeliharaan, "function", "Commit transaksi dan audit belum tersedia");
    const sesi = { userId: u.id, username: u.username, nama: u.nama, peran: "operator" as const, instansi: null };
    const meta = { namaBerkas: "riwayat.xlsx" };
    const hasil = await m.commitImporPemeliharaan(file, "baseline", sesi, meta, koneksi);
    assert.equal(hasil.ringkas.baru, 2);
    const logs = await koneksi.select().from(logPemeliharaan).where(inArray(logPemeliharaan.blokId, blokIds));
    const mati = await koneksi.select().from(kematianBibit).where(inArray(kematianBibit.bedengId, bedengIds));
    assert.equal(logs.length, 1); assert.equal(mati.length, 1);
    assert.equal(logs[0].sumberData, "baseline"); assert.equal(logs[0].createdBy, u.id);
    assert.equal(mati[0].logPemeliharaanId, logs[0].id, "link log+tanggal tanpa death duplikat");
    assert.equal(mati[0].jumlah, 3); assert.equal(mati[0].sumberData, "baseline");
    const audits = await koneksi.select().from(auditLog).where(eq(auditLog.userId, u.id));
    assert.equal(audits.length, 1); assert.equal(audits[0].aksi, "impor");
    const detail = audits[0].detail as { namaBerkas: string; sha256: string; ukuran: number; sumber: string; ringkas: typeof hasil.ringkas; logIds: number[]; kematianIds: number[]; perubahan?: unknown };
    assert.equal(detail.namaBerkas, meta.namaBerkas); assert.match(detail.sha256, /^[0-9a-f]{64}$/);
    assert.equal(detail.ukuran, file.length); assert.equal(detail.sumber, "baseline");
    assert.deepEqual(detail.ringkas, hasil.ringkas); assert.deepEqual(detail.logIds, [logs[0].id]);
    assert.deepEqual(detail.kematianIds, [mati[0].id]); assert.equal(detail.perubahan, undefined, "tidak pura-pura undo");
    const ulang = await m.commitImporPemeliharaan(file, "baseline", sesi, meta, koneksi);
    assert.equal(ulang.ringkas.baru, 0); assert.equal(ulang.ringkas.dilewati, 2); assert.equal(ulang.dampak.totalKematianBaru, 0);
    assert.equal((await koneksi.select().from(kematianBibit).where(inArray(kematianBibit.bedengId, bedengIds))).length, 1);
    const bertentangan = await berkas([[...kegiatan.slice(0, 2), "Tidak", ...kegiatan.slice(3)]]);
    await assert.rejects(m.commitImporPemeliharaan(bertentangan, "baseline", sesi, meta, koneksi), /konflik|ditolak/i);
    await assert.rejects(m.commitImporPemeliharaan(file, "", sesi, meta, koneksi), /sumber/i);
    await assert.rejects(m.commitImporPemeliharaan(file, "baseline", { ...sesi, peran: "viewer" }, meta, koneksi), /peran|akses/i);
    assert.deepEqual(await koneksi.select().from(logPemeliharaan).where(inArray(logPemeliharaan.blokId, blokIds)), logs);
    console.log("PASS commit nyata, sumber+aktor, audit SHA/ID, link tanpa double count, reimport idempoten, konflik dan viewer diblokir");
    const raceFile = await berkas([], [[tag, "01", "2026-01-03", 4, "race"]]);
    let buka!: () => void; let terkunci!: () => void;
    const tungguBuka = new Promise<void>(r => { buka = r; });
    const siap = new Promise<void>(r => { terkunci = r; });
    const penahan = client.begin(async c => { await c`lock table kematian_bibit in share mode`; terkunci(); await tungguBuka; });
    await siap;
    const perlombaan = Promise.all(Array.from({ length: 6 }, () => m.commitImporPemeliharaan(raceFile, "form", sesi, meta, koneksi)));
    try {
      let menunggu = 0;
      for (let i = 0; i < 150; i++) {
        const [r] = await client`select count(*)::int n from pg_stat_activity where datname = current_database() and application_name = 'uji-pemeliharaan' and wait_event_type = 'Lock'`;
        menunggu = r.n; if (menunggu >= 6) break;
        await new Promise(r => setTimeout(r, 20));
      }
      assert.equal(menunggu, 6, "Enam transaksi benar-benar overlap dan tertahan sebelum commit");
    } finally { buka(); await penahan; }
    const races = await perlombaan;
    assert.equal(races.filter(r => r.ringkas.baru === 1).length, 1, "Hanya satu import concurrent boleh menambah kematian");
    assert.equal(races.filter(r => r.ringkas.dilewati === 1).length, 5);
    const raceDeaths = await koneksi.select().from(kematianBibit).where(inArray(kematianBibit.bedengId, bedengIds));
    assert.equal(raceDeaths.filter(r => r.tanggalAktivitas === "2026-01-03").length, 1);
    assert.equal(raceDeaths.find(r => r.tanggalAktivitas === "2026-01-03")!.logPemeliharaanId, null, "Kematian saja tidak melahirkan log palsu");
    console.log("PASS enam transaksi impor bersamaan: satu insert, lima skip, tanpa log palsu");
    await assert.rejects(m.pratinjauImporPemeliharaan({ kegiatan: [], kematian: [], cocok: true } as never, "form", koneksi), /berkas/i);
    await assert.rejects(m.commitImporPemeliharaan({ kegiatan: [{ blokId: bs[0].id, cocok: true }] } as never, "form", sesi, meta, koneksi), /berkas/i);
    await assert.rejects(m.commitImporPemeliharaan(file, "form", null as never, meta, koneksi), /sesi|akses|peran/i);
    const invalidFile = await berkas([[tag, "2026-01-04", "", "Tidak", "Tidak", "Ya", "Tidak", "", ""]]);
    await assert.rejects(m.commitImporPemeliharaan(invalidFile, "form", sesi, meta, koneksi), /ditolak/i);
    console.log("PASS runtime: arrays/ID/flag bukan berkas, sesi null dan payload sel cacat ditolak");
    const manual = await import("../src/lib/pemeliharaan-manual").catch((e) => {
      if (e.code === "MODULE_NOT_FOUND" || e.code === "ERR_MODULE_NOT_FOUND") return null;
      throw e;
    });
    assert.ok(manual, "Writer manual transaksional dengan kunci bersama belum tersedia");
    await assert.rejects(manual.simpanLogManualPemeliharaan({ blokId: bs[0].id, tanggalAktivitas: "2026-01-02", siram: false, pupuk: false, penyiangan: false, hama: false, pemangkasan: false }, sesi, koneksi), /impor|baseline|konflik/i);
    const rawManual = { blokId: bs[0].id, tanggalAktivitas: "2026-01-05", siram: true, pupuk: false, penyiangan: false, hama: false, pemangkasan: false, nomorForm: "M01" };
    await manual.simpanLogManualPemeliharaan(rawManual, sesi, koneksi);
    const kontraManual = await berkas([[tag, "2026-01-05", "Tidak", "Tidak", "Tidak", "Tidak", "Tidak", "M01", ""]]);
    await assert.rejects(m.commitImporPemeliharaan(kontraManual, "form", sesi, meta, koneksi), /konflik|ditolak/i);
    const tanggalManualRace = "2026-01-06";
    const deathManual = { blokId: bs[0].id, tanggalAktivitas: tanggalManualRace, baris: [{ bedengId: beds[0].id, jumlah: 5, penyebab: "manual race" }] };
    const fileManualRace = await berkas([], [[tag, "01", tanggalManualRace, 5, "manual race"]]);
    const campur = await Promise.allSettled([
      ...Array.from({ length: 3 }, () => manual.simpanKematianManualPemeliharaan(deathManual, sesi, koneksi)),
      ...Array.from({ length: 3 }, () => m.commitImporPemeliharaan(fileManualRace, "form", sesi, meta, koneksi)),
    ]);
    assert.ok(campur.some(r => r.status === "fulfilled"));
    const sesudahCampur = await koneksi.select().from(kematianBibit).where(inArray(kematianBibit.bedengId, bedengIds));
    assert.equal(sesudahCampur.filter(r => r.tanggalAktivitas === tanggalManualRace).length, 1, "Manual dan impor tidak menggandakan kematian");
    await assert.rejects(manual.simpanKematianManualPemeliharaan({ ...deathManual, tanggalAktivitas: "2026-01-07", baris: [deathManual.baris[0], deathManual.baris[0]] }, sesi, koneksi), /duplikat/i);
    await assert.rejects(manual.simpanKematianManualPemeliharaan({ ...deathManual, tanggalAktivitas: "2026-01-07", baris: [{ bedengId: beds[1].id, jumlah: 1 }] }, sesi, koneksi), /nonaktif/i);
    console.log("PASS writer manual nyata: konflik dilindungi, master/payload dicek dalam transaksi, balapan campuran tanpa ganda");
    const gagalAudit = await berkas([[tag, "2026-01-08", "Ya", "Tidak", "Tidak", "Tidak", "Tidak", "", "rollback"]], [[tag, "01", "2026-01-08", 7, "rollback"]]);
    const auditSebelumGagal = await koneksi.select().from(auditLog).where(eq(auditLog.userId, u.id));
    // Failure injection PostgreSQL asli; trigger/fungsi hanya hidup di transaksi
    // luar yang selalu ROLLBACK. Tidak ada perubahan skema yang dipersistenkan.
    await assert.rejects(koneksi.transaction(async tx => {
      await tx.execute(sql.raw("create function pg_temp.uji_gagal_audit_pemeliharaan() returns trigger language plpgsql as $$ begin raise exception 'UJI_GAGAL_AUDIT'; end $$"));
      await tx.execute(sql.raw("create trigger uji_gagal_audit_pemeliharaan before insert on audit_log for each row execute function pg_temp.uji_gagal_audit_pemeliharaan()"));
      await assert.rejects(m.commitImporPemeliharaan(gagalAudit, "form", sesi, meta, tx), e => {
        let pesan = ""; let x = e;
        while (x instanceof Error) { pesan += x.message; x = x.cause; }
        return pesan.includes("UJI_GAGAL_AUDIT");
      });
      const sesudahGagal = await tx.select().from(logPemeliharaan).where(inArray(logPemeliharaan.blokId, blokIds));
      assert.equal(sesudahGagal.filter(r => r.tanggalAktivitas === "2026-01-08").length, 0, "Log yang sudah ditulis dibatalkan bila audit gagal");
      const kematianSesudahGagal = await tx.select().from(kematianBibit).where(inArray(kematianBibit.bedengId, bedengIds));
      assert.equal(kematianSesudahGagal.filter(r => r.tanggalAktivitas === "2026-01-08").length, 0, "Kematian juga dibatalkan");
      assert.deepEqual(await tx.select().from(auditLog).where(eq(auditLog.userId, u.id)), auditSebelumGagal);
      throw new Error("ROLLBACK_FIXTURE_DDL");
    }), /ROLLBACK_FIXTURE_DDL/);
    const [bekasTrigger] = await client`select count(*)::int n from pg_trigger where tgname = 'uji_gagal_audit_pemeliharaan'`;
    assert.equal(bekasTrigger.n, 0);
    const payloadCampurCacat = await berkas([[tag, "2026-01-09", "Ya", "Tidak", "Tidak", "Tidak", "Tidak", "", ""]], [[tag, "BEDENGASING", "2026-01-09", 1, ""]]);
    await assert.rejects(m.commitImporPemeliharaan(payloadCampurCacat, "form", sesi, meta, koneksi), /ditolak/);
    assert.equal((await koneksi.select().from(logPemeliharaan).where(inArray(logPemeliharaan.blokId, blokIds))).filter(r => r.tanggalAktivitas === "2026-01-09").length, 0);
    console.log("PASS regresi transaksi nyata: audit SQL gagal membatalkan log+kematian; workbook campuran cacat tidak separuh tersimpan; DDL uji rollback");
    assert.deepEqual(await client`select row_to_json(t) data from laporan_snapshot t order by id`, sentinel);
    assert.deepEqual(await client`select row_to_json(t) data from catatan_tahap t order by id`, sumberSentinel);
    console.log("PASS sentinel snapshot dan sumber/flag lama tidak berubah");
    // Undo log lama tidak boleh menghapus anak kematian impor lewat ON DELETE CASCADE.
    const logUntukUrung = await manual.simpanLogManualPemeliharaan({ ...rawManual, tanggalAktivitas: "2026-01-10" }, sesi, koneksi);
    assert.ok(logUntukUrung.urung);
    const [auditUrung] = await koneksi.select().from(auditLog).where(eq(auditLog.id, logUntukUrung.urung.auditId));
    const { pulihkan } = await import("../src/lib/urung");
    const perubahan = (auditUrung.detail as { perubahan: Parameters<typeof pulihkan>[0] }).perubahan;
    await m.commitImporPemeliharaan(await berkas([], [[tag, "01", "2026-01-10", 2, "anak baru setelah log manual"]]), "form", sesi, meta, koneksi);
    const logSebelumUrung = await koneksi.select().from(logPemeliharaan).where(inArray(logPemeliharaan.blokId, blokIds));
    const kematianSebelumUrung = await koneksi.select().from(kematianBibit).where(inArray(kematianBibit.bedengId, bedengIds));
    await assert.rejects(pulihkan(perubahan), /kematian.*baru|dipakai.*kematian|terkait.*kematian/i);
    assert.deepEqual(await koneksi.select().from(logPemeliharaan).where(inArray(logPemeliharaan.blokId, blokIds)), logSebelumUrung);
    assert.deepEqual(await koneksi.select().from(kematianBibit).where(inArray(kematianBibit.bedengId, bedengIds)), kematianSebelumUrung);
    console.log("PASS undo log manual lama ditolak bila ada kematian baru terkait; induk dan anak utuh");
  } finally {
    await koneksi.transaction(async tx => {
      if (bedengIds.length) await tx.delete(kematianBibit).where(inArray(kematianBibit.bedengId, bedengIds));
      if (blokIds.length) await tx.delete(logPemeliharaan).where(inArray(logPemeliharaan.blokId, blokIds));
      if (userId) await tx.delete(auditLog).where(eq(auditLog.userId, userId));
      if (snapshotId) await tx.delete(schema.laporanSnapshot).where(eq(schema.laporanSnapshot.id, snapshotId));
      if (bedengIds.length) await tx.delete(schema.catatanTahap).where(inArray(schema.catatanTahap.bedengId, bedengIds));
      if (bedengIds.length) await tx.delete(bedeng).where(inArray(bedeng.id, bedengIds));
      if (blokIds.length) await tx.delete(blok).where(inArray(blok.id, blokIds));
      if (userId) await tx.delete(users).where(eq(users.id, userId));
    });
    const [n] = await client`select count(*)::int n from users where username like 'uji-pemeliharaan-%'`;
    console.log(`CLEANUP fixture selesai; users uji tersisa ${n.n}`);
    await client.end();
    await (globalThis as unknown as { sqlClient?: ReturnType<typeof postgres> }).sqlClient?.end();
  }
}
void main().catch(e => { console.error(e); process.exitCode = 1; });
