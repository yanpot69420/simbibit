/**
 * Mesin perhitungan KPI — dipakai bersama oleh laporan mingguan (#11),
 * dashboard KPI + corong (#12), dan dashboard pemeriksa (#13).
 *
 * Prinsip yang dijaga di sini (PRD §9, Rencana §6):
 *   - Success rate agregat dihitung TERTIMBANG (Σ berhasil ÷ Σ disambung),
 *     bukan rata-rata persen antar bedeng. Kedua angka disediakan agar
 *     perbedaannya bisa ditampilkan dan diaudit.
 *   - Survival rate HANYA untuk batch pasca go-live yang jumlah semainya
 *     diketahui. Batch baseline dikembalikan sebagai "tidak tersedia",
 *     bukan angka karangan.
 *   - Pembagi nol tidak pernah menghasilkan angka — dikembalikan `null`.
 *   - Semua agregat menerima `cutoff` (tanggal aktivitas) agar laporan
 *     mingguan bisa dibekukan pada satu tanggal (snapshot, PRD §9.2).
 */

import "server-only";
import { db } from "@/db";
import { pengaturan } from "@/db/schema";
import { sql } from "drizzle-orm";

/** Persen satu angka; `null` bila penyebut nol/absen (bukan 0%). */
export function persenNum(pembilang: number, penyebut: number): number | null {
  if (!penyebut) return null;
  return (pembilang / penyebut) * 100;
}

const NAMA_KABUPATEN: Record<string, string> = {
  buton_utara: "Buton Utara",
  buton: "Buton",
  kabaena: "Kabaena",
};
export const labelKabupaten = (k: string) => NAMA_KABUPATEN[k] ?? k;

/** Fragmen `and ct.tanggal_aktivitas <= cutoff`, atau kosong bila tak ada cutoff. */
function cut(cutoff?: string) {
  return cutoff ? sql`and ct.tanggal_aktivitas <= ${cutoff}` : sql``;
}
const num = (v: unknown) => Number(v ?? 0);

export async function ambilSetelan(): Promise<Record<string, string>> {
  const rows = await db.select().from(pengaturan);
  return Object.fromEntries(rows.map((r) => [r.kunci, r.nilai]));
}

/* ------------------------------------------------------------------ */
/* Corong (funnel) — angka aktual per tahap                            */
/* ------------------------------------------------------------------ */

export type Corong = {
  populasi: number;
  siapSambung: number;
  disambung: number;
  berhasil: number;
  lolosSeleksi: number;
  siapSalur: number; // stok tersedia = lolos seleksi − teralokasi BAST
  tersalur: number;
};

export async function corong(cutoff?: string): Promise<Corong> {
  // Populasi = jumlah pada milestone PALING AWAL tiap bedeng (semai untuk
  // bedeng ber-semai; kesiapan batang bawah untuk bedeng baseline yang
  // masuk sistem sudah sebagai batang bawah). Menjumlah "titik masuk" tiap
  // bedeng, bukan menjumlah seluruh milestone, agar tidak berganda.
  const populasiRows = await db.execute(sql`
    with awal as (
      select distinct on (bedeng_id) jumlah_masuk jm
      from catatan_tahap ct
      where jumlah_masuk is not null ${cut(cutoff)}
      order by bedeng_id, tanggal_aktivitas asc,
        array_position(
          array['semai','kesiapan_batang_bawah','sambung','monitoring','seleksi','distribusi']::text[],
          tahap::text)
    )
    select coalesce(sum(jm),0)::int populasi from awal
  `);

  const tahapRows = await db.execute(sql`
    select
      coalesce(sum(jumlah_siap)      filter (where tahap='kesiapan_batang_bawah'),0)::int siap_sambung,
      coalesce(sum(jumlah_disambung) filter (where tahap='sambung'),0)::int              disambung,
      coalesce(sum(jumlah_berhasil)  filter (where tahap='monitoring'),0)::int           berhasil,
      coalesce(sum(jumlah_layak)     filter (where tahap='seleksi'),0)::int              lolos_seleksi
    from catatan_tahap ct where 1=1 ${cut(cutoff)}
  `);

  const alokasiRows = await db.execute(sql`
    select coalesce(sum(a.jumlah),0)::int teralokasi
    from alokasi_bast a join bast b on b.id=a.bast_id
    where b.status <> 'batal' ${cutoff ? sql`and b.tanggal <= ${cutoff}` : sql``}
  `);

  const tersalurRows = await db.execute(sql`
    select coalesce(sum(total_jumlah),0)::int tersalur
    from bast where status='terbit' ${cutoff ? sql`and tanggal <= ${cutoff}` : sql``}
  `);

  const lolosSeleksi = num(tahapRows[0]?.lolos_seleksi);
  const teralokasi = num(alokasiRows[0]?.teralokasi);
  return {
    populasi: num(populasiRows[0]?.populasi),
    siapSambung: num(tahapRows[0]?.siap_sambung),
    disambung: num(tahapRows[0]?.disambung),
    berhasil: num(tahapRows[0]?.berhasil),
    lolosSeleksi,
    siapSalur: Math.max(0, lolosSeleksi - teralokasi),
    tersalur: num(tersalurRows[0]?.tersalur),
  };
}

/* ------------------------------------------------------------------ */
/* Success rate sambung — tertimbang, per klon, + kontras rata-rata    */
/* ------------------------------------------------------------------ */

export type SuccessRate = {
  disambung: number;
  berhasil: number;
  /** Σ berhasil ÷ Σ disambung (angka RESMI, PRD §9). */
  agregatTertimbang: number | null;
  /** Rata-rata persen antar bedeng — DISEDIAKAN HANYA sebagai kontras. */
  rataRataPersen: number | null;
  bedengTerukur: number;
  perKlon: {
    klon: string;
    disambung: number;
    berhasil: number;
    persen: number | null;
  }[];
};

export async function successRate(cutoff?: string): Promise<SuccessRate> {
  // Pasangkan sambung dengan monitoring pada bedeng yang sama — tetapi
  // AGREGASIKAN MASING-MASING PER BEDENG LEBIH DULU.
  //
  // Versi sebelumnya menjoin kedua tahap secara langsung. Begitu satu bedeng
  // punya lebih dari satu catatan monitoring (monitoring susulan — kejadian
  // yang justru diantisipasi di `milestone.ts`), join itu menghasilkan
  // perkalian silang: `jumlah_disambung` yang sama ikut terhitung sekali per
  // baris monitoring. Satu bedeng dengan 100 disambung dan monitoring 80 + 5
  // tampil sebagai 200 disambung / 85 berhasil = 42,5%, bukan 85% —
  // dan angka itu ikut dibekukan ke snapshot laporan mingguan.
  //
  // Dengan meringkas tiap tahap menjadi satu baris per bedeng, join di bawah
  // dijamin 1:1. Penjumlahan (bukan "ambil yang terakhir") dipilih agar
  // sejalan dengan `corong()` dan `aktivitasPekan()` yang juga menjumlahkan
  // seluruh catatan.
  const rows = await db.execute(sql`
    with s as (
      select
        bedeng_id,
        sum(jumlah_disambung)::int d,
        -- Klon diambil dari catatan sambung terbaru; invariant PRD §7.1
        -- menjamin satu bedeng satu klon, ini sekadar penentu yang pasti.
        (array_agg(klon_entres_id order by tanggal_aktivitas desc, id desc))[1] klon_id
      from catatan_tahap ct
      where tahap='sambung' and jumlah_disambung is not null ${cut(cutoff)}
      group by bedeng_id
    ),
    mo as (
      select bedeng_id, sum(jumlah_berhasil)::int b
      from catatan_tahap ct
      where tahap='monitoring' and jumlah_berhasil is not null ${cut(cutoff)}
      group by bedeng_id
    )
    select coalesce(v.nama,'(tanpa klon)') klon, s.d, mo.b
    from s
    join mo on mo.bedeng_id = s.bedeng_id
    left join master_varietas v on v.id = s.klon_id
  `);

  let sumD = 0,
    sumB = 0,
    sumPersen = 0,
    n = 0;
  const perKlon = new Map<string, { d: number; b: number }>();
  for (const r of rows as unknown as { klon: string; d: number; b: number }[]) {
    const d = num(r.d),
      b = num(r.b);
    if (d <= 0) continue; // pembagi nol tidak ikut rata-rata persen
    sumD += d;
    sumB += b;
    sumPersen += (b / d) * 100;
    n++;
    const k = perKlon.get(r.klon) ?? { d: 0, b: 0 };
    k.d += d;
    k.b += b;
    perKlon.set(r.klon, k);
  }

  return {
    disambung: sumD,
    berhasil: sumB,
    agregatTertimbang: persenNum(sumB, sumD),
    rataRataPersen: n ? sumPersen / n : null,
    bedengTerukur: n,
    perKlon: [...perKlon.entries()]
      .map(([klon, v]) => ({
        klon,
        disambung: v.d,
        berhasil: v.b,
        persen: persenNum(v.b, v.d),
      }))
      .sort((a, b) => b.disambung - a.disambung),
  };
}

/* ------------------------------------------------------------------ */
/* Survival rate — hanya batch form dengan jumlah semai diketahui       */
/* ------------------------------------------------------------------ */

export type Survival = {
  batchTerhitung: number;
  disemai: number;
  hidup: number;
  persen: number | null;
  /** Batch yang survival-nya "tidak tersedia" (baseline / semai tak diketahui). */
  takTersedia: number;
};

export async function survivalRate(cutoff?: string): Promise<Survival> {
  /*
   * Hidup terkini = jumlah semai − Σ kematian tercatat pada bedeng.
   *
   * Cutoff mengikat KEDUA sisi rasio. Versi sebelumnya hanya memasangnya pada
   * kematian sementara himpunan batch diambil seluruhnya, sehingga laporan
   * mingguan bisa memuat batch yang baru disemai SETELAH cutoff pada
   * penyebutnya sedangkan kematiannya belum ikut — angkanya campur periode dan
   * melanggar aturan "cutoff memakai tanggal aktivitas" (PRD §9.2).
   *
   * Klasifikasi dikerjakan di TypeScript, bukan tiga kueri berkondisi: jumlah
   * batch di sini ratusan, dan aturan "tersedia / tidak tersedia / belum ada"
   * lebih mudah diaudit sebagai satu blok yang terbaca berurutan.
   */
  /*
   * `::text` bukan hiasan. `db.execute` mengembalikan baris MENTAH dari
   * postgres.js tanpa pemetaan tipe Drizzle, dan driver itu menerjemahkan
   * kolom `date` menjadi objek Date. Tanpa cast, `tgl > cutoff` membandingkan
   * Date dengan string — hasilnya selalu false, dan penyaringan cutoff yang
   * baru saja diperbaiki mati diam-diam tanpa satu pun galat.
   */
  const rows = await db.execute(sql`
    select
      bt.jumlah_awal          awal,
      bt.tanggal_semai::text  tgl,
      coalesce((
        select sum(k.jumlah) from kematian_bibit k
        where k.bedeng_id = bt.bedeng_awal_id
          ${cutoff ? sql`and k.tanggal_aktivitas <= ${cutoff}` : sql``}
      ),0) mati
    from batch bt
  `);

  let disemai = 0,
    hidup = 0,
    batchTerhitung = 0,
    takTersedia = 0;

  for (const r of rows as unknown as {
    awal: number | null;
    tgl: string | null;
    mati: number;
  }[]) {
    // Belum ada pada tanggal cutoff — bukan "tidak tersedia", memang belum
    // terjadi. Tidak boleh muncul di sisi mana pun.
    if (cutoff && r.tgl && r.tgl > cutoff) continue;

    const awal = r.awal === null ? null : num(r.awal);

    // Jumlah semai tak diketahui (batch baseline) atau nol — survival tidak
    // terdefinisi. Ditandai, bukan diisi angka karangan (PRD §9).
    if (awal === null || awal <= 0) {
      takTersedia++;
      continue;
    }

    // Jumlah semai diketahui tetapi tanggalnya tidak: dalam laporan bercutoff,
    // batch itu tidak bisa ditempatkan pada rentang waktu mana pun, jadi ia
    // ikut ditandai daripada dimasukkan ke rasio yang salah periode.
    if (cutoff && !r.tgl) {
      takTersedia++;
      continue;
    }

    disemai += awal;
    hidup += Math.max(0, awal - num(r.mati));
    batchTerhitung++;
  }

  return {
    batchTerhitung,
    disemai,
    hidup,
    persen: persenNum(hidup, disemai),
    takTersedia,
  };
}

/* ------------------------------------------------------------------ */
/* Realisasi penyaluran vs target kontrak                              */
/* ------------------------------------------------------------------ */

export type Realisasi = {
  target: number;
  tersalur: number;
  persen: number | null;
  perKabupaten: { kabupaten: string; label: string; target: number; tersalur: number }[];
  perKelompok: {
    nama: string;
    kabupaten: string;
    label: string;
    target: number;
    tersalur: number;
  }[];
};

export async function realisasi(cutoff?: string): Promise<Realisasi> {
  const setelan = await ambilSetelan();
  const target = num(setelan.target_salur_kontrak);
  const cutBast = cutoff ? sql`and b.status='terbit' and b.tanggal <= ${cutoff}` : sql`and b.status='terbit'`;

  const rows = await db.execute(sql`
    select
      k.id, k.nama, k.kabupaten,
      k.target_alokasi target,
      coalesce((
        select sum(b.total_jumlah) from bast b
        where b.kelompok_tani_id = k.id ${cutBast}
      ),0)::int tersalur
    from kelompok_tani k
    order by k.kabupaten, k.nama
  `);

  const perKelompok = (rows as unknown as {
    nama: string;
    kabupaten: string;
    target: number;
    tersalur: number;
  }[]).map((r) => ({
    nama: r.nama,
    kabupaten: r.kabupaten,
    label: labelKabupaten(r.kabupaten),
    target: num(r.target),
    tersalur: num(r.tersalur),
  }));

  const perKabMap = new Map<string, { target: number; tersalur: number }>();
  for (const k of perKelompok) {
    const e = perKabMap.get(k.kabupaten) ?? { target: 0, tersalur: 0 };
    e.target += k.target;
    e.tersalur += k.tersalur;
    perKabMap.set(k.kabupaten, e);
  }
  const tersalur = perKelompok.reduce((s, k) => s + k.tersalur, 0);

  return {
    target,
    tersalur,
    persen: persenNum(tersalur, target),
    perKabupaten: [...perKabMap.entries()].map(([kabupaten, v]) => ({
      kabupaten,
      label: labelKabupaten(kabupaten),
      ...v,
    })),
    perKelompok,
  };
}

/* ------------------------------------------------------------------ */
/* Proyeksi capaian (Lampiran B) — pembatas: kapasitas penyambungan     */
/* ------------------------------------------------------------------ */

export type Proyeksi = {
  kapasitasSambungMinggu: number;
  jendelaMinggu: number;
  tersambungProyeksi: number;
  yieldPersen: number;
  baselineSiapSalur: number;
  /** Capaian realistis s.d. Desember — dibandingkan target di dashboard corong. */
  proyeksiCapaian: number;
  target: number;
  selisihTarget: number;
};

/**
 * Proyeksi mengikuti hitungan tangan Lampiran B §19:
 *   kapasitas/minggu = penyambung × laju × hari kerja      (60×300×6 = 108.000)
 *   tersambung       = kapasitas/minggu × jendela minggu   (×14      = 1.512.000)
 *   proyeksi capaian = tersambung × yield + baseline siap salur
 *                    = 1.512.000 × 0,85 + 100.000 ≈ 1,39 juta
 *
 * `baselineSiapSalur` diambil dari stok siap salur aktual bila diberikan
 * (kohort 100 rb yang sudah selesai sebelum jendela sambung).
 */
export async function proyeksi(baselineSiapSalur = 0): Promise<Proyeksi> {
  const s = await ambilSetelan();
  const penyambung = num(s.jumlah_penyambung) || 60;
  const laju = num(s.laju_sambung_per_orang) || 300;
  const hariKerja = num(s.hari_kerja_per_minggu) || 6;
  const jendelaMinggu = num(s.jendela_sambung_minggu) || 14;
  const yieldRasio = Number(s.yield_keseluruhan) || 0.85;
  const target = num(s.target_salur_kontrak) || 2_000_000;

  const kapasitasSambungMinggu = penyambung * laju * hariKerja;
  const tersambungProyeksi = kapasitasSambungMinggu * jendelaMinggu;
  const proyeksiCapaian = Math.round(tersambungProyeksi * yieldRasio + baselineSiapSalur);

  return {
    kapasitasSambungMinggu,
    jendelaMinggu,
    tersambungProyeksi,
    yieldPersen: yieldRasio * 100,
    baselineSiapSalur,
    proyeksiCapaian,
    target,
    selisihTarget: proyeksiCapaian - target,
  };
}
