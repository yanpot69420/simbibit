/**
 * Daftar tunggakan — pengganti notifikasi otomatis (PRD §10.2, §10.4).
 *
 * Alasan tidak memakai notifikasi: penggunanya satu orang yang membuka
 * aplikasi setiap hari. Satu daftar yang selalu terlihat mengerjakan fungsi
 * yang sama tanpa perlu penjadwal, pengiriman, dan penanganan gagal kirim.
 */

import "server-only";
import { db } from "@/db";
import { bedeng, blok, catatanTahap, trip } from "@/db/schema";
import { and, eq, lte } from "drizzle-orm";
import { hariIni, tambahHari } from "./utils";

export type Tunggakan = {
  jenis: "monitoring" | "selisih" | "trip";
  judul: string;
  keterangan: string;
  href: string;
  mendesak: boolean;
};

export async function ambilTunggakan(): Promise<Tunggakan[]> {
  const hasil: Tunggakan[] = [];
  const kini = hariIni();

  /* --- 1. Bedeng yang sudah masuk jendela monitoring H+14..H+21 --- */
  const batasMulai = tambahHari(kini, -21); // disambung 21 hari lalu -> sudah lewat H+21
  const batasSiap = tambahHari(kini, -14); // disambung 14 hari lalu -> mulai jatuh tempo

  const perluMonitoring = await db
    .select({
      id: bedeng.id,
      nomor: bedeng.nomor,
      blokId: bedeng.blokId,
      kodeBlok: blok.kode,
      tanggalSambung: bedeng.tanggalSambungSelesai,
    })
    .from(bedeng)
    .innerJoin(blok, eq(blok.id, bedeng.blokId))
    .where(
      and(
        eq(bedeng.status, "tersambung"),
        lte(bedeng.tanggalSambungSelesai, batasSiap),
        // Bedeng nonaktif tidak boleh menuntut tindakan yang tak akan dikerjakan.
        eq(bedeng.aktif, true),
      ),
    )
    .limit(50);

  for (const b of perluMonitoring) {
    const lewat = b.tanggalSambung ? b.tanggalSambung < batasMulai : false;
    hasil.push({
      jenis: "monitoring",
      judul: `Bedeng ${b.kodeBlok}-${b.nomor} menunggu monitoring`,
      keterangan: lewat
        ? `Sudah lewat H+21 (sambung ${b.tanggalSambung}). Jendela penilaian terlampaui.`
        : `Jendela H+14 s.d. H+21 sudah dibuka (sambung ${b.tanggalSambung}).`,
      href: `/blok/${b.blokId}/${b.id}`,
      mendesak: lewat,
    });
  }

  /* --- 2. Selisih jumlah yang belum dijelaskan --- */
  const selisih = await db
    .select({
      id: catatanTahap.id,
      bedengId: catatanTahap.bedengId,
      blokId: bedeng.blokId,
      tahap: catatanTahap.tahap,
      tanggal: catatanTahap.tanggalAktivitas,
      nomor: bedeng.nomor,
      kodeBlok: blok.kode,
    })
    .from(catatanTahap)
    .innerJoin(bedeng, eq(bedeng.id, catatanTahap.bedengId))
    .innerJoin(blok, eq(blok.id, bedeng.blokId))
    .where(eq(catatanTahap.selisihBelumDijelaskan, true))
    .limit(50);

  for (const s of selisih) {
    hasil.push({
      jenis: "selisih",
      judul: `Selisih jumlah pada ${s.kodeBlok}-${s.nomor} (${s.tahap})`,
      keterangan: `Catatan ${s.tanggal} tidak balance dan belum dijelaskan. Data tetap tersimpan.`,
      href: `/blok/${s.blokId}/${s.bedengId}`,
      mendesak: false,
    });
  }

  /* --- 3. Trip yang sudah lewat tanggal muat tapi belum ditutup --- */
  const tripTertunda = await db
    .select({
      id: trip.id,
      nomorTrip: trip.nomorTrip,
      tanggalMuat: trip.tanggalMuat,
    })
    .from(trip)
    .where(and(eq(trip.status, "rencana"), lte(trip.tanggalMuat, kini)))
    .limit(50);

  for (const t of tripTertunda) {
    hasil.push({
      jenis: "trip",
      judul: `Trip ${t.nomorTrip} belum diperbarui`,
      keterangan: `Tanggal muat ${t.tanggalMuat} sudah lewat tetapi status masih "rencana".`,
      href: `/penyaluran/trip/${t.id}`,
      mendesak: false,
    });
  }

  // Yang mendesak naik ke atas.
  return hasil.sort((a, b) => Number(b.mendesak) - Number(a.mendesak));
}
