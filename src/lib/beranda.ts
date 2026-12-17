/**
 * Data beranda operator dan pita status dashboard pemeriksa.
 *
 * Tiga pertanyaan yang dijawab di sini, masing-masing satu fungsi:
 *
 *   tenggatKontrak()   "Masih bisakah target terkejar?" — sisa hari, laju salur
 *                      yang dibutuhkan, dan taksiran kapasitas armada.
 *   antrianKerja()     "Apa yang harus dikerjakan hari ini?" — tunggakan lama
 *                      ditambah jadwal pemeliharaan, pencatatan yang macet,
 *                      dan penyaluran yang belum dijadwalkan.
 *   kelengkapanData()  "Apa yang akan dilihat pemeriksa sebagai kosong?" — mata
 *                      rantai data yang membuat dashboard PPK/BPSB menulis
 *                      "tidak tersedia".
 *
 * Aturan jadwal pemeliharaan diambil dari jadwalPerBlok(), sumber yang sama
 * dengan rekap pemeliharaan dan halaman Blok, supaya ketiganya tidak berbeda.
 */

import "server-only";
import { db } from "@/db";
import { sql } from "drizzle-orm";
import { ambilSetelan } from "./kpi";
import { angka, angkaRingkas, tambahHari, tanggalPanjang } from "./utils";
import { selisihHari } from "./survival";
import { jadwalPerBlok, KEGIATAN_DINILAI, LABEL_KEGIATAN_DINILAI } from "./ringkas-blok";
import { ambilTunggakan } from "./tunggakan";
import { rencanaPada } from "./rencana-salur";
import type { DataKurvaSalur } from "@/components/kurva-salur";

export const BATAS_KONTRAK_BAWAAN = "2026-12-31";
export const MULAI_SALUR_BAWAAN = "2026-08-01";
export const SIKLUS_TRIP_BAWAAN = 1.5;

/** Log pemeliharaan dianggap macet bila tidak ada catatan lebih lama dari ini. */
export const HARI_LOG_MACET = 7;
/** Kematian yang tak dicatat selama ini patut ditanyakan: nihil, atau terlewat? */
export const HARI_KEMATIAN_SEPI = 14;
/** Rentang ke depan untuk "trip terjadwal". */
export const HARI_TRIP_KE_DEPAN = 7;

const num = (v: unknown) => Number(v ?? 0) || 0;
const tanggalSah = (v: string | undefined, bawaan: string) =>
  v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : bawaan;

/* ------------------------------------------------------------------ */
/* Tenggat kontrak                                                     */
/* ------------------------------------------------------------------ */

export type Tenggat = {
  hariIni: string;
  mulai: string;
  batas: string;
  /** Hari tersisa termasuk hari ini; 0 bila batas sudah lewat. */
  sisaHari: number;
  lewat: boolean;
  target: number;
  tersalur: number;
  sisa: number;
  /** Bibit per hari agar sisa target habis tepat di batas; null bila tak relevan. */
  lajuPerlu: number | null;
  /** Taksiran: Σ kapasitas truk aktif ÷ siklus satu trip. */
  kapasitasHarian: number;
  armadaAktif: number;
  siklus: number;
  /** Rencana kumulatif s.d. hari ini menurut garis lurus mulai → batas. */
  rencanaKini: number;
  deviasi: number;
};

/** Bagian murni perhitungan tenggat, dipisah agar bisa diuji tanpa basis data. */
export function hitungTenggat(p: {
  hariIni: string;
  mulai: string;
  batas: string;
  target: number;
  tersalur: number;
  kapasitasTruk: number;
  armadaAktif: number;
  siklus: number;
}): Tenggat {
  const lewat = p.hariIni > p.batas;
  const sisaHari = lewat ? 0 : selisihHari(p.hariIni, p.batas) + 1;
  const sisa = Math.max(0, p.target - p.tersalur);
  const rencanaKini = rencanaPada(p.hariIni, p.mulai, p.batas, p.target);
  return {
    hariIni: p.hariIni,
    mulai: p.mulai,
    batas: p.batas,
    sisaHari,
    lewat,
    target: p.target,
    tersalur: p.tersalur,
    sisa,
    lajuPerlu: !lewat && sisa > 0 ? Math.ceil(sisa / sisaHari) : null,
    kapasitasHarian: p.siklus > 0 ? Math.round(p.kapasitasTruk / p.siklus) : 0,
    armadaAktif: p.armadaAktif,
    siklus: p.siklus,
    rencanaKini,
    deviasi: p.tersalur - rencanaKini,
  };
}

export async function tenggatKontrak(
  hariIni: string,
  angkaKini: { target: number; tersalur: number },
): Promise<Tenggat> {
  const [s, armadaRows] = await Promise.all([
    ambilSetelan(),
    db.execute(sql`
      select count(*)::int n, coalesce(sum(kapasitas),0)::int kapasitas
      from armada where aktif
    `),
  ]);
  const siklus = Number(String(s.siklus_trip_hari ?? "").replace(",", "."));
  return hitungTenggat({
    hariIni,
    mulai: tanggalSah(s.mulai_salur, MULAI_SALUR_BAWAAN),
    batas: tanggalSah(s.batas_kontrak, BATAS_KONTRAK_BAWAAN),
    target: angkaKini.target,
    tersalur: angkaKini.tersalur,
    kapasitasTruk: num(armadaRows[0]?.kapasitas),
    armadaAktif: num(armadaRows[0]?.n),
    siklus: Number.isFinite(siklus) && siklus > 0 ? siklus : SIKLUS_TRIP_BAWAAN,
  });
}

/* ------------------------------------------------------------------ */
/* Antrian kerja                                                       */
/* ------------------------------------------------------------------ */

export type KelompokAntrian = "tunggakan" | "pemeliharaan" | "pencatatan" | "penyaluran";

export const LABEL_KELOMPOK_ANTRIAN: Record<KelompokAntrian, string> = {
  tunggakan: "Input tertunda",
  pemeliharaan: "Pemeliharaan",
  pencatatan: "Pencatatan harian",
  penyaluran: "Penyaluran",
};

export type ButirAntrian = {
  kelompok: KelompokAntrian;
  judul: string;
  ket: string;
  href: string;
  aksi: string;
  /** bahaya: jendela sudah lewat; ingat: terlambat; netral: perlu dicek. */
  nada: "bahaya" | "ingat" | "netral";
};

export async function antrianKerja(
  hariIni: string,
  konteks: { stokSiapSalur: number; sisaTarget: number; kontrakLewat: boolean },
): Promise<ButirAntrian[]> {
  const [tunggakan, jadwal, daftarBlok, terakhir, tripDepan] = await Promise.all([
    ambilTunggakan(),
    jadwalPerBlok(hariIni),
    db.execute(sql`select id, kode from blok order by urutan, kode`),
    db.execute(sql`
      select
        (select max(tanggal_aktivitas)::text from log_pemeliharaan) log,
        (select max(tanggal_aktivitas)::text from kematian_bibit)  mati,
        (select count(*)::int from bedeng where aktif and status <> 'kosong') berisi
    `),
    db.execute(sql`
      select count(*)::int n from trip
      where status = 'rencana'
        and tanggal_muat between ${hariIni} and ${tambahHari(hariIni, HARI_TRIP_KE_DEPAN)}
    `),
  ]);

  const hasil: ButirAntrian[] = [];

  /* 1. Tunggakan lama: monitoring, selisih, trip — tetap paling atas. */
  const AKSI_TUNGGAKAN = { monitoring: "Catat monitoring", selisih: "Jelaskan", trip: "Perbarui" };
  for (const t of tunggakan) {
    hasil.push({
      kelompok: "tunggakan",
      judul: t.judul,
      ket: t.keterangan,
      href: t.href,
      aksi: AKSI_TUNGGAKAN[t.jenis],
      nada: t.mendesak ? "bahaya" : "ingat",
    });
  }

  /* 2. Jadwal pemeliharaan, satu butir per kegiatan (bukan per blok);
        kegiatan yang terlambat di paling banyak blok tampil lebih dulu. */
  const butirRawat: (ButirAntrian & { n: number })[] = [];
  const blokUrut = daftarBlok as unknown as { id: number; kode: string }[];
  for (const g of KEGIATAN_DINILAI) {
    const telat = blokUrut
      .map((b) => ({ kode: b.kode, s: jadwal.get(b.id)?.kegiatan[g] }))
      .filter((x) => x.s?.terlambat);
    if (telat.length === 0) continue;
    const label = LABEL_KEGIATAN_DINILAI[g].toLowerCase();
    const jarak = telat.map((x) => x.s!.jarak).filter((j): j is number => j !== null);
    const belumPernah = telat.length - jarak.length;
    const rentang =
      jarak.length === 0
        ? null
        : Math.min(...jarak) === Math.max(...jarak)
          ? `${Math.min(...jarak)} hari`
          : `${Math.min(...jarak)}–${Math.max(...jarak)} hari`;
    const bagianKet = [
      telat.map((x) => x.kode).join(", "),
      rentang && `${rentang} sejak terakhir`,
      belumPernah > 0 && `${belumPernah} blok belum pernah`,
      `batas ${telat[0].s!.selang} hari`,
    ].filter(Boolean);
    butirRawat.push({
      n: telat.length,
      kelompok: "pemeliharaan",
      judul:
        telat.length === 1
          ? `Blok ${telat[0].kode}: ${label} terlambat`
          : `${LABEL_KEGIATAN_DINILAI[g]} terlambat di ${telat.length} blok`,
      ket: bagianKet.join(" · "),
      href:
        telat.length === 1
          ? `/pemeliharaan?blok=${encodeURIComponent(telat[0].kode)}`
          : "/pemeliharaan",
      aksi: "Catat log",
      nada: "ingat",
    });
  }
  butirRawat.sort((a, b) => b.n - a.n);
  for (const b of butirRawat) {
    const { n, ...butir } = b;
    void n;
    hasil.push(butir);
  }

  /* 3. Pencatatan yang macet — hanya bermakna bila ada bibit di persemaian. */
  const t0 = (terakhir as unknown as { log: string | null; mati: string | null; berisi: number }[])[0];
  if (num(t0?.berisi) > 0) {
    if (!t0.log) {
      hasil.push({
        kelompok: "pencatatan",
        judul: "Belum ada log pemeliharaan sama sekali",
        ket: "Jadwal pemupukan, penyiangan, dan pengendalian tidak bisa dinilai.",
        href: "/pemeliharaan",
        aksi: "Catat log",
        nada: "ingat",
      });
    } else {
      const jarak = selisihHari(t0.log, hariIni);
      if (jarak > HARI_LOG_MACET) {
        hasil.push({
          kelompok: "pencatatan",
          judul: `Belum ada log pemeliharaan sejak ${tanggalPanjang(t0.log)}`,
          ket: `${jarak} hari tanpa catatan di semua blok.`,
          href: "/pemeliharaan",
          aksi: "Catat log",
          nada: "netral",
        });
      }
    }
    if (t0.mati) {
      const jarak = selisihHari(t0.mati, hariIni);
      if (jarak > HARI_KEMATIAN_SEPI) {
        hasil.push({
          kelompok: "pencatatan",
          judul: `Kematian bibit terakhir dicatat ${tanggalPanjang(t0.mati)}`,
          ket: `${jarak} hari: memang tidak ada kematian, atau belum dicatat?`,
          href: "/pemeliharaan",
          aksi: "Catat kematian",
          nada: "netral",
        });
      }
    }
  }

  /* 4. Penyaluran: stok ada, target belum habis, tetapi tak ada trip dijadwalkan. */
  const nTrip = num((tripDepan as unknown as { n: number }[])[0]?.n);
  if (nTrip === 0 && konteks.stokSiapSalur > 0 && konteks.sisaTarget > 0 && !konteks.kontrakLewat) {
    hasil.push({
      kelompok: "penyaluran",
      judul: `Belum ada trip terjadwal ${HARI_TRIP_KE_DEPAN} hari ke depan`,
      ket: `Stok siap salur ${angkaRingkas(konteks.stokSiapSalur)} · sisa target ${angkaRingkas(konteks.sisaTarget)}.`,
      href: "/penyaluran/trip/baru",
      aksi: "Jadwalkan trip",
      nada: "ingat",
    });
  }

  return hasil;
}

/* ------------------------------------------------------------------ */
/* Kelengkapan data untuk pemeriksa                                    */
/* ------------------------------------------------------------------ */

export type ButirKelengkapan = {
  kunci: "tahap" | "monitoring" | "kelompok" | "benih" | "bpsb";
  ok: boolean;
  judul: string;
  ket: string;
  href: string;
};

/**
 * `hariIni` juga menjadi batas tanggal: laporan mingguan memanggilnya dengan
 * cutoff, supaya snapshot pekan lalu menyebut kelengkapan pada pekan itu.
 */
export async function kelengkapanData(
  hariIni: string,
  targetKontrak: number,
): Promise<ButirKelengkapan[]> {
  const jatuhTempo = tambahHari(hariIni, -14);
  const rows = await db.execute(sql`
    select
      (select count(distinct bedeng_id)::int from catatan_tahap
        where tahap = 'sambung' and tanggal_aktivitas <= ${jatuhTempo})          sambung_tempo,
      (select count(distinct bedeng_id)::int from catatan_tahap
        where tahap = 'monitoring' and tanggal_aktivitas <= ${hariIni})         monitoring,
      (select count(*)::int from kelompok_tani where aktif)                      kelompok,
      (select coalesce(sum(target_alokasi),0)::bigint from kelompok_tani where aktif) alokasi,
      (select count(*)::int from penerimaan_benih
        where tanggal_terima <= ${hariIni})                                      do_benih,
      (select count(distinct bedeng_id)::int from catatan_tahap
        where tahap = 'seleksi' and tanggal_aktivitas <= ${hariIni})            seleksi,
      (select count(distinct bedeng_id)::int from catatan_tahap
        where tahap = 'seleksi' and bpsb_tanggal is not null
          and bpsb_tanggal <= ${hariIni})                                        berlabel,
      (select count(*)::int from bedeng b where b.aktif and b.status <> 'kosong'
        and not exists (select 1 from catatan_tahap ct where ct.bedeng_id = b.id)) tanpa_catatan,
      (select count(distinct bedeng_id)::int from catatan_tahap)                 tercatat,
      (select count(*)::int from bedeng where aktif and status = 'kosong')       kosong
  `);
  const r = rows[0] as Record<string, unknown>;
  const n = (k: string) => num(r?.[k]);

  const hasil: ButirKelengkapan[] = [];

  hasil.push({
    kunci: "tahap",
    ok: n("tanpa_catatan") === 0,
    judul:
      n("tanpa_catatan") === 0
        ? `Catatan tahap produksi: ${angka(n("tercatat"))} bedeng tercatat`
        : `${angka(n("tanpa_catatan"))} bedeng berisi belum punya catatan tahap`,
    ket:
      n("tanpa_catatan") === 0
        ? `${angka(n("kosong"))} bedeng kosong tidak dihitung.`
        : "Populasinya belum ikut terhitung di corong dan survival.",
    href: "/blok",
  });

  const tempo = n("sambung_tempo");
  const mon = n("monitoring");
  hasil.push({
    kunci: "monitoring",
    ok: tempo === 0 || mon >= tempo,
    judul: `Monitoring sambung: ${angka(mon)} dari ${angka(tempo)} bedeng jatuh tempo`,
    ket:
      mon === 0 && tempo > 0
        ? "Success rate sambung tidak bisa dihitung; pemeriksa melihat \"tidak tersedia\"."
        : mon < tempo
          ? "Success rate hanya mewakili bedeng yang sudah dimonitor."
          : "Success rate sambung dihitung dari semua bedeng yang jatuh tempo.",
    href: "/blok",
  });

  const kel = n("kelompok");
  const alokasi = n("alokasi");
  hasil.push({
    kunci: "kelompok",
    ok: kel > 0 && alokasi === targetKontrak,
    judul:
      kel === 0
        ? "Master kelompok tani masih kosong"
        : `${angka(kel)} kelompok tani · alokasi Σ ${angka(alokasi)}`,
    ket:
      kel === 0
        ? "Realisasi per kabupaten dan per kelompok tidak bisa ditampilkan; BAST belum bisa dibuat."
        : alokasi === targetKontrak
          ? "Jumlah alokasi sama dengan target kontrak."
          : `Jumlah alokasi berbeda ${angka(Math.abs(alokasi - targetKontrak))} dari target kontrak ${angka(targetKontrak)}.`,
    href: "/master/kelompok-tani",
  });

  hasil.push({
    kunci: "benih",
    ok: n("do_benih") > 0,
    judul:
      n("do_benih") === 0
        ? "Penerimaan benih (DO) belum dicatat"
        : `${angka(n("do_benih"))} Delivery Order benih tercatat`,
    ket:
      n("do_benih") === 0
        ? "Hulu rantai ketertelusuran BPSB kosong."
        : "Asal benih bisa ditelusuri sampai pemasok.",
    href: "/master/penerimaan-benih",
  });

  const seleksi = n("seleksi");
  const berlabel = n("berlabel");
  hasil.push({
    kunci: "bpsb",
    ok: seleksi === 0 || berlabel >= seleksi,
    judul: `Pemeriksaan BPSB: ${angka(berlabel)} dari ${angka(seleksi)} bedeng lolos seleksi berlabel`,
    ket:
      berlabel === 0 && seleksi > 0
        ? "Catatan sertifikasi BPSB di dashboard pemeriksa masih kosong."
        : "Nomor label dicatat pada form seleksi.",
    href: "/blok",
  });

  return hasil;
}

/* ------------------------------------------------------------------ */
/* Pita status data & Kurva S (dashboard pemeriksa)                    */
/* ------------------------------------------------------------------ */

export type StatusData = {
  inputTerakhir: string | null;
  catatanBaseline: number;
  catatanForm: number;
};

/** `cutoff` (tanggal aktivitas) dipakai laporan mingguan; tanpa cutoff = keadaan kini. */
export async function statusData(cutoff?: string): Promise<StatusData> {
  const ta = cutoff ? sql`where tanggal_aktivitas <= ${cutoff}` : sql``;
  const dan = cutoff ? sql`and tanggal_aktivitas <= ${cutoff}` : sql``;
  const rows = await db.execute(sql`
    select
      greatest(
        (select max(tanggal_aktivitas) from catatan_tahap ${ta}),
        (select max(tanggal_aktivitas) from log_pemeliharaan ${ta}),
        (select max(tanggal_aktivitas) from kematian_bibit ${ta}),
        (select max(tanggal) from bast where status = 'terbit'
          ${cutoff ? sql`and tanggal <= ${cutoff}` : sql``})
      )::text terakhir,
      (select count(*)::int from catatan_tahap where sumber_data = 'baseline' ${dan}) baseline,
      (select count(*)::int from catatan_tahap where sumber_data = 'form' ${dan})     form
  `);
  const r = rows[0] as { terakhir: string | null; baseline: number; form: number } | undefined;
  return {
    inputTerakhir: r?.terakhir ?? null,
    catatanBaseline: num(r?.baseline),
    catatanForm: num(r?.form),
  };
}

export async function kurvaSalur(t: Tenggat): Promise<DataKurvaSalur> {
  const rows = await db.execute(sql`
    select tanggal::text tanggal, sum(total_jumlah)::bigint jumlah
    from bast where status = 'terbit' and tanggal <= ${t.hariIni}
    group by tanggal order by tanggal
  `);
  let kumulatif = 0;
  const realisasi: [string, number][] = (rows as unknown as { tanggal: string; jumlah: number }[]).map(
    (r) => [r.tanggal, (kumulatif += num(r.jumlah))],
  );
  return { mulai: t.mulai, batas: t.batas, target: t.target, hariIni: t.hariIni, realisasi };
}
