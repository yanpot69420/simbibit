/**
 * Ringkasan tingkat BLOK untuk halaman Blok (daftar dan detail): laju kematian
 * per bulan, kematian 30 hari terakhir, status jadwal pemeliharaan, dan
 * linimasa tahap produksi.
 *
 * Survival di sini memakai basis yang sama dengan `survivalPerBedeng()` dan
 * `survivalRate()` (kpi.ts): hanya bedeng yang jumlah disemainya diketahui,
 * di KEDUA sisi rasio. Status jadwal memakai aturan yang sama dengan rekap
 * pemeliharaan (lib/rekap-kerja.ts): selang dari Pengaturan, pengendalian
 * penyakit dibaca dari kata kunci catatan, dan "belum pernah" dihitung
 * terlambat. Dua layar yang menilai jadwal dengan aturan berbeda akan
 * memberi jawaban berbeda untuk blok yang sama.
 */

import "server-only";
import { db } from "@/db";
import { sql } from "drizzle-orm";
import { ambilSetelan } from "./kpi";
import { cocokKataKunci, kataKunciDari } from "./rekap-kerja";
import { selisihHari, tambahBulan } from "./survival";

/* ------------------------------------------------------------------ */
/* Kematian per blok                                                   */
/* ------------------------------------------------------------------ */

export type KematianBlok = {
  blokId: number;
  /** Σ disemai bedeng yang jumlahnya diketahui. */
  disemai: number;
  /** Σ kematian di bedeng yang sama — pasangan penyebut di atas. */
  mati: number;
  /** Seluruh kematian 30 hari terakhir (s.d. `sampai`), semua bedeng. */
  mati30: number;
  /** Kematian per bulan kalender, `bulan[i]` ↔ `jumlah[i]`, semua bedeng. */
  bulanan: number[];
};

/**
 * Kematian per blok: total (untuk survival), 30 hari terakhir, dan per bulan
 * untuk `jumlahBulan` bulan terakhir yang berakhir di bulan `sampai`.
 */
export async function kematianPerBlok(
  sampai: string,
  jumlahBulan = 6,
): Promise<{ bulan: string[]; perBlok: Map<number, KematianBlok> }> {
  const bulanAkhir = sampai.slice(0, 7);
  const bulan = Array.from({ length: jumlahBulan }, (_, i) =>
    tambahBulan(bulanAkhir, i - jumlahBulan + 1),
  );
  const awal = `${bulan[0]}-01`;
  const awal30 = new Date(Date.parse(`${sampai}T00:00:00Z`) - 29 * 86400000)
    .toISOString()
    .slice(0, 10);

  const rows = (await db.execute(sql`
    with dikenal as (
      select bedeng_awal_id bedeng_id, sum(jumlah_awal)::bigint disemai
      from batch group by bedeng_awal_id
      having count(*) filter (where jumlah_awal is null) = 0
    )
    select bl.id,
      coalesce((select sum(d.disemai) from dikenal d join bedeng b on b.id = d.bedeng_id
                where b.blok_id = bl.id), 0)::bigint disemai,
      coalesce((select sum(k.jumlah) from kematian_bibit k join dikenal d on d.bedeng_id = k.bedeng_id
                join bedeng b on b.id = k.bedeng_id
                where b.blok_id = bl.id and k.tanggal_aktivitas <= ${sampai}), 0)::bigint mati,
      coalesce((select sum(k.jumlah) from kematian_bibit k join bedeng b on b.id = k.bedeng_id
                where b.blok_id = bl.id and k.tanggal_aktivitas between ${awal30} and ${sampai}), 0)::bigint mati30,
      coalesce((select json_object_agg(m.bulan, m.jumlah) from (
                  select to_char(k.tanggal_aktivitas, 'YYYY-MM') bulan, sum(k.jumlah)::int jumlah
                  from kematian_bibit k join bedeng b on b.id = k.bedeng_id
                  where b.blok_id = bl.id and k.tanggal_aktivitas between ${awal} and ${sampai}
                  group by 1) m), '{}'::json)::text bulanan
    from blok bl
  `)) as unknown as { id: number; disemai: number; mati: number; mati30: number; bulanan: string }[];

  const perBlok = new Map<number, KematianBlok>();
  for (const r of rows) {
    const peta = JSON.parse(r.bulanan) as Record<string, number>;
    perBlok.set(Number(r.id), {
      blokId: Number(r.id),
      disemai: Number(r.disemai),
      mati: Number(r.mati),
      mati30: Number(r.mati30),
      bulanan: bulan.map((b) => Number(peta[b] ?? 0)),
    });
  }
  return { bulan, perBlok };
}

/* ------------------------------------------------------------------ */
/* Jadwal pemeliharaan per blok                                        */
/* ------------------------------------------------------------------ */

export const KEGIATAN_DINILAI = ["pupuk", "penyiangan", "hama", "penyakit"] as const;
export type KegiatanDinilai = (typeof KEGIATAN_DINILAI)[number];

export const LABEL_KEGIATAN_DINILAI: Record<KegiatanDinilai, string> = {
  pupuk: "Pupuk",
  penyiangan: "Penyiangan",
  hama: "Hama",
  penyakit: "Penyakit",
};

export type StatusKegiatan = {
  terakhir: string | null;
  /** Hari dari `terakhir` sampai tanggal acuan; null bila belum pernah. */
  jarak: number | null;
  /** Selang maksimum dari Pengaturan; null = tidak dinilai. */
  selang: number | null;
  terlambat: boolean;
};

export type JadwalBlok = {
  kegiatan: Record<KegiatanDinilai, StatusKegiatan>;
  /** Tanggal log pemeliharaan terakhir, apa pun kegiatannya. */
  logTerakhir: string | null;
  /** Jumlah kegiatan yang terlambat. */
  jumlahTerlambat: number;
};

/** Status jadwal tiap blok per tanggal `sampai`, dikunci id blok. */
export async function jadwalPerBlok(sampai: string): Promise<Map<number, JadwalBlok>> {
  const [setelan, terakhir, catatan] = await Promise.all([
    ambilSetelan(),
    db.execute(sql`
      select l.blok_id,
        max(l.tanggal_aktivitas)::text semua,
        max(l.tanggal_aktivitas) filter (where l.pupuk)::text pupuk,
        max(l.tanggal_aktivitas) filter (where l.penyiangan)::text penyiangan,
        max(l.tanggal_aktivitas) filter (where l.hama)::text hama
      from log_pemeliharaan l
      where l.tanggal_aktivitas <= ${sampai}
      group by l.blok_id
    `) as unknown as Promise<
      { blok_id: number; semua: string | null; pupuk: string | null; penyiangan: string | null; hama: string | null }[]
    >,
    db.execute(sql`
      select l.blok_id, l.tanggal_aktivitas::text tanggal, l.catatan
      from log_pemeliharaan l
      where l.tanggal_aktivitas <= ${sampai} and l.catatan is not null
    `) as unknown as Promise<{ blok_id: number; tanggal: string; catatan: string }[]>,
  ]);

  const angka = (k: string) => {
    const v = Number(setelan[k]?.replace(",", "."));
    return Number.isFinite(v) && v > 0 ? v : null;
  };
  const selang: Record<KegiatanDinilai, number | null> = {
    pupuk: angka("selang_pupuk_hari"),
    penyiangan: angka("selang_penyiangan_hari"),
    hama: angka("selang_hama_hari"),
    penyakit: angka("selang_penyakit_hari"),
  };
  const kata = kataKunciDari(setelan.kata_kunci_penyakit ?? null);
  const penyakit = new Map<number, string>();
  for (const c of catatan) {
    if (!cocokKataKunci(c.catatan, kata)) continue;
    const id = Number(c.blok_id);
    if ((penyakit.get(id) ?? "") < c.tanggal) penyakit.set(id, c.tanggal);
  }

  const blokIds = (await db.execute(sql`select id from blok`)) as unknown as { id: number }[];
  const hasil = new Map<number, JadwalBlok>();
  for (const { id: idMentah } of blokIds) {
    const id = Number(idMentah);
    const t = terakhir.find((x) => Number(x.blok_id) === id);
    const tanggal: Record<KegiatanDinilai, string | null> = {
      pupuk: t?.pupuk ?? null,
      penyiangan: t?.penyiangan ?? null,
      hama: t?.hama ?? null,
      penyakit: penyakit.get(id) ?? null,
    };
    const kegiatan = Object.fromEntries(
      KEGIATAN_DINILAI.map((g) => {
        const tg = tanggal[g];
        const jarak = tg === null ? null : selisihHari(tg, sampai);
        const s = selang[g];
        return [g, { terakhir: tg, jarak, selang: s, terlambat: s !== null && (jarak === null || jarak > s) }];
      }),
    ) as Record<KegiatanDinilai, StatusKegiatan>;
    hasil.set(id, {
      kegiatan,
      logTerakhir: t?.semua ?? null,
      jumlahTerlambat: KEGIATAN_DINILAI.filter((g) => kegiatan[g].terlambat).length,
    });
  }
  return hasil;
}

/* ------------------------------------------------------------------ */
/* Linimasa tahap satu blok                                            */
/* ------------------------------------------------------------------ */

const LABEL_TAHAP: Record<string, string> = {
  semai: "Semai",
  kesiapan_batang_bawah: "Kesiapan",
  sambung: "Sambung",
  monitoring: "Monitoring",
  seleksi: "Seleksi",
  distribusi: "Distribusi",
};
const URUTAN_TAHAP = Object.keys(LABEL_TAHAP);

export type RentangTahap = {
  tahap: string;
  label: string;
  dari: string;
  sampai: string;
  /** Bedeng yang punya catatan tahap ini. */
  bedeng: number;
};

export type LinimasaBlok = {
  tahap: RentangTahap[];
  /** Kematian per bulan kalender sepanjang linimasa: `[YYYY-MM, jumlah]`. */
  kematianBulanan: [string, number][];
  /** Tanggal kematian tercatat terakhir di blok; null bila belum ada. */
  kematianTerakhir: string | null;
};

/** Rentang tanggal tiap tahap di satu blok dan kematian per bulannya. */
export async function linimasaBlok(blokId: number): Promise<LinimasaBlok> {
  const [tahap, mati, terakhir] = await Promise.all([
    db.execute(sql`
      select c.tahap, min(c.tanggal_aktivitas)::text dari, max(c.tanggal_aktivitas)::text sampai,
        count(distinct c.bedeng_id)::int bedeng
      from catatan_tahap c join bedeng b on b.id = c.bedeng_id
      where b.blok_id = ${blokId}
      group by c.tahap
    `) as unknown as Promise<{ tahap: string; dari: string; sampai: string; bedeng: number }[]>,
    db.execute(sql`
      select to_char(k.tanggal_aktivitas, 'YYYY-MM') bulan, sum(k.jumlah)::int jumlah
      from kematian_bibit k join bedeng b on b.id = k.bedeng_id
      where b.blok_id = ${blokId}
      group by 1 order by 1
    `) as unknown as Promise<{ bulan: string; jumlah: number }[]>,
    db.execute(sql`
      select max(k.tanggal_aktivitas)::text t
      from kematian_bibit k join bedeng b on b.id = k.bedeng_id
      where b.blok_id = ${blokId}
    `) as unknown as Promise<{ t: string | null }[]>,
  ]);
  return {
    tahap: tahap
      .filter((t) => t.tahap in LABEL_TAHAP)
      .sort((a, b) => URUTAN_TAHAP.indexOf(a.tahap) - URUTAN_TAHAP.indexOf(b.tahap))
      .map((t) => ({ tahap: t.tahap, label: LABEL_TAHAP[t.tahap], dari: t.dari, sampai: t.sampai, bedeng: Number(t.bedeng) })),
    kematianBulanan: mati.map((m) => [m.bulan, Number(m.jumlah)]),
    kematianTerakhir: terakhir[0]?.t ?? null,
  };
}
