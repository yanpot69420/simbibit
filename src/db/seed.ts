/**
 * Seed master data awal.
 * Aman dijalankan berulang: setiap penyisipan memakai onConflictDoNothing.
 *
 *   npm run db:seed
 */

import "dotenv/config";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import bcrypt from "bcryptjs";
import * as schema from "./schema";

const connectionString = process.env.DATABASE_URL;
if (!connectionString) throw new Error("DATABASE_URL belum diisi.");

const client = postgres(connectionString, { max: 1 });
const db = drizzle(client, { schema });

/** Blok A–H sesuai papan lapangan (PRD §2). */
const KODE_BLOK = ["A", "B", "C", "D", "E", "F", "G", "H"];

/**
 * Pembagian 302 bedeng: 6 blok x 38 + 2 blok x 37.
 * Ini PLACEHOLDER dari PRD Lampiran A §18.3 — dikoreksi saat import baseline.
 */
const JUMLAH_BEDENG: Record<string, number> = {
  A: 38, B: 38, C: 38, D: 38, E: 38, F: 38, G: 37, H: 37,
};

async function main() {
  console.log("Seeding master data...");

  /* --- varietas: batang bawah + dua klon entres (PRD P3) --- */
  await db
    .insert(schema.masterVarietas)
    .values([
      { nama: "F1 Hybrida", tipe: "batang_bawah", keterangan: "Benih dari PT Perkebunan Hasfarm Sukokulon" },
      { nama: "MCC 02", tipe: "entres" },
      { nama: "Sulawesi 2", tipe: "entres" },
    ])
    .onConflictDoNothing();

  /* --- blok --- */
  await db
    .insert(schema.blok)
    .values(KODE_BLOK.map((kode) => ({ kode, nama: `Blok ${kode}` })))
    .onConflictDoNothing();

  const blokRows = await db.select().from(schema.blok);

  /* --- bedeng: 302 baris, penomoran 01..38 per blok --- */
  const bedengValues = blokRows.flatMap((b) =>
    Array.from({ length: JUMLAH_BEDENG[b.kode] ?? 0 }, (_, i) => {
      const nomor = String(i + 1).padStart(2, "0");
      return {
        blokId: b.id,
        nomor,
        nomorKartu: `KB-${b.kode}-${nomor}`,
        status: "kosong" as const,
      };
    }),
  );
  await db.insert(schema.bedeng).values(bedengValues).onConflictDoNothing();

  /* --- armada: 5 truk Fuso (PRD S1) --- */
  await db
    .insert(schema.armada)
    .values(
      Array.from({ length: 5 }, (_, i) => ({
        kode: `Fuso ${i + 1}`,
        kapasitas: 8000,
      })),
    )
    .onConflictDoNothing();

  /* --- pengguna awal --- */
  const passwordAwal = process.env.SEED_PASSWORD ?? "ubah-password-ini";
  const hash = await bcrypt.hash(passwordAwal, 12);
  await db
    .insert(schema.users)
    .values([
      { username: "admin", passwordHash: hash, nama: "Admin Teknis", peran: "admin" },
      { username: "operator", passwordHash: hash, nama: "Operator", peran: "operator" },
      { username: "ppk", passwordHash: hash, nama: "Pemeriksa PPK", peran: "viewer", instansi: "ppk" },
      { username: "bpsb", passwordHash: hash, nama: "Pemeriksa BPSB", peran: "viewer", instansi: "bpsb" },
    ])
    .onConflictDoNothing();

  /* --- pengaturan: angka yang dipakai KPI & proyeksi corong --- */
  await db
    .insert(schema.pengaturan)
    .values([
      { kunci: "target_salur_kontrak", nilai: "2000000", keterangan: "Target bibit tersalur s.d. Desember 2026. Penyebut KPI realisasi penyaluran." },
      { kunci: "jumlah_penyambung", nilai: "60", keterangan: "Tenaga penyambung aktif." },
      { kunci: "laju_sambung_per_orang", nilai: "300", keterangan: "ASUMSI sambungan/orang/hari — perlu diverifikasi (PRD §17)." },
      { kunci: "hari_kerja_per_minggu", nilai: "6", keterangan: "ASUMSI hari kerja penyambungan." },
      { kunci: "bulan_pematangan", nilai: "2", keterangan: "Lama pematangan pasca sambung sebelum siap salur." },
      { kunci: "kapasitas_truk", nilai: "8000", keterangan: "Bibit per truk per trip." },
      { kunci: "yield_keseluruhan", nilai: "0.85", keterangan: "ASUMSI yield (success sambung × lolos seleksi) untuk proyeksi corong (Lampiran B, PRD §17)." },
      { kunci: "jendela_sambung_minggu", nilai: "14", keterangan: "Jendela penyambungan akhir Juli–akhir Oktober (Lampiran B §19.2)." },
      { kunci: "tanggal_go_live", nilai: "2026-08-01", keterangan: "Batas data baseline vs data ber-form." },
      { kunci: "nama_kontraktor", nilai: "CV Bangun Nusa Sejahtera", keterangan: "Dicetak sebagai Pihak Pertama di BAST." },
    ])
    .onConflictDoNothing();

  const [{ count: jumlahBedeng }] = await db
    .select({ count: schema.bedeng.id })
    .from(schema.bedeng)
    .then((rows) => [{ count: rows.length }]);

  console.log(`Selesai. Blok: ${blokRows.length}, bedeng: ${jumlahBedeng}.`);
  console.log(`Password awal semua akun: "${passwordAwal}" — WAJIB diganti.`);
  await client.end();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
