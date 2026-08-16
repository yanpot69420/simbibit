/**
 * Data contoh untuk menguji cetak dokumen.
 * BUKAN bagian dari seed produksi — dijalankan manual saat pengembangan:
 *
 *   IZINKAN_DATA_CONTOH=ya npx tsx src/db/contoh.ts
 *
 * Kenapa berpengaman, padahal ia hanya MENAMBAH baris dan tidak menghapus
 * apa pun: BAST yang dibuat di sini berstatus `terbit`, dan BAST terbit ikut
 * dijumlahkan sebagai realisasi penyaluran (`kpi.ts` → `realisasi`, `corong`).
 * Sekali masuk ke produksi, ia menggelembungkan angka yang dilaporkan ke PPK,
 * memakai satu nomor BAST yang tidak boleh didaur ulang (PRD §7), dan
 * menambah kelompok tani karangan yang target alokasinya ikut jadi penyebut
 * KPI. Menghapusnya kembali jauh lebih sulit daripada mencegahnya masuk.
 */

import "dotenv/config";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { eq } from "drizzle-orm";
import * as schema from "./schema";
import { terbilang } from "../lib/utils";
import { periksaIzinDemo } from "./pengaman-demo";

const connectionString = process.env.DATABASE_URL;
if (!connectionString) throw new Error("DATABASE_URL belum diisi.");

periksaIzinDemo(connectionString, {
  judul: "data contoh tidak dibuat",
  bahaya:
    "Skrip ini menambah kelompok tani karangan dan satu BAST berstatus\n" +
    "TERBIT. BAST terbit ikut terhitung sebagai realisasi penyaluran, jadi\n" +
    "di produksi ia menggelembungkan angka laporan ke PPK.",
  envIzin: "IZINKAN_DATA_CONTOH",
  perintah: "IZINKAN_DATA_CONTOH=ya npx tsx src/db/contoh.ts",
});

const client = postgres(connectionString, { max: 1 });
const db = drizzle(client, { schema });

async function main() {
  const [mcc] = await db
    .select()
    .from(schema.masterVarietas)
    .where(eq(schema.masterVarietas.nama, "MCC 02"))
    .limit(1);
  const [sul2] = await db
    .select()
    .from(schema.masterVarietas)
    .where(eq(schema.masterVarietas.nama, "Sulawesi 2"))
    .limit(1);

  const [kelompok] = await db
    .insert(schema.kelompokTani)
    .values({
      nama: "Mekar Jaya",
      ketua: "La Ode Muhammad Saleh",
      desa: "Wakorumba",
      kecamatan: "Wakorumba Utara",
      kabupaten: "buton_utara",
      targetAlokasi: 12000,
    })
    .returning();

  const total = 8000;

  const [b] = await db
    .insert(schema.bast)
    .values({
      nomor: "001/BAST-BNS/VIII/2026",
      tanggal: "2026-08-05",
      kelompokTaniId: kelompok.id,
      pihakPertamaNama: "Reyhan Ahmad",
      pihakPertamaJabatan: "Penanggung Jawab Lapangan",
      ketuaPenerima: kelompok.ketua,
      saksiNama: "Muh. Rustam",
      saksiJabatan: "Kepala Desa Wakorumba",
      totalJumlah: total,
      terbilang: terbilang(total),
      status: "terbit",
    })
    .returning();

  await db.insert(schema.alokasiBast).values([
    { bastId: b.id, klonEntresId: mcc?.id, jumlah: 5000, keterangan: "Blok A" },
    { bastId: b.id, klonEntresId: sul2?.id, jumlah: 3000, keterangan: "Blok C" },
  ]);

  console.log(`Kelompok tani #${kelompok.id}, BAST #${b.id} (${b.nomor}) dibuat.`);
  console.log(`Uji cetak: http://localhost:3000/penyaluran/bast/${b.id}/cetak`);
  await client.end();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
