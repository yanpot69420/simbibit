/**
 * Laporan mingguan (#11) — penyusunan data + penguncian snapshot.
 *
 * Dua sifat wajib (PRD §9.2, Rencana §6):
 *   1. Cutoff pakai TANGGAL AKTIVITAS, bukan tanggal input. Data lapangan yang
 *      terjadi setelah cutoff tidak ikut, walau diinput sebelum cetak.
 *   2. SNAPSHOT TERKUNCI. Saat laporan dicetak pertama kali, seluruh angkanya
 *      dibekukan sebagai JSON di `laporan_snapshot`. Cetak ulang membaca angka
 *      beku itu — sehingga memasukkan data bertanggal mundur TIDAK mengubah
 *      laporan yang sudah diserahkan ke PPK.
 */

import "server-only";
import { db } from "@/db";
import { laporanSnapshot, masterPersonel } from "@/db/schema";
import { eq, sql } from "drizzle-orm";
import { hariIni } from "./utils";
import { tanggalSah } from "./validasi";
import {
  ambilSetelan,
  corong,
  hitungProyeksi,
  realisasi,
  successRate,
  survivalRate,
  type Corong,
  type Proyeksi,
  type Realisasi,
  type SuccessRate,
  type Survival,
} from "./kpi";
import {
  komposisiPersemaian,
  rekapKlonPersemaian,
  type KomposisiPersemaian,
  type RekapKlonPersemaian,
} from "./komposisi-bedeng";

const ROMAWI = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII"];
const num = (v: unknown) => Number(v ?? 0);

export const POLA_ISO = /^\d{4}-\d{2}-\d{2}$/;

/** Nomor pekan ISO — dipakai memberi nomor laporan yang unik & terurut. */
export function pekanIso(iso: string): { tahun: number; pekan: number } {
  const d = new Date(iso + "T00:00:00");
  const target = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const dayNr = (target.getUTCDay() + 6) % 7; // Senin=0
  target.setUTCDate(target.getUTCDate() - dayNr + 3); // Kamis pekan ini
  const firstThursday = new Date(Date.UTC(target.getUTCFullYear(), 0, 4));
  const firstDayNr = (firstThursday.getUTCDay() + 6) % 7;
  firstThursday.setUTCDate(firstThursday.getUTCDate() - firstDayNr + 3);
  const pekan = 1 + Math.round((target.getTime() - firstThursday.getTime()) / (7 * 86400000));
  return { tahun: target.getUTCFullYear(), pekan };
}

/** `LM-2026-W39` — stabil untuk satu periode, jadi kunci snapshot. */
export function nomorLaporanMingguan(periodeSelesai: string): string {
  const { tahun, pekan } = pekanIso(periodeSelesai);
  return `LM-${tahun}-W${String(pekan).padStart(2, "0")}`;
}

/**
 * Periode laporan yang sah untuk sebuah cutoff: SELALU pekan utuh Senin–Minggu
 * yang memuat tanggal itu. Cutoff kosong berarti pekan berjalan.
 *
 * Penjepitan ini bukan kenyamanan, melainkan syarat kebenaran snapshot. Kunci
 * snapshot adalah nomor pekan (`LM-2026-W33`, lihat `nomorLaporanMingguan`),
 * sehingga dua periode berbeda yang cutoff-nya jatuh di pekan ISO yang sama —
 * mis. 10–12 Agustus dan 10–16 Agustus — menabrak kunci yang sama. Yang kedua
 * diam-diam menerima angka beku milik yang pertama sementara judulnya tetap
 * menyebut periode yang diminta. Dengan satu periode per pekan, kuncinya
 * kembali cocok dengan isinya.
 *
 * Konsekuensi yang disengaja: laporan mingguan tidak bisa dicetak untuk rentang
 * sembarang. Itu memang sifatnya — nomornya nomor pekan, dan ritme kerjanya
 * cutoff hari Jumat (Rencana §11).
 */
export function periodeLaporan(cutoff?: string | null): {
  mulai: string;
  selesai: string;
} {
  // Pola saja tidak cukup: "2026-13-45" lolos regex lalu menjadi NaN-NaN-NaN
  // di pekanBerjalan dan Postgres menolaknya (500). Tanggal yang tidak nyata
  // diperlakukan sama dengan tanpa cutoff: pekan berjalan.
  const acuan = tanggalSah(cutoff) ? cutoff : hariIni();
  return pekanBerjalan(acuan);
}

/**
 * Senin..Minggu yang memuat `iso`.
 *
 * Sengaja TIDAK diekspor: pemanggil dari luar harus lewat `periodeLaporan`,
 * supaya tidak ada lagi jalur yang menghasilkan periode di luar pekan utuh.
 */
function pekanBerjalan(iso: string): { mulai: string; selesai: string } {
  const d = new Date(iso + "T00:00:00");
  const dow = (d.getDay() + 6) % 7; // Senin=0
  const senin = new Date(d);
  senin.setDate(d.getDate() - dow);
  const minggu = new Date(senin);
  minggu.setDate(senin.getDate() + 6);
  const f = (x: Date) => {
    const p = (n: number) => String(n).padStart(2, "0");
    return `${x.getFullYear()}-${p(x.getMonth() + 1)}-${p(x.getDate())}`;
  };
  return { mulai: f(senin), selesai: f(minggu) };
}

/* ------------------------------------------------------------------ */
/* Bentuk data laporan (serializable → disimpan utuh di jsonb)         */
/* ------------------------------------------------------------------ */

export type AktivitasPekan = {
  disambung: number;
  berhasil: number;
  lolosSeleksi: number;
  kematian: number;
  bastTerbit: number;
  bastJumlah: number;
};

export type DataLaporan = {
  nomor: string;
  periodeMulai: string;
  periodeSelesai: string;
  cutoff: string;
  kontraktor: string;
  manager: string | null;
  dibuatPada: string; // ISO tanggal penyusunan/penguncian
  corong: Corong;
  successRate: SuccessRate;
  survival: Survival;
  realisasi: Realisasi;
  proyeksi: Proyeksi;
  aktivitas: AktivitasPekan;
  integritas: { selisih: number; koreksi: number };
  /*
   * Keduanya OPSIONAL, dan harus tetap begitu.
   *
   * Snapshot yang sudah dikunci sebelum bagian ini ada tersimpan sebagai JSON
   * tanpa kedua bidang ini, dan cetak ulang membaca JSON itu apa adanya —
   * memang itu gunanya (PRD §9.2). Menjadikannya wajib akan membuat laporan
   * lama gagal dirender, atau lebih buruk, terisi nol seolah persemaiannya
   * kosong. Penyaji WAJIB memeriksa keberadaannya, bukan mengasumsikan.
   */
  komposisi?: KomposisiPersemaian;
  klonSambung?: RekapKlonPersemaian[];
};

async function aktivitasPekan(mulai: string, selesai: string): Promise<AktivitasPekan> {
  const p = await db.execute(sql`
    select
      coalesce(sum(jumlah_disambung) filter (where tahap='sambung'),0)::int disambung,
      coalesce(sum(jumlah_berhasil)  filter (where tahap='monitoring'),0)::int berhasil,
      coalesce(sum(jumlah_layak)     filter (where tahap='seleksi'),0)::int lolos_seleksi
    from catatan_tahap
    where tanggal_aktivitas between ${mulai} and ${selesai}
  `);
  const k = await db.execute(sql`
    select coalesce(sum(jumlah),0)::int mati
    from kematian_bibit where tanggal_aktivitas between ${mulai} and ${selesai}
  `);
  const b = await db.execute(sql`
    select count(*)::int n, coalesce(sum(total_jumlah),0)::int jml
    from bast where status='terbit' and tanggal between ${mulai} and ${selesai}
  `);
  return {
    disambung: num(p[0]?.disambung),
    berhasil: num(p[0]?.berhasil),
    lolosSeleksi: num(p[0]?.lolos_seleksi),
    kematian: num(k[0]?.mati),
    bastTerbit: num(b[0]?.n),
    bastJumlah: num(b[0]?.jml),
  };
}

async function integritasSampai(cutoff: string): Promise<{ selisih: number; koreksi: number }> {
  const s = await db.execute(sql`
    select count(*)::int n from catatan_tahap
    where selisih_belum_dijelaskan and tanggal_aktivitas <= ${cutoff}
  `);
  const k = await db.execute(sql`
    select count(*)::int n from koreksi where created_at::date <= ${cutoff}
  `);
  return { selisih: num(s[0]?.n), koreksi: num(k[0]?.n) };
}

/** Susun data laporan LIVE (belum terkunci) untuk periode tertentu. */
export async function susunDataLaporan(
  periodeMulai: string,
  periodeSelesai: string,
): Promise<DataLaporan> {
  const cutoff = periodeSelesai;
  const setelan = await ambilSetelan();

  const [cor, sr, sv, real, akt, integ, komp, klon] = await Promise.all([
    corong(cutoff),
    successRate(cutoff),
    survivalRate(cutoff),
    realisasi(cutoff),
    aktivitasPekan(periodeMulai, periodeSelesai),
    integritasSampai(cutoff),
    // Keduanya ikut dijepit cutoff supaya angkanya sah dibekukan bersama yang
    // lain: laporan pekan lalu harus menyebut keadaan pekan lalu.
    komposisiPersemaian(cutoff),
    rekapKlonPersemaian(cutoff),
  ]);
  const proy = hitungProyeksi(setelan);

  const [mgr] = await db
    .select({ nama: masterPersonel.nama })
    .from(masterPersonel)
    .where(eq(masterPersonel.jabatan, "manager"))
    .limit(1);

  return {
    nomor: nomorLaporanMingguan(periodeSelesai),
    periodeMulai,
    periodeSelesai,
    cutoff,
    kontraktor: setelan.nama_kontraktor ?? "CV Bangun Nusa Sejahtera",
    manager: mgr?.nama ?? null,
    dibuatPada: hariIni(),
    corong: cor,
    successRate: sr,
    survival: sv,
    realisasi: real,
    proyeksi: proy,
    aktivitas: akt,
    integritas: integ,
    komposisi: komp,
    klonSambung: klon,
  };
}

/* ------------------------------------------------------------------ */
/* Snapshot: ambil bila sudah ada, kunci bila belum                    */
/* ------------------------------------------------------------------ */

export type HasilSnapshot = {
  data: DataLaporan;
  /** true bila snapshot baru dikunci pada panggilan ini. */
  baruDikunci: boolean;
  dicetakOleh: number | null;
};

/**
 * Kembalikan data laporan terkunci untuk suatu periode. Bila snapshot
 * sudah ada, angkanya diambil dari JSON beku (TIDAK dihitung ulang) — inilah
 * yang menjaga laporan tak berubah. Bila belum, hitung sekarang lalu kunci.
 */
export async function ambilAtauKunciSnapshot(
  periodeMulai: string,
  periodeSelesai: string,
  userId: number | null,
): Promise<HasilSnapshot> {
  const nomor = nomorLaporanMingguan(periodeSelesai);

  const [ada] = await db
    .select()
    .from(laporanSnapshot)
    .where(eq(laporanSnapshot.nomorLaporan, nomor))
    .limit(1);
  if (ada) {
    return { data: ada.data as DataLaporan, baruDikunci: false, dicetakOleh: ada.dicetakOleh };
  }

  const data = await susunDataLaporan(periodeMulai, periodeSelesai);
  // onConflictDoNothing melindungi dari dua cetak bersamaan mengunci dua kali.
  await db
    .insert(laporanSnapshot)
    .values({
      nomorLaporan: nomor,
      jenis: "mingguan",
      periodeMulai,
      periodeSelesai,
      cutoffTanggal: periodeSelesai,
      data,
      dicetakOleh: userId ?? undefined,
    })
    .onConflictDoNothing();

  // Baca ulang agar bila ada balapan, kita tetap kembalikan versi tersimpan.
  const [tersimpan] = await db
    .select()
    .from(laporanSnapshot)
    .where(eq(laporanSnapshot.nomorLaporan, nomor))
    .limit(1);
  return {
    data: (tersimpan?.data as DataLaporan) ?? data,
    baruDikunci: true,
    dicetakOleh: tersimpan?.dicetakOleh ?? userId ?? null,
  };
}

/** Baca data snapshot terkunci untuk periode (null bila belum dikunci). */
export async function bacaSnapshot(periodeSelesai: string): Promise<DataLaporan | null> {
  const nomor = nomorLaporanMingguan(periodeSelesai);
  const [row] = await db
    .select()
    .from(laporanSnapshot)
    .where(eq(laporanSnapshot.nomorLaporan, nomor))
    .limit(1);
  return row ? (row.data as DataLaporan) : null;
}

export async function daftarSnapshot() {
  return db
    .select({
      id: laporanSnapshot.id,
      nomor: laporanSnapshot.nomorLaporan,
      periodeMulai: laporanSnapshot.periodeMulai,
      periodeSelesai: laporanSnapshot.periodeSelesai,
      cutoff: laporanSnapshot.cutoffTanggal,
      dicetakPada: laporanSnapshot.createdAt,
    })
    .from(laporanSnapshot)
    .orderBy(sql`${laporanSnapshot.periodeSelesai} desc`);
}

/**
 * Buka kunci sebuah snapshot supaya periodenya bisa dikunci ulang dari angka
 * terkini. Mengembalikan data lama untuk dicatat pemanggil, atau null bila
 * snapshot-nya memang tidak ada.
 *
 * Ini melonggarkan jaminan "angka tidak berubah diam-diam" (PRD §9.2), jadi
 * kontrolnya sama dengan mekanisme koreksi (PRD A1): bukan larangan, melainkan
 * VISIBILITAS. Pemanggil wajib meminta alasan dan mencatatnya ke audit log.
 * Tanpa jalan ini, satu penguncian keliru hanya bisa dibetulkan lewat psql —
 * tembok bagi PIC non-developer setelah serah terima.
 */
export async function bukaKunciSnapshot(
  periodeSelesai: string,
): Promise<{ nomor: string; periodeMulai: string; periodeSelesai: string } | null> {
  const nomor = nomorLaporanMingguan(periodeSelesai);
  const [row] = await db
    .select()
    .from(laporanSnapshot)
    .where(eq(laporanSnapshot.nomorLaporan, nomor))
    .limit(1);
  if (!row) return null;

  await db.delete(laporanSnapshot).where(eq(laporanSnapshot.nomorLaporan, nomor));
  return {
    nomor: row.nomorLaporan,
    periodeMulai: row.periodeMulai,
    periodeSelesai: row.periodeSelesai,
  };
}

/**
 * Identitas snapshot sebuah periode, atau `null` bila memang belum terkunci.
 *
 * Dipisah dari `bukaKunciSnapshot` supaya pemanggil bisa MEMERIKSA lebih dulu
 * tanpa ikut menghapus — dibutuhkan sejak pembukaan kunci direkam untuk
 * "urungkan", yang perlu tahu apa yang akan hilang sebelum ia hilang.
 */
export async function snapshotPeriode(
  nomor: string,
): Promise<{ nomor: string; periodeMulai: string; periodeSelesai: string } | null> {
  const [row] = await db
    .select({
      nomor: laporanSnapshot.nomorLaporan,
      periodeMulai: laporanSnapshot.periodeMulai,
      periodeSelesai: laporanSnapshot.periodeSelesai,
    })
    .from(laporanSnapshot)
    .where(eq(laporanSnapshot.nomorLaporan, nomor))
    .limit(1);
  return row ?? null;
}

export function sudahAdaSnapshot(periodeSelesai: string) {
  const nomor = nomorLaporanMingguan(periodeSelesai);
  return db
    .select({ id: laporanSnapshot.id })
    .from(laporanSnapshot)
    .where(eq(laporanSnapshot.nomorLaporan, nomor))
    .limit(1)
    .then((r) => r.length > 0);
}

export { ROMAWI };
