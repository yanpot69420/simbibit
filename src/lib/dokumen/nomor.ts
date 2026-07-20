import "server-only";
import { db } from "@/db";
import { bast, trip } from "@/db/schema";
import { sql } from "drizzle-orm";

const ROMAWI = [
  "I", "II", "III", "IV", "V", "VI",
  "VII", "VIII", "IX", "X", "XI", "XII",
];

/**
 * Nomor BAST berikutnya, format `001/BAST-BNS/VIII/2026`.
 *
 * Nomor urut diambil dari nomor tertinggi yang SUDAH ADA pada tahun tersebut
 * lalu +1 — memakai nomor tertinggi, bukan jumlah baris, agar penghapusan
 * draft tidak pernah menyebabkan pemakaian ulang nomor (PRD §7: nomor BAST
 * tidak didaur ulang). Keunikan tetap dijamin indeks unik di database; ini
 * hanya menghasilkan calon nomor.
 */
export async function nomorBastBerikutnya(tanggalIso: string): Promise<string> {
  const tgl = new Date(tanggalIso + "T00:00:00");
  const tahun = tgl.getFullYear();
  const bulanRomawi = ROMAWI[tgl.getMonth()];

  // Ambil angka urut terdepan dari nomor BAST tahun ini.
  const [row] = await db
    .select({
      maks: sql<number>`coalesce(max((substring(${bast.nomor} from '^[0-9]+'))::int), 0)`,
    })
    .from(bast)
    .where(sql`${bast.nomor} like ${"%/" + tahun}`);

  const urut = (row?.maks ?? 0) + 1;
  return `${String(urut).padStart(3, "0")}/BAST-BNS/${bulanRomawi}/${tahun}`;
}

/**
 * Nomor surat jalan/trip berikutnya, format `SJ-001/BNS/VIII/2026`.
 * Pola sama dengan nomor BAST: pakai nomor tertinggi tahun ini + 1.
 */
export async function nomorTripBerikutnya(tanggalIso: string): Promise<string> {
  const tgl = new Date(tanggalIso + "T00:00:00");
  const tahun = tgl.getFullYear();
  const bulanRomawi = ROMAWI[tgl.getMonth()];

  const [row] = await db
    .select({
      maks: sql<number>`coalesce(max((substring(${trip.nomorTrip} from 'SJ-([0-9]+)'))::int), 0)`,
    })
    .from(trip)
    .where(sql`${trip.nomorTrip} like ${"%/" + tahun}`);

  const urut = (row?.maks ?? 0) + 1;
  return `SJ-${String(urut).padStart(3, "0")}/BNS/${bulanRomawi}/${tahun}`;
}
