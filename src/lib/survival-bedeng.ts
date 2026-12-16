/**
 * Survival per bedeng dan riwayatnya — bahan peta bedeng (detail blok) dan
 * kurva populasi (detail bedeng).
 *
 * Basisnya SAMA dengan `survivalRate()` di kpi.ts: jumlah awal batch yang
 * disemai di bedeng itu dikurangi seluruh kematian tercatat pada bedeng.
 * Memakai basis lain (mis. catatan tahap semai) akan membuat angka peta dan
 * angka di Dashboard pemeriksa bisa berselisih untuk bedeng yang sama.
 */

import "server-only";
import { db } from "@/db";
import { sql } from "drizzle-orm";
import { ambilSetelan } from "./kpi";
import { bacaTargetSurvival, persenSurvival } from "./survival";

export type SurvivalBedeng = {
  bedengId: number;
  blokId: number;
  kodeBlok: string;
  nomor: string;
  aktif: boolean;
  /** `null` = jumlah disemai tidak diketahui (batch baseline) — bukan nol. */
  disemai: number | null;
  mati: number;
  hidup: number | null;
  persen: number | null;
  /** Tanggal semai batch paling awal di bedeng ini; null bila tak tercatat. */
  tanggalSemai: string | null;
};

type Eksekutor = Pick<typeof db, "execute">;

/**
 * Survival per bedeng, dikunci id bedeng — satu blok, atau seluruh persemaian
 * bila `blokId` dikosongkan. Urutannya mengikuti urutan blok lalu nomor bedeng.
 *
 * Bedeng yang punya lebih dari satu batch: jumlah awalnya dijumlah, dan bila
 * salah satunya tidak diketahui, seluruh bedeng dianggap tidak diketahui —
 * penyebut yang separuh diketahui akan menaikkan survival secara palsu.
 *
 * `cutoff` (tanggal aktivitas) mengikat KEDUA sisi rasio, sama dengan
 * `survivalRate()`: batch yang disemai sesudahnya tidak ikut, dan batch tanpa
 * tanggal semai tidak bisa ditempatkan sehingga bedengnya tidak diketahui.
 */
export async function survivalPerBedeng(
  opsi: { blokId?: number; cutoff?: string; eksekutor?: Eksekutor } = {},
): Promise<Map<number, SurvivalBedeng>> {
  const { blokId, cutoff, eksekutor = db } = opsi;
  const batchSah = cutoff
    ? sql`and (bt.tanggal_semai is null or bt.tanggal_semai <= ${cutoff})`
    : sql``;
  const tanpaTanggal = cutoff ? sql`or bt.tanggal_semai is null` : sql``;
  const rows = (await eksekutor.execute(sql`
    select
      b.id bedeng_id, b.blok_id, bl.kode kode_blok, b.nomor, b.aktif,
      (select case when count(*) = 0
                     or count(*) filter (where bt.jumlah_awal is null ${tanpaTanggal}) > 0
                   then null else sum(bt.jumlah_awal) end
         from batch bt where bt.bedeng_awal_id = b.id ${batchSah})::int  disemai,
      (select min(bt.tanggal_semai)::text from batch bt
        where bt.bedeng_awal_id = b.id ${batchSah})                     tanggal_semai,
      coalesce((select sum(k.jumlah) from kematian_bibit k
                 where k.bedeng_id = b.id
                   ${cutoff ? sql`and k.tanggal_aktivitas <= ${cutoff}` : sql``}), 0)::int  mati
    from bedeng b join blok bl on bl.id = b.blok_id
    ${blokId === undefined ? sql`` : sql`where b.blok_id = ${blokId}`}
    order by bl.urutan, bl.kode, b.nomor
  `)) as unknown as {
    bedeng_id: number; blok_id: number; kode_blok: string; nomor: string; aktif: boolean;
    disemai: number | null; mati: number; tanggal_semai: string | null;
  }[];

  const peta = new Map<number, SurvivalBedeng>();
  for (const r of rows) {
    const disemai = r.disemai === null ? null : Number(r.disemai);
    const mati = Number(r.mati);
    peta.set(Number(r.bedeng_id), {
      bedengId: Number(r.bedeng_id),
      blokId: Number(r.blok_id),
      kodeBlok: r.kode_blok,
      nomor: r.nomor,
      aktif: Boolean(r.aktif),
      disemai,
      mati,
      hidup: disemai === null ? null : Math.max(0, disemai - mati),
      persen: persenSurvival(disemai, mati),
      tanggalSemai: r.tanggal_semai,
    });
  }
  return peta;
}

export async function targetSurvival(): Promise<number> {
  return bacaTargetSurvival((await ambilSetelan()).target_survival);
}

/** Label pendek untuk penanda di atas kurva — label penuh terlalu panjang di ponsel. */
const LABEL_PENANDA: Record<string, string> = {
  kesiapan_batang_bawah: "Kesiapan",
  sambung: "Sambung",
  monitoring: "Monitoring",
  seleksi: "Seleksi",
  distribusi: "Distribusi",
};

export type TonggakKurva = { label: string; dari: string; sampai: string };
export type KematianKurva = { tanggal: string; jumlah: number; penyebab: string | null };

export type RiwayatSurvival = {
  disemai: number | null;
  tanggalSemai: string | null;
  kematian: KematianKurva[];
  tonggak: TonggakKurva[];
};

/**
 * Bahan kurva satu bedeng: titik awal (disemai), kematian per tanggal beserta
 * penyebabnya, dan rentang tanggal tiap milestone sebagai penanda.
 *
 * Kematian pada tanggal sama dijumlah menjadi satu anak tangga; penyebabnya
 * digabung supaya tidak ada yang hilang dari tooltip.
 */
export async function riwayatSurvivalBedeng(bedengId: number): Promise<RiwayatSurvival> {
  const [awal] = (await db.execute(sql`
    select
      case when count(*) = 0 or count(*) filter (where jumlah_awal is null) > 0
           then null else sum(jumlah_awal) end::int  disemai,
      min(tanggal_semai)::text                       tgl
    from batch where bedeng_awal_id = ${bedengId}
  `)) as unknown as { disemai: number | null; tgl: string | null }[];

  const kematian = (await db.execute(sql`
    select tanggal_aktivitas::text tanggal, sum(jumlah)::int jumlah,
      string_agg(distinct nullif(trim(penyebab), ''), '; ') penyebab
    from kematian_bibit where bedeng_id = ${bedengId}
    group by tanggal_aktivitas order by tanggal_aktivitas
  `)) as unknown as KematianKurva[];

  const tahap = (await db.execute(sql`
    select tahap::text tahap, min(tanggal_aktivitas)::text dari, max(tanggal_aktivitas)::text sampai
    from catatan_tahap
    where bedeng_id = ${bedengId} and tahap <> 'semai'
    group by tahap order by min(tanggal_aktivitas)
  `)) as unknown as { tahap: string; dari: string; sampai: string }[];

  // Tanggal semai dari batch; bila kosong, pakai catatan tahap semai.
  let tanggalSemai = awal?.tgl ?? null;
  if (!tanggalSemai) {
    const [s] = (await db.execute(sql`
      select min(tanggal_aktivitas)::text t from catatan_tahap
      where bedeng_id = ${bedengId} and tahap = 'semai'
    `)) as unknown as { t: string | null }[];
    tanggalSemai = s?.t ?? null;
  }

  return {
    disemai: awal?.disemai === null || awal?.disemai === undefined ? null : Number(awal.disemai),
    tanggalSemai,
    kematian: kematian.map((k) => ({ ...k, jumlah: Number(k.jumlah) })),
    tonggak: tahap.map((t) => ({ label: LABEL_PENANDA[t.tahap] ?? t.tahap, dari: t.dari, sampai: t.sampai })),
  };
}

/* ------------------------------------------------------------------ */
/* Kurva survival per blok — panel kecil di halaman Pemeliharaan       */
/* ------------------------------------------------------------------ */

export type KurvaBlok = {
  blokId: number;
  kode: string;
  nama: string | null;
  disemai: number;
  tanggalSemai: string;
  /** Kematian kumulatif per tanggal, naik: `[tanggal, kumulatif]`. */
  langkah: [string, number][];
};

/**
 * Survival tiap blok sepanjang waktu: (Σ disemai − Σ kematian s.d. t) ÷ Σ disemai.
 *
 * Hanya bedeng yang jumlah disemainya diketahui yang ikut, di KEDUA sisi —
 * kematian dari bedeng tanpa penyebut tidak boleh menurunkan kurva blok.
 */
export async function kurvaSurvivalPerBlok(): Promise<KurvaBlok[]> {
  const rows = (await db.execute(sql`
    with dikenal as (
      select bedeng_awal_id bedeng_id, sum(jumlah_awal)::bigint disemai, min(tanggal_semai) tgl
      from batch group by bedeng_awal_id
      having count(*) filter (where jumlah_awal is null) = 0
    ),
    per_blok as (
      select b.blok_id, sum(d.disemai)::bigint disemai, min(d.tgl)::text tgl
      from dikenal d join bedeng b on b.id = d.bedeng_id group by b.blok_id
    ),
    mati as (
      select b.blok_id, k.tanggal_aktivitas t, sum(k.jumlah)::int j
      from kematian_bibit k join dikenal d on d.bedeng_id = k.bedeng_id
      join bedeng b on b.id = k.bedeng_id
      group by b.blok_id, k.tanggal_aktivitas
    )
    select bl.id, bl.kode, bl.nama, p.disemai, p.tgl,
      coalesce((select json_agg(json_build_array(m.t::text, m.j) order by m.t)
                from mati m where m.blok_id = bl.id), '[]'::json)::text langkah
    from blok bl join per_blok p on p.blok_id = bl.id
    where bl.aktif and p.disemai > 0
    order by bl.urutan, bl.kode
  `)) as unknown as {
    id: number; kode: string; nama: string | null; disemai: number; tgl: string | null; langkah: string;
  }[];

  return rows
    .filter((r) => r.tgl)
    .map((r) => {
      let kum = 0;
      const langkah = (JSON.parse(r.langkah) as [string, number][]).map(
        ([t, j]) => [t, (kum += Number(j))] as [string, number],
      );
      return {
        blokId: Number(r.id), kode: r.kode, nama: r.nama,
        disemai: Number(r.disemai), tanggalSemai: r.tgl!, langkah,
      };
    });
}

/* ------------------------------------------------------------------ */
/* Penyebab kematian satu blok                                         */
/* ------------------------------------------------------------------ */

export type PenyebabKematian = { penyebab: string; jumlah: number; kejadian: number };

/**
 * Kematian satu blok per penyebab, terbesar dulu. Penyebab ditulis bebas,
 * jadi disamakan huruf kecil + spasi dirapikan; ejaan pertama yang ditemui
 * dipakai sebagai label. Penyebab kosong dikumpulkan sebagai "Tanpa keterangan".
 */
export async function penyebabKematianBlok(blokId: number): Promise<PenyebabKematian[]> {
  const rows = (await db.execute(sql`
    select
      coalesce(min(nullif(trim(k.penyebab), '')), 'Tanpa keterangan') penyebab,
      sum(k.jumlah)::int jumlah, count(*)::int kejadian
    from kematian_bibit k join bedeng b on b.id = k.bedeng_id
    where b.blok_id = ${blokId}
    group by lower(regexp_replace(coalesce(trim(k.penyebab), ''), '[[:space:]]+', ' ', 'g'))
    order by 2 desc
  `)) as unknown as PenyebabKematian[];
  return rows.map((r) => ({ ...r, jumlah: Number(r.jumlah), kejadian: Number(r.kejadian) }));
}

/* ------------------------------------------------------------------ */
/* Rasio lolos seleksi — pengganti sementara success rate sambung      */
/* ------------------------------------------------------------------ */

export type RasioLolosSeleksi = {
  disambung: number;
  layak: number;
  bedeng: number;
  persen: number | null;
};

/**
 * Σ layak (seleksi terbaru tiap bedeng) ÷ Σ disambung, pada bedeng yang punya
 * KEDUANYA. Bukan success rate sambung: kematian sesudah sambung dan bibit yang
 * ditolak seleksi ikut menurunkannya. Dipakai selama tahap monitoring belum
 * dicatat, dan diberi nama berbeda supaya tidak dibaca sebagai success rate.
 */
export async function rasioLolosSeleksi(): Promise<RasioLolosSeleksi> {
  const [r] = (await db.execute(sql`
    with sam as (
      select bedeng_id, sum(jumlah_disambung)::bigint d from catatan_tahap
      where tahap = 'sambung' group by bedeng_id having sum(jumlah_disambung) > 0
    ),
    sel as (
      select distinct on (bedeng_id) bedeng_id, jumlah_layak l from catatan_tahap
      where tahap = 'seleksi' and jumlah_layak is not null
      order by bedeng_id, tanggal_aktivitas desc, id desc
    )
    select coalesce(sum(sam.d), 0)::bigint disambung, coalesce(sum(sel.l), 0)::bigint layak,
      count(*)::int bedeng
    from sam join sel using (bedeng_id)
  `)) as unknown as { disambung: number; layak: number; bedeng: number }[];
  const disambung = Number(r?.disambung ?? 0);
  const layak = Number(r?.layak ?? 0);
  return {
    disambung, layak, bedeng: Number(r?.bedeng ?? 0),
    persen: disambung > 0 ? (layak / disambung) * 100 : null,
  };
}
