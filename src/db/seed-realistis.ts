/**
 * Seed DATA PRODUKSI REALISTIS — untuk menguji laporan & dashboard Fase 3.
 *
 * BUKAN seed produksi. Dijalankan manual saat pengembangan:
 *
 *   npm run db:seed            (master data dulu, sekali)
 *   npm run db:seed-realistis  (data produksi contoh)
 *
 * Prinsip datanya SENGAJA TIDAK SEMPURNA, karena begitulah data lapangan
 * sungguhan (Rencana §6 risiko utama, §9 "data contoh yang terlalu rapi"):
 *
 *   - Bedeng baseline: jumlah disemai tak diketahui → survival "tidak tersedia".
 *   - Bedeng form pasca go-live: rantai lengkap → survival terhitung.
 *   - Bedeng tersambung TANPA monitoring, monitoring TANPA seleksi (corong menyempit).
 *   - Success rate tertimbang SENGAJA ≠ rata-rata persen antar bedeng.
 *   - Success rate per klon berbeda (MCC 02 vs Sulawesi 2).
 *   - Beberapa milestone ditandai `selisih_belum_dijelaskan`.
 *   - Ada koreksi resmi, log kematian, kelompok tani dengan realisasi nol.
 *   - BAST: terbit, batal (dengan alasan), dan draft.
 *
 * Idempoten: menghapus seluruh data transaksional lalu menuliskannya ulang.
 * Master (blok, bedeng, varietas, armada, users, pengaturan) TIDAK disentuh.
 * Deterministik: memakai RNG ber-seed, sehingga tiap jalan menghasilkan angka sama.
 */

import "dotenv/config";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { eq, sql } from "drizzle-orm";
import * as schema from "./schema";

const connectionString = process.env.DATABASE_URL;
if (!connectionString) throw new Error("DATABASE_URL belum diisi.");

/* ------------------------------------------------------------------ */
/* PENGAMAN — skrip ini MENGHAPUS seluruh data transaksional            */
/* ------------------------------------------------------------------ */

/**
 * Peringatan di dokumen bukan pengaman. Sekali produksi dan staging berdiri
 * berdampingan, dua terminal terlihat sama dan satu salah ketik menghapus
 * seluruh data lapangan: milestone, BAST, koreksi, dan snapshot laporan yang
 * sudah diserahkan ke PPK. Karena itu skrip ini menolak jalan kecuali izinnya
 * diberikan secara sadar.
 */
function periksaIzin(url: string) {
  const tolak = (pesan: string): never => {
    console.error("\n╔══════════════════════════════════════════════════════╗");
    console.error("║  DIBATALKAN — seed data contoh tidak dijalankan      ║");
    console.error("╚══════════════════════════════════════════════════════╝");
    console.error(pesan + "\n");
    process.exit(1);
  };

  if (process.env.NODE_ENV === "production") {
    tolak(
      "NODE_ENV=production. Skrip ini menghapus seluruh data transaksional dan\n" +
        "tidak boleh menyentuh produksi dalam keadaan apa pun.",
    );
  }

  if (process.env.IZINKAN_SEED_DEMO !== "ya") {
    tolak(
      "Izin belum diberikan. Skrip ini akan MENGHAPUS seluruh data transaksional\n" +
        "(milestone, kematian, mutasi, trip, BAST, koreksi, snapshot laporan)\n" +
        "lalu menggantinya dengan data karangan.\n\n" +
        "Bila ini memang database pengembangan/staging, jalankan:\n" +
        "  IZINKAN_SEED_DEMO=ya npm run db:seed-realistis",
    );
  }

  // Database produksi hampir selalu berada di host lain. Salah sasaran yang
  // paling mungkin terjadi adalah menunjuk DATABASE_URL ke server produksi.
  const host = (() => {
    try {
      return new URL(url).hostname;
    } catch {
      return "";
    }
  })();
  const lokal = ["localhost", "127.0.0.1", "::1", "db", "simbibit-db"];
  if (!lokal.includes(host) && process.env.IZINKAN_SEED_DEMO_REMOTE !== "ya") {
    tolak(
      `Database yang dituju BUKAN lokal (host: ${host}).\n` +
        "Ini biasanya tanda DATABASE_URL menunjuk ke server produksi.\n\n" +
        "Bila host itu memang staging dan Anda yakin, tambahkan:\n" +
        "  IZINKAN_SEED_DEMO_REMOTE=ya",
    );
  }

  console.log(`Izin diberikan. Target: ${host || "(host tak terbaca)"}`);
}

periksaIzin(connectionString);

const client = postgres(connectionString, { max: 1 });
const db = drizzle(client, { schema });

/* ------------------------------------------------------------------ */
/* Utilitas: RNG deterministik + tanggal                              */
/* ------------------------------------------------------------------ */

/** mulberry32 — PRNG kecil & deterministik agar seed reproducible. */
function buatRng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rng = buatRng(20260921);

/** Bilangan bulat acak dalam [min, max]. */
const antara = (min: number, max: number) => min + Math.floor(rng() * (max - min + 1));
/** Bulatkan ke kelipatan 5 supaya angka tampak seperti hitungan tangan lapangan. */
const bulat5 = (n: number) => Math.round(n / 5) * 5;

function isoTambah(iso: string, hari: number): string {
  const d = new Date(iso + "T00:00:00");
  d.setDate(d.getDate() + hari);
  const p = (x: number) => String(x).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

const GO_LIVE = "2026-08-01";

/* ------------------------------------------------------------------ */
/* Pengosongan data transaksional (urutan aman terhadap foreign key)  */
/* ------------------------------------------------------------------ */

async function kosongkan() {
  // Anak dulu, induk kemudian.
  await db.delete(schema.alokasiBast);
  await db.delete(schema.tripMuatan);
  await db.delete(schema.bast);
  await db.delete(schema.trip);
  await db.delete(schema.laporanSnapshot);
  await db.delete(schema.koreksi);
  await db.delete(schema.auditLog);
  await db.delete(schema.perpindahanBibit);
  await db.delete(schema.kematianBibit);
  await db.delete(schema.logPemeliharaan);
  await db.delete(schema.catatanTahap);
  await db.delete(schema.batch);
  await db.delete(schema.penerimaanBenih);
  await db.delete(schema.kelompokTani);
  await db.delete(schema.masterPersonel);
  // Kembalikan seluruh bedeng ke kondisi kosong sebelum ditata ulang.
  await db
    .update(schema.bedeng)
    .set({ status: "kosong", klonEntresId: null, tanggalSambungSelesai: null });
}

/* ------------------------------------------------------------------ */
/* Main                                                                */
/* ------------------------------------------------------------------ */

type Milestone = typeof schema.catatanTahap.$inferInsert;

async function main() {
  console.log("Menghapus data transaksional lama…");
  await kosongkan();

  /* --- referensi master --- */
  const varietas = await db.select().from(schema.masterVarietas);
  const mcc = varietas.find((v) => v.nama === "MCC 02")!;
  const sul2 = varietas.find((v) => v.nama === "Sulawesi 2")!;
  const [operator] = await db
    .select()
    .from(schema.users)
    .where(eq(schema.users.username, "operator"))
    .limit(1);
  const armadaRows = await db.select().from(schema.armada);
  const blokRows = await db.select().from(schema.blok);
  const blokById = new Map(blokRows.map((b) => [b.id, b]));

  /* ------------------------------------------------------------ */
  /* Personel: 1 manager, 1 supervisor per blok, beberapa penyambung */
  /* ------------------------------------------------------------ */
  const NAMA_SUPERVISOR = [
    "Abdul Latif", "Nur Aini", "Sarifuddin", "Wa Ode Hasnah",
    "La Hadi", "Muh. Yusuf", "Rahmawati", "Firman Saputra",
  ];
  await db.insert(schema.masterPersonel).values({
    nama: "Ir. Bambang Sulistyo",
    jabatan: "manager",
  });
  const supPerBlok = new Map<number, number>();
  for (let i = 0; i < blokRows.length; i++) {
    const [sup] = await db
      .insert(schema.masterPersonel)
      .values({
        nama: NAMA_SUPERVISOR[i] ?? `Supervisor ${blokRows[i].kode}`,
        jabatan: "supervisor",
        blokId: blokRows[i].id,
      })
      .returning({ id: schema.masterPersonel.id });
    supPerBlok.set(blokRows[i].id, sup.id);
  }
  const [petugas1] = await db
    .insert(schema.masterPersonel)
    .values({ nama: "Kelompok Sambung A", jabatan: "petugas_sambung" })
    .returning({ id: schema.masterPersonel.id });

  /* ------------------------------------------------------------ */
  /* Penerimaan benih (hulu rantai audit) — sebagian baseline      */
  /* ------------------------------------------------------------ */
  const [f1] = await db
    .select()
    .from(schema.masterVarietas)
    .where(eq(schema.masterVarietas.nama, "F1 Hybrida"))
    .limit(1);
  const doRows = await db
    .insert(schema.penerimaanBenih)
    .values([
      {
        nomorDO: "DO-2025/PHS/099-1",
        tanggalTerima: "2025-12-17",
        pemasok: "PT Berkah Tani Sultra",
        varietasId: f1?.id,
        jumlahPesan: 18000,
        refraksi: 450,
        jumlahDiterima: 18450,
        sumberData: "baseline",
        catatan: "Refraksi 2,5% (Lampiran A). Produksi sebelum sistem ada.",
      },
      {
        nomorDO: "DO-2026/PHS/012-3",
        tanggalTerima: "2026-01-20",
        pemasok: "PT Berkah Tani Sultra",
        varietasId: f1?.id,
        jumlahPesan: 40000,
        refraksi: 1000,
        jumlahDiterima: 41000,
        sumberData: "baseline",
      },
      {
        nomorDO: "DO-2026/PHS/031-1",
        tanggalTerima: "2026-08-06",
        pemasok: "PT Berkah Tani Sultra",
        varietasId: f1?.id,
        jumlahPesan: 60000,
        refraksi: 1500,
        jumlahDiterima: 61500,
        nomorForm: "F-A/DO-031",
        sumberData: "form",
        catatan: "Kiriman pasca go-live, dipakai semai baru.",
      },
    ])
    .returning({ id: schema.penerimaanBenih.id });
  const doForm = doRows[2].id;

  /* ------------------------------------------------------------ */
  /* Kelompok tani lintas 3 kabupaten (satu tanpa realisasi)       */
  /* ------------------------------------------------------------ */
  const kelompok = await db
    .insert(schema.kelompokTani)
    .values([
      { nama: "Mekar Jaya", ketua: "La Ode Muhammad Saleh", desa: "Wakorumba", kecamatan: "Wakorumba Utara", kabupaten: "buton_utara", targetAlokasi: 24000 },
      { nama: "Sumber Rejeki", ketua: "Hamzah", desa: "Bonegunu", kecamatan: "Bonegunu", kabupaten: "buton_utara", targetAlokasi: 20000 },
      { nama: "Tani Makmur", ketua: "Safaruddin", desa: "Kambowa", kecamatan: "Kambowa", kabupaten: "buton_utara", targetAlokasi: 16000 },
      { nama: "Harapan Baru", ketua: "La Ntau", desa: "Lasalimu", kecamatan: "Lasalimu", kabupaten: "buton", targetAlokasi: 28000 },
      { nama: "Cahaya Tani", ketua: "Wa Ode Sitti", desa: "Wabula", kecamatan: "Wabula", kabupaten: "buton", targetAlokasi: 22000 },
      { nama: "Subur Makmur", ketua: "Darman", desa: "Pasarwajo", kecamatan: "Pasarwajo", kabupaten: "buton", targetAlokasi: 18000 },
      { nama: "Bina Usaha", ketua: "La Ode Rifai", desa: "Mawasangka", kecamatan: "Mawasangka", kabupaten: "buton", targetAlokasi: 15000 },
      { nama: "Karya Bersama", ketua: "Muslimin", desa: "Sikeli", kecamatan: "Kabaena Barat", kabupaten: "kabaena", targetAlokasi: 26000 },
      // Sengaja belum menerima BAST apa pun — menguji "target ada, realisasi nol".
      { nama: "Tunas Harapan", ketua: "La Ode Jufri", desa: "Dongkala", kecamatan: "Kabaena Timur", kabupaten: "kabaena", targetAlokasi: 20000 },
    ])
    .returning();

  /* ------------------------------------------------------------ */
  /* Pembagian peran 302 bedeng                                    */
  /* ------------------------------------------------------------ */
  const bedengRows = await db
    .select()
    .from(schema.bedeng)
    .orderBy(schema.bedeng.blokId, schema.bedeng.nomor);

  type Peran =
    | "salur_baseline" // 15  → rantai baseline penuh, siap salur / tersalur
    | "sambung_form" //   90  → kesiapan baseline → sambung/monitoring/seleksi (form)
    | "semai_form" //     25  → semai baru pasca go-live (survival terhitung)
    | "awal_baseline" // 130  → pemeliharaan awal baseline (minim data)
    | "kosong"; //        sisanya

  const peranBedeng: Peran[] = bedengRows.map((_, i) => {
    if (i < 15) return "salur_baseline";
    if (i < 105) return "sambung_form";
    if (i < 130) return "semai_form";
    if (i < 260) return "awal_baseline";
    return "kosong";
  });

  const patchBedeng: { id: number; status: schema.Bedeng["status"]; klonId: number | null; tglSambung: string | null }[] = [];
  const batchValues: (typeof schema.batch.$inferInsert)[] = [];
  const milestones: Milestone[] = [];
  const koreksiValues: (typeof schema.koreksi.$inferInsert)[] = [];

  // Untuk stok & alokasi BAST nanti.
  const bedengSiapSalur: { bedengId: number; klonId: number; layak: number }[] = [];

  let selisihDibuat = 0;
  const MAKS_SELISIH = 4;

  for (let i = 0; i < bedengRows.length; i++) {
    const bd = bedengRows[i];
    const peran = peranBedeng[i];
    const blok = blokById.get(bd.blokId)!;
    const supId = supPerBlok.get(bd.blokId) ?? null;
    const kartu = bd.nomorKartu ?? `KB-${blok.kode}-${bd.nomor}`;
    // Klon bergantian, sedikit condong ke MCC 02.
    const klon = rng() < 0.55 ? mcc : sul2;

    const batchKode = `B-${blok.kode}${bd.nomor}`;
    const dasar = (extra: Partial<Milestone>): Milestone => ({
      bedengId: bd.id,
      tahap: "semai",
      tanggalAktivitas: GO_LIVE,
      supervisorId: supId,
      sumberData: "form",
      createdBy: operator?.id,
      ...extra,
    });

    if (peran === "kosong") continue;

    if (peran === "awal_baseline") {
      // ~1,2 juta kohort: pemeliharaan semai awal, tanpa form. Survival N/A.
      const jml = bulat5(antara(7500, 9500));
      batchValues.push({ kode: batchKode, bedengAwalId: bd.id, penerimaanBenihId: doRows[1].id, tanggalSemai: null, jumlahAwal: null, sumberData: "baseline" });
      milestones.push(
        dasar({
          tahap: "semai",
          tanggalAktivitas: `2026-0${antara(3, 5)}-${String(antara(1, 28)).padStart(2, "0")}`,
          jumlahMasuk: jml,
          jumlahKeluar: jml,
          mediaTanam: "Polybag + tanah:kompos 3:1",
          sumberData: "baseline",
          nomorForm: `${kartu} / Semai`,
        }),
      );
      patchBedeng.push({ id: bd.id, status: "pemeliharaan_awal", klonId: null, tglSambung: null });
      continue;
    }

    if (peran === "semai_form") {
      // Semai baru pasca go-live: jumlah disemai DIKETAHUI → survival terhitung.
      const jml = bulat5(antara(6000, 7000));
      const tglSemai = `2026-08-${String(antara(5, 26)).padStart(2, "0")}`;
      batchValues.push({ kode: batchKode, bedengAwalId: bd.id, penerimaanBenihId: doForm, tanggalSemai: tglSemai, jumlahAwal: jml, sumberData: "form" });
      milestones.push(
        dasar({
          tahap: "semai",
          tanggalAktivitas: tglSemai,
          jumlahMasuk: jml,
          jumlahKeluar: jml,
          penerimaanBenihId: doForm,
          mediaTanam: "Polybag + tanah:kompos 3:1",
          nomorForm: `${kartu} / Semai`,
        }),
      );
      // Sebagian sudah maju ke pemeliharaan awal; satu-dua sampai siap sambung.
      const status: schema.Bedeng["status"] = rng() < 0.2 ? "siap_sambung" : rng() < 0.5 ? "pemeliharaan_awal" : "semai";
      if (status === "siap_sambung") {
        const siap = jml - antara(50, 300);
        milestones.push(
          dasar({
            tahap: "kesiapan_batang_bawah",
            tanggalAktivitas: isoTambah(tglSemai, antara(40, 55)),
            jumlahMasuk: siap,
            jumlahKeluar: siap,
            jumlahSiap: siap,
            jumlahBelumSiap: jml - siap,
            tinggiRataRata: String(antara(18, 26)),
            diameterRataRata: String((antara(30, 45) / 10).toFixed(1)),
            nomorForm: `${kartu} / Batang bawah`,
          }),
        );
      }
      patchBedeng.push({ id: bd.id, status, klonId: null, tglSambung: null });
      continue;
    }

    /* --- salur_baseline & sambung_form: punya rantai sambung --- */
    const baseline = peran === "salur_baseline";
    const sumber: "baseline" | "form" = baseline ? "baseline" : "form";
    batchValues.push({
      kode: batchKode,
      bedengAwalId: bd.id,
      penerimaanBenihId: baseline ? doRows[0].id : doForm,
      tanggalSemai: null,
      jumlahAwal: null, // batang bawah dari kohort lama → jumlah semai tak diketahui
      sumberData: sumber,
    });

    // Kesiapan batang bawah (snapshot). Untuk sambung_form ini data baseline
    // (bedeng sudah "siap sambung" sejak sebelum go-live); sambung dst. form.
    const siap = bulat5(antara(4200, 9200));
    const tglKesiapan = baseline
      ? `2026-06-${String(antara(1, 28)).padStart(2, "0")}`
      : `2026-07-${String(antara(10, 28)).padStart(2, "0")}`;
    milestones.push(
      dasar({
        tahap: "kesiapan_batang_bawah",
        tanggalAktivitas: tglKesiapan,
        jumlahMasuk: siap,
        jumlahKeluar: siap,
        jumlahSiap: siap,
        jumlahBelumSiap: antara(0, 400),
        tinggiRataRata: String(antara(20, 30)),
        diameterRataRata: String((antara(35, 55) / 10).toFixed(1)),
        sumberData: baseline ? "baseline" : "baseline",
        nomorForm: `${kartu} / Batang bawah`,
      }),
    );

    // Sambung.
    const sisa = rng() < 0.4 ? bulat5(antara(50, 400)) : 0;
    const disambung = siap - sisa;
    const tglSambung = baseline
      ? `2026-06-${String(antara(20, 30)).padStart(2, "0")}`
      : `2026-08-${String(antara(3, 28)).padStart(2, "0")}`;
    milestones.push(
      dasar({
        tahap: "sambung",
        tanggalAktivitas: tglSambung,
        tanggalMulaiSambung: isoTambah(tglSambung, -antara(2, 5)),
        jumlahMasuk: siap,
        jumlahKeluar: disambung,
        jumlahDisambung: disambung,
        sisaTidakDisambung: sisa,
        alasanSisa: sisa > 0 ? "Entres klon habis, menunggu kiriman berikut (Opsi A)." : undefined,
        klonEntresId: klon.id,
        asalEntres: klon.nama === "MCC 02" ? "Kebun Entres MCC Kolaka" : "Kebun Entres Sulawesi 2 Konsel",
        nomorSertifikatEntres: `SERT/${klon.nama === "MCC 02" ? "MCC" : "SUL2"}/2026/${antara(100, 999)}`,
        metode: "Sambung pucuk (top grafting)",
        petugasId: petugas1.id,
        sumberData: sumber,
        nomorForm: `${kartu} / Sambung`,
      }),
    );

    // Tingkat keberhasilan: per klon berbeda; beberapa bedeng "batch gagal".
    const dasarSukses = klon.id === sul2.id ? 0.9 : 0.84;
    let sukses = dasarSukses + (rng() - 0.5) * 0.08;
    // Injeksi 3 bedeng sambung_form dengan kegagalan besar pada disambung besar
    // → membuat success rate TERTIMBANG berbeda jelas dari rata-rata persen.
    const batchGagal = !baseline && disambung > 8000 && rng() < 0.5;
    if (batchGagal) sukses = 0.45 + rng() * 0.1;
    sukses = Math.min(0.98, Math.max(0.4, sukses));

    // Apakah bedeng ini sudah dimonitoring?
    // ~12% bedeng sambung_form BELUM dimonitoring (corong: disambung > berhasil).
    const sudahMonitoring = baseline || rng() > 0.12;

    let berhasil = 0;
    if (sudahMonitoring) {
      berhasil = baseline ? Math.round(disambung * (0.93 + rng() * 0.04)) : Math.round(disambung * sukses);
      const gagal = disambung - berhasil;
      const tglMon = baseline ? "2026-07-15" : isoTambah(tglSambung, antara(14, 21));

      // Sengaja buat sedikit selisih belum dijelaskan (masuk ≠ keluar sebelumnya).
      let masukMon = disambung;
      let selisih = false;
      if (!baseline && selisihDibuat < MAKS_SELISIH && rng() < 0.06) {
        masukMon = disambung - bulat5(antara(100, 500)); // hilang tanpa penjelasan
        selisih = true;
        selisihDibuat++;
      }

      milestones.push(
        dasar({
          tahap: "monitoring",
          tanggalAktivitas: tglMon,
          jumlahMasuk: masukMon,
          jumlahKeluar: berhasil,
          jumlahBerhasil: berhasil,
          jumlahGagal: gagal,
          penyebabKegagalan: batchGagal
            ? "Entres kering saat penyambungan; kambium tidak menyatu."
            : gagal > 0 ? "Sebagian tunas tidak tumbuh." : undefined,
          selisihBelumDijelaskan: selisih,
          sumberData: sumber,
          nomorForm: `${kartu} / Monitoring`,
        }),
      );
    }

    // Seleksi: seluruh baseline + sebagian kecil form yang paling awal.
    const formAwalSeleksi = !baseline && sudahMonitoring && tglSambung < "2026-08-12" && rng() < 0.4;
    let statusAkhir: schema.Bedeng["status"];
    if (baseline || formAwalSeleksi) {
      const layak = Math.round(berhasil * (0.9 + rng() * 0.06));
      const sisaSeleksi = berhasil - layak;
      const reject = Math.round(sisaSeleksi * (0.3 + rng() * 0.4));
      const perlu = sisaSeleksi - reject;
      const tglSeleksi = baseline ? "2026-07-20" : isoTambah(tglSambung, antara(45, 60));

      let masukSel = berhasil;
      let selisih = false;
      if (!baseline && selisihDibuat < MAKS_SELISIH && rng() < 0.3) {
        masukSel = berhasil - bulat5(antara(100, 300));
        selisih = true;
        selisihDibuat++;
      }

      milestones.push(
        dasar({
          tahap: "seleksi",
          tanggalAktivitas: tglSeleksi,
          jumlahMasuk: masukSel,
          jumlahKeluar: layak,
          jumlahLayak: layak,
          jumlahPerluPerawatan: perlu,
          jumlahReject: reject,
          alasanReject: reject > 0 ? "Pertumbuhan kerdil / cacat sambungan." : undefined,
          bpsbTanggal: baseline ? "2026-07-18" : undefined,
          bpsbPetugas: baseline ? "Andi Rahman (BPSB Sultra)" : undefined,
          bpsbNomorLabel: baseline ? `LBL/BPSB/2026/${antara(200, 400)}` : undefined,
          bpsbJumlahLolos: baseline ? layak : undefined,
          selisihBelumDijelaskan: selisih,
          sumberData: sumber,
          nomorForm: `${kartu} / Seleksi`,
        }),
      );
      statusAkhir = "siap_salur";
      bedengSiapSalur.push({ bedengId: bd.id, klonId: klon.id, layak });
    } else if (sudahMonitoring) {
      statusAkhir = "pemeliharaan_pasca";
    } else {
      statusAkhir = "tersambung";
    }

    patchBedeng.push({ id: bd.id, status: statusAkhir, klonId: klon.id, tglSambung });
  }

  console.log(`Menyiapkan ${batchValues.length} batch, ${milestones.length} milestone…`);

  // Sisipkan batch, lalu petakan bedeng → batchId untuk milestone.
  const batchInserted = await db.insert(schema.batch).values(batchValues).returning({ id: schema.batch.id, bedengAwalId: schema.batch.bedengAwalId });
  const batchByBedeng = new Map(batchInserted.map((b) => [b.bedengAwalId, b.id]));
  for (const m of milestones) m.batchId = batchByBedeng.get(m.bedengId);

  // Milestone bisa ribuan baris — sisipkan berkelompok.
  for (let i = 0; i < milestones.length; i += 200) {
    await db.insert(schema.catatanTahap).values(milestones.slice(i, i + 200));
  }

  // Terapkan status bedeng.
  for (const p of patchBedeng) {
    await db
      .update(schema.bedeng)
      .set({ status: p.status, klonEntresId: p.klonId, tanggalSambungSelesai: p.tglSambung })
      .where(eq(schema.bedeng.id, p.id));
  }

  /* ------------------------------------------------------------ */
  /* Log pemeliharaan mingguan + kematian (menyusut populasi)      */
  /* ------------------------------------------------------------ */
  const bedengPerBlok = new Map<number, typeof bedengRows>();
  for (let i = 0; i < bedengRows.length; i++) {
    if (peranBedeng[i] === "kosong") continue;
    const arr = bedengPerBlok.get(bedengRows[i].blokId) ?? [];
    arr.push(bedengRows[i]);
    bedengPerBlok.set(bedengRows[i].blokId, arr);
  }

  const MINGGU = ["2026-08-07", "2026-08-14", "2026-08-21", "2026-08-28", "2026-09-04", "2026-09-11", "2026-09-18"];
  let nomorFB = 100;
  for (const blok of blokRows) {
    const daftar = bedengPerBlok.get(blok.id) ?? [];
    if (daftar.length === 0) continue;
    for (const tgl of MINGGU) {
      const [log] = await db
        .insert(schema.logPemeliharaan)
        .values({
          blokId: blok.id,
          tanggalAktivitas: tgl,
          siram: true,
          pupuk: rng() < 0.4,
          penyiangan: rng() < 0.5,
          hama: rng() < 0.25,
          pemangkasan: rng() < 0.2,
          supervisorId: supPerBlok.get(blok.id) ?? null,
          nomorForm: `F-B-${String(++nomorFB).padStart(4, "0")}`,
          sumberData: "form",
          createdBy: operator?.id,
        })
        .returning({ id: schema.logPemeliharaan.id });

      // Kematian hanya pada sebagian bedeng (grid "isi yang ada kematian saja").
      const kematian: (typeof schema.kematianBibit.$inferInsert)[] = [];
      for (const bd of daftar) {
        if (rng() < 0.25) {
          kematian.push({
            logPemeliharaanId: log.id,
            bedengId: bd.id,
            tanggalAktivitas: tgl,
            jumlah: antara(5, 60),
            penyebab: rng() < 0.5 ? "Layu / busuk pangkal batang" : "Serangan hama",
            sumberData: "form",
            createdBy: operator?.id,
          });
        }
      }
      if (kematian.length > 0) await db.insert(schema.kematianBibit).values(kematian);
    }
  }

  /* ------------------------------------------------------------ */
  /* Koreksi resmi (permanen, tampil di laporan rekonsiliasi)      */
  /* ------------------------------------------------------------ */
  const monitoringRecs = await db
    .select({ id: schema.catatanTahap.id, berhasil: schema.catatanTahap.jumlahBerhasil })
    .from(schema.catatanTahap)
    .where(eq(schema.catatanTahap.tahap, "monitoring"))
    .limit(3);
  for (const r of monitoringRecs) {
    if (r.berhasil == null) continue;
    const baru = r.berhasil + antara(20, 80);
    await db.update(schema.catatanTahap).set({ jumlahBerhasil: baru, jumlahKeluar: baru }).where(eq(schema.catatanTahap.id, r.id));
    koreksiValues.push({
      tabel: "catatan_tahap",
      recordId: r.id,
      kolom: "jumlahBerhasil",
      nilaiLama: String(r.berhasil),
      nilaiBaru: String(baru),
      alasan: "Salah hitung saat rekap kertas; dikoreksi setelah cek ulang kartu F-A.",
      userId: operator?.id,
    });
  }
  if (koreksiValues.length > 0) await db.insert(schema.koreksi).values(koreksiValues);

  /* ------------------------------------------------------------ */
  /* Penyaluran: trip + BAST (terbit / batal / draft)              */
  /* ------------------------------------------------------------ */
  const NAMA_SAKSI = ["Muh. Rustam", "La Ode Sanusi", "Hardin", "Wa Ode Fatma", "Jufri", "Sudirman"];
  const koridorKab: Record<string, "amolengu_labuan" | "kabaena"> = {
    buton: "amolengu_labuan",
    buton_utara: "amolengu_labuan",
    kabaena: "kabaena",
  };

  // Alokasikan stok siap salur ke BAST. Sisakan sebagian sebagai stok.
  const poolStok = [...bedengSiapSalur];
  let nomorBast = 0;
  let nomorTrip = 0;
  let totalTersalur = 0;

  // 8 kelompok pertama menerima; kelompok ke-9 sengaja tidak (realisasi nol).
  const penerima = kelompok.slice(0, 8);
  for (let k = 0; k < penerima.length; k++) {
    const kel = penerima[k];
    // Ambil beberapa bedeng dari pool untuk mengisi ±1 trip (~8.000 bibit).
    const alokasi: { bedengId: number; klonId: number; jumlah: number }[] = [];
    let muatan = 0;
    while (poolStok.length > 0 && muatan < 7500) {
      const b = poolStok.shift()!;
      const ambil = Math.min(b.layak, 8000 - muatan);
      alokasi.push({ bedengId: b.bedengId, klonId: b.klonId, jumlah: ambil });
      muatan += ambil;
      if (b.layak > ambil) poolStok.unshift({ ...b, layak: b.layak - ambil }); // sisa kembali ke pool
    }
    if (alokasi.length === 0) break;

    const tglMuat = `2026-08-${String(10 + k * 2).padStart(2, "0")}`;
    const koridor = koridorKab[kel.kabupaten];
    const bulanRom = tglMuat < "2026-09-01" ? "VIII" : "IX";

    const [trip] = await db
      .insert(schema.trip)
      .values({
        nomorTrip: `SJ-${String(++nomorTrip).padStart(3, "0")}/BNS/${bulanRom}/2026`,
        tanggalMuat: tglMuat,
        tanggalFeri: isoTambah(tglMuat, 1),
        armadaId: armadaRows[k % armadaRows.length]?.id,
        sopir: "Sopir " + (k + 1),
        koridor,
        kelompokTaniId: kel.id,
        totalMuatan: muatan,
        status: "selesai",
        nomorForm: `F-C-${String(40 + k).padStart(4, "0")}`,
        createdBy: operator?.id,
      })
      .returning();

    await db.insert(schema.tripMuatan).values(
      alokasi.map((a) => ({ tripId: trip.id, bedengId: a.bedengId, klonEntresId: a.klonId, jumlah: a.jumlah })),
    );

    // BAST ke-7 dibatalkan (alasan), ke-8 dibiarkan draft. Sisanya terbit.
    const status: schema.Bast["status"] = k === 6 ? "batal" : k === 7 ? "draft" : "terbit";
    const [b] = await db
      .insert(schema.bast)
      .values({
        nomor: `${String(++nomorBast).padStart(3, "0")}/BAST-BNS/${bulanRom}/2026`,
        tanggal: isoTambah(tglMuat, 1),
        kelompokTaniId: kel.id,
        tripId: trip.id,
        pihakPertamaNama: "Reyhan Ahmad",
        pihakPertamaJabatan: "Penanggung Jawab Lapangan",
        ketuaPenerima: kel.ketua,
        saksiNama: NAMA_SAKSI[k % NAMA_SAKSI.length],
        saksiJabatan: "Perangkat Desa " + (kel.desa ?? ""),
        totalJumlah: muatan,
        status,
        alasanBatal: status === "batal" ? "Truk mogok di dermaga; muatan dialihkan ke trip berikutnya." : undefined,
        nomorForm: `F-C-${String(40 + k).padStart(4, "0")}`,
        createdBy: operator?.id,
      })
      .returning();

    await db.insert(schema.alokasiBast).values(
      alokasi.map((a) => ({ bastId: b.id, bedengId: a.bedengId, klonEntresId: a.klonId, jumlah: a.jumlah })),
    );

    if (status === "terbit") {
      totalTersalur += muatan;
      // Bedeng yang habis tersalur ditandai tersalur.
      for (const a of alokasi) {
        await db.update(schema.bedeng).set({ status: "tersalur" }).where(eq(schema.bedeng.id, a.bedengId));
      }
    }
  }

  /* ------------------------------------------------------------ */
  /* Ringkasan                                                     */
  /* ------------------------------------------------------------ */
  const [ringkas] = await db
    .select({
      disambung: sql<number>`coalesce(sum(${schema.catatanTahap.jumlahDisambung}), 0)::int`,
      berhasil: sql<number>`coalesce(sum(${schema.catatanTahap.jumlahBerhasil}), 0)::int`,
      layak: sql<number>`coalesce(sum(${schema.catatanTahap.jumlahLayak}), 0)::int`,
    })
    .from(schema.catatanTahap);
  const [selisihN] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(schema.catatanTahap)
    .where(eq(schema.catatanTahap.selisihBelumDijelaskan, true));

  console.log("─".repeat(52));
  console.log("Seed realistis selesai.");
  console.log(`  Bedeng aktif      : ${patchBedeng.length}`);
  console.log(`  Milestone         : ${milestones.length}`);
  console.log(`  Σ disambung       : ${ringkas.disambung.toLocaleString("id-ID")}`);
  console.log(`  Σ berhasil sambung: ${ringkas.berhasil.toLocaleString("id-ID")}`);
  console.log(`  Σ lolos seleksi   : ${ringkas.layak.toLocaleString("id-ID")}`);
  console.log(`  Σ tersalur (BAST) : ${totalTersalur.toLocaleString("id-ID")}`);
  console.log(`  Selisih menggantung: ${selisihN.n} · Koreksi: ${koreksiValues.length}`);
  console.log("─".repeat(52));
  await client.end();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
