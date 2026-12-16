/**
 * Regresi rekonsiliasi pada PostgreSQL TERISOLASI, bukan database dev/live.
 *
 * node --import tsx --conditions=react-server scripts/uji-rekonsiliasi-parsial.ts simbibit_uji_rekon_<nama>
 * Siapkan skema dengan migrasi atau restore lokal terlebih dahulu. Setiap
 * kasus memakai transaksi yang sengaja dibatalkan, termasuk bila tes gagal.
 */
import assert from "node:assert/strict";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import * as schema from "../src/db/schema";
import { hitungRekonsiliasi, jumlahMasukRekonsiliasi, type Pelaksana } from "../src/lib/milestone";
import { hitungUlangSelisih, rekonsiliasiImpor } from "../src/lib/koreksi";
import { asc, eq } from "drizzle-orm";

type Uji = { nama: string; jalankan: (tx: Pelaksana, bedengId: number) => Promise<void> };
const kasus: Uji[] = [];

kasus.push({
  nama: "sambung kedua memakai saldo 540, bukan kesiapan penuh 5040",
  async jalankan(tx, bedengId) {
    const records = await tx.insert(schema.catatanTahap).values([
      { bedengId, tahap: "kesiapan_batang_bawah", tanggalAktivitas: "2026-07-24", jumlahMasuk: 5040, jumlahSiap: 5040 },
      { bedengId, tahap: "sambung", tanggalAktivitas: "2026-07-25", jumlahDisambung: 4500, sisaTidakDisambung: 540 },
      { bedengId, tahap: "sambung", tanggalAktivitas: "2026-07-26", jumlahDisambung: 540, sisaTidakDisambung: 0 },
    ]).returning();
    const r = await hitungRekonsiliasi(bedengId, "sambung", 540, "2026-07-26", tx, records[2].id);
    assert.equal(r.diharapkan, 540);
    assert.equal(r.seimbang, true);
  },
});

kasus.push({
  nama: "seleksi memakai seluruh sambung incremental, bukan fragmen terakhir",
  async jalankan(tx, bedengId) {
    await tx.insert(schema.catatanTahap).values([
      { bedengId, tahap: "sambung", tanggalAktivitas: "2026-07-25", jumlahDisambung: 4500 },
      { bedengId, tahap: "sambung", tanggalAktivitas: "2026-07-26", jumlahDisambung: 540 },
    ]);
    const r = await hitungRekonsiliasi(bedengId, "seleksi", 5040, "2026-08-26", tx);
    assert.equal(r.diharapkan, 5040);
    assert.equal(r.seimbang, true);
  },
});

kasus.push({
  nama: "catatan monitoring di masa depan tidak menjadi acuan seleksi lama",
  async jalankan(tx, bedengId) {
    await tx.insert(schema.catatanTahap).values([
      { bedengId, tahap: "sambung", tanggalAktivitas: "2026-07-01", jumlahDisambung: 100 },
      { bedengId, tahap: "monitoring", tanggalAktivitas: "2026-09-01", jumlahBerhasil: 900 },
    ]);
    const r = await hitungRekonsiliasi(bedengId, "seleksi", 100, "2026-08-01", tx);
    assert.equal(r.diharapkan, 100);
    assert.equal(r.seimbang, true);
  },
});

kasus.push({
  nama: "sambung hari yang sama membedakan catatan lama, catatan kini, dan catatan sesudahnya",
  async jalankan(tx, bedengId) {
    await tx.insert(schema.catatanTahap).values({ bedengId, tahap: "kesiapan_batang_bawah", tanggalAktivitas: "2026-07-24", jumlahMasuk: 5040, jumlahSiap: 5040 });
    const records = await tx.insert(schema.catatanTahap).values([
      { bedengId, tahap: "sambung", tanggalAktivitas: "2026-07-25", jumlahDisambung: 4500, sisaTidakDisambung: 540 },
      { bedengId, tahap: "sambung", tanggalAktivitas: "2026-07-25", jumlahDisambung: 540, sisaTidakDisambung: 0 },
      { bedengId, tahap: "sambung", tanggalAktivitas: "2026-07-25", jumlahDisambung: 1, sisaTidakDisambung: 0 },
    ]).returning();
    const r = await hitungRekonsiliasi(bedengId, "sambung", 540, "2026-07-25", tx, records[1].id);
    assert.equal(r.diharapkan, 540);
    assert.equal(r.seimbang, true);
  },
});

kasus.push({
  nama: "kematian di antara fragmen sambung tetap mengurangi agregat seleksi",
  async jalankan(tx, bedengId) {
    await tx.insert(schema.catatanTahap).values([
      { bedengId, tahap: "sambung", tanggalAktivitas: "2026-07-25", jumlahDisambung: 4500 },
      { bedengId, tahap: "sambung", tanggalAktivitas: "2026-07-27", jumlahDisambung: 540 },
    ]);
    await tx.insert(schema.kematianBibit).values({ bedengId, tanggalAktivitas: "2026-07-26", jumlah: 100, penyebab: "kasus uji" });
    const r = await hitungRekonsiliasi(bedengId, "seleksi", 4940, "2026-08-26", tx);
    assert.equal(r.kematianAntara, 100);
    assert.equal(r.diharapkan, 4940);
    assert.equal(r.seimbang, true);
  },
});

kasus.push({
  nama: "kesiapan memakai akumulasi semai, bukan tambahan semai terakhir",
  async jalankan(tx, bedengId) {
    await tx.insert(schema.catatanTahap).values([
      { bedengId, tahap: "semai", tanggalAktivitas: "2026-05-01", jumlahMasuk: 4000 },
      { bedengId, tahap: "semai", tanggalAktivitas: "2026-05-02", jumlahMasuk: 1040 },
    ]);
    const r = await hitungRekonsiliasi(bedengId, "kesiapan_batang_bawah", 5040, "2026-07-24", tx);
    assert.equal(r.diharapkan, 5040);
    assert.equal(r.seimbang, true);
  },
});

kasus.push({
  nama: "koreksi seleksi impor tanpa jumlahMasuk tidak menghapus selisih sumber 356",
  async jalankan(tx, bedengId) {
    await tx.insert(schema.catatanTahap).values({ bedengId, tahap: "sambung", tanggalAktivitas: "2026-09-28", jumlahDisambung: 7156 });
    const [rec] = await tx.insert(schema.catatanTahap).values({ bedengId, tahap: "seleksi", tanggalAktivitas: "2026-10-28", jumlahLayak: 6800, selisihBelumDijelaskan: true, sumberData: "baseline" }).returning();
    assert.equal(await hitungUlangSelisih(rec.id, tx), false);
    const [sesudah] = await tx.select().from(schema.catatanTahap).where(eq(schema.catatanTahap.id, rec.id));
    assert.equal(sesudah.selisihBelumDijelaskan, true);
    assert.equal(sesudah.jumlahMasuk, null);
    assert.equal(sesudah.jumlahLayak, 6800);
  },
});

kasus.push({
  nama: "normalisasi form dan impor memakai pasangan kolom, mempertahankan nol dan null",
  async jalankan() {
    const tabel: [schema.Tahap, Parameters<typeof jumlahMasukRekonsiliasi>[1], number | null][] = [
      ["kesiapan_batang_bawah", { jumlahSiap: 5040 }, 5040],
      ["kesiapan_batang_bawah", { jumlahMasuk: 6000, jumlahSiap: 5040 }, 5040],
      ["sambung", { jumlahDisambung: 4500, sisaTidakDisambung: 540 }, 5040],
      ["monitoring", { jumlahBerhasil: 4900, jumlahGagal: 140 }, 5040],
      ["seleksi", { jumlahLayak: 4800, jumlahPerluPerawatan: 200, jumlahReject: 40 }, 5040],
      ["seleksi", { jumlahMasuk: 0, jumlahLayak: 10 }, 0],
      ["monitoring", { jumlahBerhasil: 0, jumlahGagal: 0 }, 0],
      ["sambung", { jumlahDisambung: null, sisaTidakDisambung: 50 }, null],
      ["semai", { jumlahMasuk: null }, null],
    ];
    for (const [tahap, data, nilai] of tabel) assert.equal(jumlahMasukRekonsiliasi(tahap, data), nilai, tahap);
  },
});

kasus.push({
  nama: "hitung ulang tidak menghapus peringatan konsistensi disambung tambah sisa",
  async jalankan(tx, bedengId) {
    await tx.insert(schema.catatanTahap).values({ bedengId, tahap: "kesiapan_batang_bawah", tanggalAktivitas: "2026-07-24", jumlahMasuk: 5040, jumlahSiap: 5040 });
    const [rec] = await tx.insert(schema.catatanTahap).values({ bedengId, tahap: "sambung", tanggalAktivitas: "2026-07-25", jumlahMasuk: 5040, jumlahDisambung: 4500, sisaTidakDisambung: 0, selisihBelumDijelaskan: true }).returning();
    assert.equal(await hitungUlangSelisih(rec.id, tx), false);
    const [sesudah] = await tx.select().from(schema.catatanTahap).where(eq(schema.catatanTahap.id, rec.id));
    assert.equal(sesudah.selisihBelumDijelaskan, true);
  },
});

// Cakupan regresi tambahan; perilaku yang sudah benar tidak dibuat RED ulang.
kasus.push({
  nama: "monitoring berulang memakai potret terbaru, bukan jumlah semua potret",
  async jalankan(tx, bedengId) {
    await tx.insert(schema.catatanTahap).values([
      { bedengId, tahap: "sambung", tanggalAktivitas: "2026-07-01", jumlahDisambung: 5040 },
      { bedengId, tahap: "monitoring", tanggalAktivitas: "2026-07-15", jumlahBerhasil: 5000 },
      { bedengId, tahap: "monitoring", tanggalAktivitas: "2026-07-16", jumlahBerhasil: 4900 },
    ]);
    const r = await hitungRekonsiliasi(bedengId, "seleksi", 4900, "2026-08-01", tx);
    assert.equal(r.diharapkan, 4900);
    assert.equal(r.seimbang, true);
  },
}, {
  nama: "kesiapan terbaru menyerap kematian lama dan tidak dijumlahkan",
  async jalankan(tx, bedengId) {
    await tx.insert(schema.catatanTahap).values([
      { bedengId, tahap: "kesiapan_batang_bawah", tanggalAktivitas: "2026-06-01", jumlahMasuk: 1000, jumlahSiap: 1000 },
      { bedengId, tahap: "kesiapan_batang_bawah", tanggalAktivitas: "2026-06-10", jumlahMasuk: 900, jumlahSiap: 900 },
      { bedengId, tahap: "sambung", tanggalAktivitas: "2026-06-11", jumlahDisambung: 400 },
    ]);
    await tx.insert(schema.kematianBibit).values({ bedengId, tanggalAktivitas: "2026-06-05", jumlah: 100 });
    const r = await hitungRekonsiliasi(bedengId, "sambung", 500, "2026-06-12", tx);
    assert.equal(r.diharapkan, 500);
    assert.equal(r.kematianAntara, 0);
    assert.equal(r.seimbang, true);
  },
}, {
  nama: "acuan lintas tahap di tanggal sama boleh ber-ID lebih besar",
  async jalankan(tx, bedengId) {
    const [rec] = await tx.insert(schema.catatanTahap).values({ bedengId, tahap: "sambung", tanggalAktivitas: "2026-07-24", jumlahDisambung: 5040 }).returning();
    await tx.insert(schema.catatanTahap).values({ bedengId, tahap: "kesiapan_batang_bawah", tanggalAktivitas: "2026-07-24", jumlahMasuk: 5040, jumlahSiap: 5040 });
    const r = await hitungRekonsiliasi(bedengId, "sambung", 5040, "2026-07-24", tx, rec.id);
    assert.equal(r.diharapkan, 5040);
    assert.equal(r.seimbang, true);
  },
}, {
  nama: "form sebelum insert, upsert ID sama, dan koreksi memakai saldo identik",
  async jalankan(tx, bedengId) {
    await tx.insert(schema.catatanTahap).values({ bedengId, tahap: "kesiapan_batang_bawah", tanggalAktivitas: "2026-07-24", jumlahMasuk: 5040, jumlahSiap: 5040 });
    await tx.insert(schema.catatanTahap).values({ bedengId, tahap: "sambung", tanggalAktivitas: "2026-07-25", jumlahDisambung: 4500, sisaTidakDisambung: 540 });
    const data = { jumlahDisambung: 540, sisaTidakDisambung: 0 };
    const masuk = jumlahMasukRekonsiliasi("sambung", data);
    const form = await hitungRekonsiliasi(bedengId, "sambung", masuk, "2026-07-25", tx);
    assert.equal(form.seimbang, true);
    const [rec] = await tx.insert(schema.catatanTahap).values({ bedengId, tahap: "sambung", tanggalAktivitas: "2026-07-25", ...data }).returning();
    const impor = await hitungRekonsiliasi(bedengId, "sambung", masuk, rec.tanggalAktivitas, tx, rec.id);
    assert.deepEqual(impor, form);
    await tx.update(schema.catatanTahap).set({ jumlahDisambung: 550 }).where(eq(schema.catatanTahap.id, rec.id));
    assert.equal(await hitungUlangSelisih(rec.id, tx), false);
    await tx.update(schema.catatanTahap).set({ jumlahDisambung: 540 }).where(eq(schema.catatanTahap.id, rec.id));
    assert.equal(await hitungUlangSelisih(rec.id, tx), true);
    const [sesudah] = await tx.select().from(schema.catatanTahap).where(eq(schema.catatanTahap.id, rec.id));
    assert.equal(sesudah.jumlahMasuk, null);
    assert.equal(sesudah.selisihBelumDijelaskan, false);
  },
}, {
  nama: "kematian dan mutasi memakai interval (acuan, target], sekali saja",
  async jalankan(tx, bedengId) {
    const [sumber] = await tx.select().from(schema.bedeng).where(eq(schema.bedeng.id, bedengId));
    const [lain] = await tx.insert(schema.bedeng).values({ blokId: sumber.blokId, nomor: "02" }).returning();
    await tx.insert(schema.catatanTahap).values({ bedengId, tahap: "kesiapan_batang_bawah", tanggalAktivitas: "2026-06-10", jumlahMasuk: 900, jumlahSiap: 900 });
    await tx.insert(schema.kematianBibit).values([
      { bedengId, tanggalAktivitas: "2026-06-05", jumlah: 100 },
      { bedengId, tanggalAktivitas: "2026-06-10", jumlah: 20 },
      { bedengId, tanggalAktivitas: "2026-06-15", jumlah: 50 },
      { bedengId, tanggalAktivitas: "2026-06-30", jumlah: 10 },
      { bedengId, tanggalAktivitas: "2026-07-01", jumlah: 300 },
    ]);
    await tx.insert(schema.perpindahanBibit).values([
      { bedengAsalId: bedengId, bedengTujuanId: lain.id, tanggal: "2026-06-05", jumlah: 30 },
      { bedengAsalId: bedengId, bedengTujuanId: lain.id, tanggal: "2026-06-10", jumlah: 30 },
      { bedengAsalId: bedengId, bedengTujuanId: lain.id, tanggal: "2026-06-20", jumlah: 70 },
      { bedengAsalId: lain.id, bedengTujuanId: bedengId, tanggal: "2026-06-21", jumlah: 20 },
      { bedengAsalId: lain.id, bedengTujuanId: bedengId, tanggal: "2026-06-30", jumlah: 10 },
      { bedengAsalId: bedengId, bedengTujuanId: lain.id, tanggal: "2026-07-01", jumlah: 50 },
    ]);
    const r = await hitungRekonsiliasi(bedengId, "sambung", 800, "2026-06-30", tx);
    assert.equal(r.kematianAntara, 60);
    assert.equal(r.pindahBersihAntara, 40);
    assert.equal(r.diharapkan, 800);
    assert.equal(r.seimbang, true);
  },
}, {
  nama: "monitoring dan BPSB yang tidak konsisten tetap berflag setelah koreksi",
  async jalankan(tx, bedengId) {
    await tx.insert(schema.catatanTahap).values({ bedengId, tahap: "sambung", tanggalAktivitas: "2026-07-01", jumlahDisambung: 5040 });
    const [mon] = await tx.insert(schema.catatanTahap).values({ bedengId, tahap: "monitoring", tanggalAktivitas: "2026-07-15", jumlahMasuk: 5040, jumlahBerhasil: 4900, jumlahGagal: 0 }).returning();
    assert.equal(await hitungUlangSelisih(mon.id, tx), false);
    const [sel] = await tx.insert(schema.catatanTahap).values({ bedengId, tahap: "seleksi", tanggalAktivitas: "2026-08-01", jumlahLayak: 4900, bpsbJumlahLolos: 4901 }).returning();
    assert.equal(await hitungUlangSelisih(sel.id, tx), false);
  },
}, {
  nama: "kelebihan sambung tetap ditandai, tanpa acuan tetap tidak mengarang nol",
  async jalankan(tx, bedengId) {
    assert.equal((await hitungRekonsiliasi(bedengId, "seleksi", 20, "2026-08-01", tx)).diharapkan, null);
    await tx.insert(schema.catatanTahap).values({ bedengId, tahap: "kesiapan_batang_bawah", tanggalAktivitas: "2026-07-24", jumlahMasuk: 100, jumlahSiap: 100 });
    const r = await hitungRekonsiliasi(bedengId, "sambung", 101, "2026-07-25", tx);
    assert.equal(r.seimbang, false);
    assert.equal(r.diharapkan, 100);
  },
});

kasus.push({
  nama: "R1 loop importer menjaga jumlahMasuk form dan flag setelah upsert parsial",
  async jalankan(tx, bedengId) {
    await tx.insert(schema.catatanTahap).values([
      { bedengId, tahap: "kesiapan_batang_bawah", tanggalAktivitas: "2026-07-24", jumlahMasuk: 100, jumlahSiap: 100 },
      { bedengId, tahap: "sambung", tanggalAktivitas: "2026-07-25", jumlahDisambung: 90, sisaTidakDisambung: 10 },
    ]);
    const [lama] = await tx.insert(schema.catatanTahap).values({
      bedengId, tahap: "sambung", tanggalAktivitas: "2026-07-26", jumlahMasuk: 20,
      jumlahDisambung: 20, sisaTidakDisambung: 0, jumlahKeluar: 20,
      sumberData: "form", nomorForm: "R1-form", catatan: "tetap milik form", selisihBelumDijelaskan: true,
    }).returning();
    // Kolom yang ditulis upsert importer: jumlahMasuk form TIDAK ditimpa.
    await tx.update(schema.catatanTahap).set({ jumlahDisambung: 10, sisaTidakDisambung: 0, jumlahKeluar: 10 })
      .where(eq(schema.catatanTahap.id, lama.id));
    const tersentuh = [{ id: lama.id }];
    // Fungsi produksi ini juga dipanggil importer setelah seluruh upsert.
    const berselisih = await rekonsiliasiImpor(tersentuh, tx);
    const [sesudah] = await tx.select().from(schema.catatanTahap).where(eq(schema.catatanTahap.id, lama.id));
    assert.equal(sesudah.jumlahMasuk, 20, "Jumlah masuk eksplisit form harus dipertahankan");
    assert.equal(sesudah.jumlahDisambung, 10);
    assert.equal(sesudah.nomorForm, lama.nomorForm);
    assert.equal(sesudah.catatan, lama.catatan);
    assert.equal(sesudah.sumberData, "form");
    assert.equal(sesudah.selisihBelumDijelaskan, true, "R1: payload 10 seimbang dengan saldo 10, tetapi record final tetap tidak konsisten");
    assert.equal(berselisih, 1, "Ringkasan impor harus ikut menghitung peringatan record final");
    assert.equal(await hitungUlangSelisih(lama.id, tx), false);
    const [diulang] = await tx.select().from(schema.catatanTahap).where(eq(schema.catatanTahap.id, lama.id));
    assert.deepEqual(diulang, sesudah, "Hitung ulang tanpa perubahan angka tidak boleh mengubah hasil importer");
  },
});

// Cakupan tambahan R1 setelah GREEN: record final mencakup kolom di luar template.
kasus.push({
  nama: "R1 loop importer memeriksa konsistensi BPSB walau normalisasi seimbang",
  async jalankan(tx, bedengId) {
    await tx.insert(schema.catatanTahap).values({ bedengId, tahap: "sambung", tanggalAktivitas: "2026-07-01", jumlahDisambung: 10 });
    const [lama] = await tx.insert(schema.catatanTahap).values({
      bedengId, tahap: "seleksi", tanggalAktivitas: "2026-08-01", jumlahMasuk: 10,
      jumlahLayak: 12, jumlahReject: 0, bpsbJumlahLolos: 11, sumberData: "form",
    }).returning();
    await tx.update(schema.catatanTahap).set({ jumlahLayak: 10, jumlahReject: 0, jumlahKeluar: 10 })
      .where(eq(schema.catatanTahap.id, lama.id));
    assert.equal(await rekonsiliasiImpor([{ id: lama.id }], tx), 1);
    const [sesudah] = await tx.select().from(schema.catatanTahap).where(eq(schema.catatanTahap.id, lama.id));
    assert.equal(sesudah.jumlahMasuk, 10);
    assert.equal(sesudah.bpsbJumlahLolos, 11, "BPSB yang tidak ditimpa template tetap diperiksa");
    assert.equal(sesudah.selisihBelumDijelaskan, true);
    assert.equal(await hitungUlangSelisih(lama.id, tx), false);
    const [diulang] = await tx.select().from(schema.catatanTahap).where(eq(schema.catatanTahap.id, lama.id));
    assert.deepEqual(diulang, sesudah);
  },
}, {
  nama: "R1 loop importer menormalisasi perawatan tersimpan tanpa mengisi jumlahMasuk nullable",
  async jalankan(tx, bedengId) {
    await tx.insert(schema.catatanTahap).values({ bedengId, tahap: "sambung", tanggalAktivitas: "2026-07-01", jumlahDisambung: 15 });
    const [lama] = await tx.insert(schema.catatanTahap).values({
      bedengId, tahap: "seleksi", tanggalAktivitas: "2026-08-01", jumlahLayak: 12,
      jumlahPerluPerawatan: 5, jumlahReject: 0, sumberData: "baseline", selisihBelumDijelaskan: true,
    }).returning();
    await tx.update(schema.catatanTahap).set({ jumlahLayak: 10, jumlahReject: 0, jumlahKeluar: 10 })
      .where(eq(schema.catatanTahap.id, lama.id));
    assert.equal(await rekonsiliasiImpor([{ id: lama.id }], tx), 0);
    const [sesudah] = await tx.select().from(schema.catatanTahap).where(eq(schema.catatanTahap.id, lama.id));
    assert.equal(sesudah.jumlahMasuk, null);
    assert.equal(sesudah.jumlahPerluPerawatan, 5, "Normalisasi harus membaca perawatan yang dipertahankan");
    assert.equal(sesudah.jumlahLayak, 10);
    assert.equal(sesudah.selisihBelumDijelaskan, false);
    assert.equal(await hitungUlangSelisih(lama.id, tx), true);
    const [diulang] = await tx.select().from(schema.catatanTahap).where(eq(schema.catatanTahap.id, lama.id));
    assert.deepEqual(diulang, sesudah);
  },
});

if (process.argv.includes("--salinan-data")) kasus.push({
  nama: "salinan dua file: 126 flag menjadi 1 tanpa mengubah seluruh angka dan tanggal",
  async jalankan(tx) {
    const sebelum = await tx.select().from(schema.catatanTahap).orderBy(asc(schema.catatanTahap.id));
    const sasaran = sebelum.filter(r => r.tahap !== "semai");
    assert.equal(sebelum.length, 1547, "Butuh salinan dataset dua file, bukan database kosong");
    assert.equal(sasaran.length, 1176);
    assert.equal(sebelum.filter(r => r.selisihBelumDijelaskan).length, 126);
    for (const rec of sasaran) await hitungUlangSelisih(rec.id, tx);
    const sesudah = await tx.select().from(schema.catatanTahap).orderBy(asc(schema.catatanTahap.id));
    const tanpaFlag = (r: typeof sebelum[number]) => ({ ...r, selisihBelumDijelaskan: undefined });
    assert.deepEqual(sesudah.map(tanpaFlag), sebelum.map(tanpaFlag), "Selain flag tidak boleh berubah");
    const sisa = sesudah.filter(r => r.selisihBelumDijelaskan);
    assert.equal(sisa.length, 1);
    assert.equal(sisa[0].tahap, "seleksi");
    const sambung = sesudah.filter(r => r.bedengId === sisa[0].bedengId && r.tahap === "sambung")
      .reduce((total, r) => total + (r.jumlahDisambung ?? 0), 0);
    assert.equal(sambung - (sisa[0].jumlahLayak ?? 0), 356);
    const siapSalur = sesudah.filter(r => r.tahap === "seleksi").reduce((total, r) => total + (r.jumlahLayak ?? 0), 0);
    assert.equal(siapSalur, 2079124);
    console.log(JSON.stringify({ flagSebelum: 126, flagSesudah: sisa.length, selisihSumber: 356, siapSalur, angkaDanTanggalTetap: true, transaksiAkanDibatalkan: true }));
  },
});

async function main() {
  try { process.loadEnvFile(".env.local"); } catch { /* env shell boleh dipakai */ }
  const nama = process.argv[2] ?? "";
  assert.match(nama, /^simbibit_uji_rekon_[a-z0-9_]+$/, "Wajib database uji terpisah dengan prefix simbibit_uji_rekon_");
  const url = new URL(process.env.DATABASE_URL ?? "");
  assert.ok(["127.0.0.1", "localhost", "[::1]"].includes(url.hostname), "Hanya PostgreSQL lokal diizinkan");
  url.pathname = `/${nama}`;
  process.env.DATABASE_URL = url.toString();
  const client = postgres(url.toString(), { max: 1 });
  const db = drizzle(client, { schema });
  let gagal = 0;
  try {
    const [{ database }] = await client`select current_database() database`;
    assert.equal(database, nama);
    console.log(`Database uji terisolasi: ${database}`);
    for (const uji of kasus) {
      const batalkan = new Error("__rollback_kasus_uji__");
      try {
        await db.transaction(async tx => {
          const [blok] = await tx.insert(schema.blok).values({ kode: "UJIREK" }).returning();
          const [bd] = await tx.insert(schema.bedeng).values({ blokId: blok.id, nomor: "01" }).returning();
          await uji.jalankan(tx, bd.id);
          throw batalkan;
        });
      } catch (e) {
        if (e === batalkan) console.log(`LULUS ${uji.nama}`);
        else { gagal++; console.error(`GAGAL ${uji.nama}`); console.error(e); }
      }
    }
  } finally { await client.end(); }
  console.log(`${kasus.length - gagal}/${kasus.length} kasus lulus`);
  process.exitCode = gagal ? 1 : 0;
}
main().catch(e => { console.error(e); process.exitCode = 1; });
