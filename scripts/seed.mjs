/**
 * Seed master data awal — dijalankan SEKALI saat server baru.
 *
 *   node scripts/seed.mjs
 *
 * Menggantikan `tsx src/db/seed.ts` dengan alasan yang sama seperti migrate.mjs:
 * `tsx` adalah devDependency dan tidak ikut ke image produksi. Skrip ini hanya
 * memakai `postgres` + `bcryptjs` (keduanya dependency produksi) dan menulis
 * SQL langsung, sehingga tidak perlu mengimpor skema TypeScript.
 *
 * AMAN diulang: setiap penyisipan memakai ON CONFLICT DO NOTHING. Skrip ini
 * hanya menambah data acuan — ia tidak pernah menghapus apa pun.
 */

import postgres from "postgres";
import bcrypt from "bcryptjs";
import { muatEnv, urlDatabase, hostDari } from "./lingkungan.mjs";

muatEnv();
const url = urlDatabase();
const sql = postgres(url, { max: 1 });

/** Blok A–H sesuai papan lapangan (PRD §2). */
const KODE_BLOK = ["A", "B", "C", "D", "E", "F", "G", "H"];

/**
 * Pembagian 302 bedeng: 6 blok x 38 + 2 blok x 37.
 * PLACEHOLDER dari PRD Lampiran A §18.3 — dikoreksi lewat import baseline
 * atau lewat "Tambah bedeng" di aplikasi bila lapangan berbeda.
 */
const JUMLAH_BEDENG = { A: 38, B: 38, C: 38, D: 38, E: 38, F: 38, G: 37, H: 37 };

const PENGATURAN = [
  ["target_salur_kontrak", "2000000", "Target bibit tersalur s.d. Desember 2026. Penyebut KPI realisasi penyaluran."],
  ["selang_pupuk_hari", "65", "Rekap pemeliharaan: blok terlambat pupuk bila pemupukan terakhir lebih dari sekian hari. Ritme lapangan ±60 hari."],
  ["selang_penyiangan_hari", "35", "Rekap pemeliharaan: selang maksimum penyiangan. Ritme lapangan ±31 hari."],
  ["selang_hama_hari", "35", "Rekap pemeliharaan: selang maksimum pengendalian hama. Ritme lapangan ±31 hari."],
  ["selang_penyakit_hari", "35", "Rekap pemeliharaan: selang maksimum pengendalian penyakit (dibaca dari catatan). Ritme lapangan ±31 hari."],
  ["kata_kunci_penyakit", "dithane, fungisida, penyakit, jamur", "Catatan log pemeliharaan yang memuat salah satu kata ini dihitung sebagai pengendalian penyakit."],
  ["batas_kematian_bulanan", "3", "Rekap pemeliharaan: blok ditandai bila laju kematian melebihi persen ini per 30 hari."],
  ["proyeksi_capaian", "2000000", "Proyeksi capaian s.d. Desember 2026 yang ditampilkan di dashboard dan laporan. Angka tetap, ditetapkan manajemen."],
  ["jumlah_penyambung", "60", "Tenaga penyambung aktif."],
  ["laju_sambung_per_orang", "300", "ASUMSI sambungan/orang/hari — perlu diverifikasi (PRD §17)."],
  ["hari_kerja_per_minggu", "6", "ASUMSI hari kerja penyambungan."],
  ["bulan_pematangan", "2", "Lama pematangan pasca sambung sebelum siap salur."],
  ["kapasitas_truk", "8000", "Bibit per truk per trip."],
  ["yield_keseluruhan", "0.85", "ASUMSI yield (success sambung × lolos seleksi) untuk proyeksi corong (Lampiran B, PRD §17)."],
  ["jendela_sambung_minggu", "14", "Jendela penyambungan akhir Juli–akhir Oktober (Lampiran B §19.2)."],
  ["tanggal_go_live", "2026-08-01", "Batas data baseline vs data ber-form."],
  ["nama_kontraktor", "CV Bangun Nusa Sejahtera", "Dicetak sebagai Pihak Pertama di BAST."],
];

const sandiAwal = process.env.SEED_PASSWORD;
if (!sandiAwal) {
  console.error("\nGAGAL: SEED_PASSWORD belum diisi.");
  console.error(
    "Sandi awal tidak boleh ditebak-tebak untuk sistem yang akan dibuka pejabat\n" +
      "PPK dan BPSB. Isi variabel lingkungan SEED_PASSWORD dengan sandi kuat,\n" +
      "lalu ulangi. Contoh: SEED_PASSWORD='...' node scripts/seed.mjs",
  );
  await sql.end();
  process.exit(1);
}

console.log(`Seed master data di ${hostDari(url)}…`);

try {
  /* --- varietas: batang bawah + dua klon entres (PRD P3) --- */
  await sql`
    insert into master_varietas ${sql(
      [
        { nama: "F1 Hybrida", tipe: "batang_bawah", keterangan: "Benih dari PT Perkebunan Hasfarm Sukokulon" },
        { nama: "MCC 02", tipe: "entres", keterangan: null },
        { nama: "Sulawesi 2", tipe: "entres", keterangan: null },
      ],
      "nama", "tipe", "keterangan",
    )}
    on conflict do nothing`;

  /* --- blok --- */
  await sql`
    insert into blok ${sql(
      // `urutan` diisi eksplisit supaya blok yang ditambahkan operator lewat
      // Master data → Blok menempel di belakang A–H, bukan menyelip di tengah.
      KODE_BLOK.map((kode, i) => ({ kode, nama: `Blok ${kode}`, urutan: i + 1 })),
      "kode", "nama", "urutan",
    )}
    on conflict do nothing`;

  const blokRows = await sql`select id, kode from blok`;

  /* --- bedeng: 302 baris, penomoran 01..38 per blok --- */
  const bedengValues = blokRows.flatMap((b) =>
    Array.from({ length: JUMLAH_BEDENG[b.kode] ?? 0 }, (_, i) => {
      const nomor = String(i + 1).padStart(2, "0");
      return {
        blok_id: b.id,
        nomor,
        nomor_kartu: `KB-${b.kode}-${nomor}`,
        status: "kosong",
      };
    }),
  );
  if (bedengValues.length > 0) {
    await sql`
      insert into bedeng ${sql(bedengValues, "blok_id", "nomor", "nomor_kartu", "status")}
      on conflict do nothing`;
  }

  /* --- armada: 5 truk Fuso (PRD S1) --- */
  await sql`
    insert into armada ${sql(
      Array.from({ length: 5 }, (_, i) => ({ kode: `Fuso ${i + 1}`, kapasitas: 8000 })),
      "kode", "kapasitas",
    )}
    on conflict do nothing`;

  /* --- pengguna awal --- */
  const hash = await bcrypt.hash(sandiAwal, 12);
  await sql`
    insert into users ${sql(
      [
        { username: "admin", password_hash: hash, nama: "Admin Teknis", peran: "admin", instansi: null },
        { username: "operator", password_hash: hash, nama: "Operator", peran: "operator", instansi: null },
        { username: "ppk", password_hash: hash, nama: "Pemeriksa PPK", peran: "viewer", instansi: "ppk" },
        { username: "bpsb", password_hash: hash, nama: "Pemeriksa BPSB", peran: "viewer", instansi: "bpsb" },
      ],
      "username", "password_hash", "nama", "peran", "instansi",
    )}
    on conflict do nothing`;

  /* --- pengaturan: angka yang dipakai KPI & proyeksi corong --- */
  await sql`
    insert into pengaturan ${sql(
      PENGATURAN.map(([kunci, nilai, keterangan]) => ({ kunci, nilai, keterangan })),
      "kunci", "nilai", "keterangan",
    )}
    on conflict do nothing`;

  const [{ n: jmlBedeng }] = await sql`select count(*)::int n from bedeng`;
  const [{ n: jmlUser }] = await sql`select count(*)::int n from users`;

  console.log("─".repeat(52));
  console.log(`Selesai. Blok: ${blokRows.length}, bedeng: ${jmlBedeng}, akun: ${jmlUser}.`);
  console.log("Sandi awal seluruh akun memakai SEED_PASSWORD — WAJIB diganti");
  console.log("lewat Master data → Akun setelah login pertama.");
  console.log("─".repeat(52));
} catch (e) {
  console.error("\nGAGAL menjalankan seed:");
  console.error(e instanceof Error ? e.message : e);
  process.exitCode = 1;
} finally {
  await sql.end();
}
