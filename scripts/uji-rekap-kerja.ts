/** Uji rekap. Hanya DB loopback simbibit_uji_rekap_20261215, tanpa fallback. */
import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";

async function main() {
  const modul = await import(pathToFileURL(`${process.cwd()}/src/lib/rekap-kerja.ts`).href).catch((e) => {
    if (e.code === "ERR_MODULE_NOT_FOUND") return {};
    throw e;
  });
  assert.equal(typeof modul.parseFilterRekap, "function", "parseFilterRekap wajib tersedia");
  const { parseFilterRekap } = modul;
  assert.equal(modul.hariIniRekap(new Date("2026-12-15T15:59:59Z")), "2026-12-15");
  assert.equal(modul.hariIniRekap(new Date("2026-12-15T16:00:00Z")), "2026-12-16", "hari WITA bukan UTC/host");
  const parse = (q: string) => parseFilterRekap(new URLSearchParams(q), "2026-12-15");
  assert.deepEqual(parse(""), { jenis: "produksi", mulai: "2026-12-01", selesai: "2026-12-15", blok: null });
  assert.deepEqual(parse("jenis=pemeliharaan&mulai=2024-02-29&selesai=2024-03-01&blok=A"),
    { jenis: "pemeliharaan", mulai: "2024-02-29", selesai: "2024-03-01", blok: "A" });
  for (const q of [
    "mulai=2026-02-29", "mulai=2026-04-31", "mulai=0000-01-01", "mulai=2026-1-01",
    "mulai=", "mulai=2026-12-16", "selesai=2026-12-16", "mulai=2026-12-14&selesai=2026-12-01",
    "jenis=lain", "jenis=", "blok=%3Cscript%3E", "mulai=2026-12-01&mulai=2026-12-02", "klon=1", "html=2", "lampiran=ya",
  ]) assert.throws(() => parse(q), /tidak sah|tidak didukung/, q);
  console.log("PASS filter kalender nyata, urutan, masa depan, duplikat, jenis, blok, parameter");
  assert.deepEqual(modul.kataKunciDari(null), ["dithane", "fungisida", "penyakit", "jamur"]);
  assert.deepEqual(modul.kataKunciDari(" Dithane , ab, Antracol "), ["dithane", "antracol"], "kata < 3 huruf dibuang");
  assert.deepEqual(modul.kataKunciDari(" , "), ["dithane", "fungisida", "penyakit", "jamur"], "kosong kembali ke bawaan");
  assert.equal(modul.cocokKataKunci("Pengendalian penyakit: semprot DITHANE", ["dithane"]), true);
  assert.equal(modul.cocokKataKunci("Pengendalian hama: semprot Sevin", ["dithane", "penyakit"]), false);
  assert.equal(modul.cocokKataKunci(null, ["dithane"]), false);
  assert.equal(modul.tindakanUntukPenyebab("Penyakit jamur daun"), "penyakit");
  assert.equal(modul.tindakanUntukPenyebab("Busuk akar"), "penyakit");
  assert.equal(modul.tindakanUntukPenyebab("Pertumbuhan terhambat"), "pupuk");
  assert.equal(modul.tindakanUntukPenyebab("Serangan ulat"), "hama");
  assert.equal(modul.tindakanUntukPenyebab("Tersiram banjir"), null, "penyebab tak dikenal tidak ditebak");
  console.log("PASS kata kunci penyakit dari catatan dan pemasangan penyebab → tindakan");
  if (process.env.REKAP_UJI_FILTER === "1") return;
  await ujiDatabase(modul);
}

async function ujiDatabase(modul: typeof import("../src/lib/rekap-kerja")) {
  const { readFile } = await import("node:fs/promises");
  const { parse: parseEnv } = await import("dotenv");
  const { default: postgres } = await import("postgres");
  const { drizzle } = await import("drizzle-orm/postgres-js");
  const schema = await import("../src/db/schema");
  const { sql, inArray, eq } = await import("drizzle-orm");
  const env = parseEnv(await readFile(".env.local"));
  const url = new URL(env.DATABASE_URL);
  url.pathname = "/simbibit_uji_rekap_20261215";
  assert.ok(["localhost", "127.0.0.1", "[::1]"].includes(url.hostname), "DB wajib loopback");
  assert.equal(url.port, "5433");
  assert.equal(url.pathname, "/simbibit_uji_rekap_20261215");
  process.env.DATABASE_URL = url.toString(); // sebelum pemakaian lazy db mana pun
  const client = postgres(url.toString(), { max: 3 });
  const koneksi = drizzle(client, { schema });
  let refs: { bedeng: number[]; blok: number[]; klon: number; snapshot: number; personel: number[]; users: number[] } | undefined;
  try {
    const [target] = await client`select current_database() db, inet_server_addr()::text ip`;
    assert.equal(target.db, "simbibit_uji_rekap_20261215");
    // PostgreSQL berada di container; inet_server_addr adalah IP privat container,
    // bukan socket publikasi host. Transport dipagari URL loopback:5433 di atas.
    assert.ok(target.ip, "alamat server DB tersedia");
    console.log(`DB terisolasi terverifikasi: ${target.db} @ loopback:5433`);
    for (const table of [schema.blok, schema.bedeng, schema.catatanTahap, schema.logPemeliharaan, schema.kematianBibit, schema.laporanSnapshot, schema.auditLog, schema.masterPersonel, schema.masterVarietas, schema.users, schema.perpindahanBibit]) {
      const [row] = await koneksi.select({ n: sql<number>`count(*)::int` }).from(table);
      assert.equal(row.n, 0, "DB uji harus kosong sebelum fixture; tidak menimpa data");
    }
    refs = await koneksi.transaction(async (tx) => {
      const bs = await tx.insert(schema.blok).values([{ kode: "RKA", nama: "<img src=x onerror=alert(1)>", urutan: 1 }, { kode: "RKB", urutan: 2 }]).returning();
      const [klon] = await tx.insert(schema.masterVarietas).values({ nama: "Klon <uji>", tipe: "entres" }).returning();
      const beds = await tx.insert(schema.bedeng).values([
        { blokId: bs[0].id, nomor: "01", klonEntresId: klon.id },
        { blokId: bs[0].id, nomor: "02" }, { blokId: bs[1].id, nomor: "01" },
      ]).returning();
      await tx.insert(schema.catatanTahap).values([
        { bedengId: beds[0].id, tahap: "semai", tanggalAktivitas: "2026-11-01", jumlahMasuk: 1000, sumberData: "baseline", catatan: "Selisih sumber 356 tetap tidak dijelaskan", selisihBelumDijelaskan: true },
        { bedengId: beds[0].id, tahap: "semai", tanggalAktivitas: "2026-12-02", jumlahMasuk: 100 },
        { bedengId: beds[1].id, tahap: "semai", tanggalAktivitas: "2026-11-01", jumlahMasuk: 200 },
        { bedengId: beds[0].id, tahap: "kesiapan_batang_bawah", tanggalAktivitas: "2026-12-03", jumlahSiap: 900, jumlahBelumSiap: 200 },
        { bedengId: beds[0].id, tahap: "kesiapan_batang_bawah", tanggalAktivitas: "2026-12-04", jumlahSiap: 950, jumlahBelumSiap: 150 },
        { bedengId: beds[0].id, tahap: "sambung", tanggalAktivitas: "2026-12-05", jumlahDisambung: 100, klonEntresId: klon.id },
        { bedengId: beds[0].id, tahap: "sambung", tanggalAktivitas: "2026-12-06", jumlahDisambung: 50, klonEntresId: klon.id },
        { bedengId: beds[0].id, tahap: "monitoring", tanggalAktivitas: "2026-12-07", jumlahBerhasil: 90, jumlahGagal: 10 },
        { bedengId: beds[0].id, tahap: "monitoring", tanggalAktivitas: "2026-12-08", jumlahBerhasil: 130, jumlahGagal: 20 },
        { bedengId: beds[0].id, tahap: "seleksi", tanggalAktivitas: "2026-12-09", jumlahLayak: 100, jumlahPerluPerawatan: 20, jumlahReject: 10 },
        { bedengId: beds[0].id, tahap: "seleksi", tanggalAktivitas: "2026-12-10", jumlahLayak: 110, jumlahPerluPerawatan: 10, jumlahReject: 10 },
        { bedengId: beds[0].id, tahap: "seleksi", tanggalAktivitas: "2026-12-14", jumlahLayak: 12345, jumlahReject: 999 },
      ]);
      await tx.insert(schema.kematianBibit).values([
        { bedengId: beds[0].id, tanggalAktivitas: "2026-12-11", jumlah: 5, sumberData: "baseline" },
        { bedengId: beds[1].id, tanggalAktivitas: "2026-12-11", jumlah: 7 },
        { bedengId: beds[0].id, tanggalAktivitas: "2026-12-14", jumlah: 999 },
      ]);
      await tx.insert(schema.logPemeliharaan).values([
        { blokId: bs[0].id, tanggalAktivitas: "2026-12-10", siram: true, pupuk: true, sumberData: "baseline", catatan: "Catatan <uji>", nomorForm: null },
        { blokId: bs[0].id, tanggalAktivitas: "2026-12-11", siram: true, penyiangan: true, hama: true, pemangkasan: true },
        { blokId: bs[1].id, tanggalAktivitas: "2026-12-11", pupuk: true },
        { blokId: bs[0].id, tanggalAktivitas: "2026-12-14", siram: true },
        { blokId: bs[0].id, tanggalAktivitas: "2026-11-20", siram: true, catatan: "Semprot fungisida" },
      ]);
      await tx.insert(schema.perpindahanBibit).values({ tanggal: "2026-12-12", bedengAsalId: beds[0].id, bedengTujuanId: beds[1].id, jumlah: 10 });
      const [snap] = await tx.insert(schema.laporanSnapshot).values({ nomorLaporan: "UJI-REKAP-SENTINEL", periodeMulai: "2026-12-01", periodeSelesai: "2026-12-12", cutoffTanggal: "2026-12-12", data: { tetap: "snapshot lama tidak diubah" } }).returning();
      const personel = await tx.insert(schema.masterPersonel).values([
        { nama: "Manajer <uji>", jabatan: "manager" },
        { nama: "Nonaktif", jabatan: "manager", aktif: false },
        { nama: "Supervisor A", jabatan: "supervisor", blokId: bs[0].id },
        { nama: "Supervisor B", jabatan: "supervisor", blokId: bs[1].id },
      ]).returning();
      const us = await tx.insert(schema.users).values((["admin", "operator", "viewer"] as const).map(peran => ({ username: `uji-rekap-${peran}`, nama: `Uji ${peran}`, peran, passwordHash: "!tidak-bisa-login" }))).returning();
      return { bedeng: beds.map((b) => b.id), blok: bs.map((b) => b.id), klon: klon.id, snapshot: snap.id, personel: personel.map(p => p.id), users: us.map(u => u.id) };
    });
    assert.equal(typeof modul.susunRekapKerja, "function", "susunRekapKerja wajib tersedia");
    const f = modul.parseFilterRekap(new URLSearchParams("mulai=2026-12-01&selesai=2026-12-12&blok=RKA"), "2026-12-15");
    const sebelum = await koneksi.select().from(schema.catatanTahap);
    const snapshotSebelum = await koneksi.select().from(schema.laporanSnapshot);
    const d = await modul.susunRekapKerja(f, koneksi, new Date("2026-12-15T01:02:03Z"));
    assert.equal(d.produksi.length, 2, "per blok/klon, termasuk klon tidak diketahui");
    const k = d.produksi.find((r) => r.klon === "Klon <uji>")!;
    assert.ok(k);
    assert.equal(k.semaiPeriode, 100);
    assert.equal(k.sambungPeriode, 150, "dua kejadian sambung dijumlah, bukan snapshot terakhir");
    assert.equal(k.semaiKumulatif, 1100, "stok/capaian tidak dimulai nol pada mulai");
    assert.equal(k.sambungKumulatif, 150);
    assert.equal(k.keadaan.siap_sambung, 950 - 150, "kesiapan terbaru, bukan SUM");
    assert.equal(k.keadaan.tersambung, 0, "kumulatif sambung bukan stok tersambung");
    assert.equal(k.keadaan.siap_salur, 110, "seleksi terbaru sebelum cutoff");
    assert.equal(k.hidup, 1100 - 20 - 10 - 5 - 10, "kematian/mutasi pasca milestone saja");
    assert.equal(k.selisih, 1);
    const unknown = d.produksi.find((r) => r.klon === null)!;
    assert.equal(unknown.hidup, 200 - 7 + 10);
    assert.equal(d.totalProduksi.kematianPeriode, 12, "kejadian kematian tidak terduplikasi join");
    assert.equal(d.totalProduksi.semaiKumulatif, 1300);
    const all = await modul.susunRekapKerja({ ...f, blok: null }, koneksi);
    assert.equal(all.totalProduksi.bedeng, 3);
    assert.equal(all.totalProduksi.tanpaCatatan, 1, "unknown bukan stok nol yang sudah diketahui");
    await assert.rejects(modul.susunRekapKerja({ ...f, blok: "TIDAK" }, koneksi), /Blok.*tidak.*dikenal/);
    assert.deepEqual(await koneksi.select().from(schema.catatanTahap), sebelum, "selisih sumber dan data asli tetap");
    assert.deepEqual(await koneksi.select().from(schema.laporanSnapshot), snapshotSebelum, "snapshot lama utuh");
    assert.equal((await koneksi.select().from(schema.auditLog)).length, 0, "service preview tidak menulis audit");
    for (const buruk of [
      { ...f, blok: [] }, { ...f, blok: "" }, { ...f, mulai: { toString: () => f.mulai } },
      { ...f, selesai: "2026-02-29" }, { ...f, jenis: "lain" }, { ...f, selesai: "2099-01-01" },
    ]) await assert.rejects(modul.susunRekapKerja(buruk as typeof f, koneksi), /tidak sah/);
    console.log("PASS service menolak filter objek malformed, tidak hanya URL parser");
    console.log("PASS produksi DB nyata: SUM aliran, snapshot terbaru, cutoff/blok/klon unknown, komposisi reuse, sumber 356 & snapshot utuh");
    const m = await modul.susunRekapKerja({ ...f, jenis: "pemeliharaan" }, koneksi);
    assert.ok(Array.isArray(m.pemeliharaan), "rekap pemeliharaan wajib tersedia");
    assert.deepEqual(m.pemeliharaan[0], { blok: "RKA", hariTercatat: 2, hariTanpaCatatan: 10,
      siram: 2, pupuk: 1, penyiangan: 1, hama: 1, penyakit: 0, pemangkasan: 1, kematian: 12, kejadianKematian: 2, baseline: 2,
      terakhir: { pupuk: "2026-12-10", penyiangan: "2026-12-11", hama: "2026-12-11", penyakit: "2026-11-20", pemangkasan: "2026-12-11" },
      hidupAkhir: d.produksi.filter((r: { blok: string }) => r.blok === "RKA").reduce((a: number, r: { hidup: number }) => a + r.hidup, 0) });
    assert.equal(m.rincianKematian.length, 2);
    assert.equal(m.rincianKegiatan.length, 2);
    assert.equal(m.rincianKegiatan[0].sumber, "baseline");
    assert.equal(m.rincianKematian.reduce((n, r) => n + r.jumlah, 0), 12);
    const kosong = await modul.susunRekapKerja({ ...f, mulai: "2026-12-12", jenis: "pemeliharaan" }, koneksi);
    assert.equal(kosong.pemeliharaan[0].hariTercatat, 0);
    assert.equal(m.pemeliharaan[0].terakhir.penyakit, "2026-11-20", "terakhir penyakit dari catatan, juga sebelum periode");
    assert.equal(m.pemeliharaan[0].penyakit, 0, "log sebelum periode tidak dihitung di periode");
    assert.equal(m.pemeliharaan[0].terakhir.pupuk, "2026-12-10");
    assert.equal(m.pemeliharaan[0].terakhir.pemangkasan, "2026-12-11");
    assert.equal(m.pemeliharaan[0].hidupAkhir, d.produksi.filter((r: { blok: string }) => r.blok === "RKA").reduce((a: number, r: { hidup: number }) => a + r.hidup, 0));
    assert.equal(m.jadwal.selang.pemangkasan, null, "pemangkasan tidak dinilai terlambat");
    assert.equal(kosong.pemeliharaan[0].hariTanpaCatatan, 1);
    assert.equal(kosong.produksi[0].hidup, d.produksi[0].hidup, "mulai tidak mengubah stok cutoff");
    const { komposisiSemuaBedeng } = await import("../src/lib/komposisi-bedeng");
    const parity = await komposisiSemuaBedeng(f.selesai, koneksi);
    assert.equal(d.totalProduksi.hidup, refs.bedeng.slice(0, 2).reduce((n, id) => n + (parity.get(id)!.hidup ?? 0), 0));
    assert.deepEqual(await koneksi.select().from(schema.catatanTahap), sebelum);
    assert.deepEqual(await koneksi.select().from(schema.laporanSnapshot), snapshotSebelum);
    assert.equal((await koneksi.select().from(schema.auditLog)).length, 0);
    console.log("PASS pemeliharaan DB nyata: hari blok bukan bedeng/tick, kematian sekali, hari tanpa catatan unknown, komposisi parity & read-only");
    assert.ok(Array.isArray(d.penandaTangan), "tanda tangan wajib dari master aktif");
    assert.deepEqual(d.penandaTangan.map(p => p.nama), ["Manajer <uji>", "Supervisor A"]);
    assert.equal(d.kontraktor, null, "jangan mengarang nama perusahaan jika master belum diisi");
    console.log("PASS master tanda tangan aktif/filter blok dan nama perusahaan tanpa karangan");
    const { writeFile } = await import("node:fs/promises");
    await writeFile("keluaran/fitur-pemeliharaan-rekap/rekap/fixture-service.json", JSON.stringify({ production: d, maintenance: m }, null, 2));
    const handler = await import(pathToFileURL(`${process.cwd()}/src/app/(app)/laporan/rekap/cetak/handler.ts`).href).catch(e => {
      if (e.code === "ERR_MODULE_NOT_FOUND") return {};
      throw e;
    });
    assert.equal(typeof handler.layaniCetakRekap, "function", "handler cetak rekap wajib tersedia");
    const base = "http://localhost/laporan/rekap/cetak?mulai=2026-12-01&selesai=2026-12-12&blok=RKA";
    const us = await koneksi.select().from(schema.users).where(inArray(schema.users.id, refs.users));
    for (const u of us) {
      const sesi = { userId: u.id, username: u.username, nama: u.nama, peran: u.peran, instansi: null };
      const preview = await handler.layaniCetakRekap(new Request(`${base}&html=1`), sesi, koneksi);
      assert.equal(preview.status, 200);
      assert.match(preview.headers.get("content-type")!, /text\/html/);
      assert.equal(preview.headers.get("cache-control"), "no-store");
      assert.match(await preview.text(), /LAPORAN KERJA — TIDAK TERKUNCI/);
      const auditsBefore = await koneksi.select().from(schema.auditLog);
      assert.equal(auditsBefore.length, us.indexOf(u), "preview tidak mengaudit");
      const bad = await handler.layaniCetakRekap(new Request(`${base}&mulai=2026-04-31`), sesi, koneksi);
      assert.equal(bad.status, 400);
      const unknown = await handler.layaniCetakRekap(new Request(base.replace("RKA", "TIDAK")), sesi, koneksi);
      assert.equal(unknown.status, 400);
      const pdf = await handler.layaniCetakRekap(new Request(base), sesi, koneksi);
      assert.equal(pdf.status, 200, `peran ${u.peran} boleh cetak`);
      assert.equal(pdf.headers.get("content-type"), "application/pdf");
      const bytes = Buffer.from(await pdf.arrayBuffer());
      assert.equal(bytes.subarray(0, 5).toString(), "%PDF-");
      await writeFile(`keluaran/fitur-pemeliharaan-rekap/rekap/handler-${u.peran}.pdf`, bytes);
      const audits = await koneksi.select().from(schema.auditLog);
      assert.equal(audits.length, us.indexOf(u) + 1);
      assert.equal(audits.at(-1)!.aksi, "cetak");
      assert.equal(audits.at(-1)!.userId, u.id);
    }
    assert.deepEqual(await koneksi.select().from(schema.catatanTahap), sebelum);
    assert.deepEqual(await koneksi.select().from(schema.laporanSnapshot), snapshotSebelum);
    console.log("PASS handler nyata: HTML baca-saja, 400 strict/unknown, PDF Chromium + audit semua peran (sesi diinjeksi, auth HTTP diuji integrator), snapshot/milestone utuh");
    const mixed = await koneksi.insert(schema.catatanTahap).values([
      { bedengId: refs.bedeng[1], tahap: "sambung", tanggalAktivitas: "2026-12-06", jumlahDisambung: 20, klonEntresId: refs.klon },
      { bedengId: refs.bedeng[1], tahap: "sambung", tanggalAktivitas: "2026-12-07", jumlahDisambung: 30 },
    ]).returning({ id: schema.catatanTahap.id });
    try {
      const campur = await modul.susunRekapKerja(f, koneksi);
      assert.equal(campur.produksi.find(r => r.klon === "Klon <uji>")!.sambungKumulatif, 170, "aliran tetap per klon kejadian meski stok bedeng klon campur belum teratribusi");
      assert.equal(campur.produksi.find(r => r.klon === null)!.sambungKumulatif, 30);
      assert.equal(campur.totalProduksi.sambungKumulatif, 200);
      assert.equal(campur.totalProduksi.bedeng, 2, "bedeng tidak dihitung dua kali untuk klon campur");
      assert.ok(campur.produksi.find(r => r.klon === null)!.janggal.some(x => /beberapa klon/.test(x)));
      console.log("PASS klon campur: aliran sesuai klon kejadian; stok ambigu tetap unknown dan ditandai");
    } finally { await koneksi.delete(schema.catatanTahap).where(inArray(schema.catatanTahap.id, mixed.map(r => r.id))); }
    assert.deepEqual(await koneksi.select().from(schema.catatanTahap), sebelum);
  } finally {
    if (refs) await koneksi.transaction(async (tx) => {
      await tx.delete(schema.perpindahanBibit).where(inArray(schema.perpindahanBibit.bedengAsalId, refs!.bedeng));
      await tx.delete(schema.kematianBibit).where(inArray(schema.kematianBibit.bedengId, refs!.bedeng));
      await tx.delete(schema.logPemeliharaan).where(inArray(schema.logPemeliharaan.blokId, refs!.blok));
      await tx.delete(schema.catatanTahap).where(inArray(schema.catatanTahap.bedengId, refs!.bedeng));
      await tx.delete(schema.bedeng).where(inArray(schema.bedeng.id, refs!.bedeng));
      await tx.delete(schema.masterVarietas).where(eq(schema.masterVarietas.id, refs!.klon));
      await tx.delete(schema.masterPersonel).where(inArray(schema.masterPersonel.id, refs!.personel));
      await tx.delete(schema.blok).where(inArray(schema.blok.id, refs!.blok));
      await tx.delete(schema.laporanSnapshot).where(eq(schema.laporanSnapshot.id, refs!.snapshot));
      await tx.delete(schema.auditLog).where(inArray(schema.auditLog.userId, refs!.users));
      await tx.delete(schema.users).where(inArray(schema.users.id, refs!.users));
    });
    if (refs) {
      for (const table of [schema.blok, schema.bedeng, schema.catatanTahap, schema.logPemeliharaan, schema.kematianBibit, schema.laporanSnapshot, schema.auditLog, schema.masterPersonel, schema.masterVarietas, schema.users, schema.perpindahanBibit]) {
        const [r] = await koneksi.select({ n: sql<number>`count(*)::int` }).from(table);
        assert.equal(r.n, 0, "fixture bersih kembali setelah uji");
      }
      console.log("PASS cleanup fixture terverifikasi (DB uji kosong kembali)");
    }
    await client.end();
  }
}
main().then(() => process.exit(0)).catch((e) => { console.error(e); process.exit(1); });
