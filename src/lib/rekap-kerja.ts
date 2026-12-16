/** Rekap rentang bebas. Laporan kerja live, bukan snapshot/dokumen resmi. */
import "server-only";
import { db } from "@/db";
import { sql } from "drizzle-orm";
import { komposisiSemuaBedeng } from "@/lib/komposisi-bedeng";
import { KEADAAN, type Keadaan } from "@/lib/keadaan-bedeng";

export type FilterRekap = {
  jenis: "produksi" | "pemeliharaan";
  mulai: string;
  selesai: string;
  blok: string | null;
};

export class FilterRekapTidakSah extends Error {
  constructor(pesan: string) { super(pesan); this.name = "FilterRekapTidakSah"; }
}

/** WITA eksplisit, tidak bergantung TZ host; injectable untuk uji kalender. */
export function hariIniRekap(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Makassar", year: "numeric", month: "2-digit", day: "2-digit",
  }).format(now);
}

export function parseFilterRekap(q: URLSearchParams, hari = hariIniRekap()): FilterRekap {
  const sah = new Set(["jenis", "mulai", "selesai", "blok", "html", "lampiran"]);
  for (const k of q.keys()) {
    if (!sah.has(k)) throw new FilterRekapTidakSah(`Parameter ${k} tidak didukung.`);
    if (q.getAll(k).length !== 1) throw new FilterRekapTidakSah(`Parameter ${k} tidak sah (berulang).`);
  }
  const jenis = q.get("jenis") ?? "produksi";
  if (jenis !== "produksi" && jenis !== "pemeliharaan") throw new FilterRekapTidakSah("Jenis rekap tidak sah.");
  const mulai = q.get("mulai") ?? `${hari.slice(0, 7)}-01`;
  const selesai = q.get("selesai") ?? hari;
  for (const tanggal of [mulai, selesai]) {
    const d = new Date(`${tanggal}T00:00:00Z`);
    if (!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(tanggal) || tanggal < "0001-01-01" ||
        Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== tanggal || tanggal > hari) {
      throw new FilterRekapTidakSah("Tanggal tidak sah: gunakan tanggal kalender nyata, bukan masa depan.");
    }
  }
  if (mulai > selesai) throw new FilterRekapTidakSah("Periode tidak sah: mulai harus sebelum atau sama dengan selesai.");
  const blok = q.get("blok") || null;
  if (blok !== null && !/^[A-Z0-9][A-Z0-9_-]{0,7}$/.test(blok)) throw new FilterRekapTidakSah("Kode blok tidak sah.");
  if (q.has("html") && q.get("html") !== "1") throw new FilterRekapTidakSah("Parameter html tidak sah.");
  if (q.has("lampiran") && q.get("lampiran") !== "1") throw new FilterRekapTidakSah("Parameter lampiran tidak sah.");
  return { jenis, mulai, selesai, blok };
}

/**
 * Opsi tampilan dokumen, terpisah dari filter data: lampiran rincian (baris
 * harian, per bedeng, catatan sumber) hanya ikut bila diminta. Tanpa lampiran
 * dokumen berisi ringkasan + rincian per klon, cukup untuk dibaca pimpinan.
 */
export type OpsiDokumenRekap = { lampiran: boolean };
export function opsiDokumenRekap(q: URLSearchParams): OpsiDokumenRekap {
  return { lampiran: q.get("lampiran") === "1" };
}

const nolKeadaan = () => Object.fromEntries(KEADAAN.map(k => [k, 0])) as Record<Keadaan, number>;
export function nolProduksi() {
  return { bedeng: 0, tanpaCatatan: 0, semaiPeriode: 0, sambungPeriode: 0,
    semaiKumulatif: 0, sambungKumulatif: 0, kematianPeriode: 0, hidup: 0,
    tersalur: 0, selisih: 0, baseline: 0, keadaan: nolKeadaan() };
}
export type AngkaProduksi = ReturnType<typeof nolProduksi>;
export type BarisProduksi = AngkaProduksi & { blok: string; klon: string | null; janggal: string[] };
export type BlokRekap = { id: number; kode: string; nama: string | null };
export type CatatanRekap = { blok: string; bedeng: string; tanggal: string; sumber: string; catatan: string | null; selisih: boolean };
export const KEGIATAN_REKAP = ['siram', 'pupuk', 'penyiangan', 'hama', 'pemangkasan'] as const;
export type KegiatanRekap = typeof KEGIATAN_REKAP[number];
export type RincianKegiatan = Record<KegiatanRekap, boolean> & { id: number; blok: string; tanggal: string; sumber: string; nomorForm: string | null; catatan: string | null };
export type RincianKematian = { id: number; blok: string; bedeng: string; tanggal: string; jumlah: number; sumber: string; penyebab: string | null };
export type BarisPemeliharaan = Record<KegiatanRekap, number> & { blok: string; hariTercatat: number; hariTanpaCatatan: number; kematian: number; kejadianKematian: number; baseline: number };
export type DataRekapKerja = Awaited<ReturnType<typeof susunRekapKerja>>;

/** Semua SELECT, termasuk formula komposisi lama, memakai snapshot MVCC yang sama. */
export async function susunRekapKerja(filter: FilterRekap, koneksi: typeof db = db, now = new Date()) {
  // Tolak koersi objek/array dan blok kosong: service langsung hanya menerima null untuk semua blok.
  if (!filter || typeof filter !== 'object' || Array.isArray(filter) ||
      typeof filter.jenis !== 'string' || typeof filter.mulai !== 'string' || typeof filter.selesai !== 'string' ||
      (filter.blok !== null && (typeof filter.blok !== 'string' || filter.blok.length === 0))) {
    throw new FilterRekapTidakSah('Filter rekap tidak sah.');
  }
  // Validasi juga pemanggil service langsung, bukan hanya URL route.
  const f = parseFilterRekap(new URLSearchParams({ jenis: filter.jenis, mulai: filter.mulai,
    selesai: filter.selesai, ...(filter.blok === null ? {} : { blok: filter.blok }) }), hariIniRekap(now));
  return koneksi.transaction(async tx => {
    const daftarBlok = await tx.execute(sql`select id, kode, nama from blok order by urutan, kode`) as unknown as BlokRekap[];
    if (f.blok !== null && !daftarBlok.some(b => b.kode === f.blok)) throw new FilterRekapTidakSah(`Blok ${f.blok} tidak dikenal.`);
    const batasBlok = f.blok === null ? sql`` : sql`and bl.kode = ${f.blok}`;
    // Subkueri terpisah untuk aliran dan kematian: tidak ada join pengganda kejadian.
    const beds = await tx.execute(sql`
      select b.id, b.nomor, bl.kode blok,
        coalesce(
          (select case when count(distinct coalesce(ct.klon_entres_id, -1)) = 1 then max(mv.nama) end
           from catatan_tahap ct left join master_varietas mv on mv.id = ct.klon_entres_id
           where ct.bedeng_id = b.id and ct.tahap = 'sambung' and ct.tanggal_aktivitas <= ${f.selesai}),
          -- Bedeng seedling (tanpa catatan sambung): varietasnya batang bawah bedeng itu sendiri, mis. F1 Hybrida.
          (select mv.nama from master_varietas mv
           where mv.id = b.klon_entres_id and mv.tipe = 'batang_bawah'
             and not exists (select 1 from catatan_tahap ct where ct.bedeng_id = b.id and ct.tahap = 'sambung'))
        ) klon,
        (select count(distinct coalesce(ct.klon_entres_id, -1)) > 1 from catatan_tahap ct
         where ct.bedeng_id = b.id and ct.tahap = 'sambung' and ct.tanggal_aktivitas <= ${f.selesai}) campur,
        coalesce((select sum(jumlah_masuk) from catatan_tahap where bedeng_id=b.id and tahap='semai' and tanggal_aktivitas between ${f.mulai} and ${f.selesai}),0)::int semai_periode,
        coalesce((select sum(jumlah_masuk) from catatan_tahap where bedeng_id=b.id and tahap='semai' and tanggal_aktivitas <= ${f.selesai}),0)::int semai_kumulatif,
        coalesce((select sum(jumlah) from kematian_bibit where bedeng_id=b.id and tanggal_aktivitas between ${f.mulai} and ${f.selesai}),0)::int mati,
        (select count(*)::int from catatan_tahap where bedeng_id=b.id and sumber_data='baseline' and tanggal_aktivitas <= ${f.selesai}) baseline
      from bedeng b join blok bl on bl.id=b.blok_id where 1=1 ${batasBlok}
      order by bl.urutan, bl.kode, b.nomor
    `) as unknown as { id: number; nomor: string; blok: string; klon: string | null; campur: boolean; semai_periode: number; semai_kumulatif: number; mati: number; baseline: number }[];
    const komposisi = await komposisiSemuaBedeng(f.selesai, tx);
    const groups = new Map<string, BarisProduksi>();
    for (const b of beds) {
      const key = JSON.stringify([b.blok, b.klon]);
      let r = groups.get(key);
      if (!r) { r = { ...nolProduksi(), blok: b.blok, klon: b.klon, janggal: [] }; groups.set(key, r); }
      const k = komposisi.get(b.id)!;
      r.bedeng++; r.tanpaCatatan += Number(k.keadaan === null);
      r.semaiPeriode += b.semai_periode;
      r.semaiKumulatif += b.semai_kumulatif;
      r.kematianPeriode += b.mati; r.baseline += b.baseline;
      r.hidup += k.hidup ?? 0; r.tersalur += k.tersalur; r.selisih += Number(k.adaSelisih);
      for (const state of KEADAAN) r.keadaan[state] += k.keadaan?.[state] ?? 0;
      r.janggal.push(...k.janggal.map(p => `Bedeng ${b.nomor}: ${p}`));
      if (b.campur) r.janggal.push(`Bedeng ${b.nomor}: beberapa klon tercatat; stok tidak dapat diatribusikan ke satu klon.`);
    }
    // Aliran sambung tetap menurut klon pada kejadian. Stok bedeng multi-klon tidak dibagi dengan proporsi rekaan.
    const aliran = await tx.execute(sql`
      select bl.kode blok, mv.nama klon,
        coalesce(sum(c.jumlah_disambung) filter(where c.tanggal_aktivitas >= ${f.mulai}),0)::int periode,
        coalesce(sum(c.jumlah_disambung),0)::int kumulatif
      from catatan_tahap c join bedeng b on b.id=c.bedeng_id join blok bl on bl.id=b.blok_id
      left join master_varietas mv on mv.id=c.klon_entres_id
      where c.tahap='sambung' and c.tanggal_aktivitas <= ${f.selesai} ${batasBlok}
      group by bl.kode, mv.nama order by bl.kode, mv.nama nulls last
    `) as unknown as { blok: string; klon: string | null; periode: number; kumulatif: number }[];
    for (const a of aliran) {
      const key = JSON.stringify([a.blok, a.klon]);
      let r = groups.get(key);
      if (!r) { r = { ...nolProduksi(), blok: a.blok, klon: a.klon, janggal: [] }; groups.set(key, r); }
      r.sambungPeriode += a.periode; r.sambungKumulatif += a.kumulatif;
    }
    const produksi = [...groups.values()];
    const totalProduksi = nolProduksi();
    for (const r of produksi) {
      for (const key of Object.keys(totalProduksi) as (keyof AngkaProduksi)[]) {
        if (key === 'keadaan') for (const state of KEADAAN) totalProduksi.keadaan[state] += r.keadaan[state];
        else totalProduksi[key] += r[key];
      }
    }
    const catatan = await tx.execute(sql`
      select bl.kode blok, b.nomor bedeng, c.tanggal_aktivitas::text tanggal,
        c.sumber_data sumber, c.catatan, c.selisih_belum_dijelaskan selisih
      from catatan_tahap c join bedeng b on b.id=c.bedeng_id join blok bl on bl.id=b.blok_id
      where c.tanggal_aktivitas <= ${f.selesai} and (c.sumber_data='baseline' or c.selisih_belum_dijelaskan)
      ${batasBlok} order by bl.urutan, bl.kode, b.nomor, c.tanggal_aktivitas, c.id
    `) as unknown as CatatanRekap[];
    const rincianKegiatan = await tx.execute(sql`
      select l.id, bl.kode blok, l.tanggal_aktivitas::text tanggal, l.sumber_data sumber,
        l.nomor_form "nomorForm", l.catatan, l.siram, l.pupuk, l.penyiangan, l.hama, l.pemangkasan
      from log_pemeliharaan l join blok bl on bl.id=l.blok_id
      where l.tanggal_aktivitas between ${f.mulai} and ${f.selesai} ${batasBlok}
      order by bl.urutan, bl.kode, l.tanggal_aktivitas, l.id
    `) as unknown as RincianKegiatan[];
    const rincianKematian = await tx.execute(sql`
      select k.id, bl.kode blok, b.nomor bedeng, k.tanggal_aktivitas::text tanggal,
        k.jumlah, k.sumber_data sumber, k.penyebab
      from kematian_bibit k join bedeng b on b.id=k.bedeng_id join blok bl on bl.id=b.blok_id
      where k.tanggal_aktivitas between ${f.mulai} and ${f.selesai} ${batasBlok}
      order by bl.urutan, bl.kode, k.tanggal_aktivitas, b.nomor, k.id
    `) as unknown as RincianKematian[];
    const hariPeriode = (Date.parse(`${f.selesai}T00:00:00Z`) - Date.parse(`${f.mulai}T00:00:00Z`)) / 86400000 + 1;
    const pemeliharaan: BarisPemeliharaan[] = daftarBlok.filter(b => f.blok === null || b.kode === f.blok).map(b => {
      const logs = rincianKegiatan.filter(l => l.blok === b.kode);
      const deaths = rincianKematian.filter(k => k.blok === b.kode);
      const hariTercatat = new Set(logs.map(l => l.tanggal)).size;
      return { blok: b.kode, hariTercatat, hariTanpaCatatan: hariPeriode - hariTercatat,
        siram: logs.filter(l => l.siram).length, pupuk: logs.filter(l => l.pupuk).length,
        penyiangan: logs.filter(l => l.penyiangan).length, hama: logs.filter(l => l.hama).length,
        pemangkasan: logs.filter(l => l.pemangkasan).length,
        kematian: deaths.reduce((n, k) => n + k.jumlah, 0), kejadianKematian: deaths.length,
        baseline: logs.filter(l => l.sumber === 'baseline').length + deaths.filter(k => k.sumber === 'baseline').length };
    });
    const setelan = await tx.execute(sql`
      select kunci, nilai from pengaturan where kunci in ('nama_kontraktor', 'target_salur_kontrak', 'proyeksi_capaian')
    `) as unknown as { kunci: string; nilai: string }[];
    const nilaiSetelan = (k: string) => setelan.find(s => s.kunci === k)?.nilai ?? null;
    const angkaSetelan = (k: string) => { const v = Number(nilaiSetelan(k)); return Number.isFinite(v) && v > 0 ? v : null; };
    const penandaTangan = await tx.execute(sql`
      select p.nama, p.jabatan, bl.kode blok from master_personel p left join blok bl on bl.id=p.blok_id
      where p.aktif and (p.jabatan='manager' or (p.jabatan='supervisor' ${f.blok === null ? sql`` : sql`and bl.kode=${f.blok}`}))
      order by p.jabatan, bl.urutan, bl.kode, p.id
    `) as unknown as { nama: string; jabatan: string; blok: string | null }[];
    return { filter: f, dibuatPada: now.toISOString(), daftarBlok, produksi, totalProduksi, catatan,
      pemeliharaan, rincianKegiatan, rincianKematian, kontraktor: nilaiSetelan('nama_kontraktor'), penandaTangan,
      target: angkaSetelan('target_salur_kontrak'), proyeksi: angkaSetelan('proyeksi_capaian') };
  }, { isolationLevel: 'repeatable read', accessMode: 'read only' });
}
