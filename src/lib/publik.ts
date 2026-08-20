/**
 * Angka yang boleh dilihat TANPA MASUK.
 *
 * Modul ini sengaja berdiri sendiri dan TIDAK memakai ulang `kpi.ts` maupun
 * `komposisi-bedeng.ts` secara langsung untuk membentuk keluarannya. Fungsi di
 * sana membawa target per kelompok tani, nama penerima, dan realisasi kontrak;
 * bila halaman publik memanggilnya lalu memilih sebagian di layar, penambahan
 * kolom di kemudian hari akan ikut terbawa tanpa siapa pun menyadarinya.
 * Di sini setiap kolom yang keluar disebut satu per satu — apa yang tidak
 * tertulis di `RingkasPublik` tidak akan pernah sampai ke pengunjung.
 *
 * YANG SENGAJA TIDAK ADA, dan alasannya:
 *   - Target kontrak dan persen realisasi. Keputusan pemilik data; angka itu
 *     memperlihatkan posisi kontrak terhadap targetnya.
 *   - Nama kelompok tani beserta alokasinya. Data penerima bantuan.
 *   - Nomor BAST, ketua penerima, saksi. Nama orang pada dokumen serah terima.
 *   - Nomor DO, pemasok, personel, dan rincian per bedeng.
 */

import "server-only";
import { unstable_cache } from "next/cache";
import { db } from "@/db";
import { sql } from "drizzle-orm";
import { KEADAAN, type Keadaan } from "./keadaan-bedeng";
import { komposisiPersemaian } from "./komposisi-bedeng";
import { hariIni } from "./utils";
import type { DataLaporan } from "./laporan-mingguan";

export type RingkasPublik = {
  /** Tanggal yang diwakili angka di bawah — selalu ditampilkan. */
  tanggalAcuan: string;
  /** true bila angkanya diambil dari laporan mingguan yang sudah dibekukan. */
  dariSnapshot: boolean;
  totalBibit: number;
  keadaan: Record<Keadaan, number>;
  tersalur: number;
  jumlahBlok: number;
  jumlahBedeng: number;
  /** Nama klon entres yang dipakai; tanpa jumlah per klon. */
  klon: string[];
};

const nolKeadaan = () =>
  Object.fromEntries(KEADAAN.map((k) => [k, 0])) as Record<Keadaan, number>;

/**
 * Angka publik diambil dari SNAPSHOT laporan mingguan terakhir bila ada.
 *
 * Alasannya bukan kinerja melainkan kesesuaian: angka yang dilihat umum
 * sebaiknya sama persis dengan yang sudah diserahkan ke PPK. Angka live
 * berubah setiap kali operator menyimpan, dan halaman publik yang menyebut
 * angka berbeda dari laporan resmi pekan itu akan dianggap yang keliru.
 *
 * Sebelum laporan pertama pernah dicetak, snapshot belum ada — halaman tetap
 * harus bisa tampil, jadi ia jatuh ke angka live. Bedanya tidak disembunyikan:
 * `tanggalAcuan` dan `dariSnapshot` ikut dikembalikan supaya layar bisa
 * menyebut angka itu mewakili tanggal berapa.
 */
async function susunRingkasPublik(): Promise<RingkasPublik> {
  const [struktur] = (await db.execute(sql`
    select
      (select count(distinct b.blok_id) from bedeng b where b.aktif)::int  blok,
      (select count(*) from bedeng b where b.aktif)::int                   bedeng
  `)) as unknown as { blok: number; bedeng: number }[];

  const klonRows = (await db.execute(sql`
    select distinct mv.nama
    from bedeng b
    join master_varietas mv on mv.id = b.klon_entres_id
    where b.aktif and mv.tipe = 'entres'
    order by mv.nama
  `)) as unknown as { nama: string }[];

  const [snap] = (await db.execute(sql`
    select cutoff_tanggal::text cutoff, data
    from laporan_snapshot
    where jenis = 'mingguan'
    order by periode_selesai desc, id desc
    limit 1
  `)) as unknown as { cutoff: string; data: DataLaporan }[];

  const dasar = {
    jumlahBlok: Number(struktur?.blok ?? 0),
    jumlahBedeng: Number(struktur?.bedeng ?? 0),
    klon: klonRows.map((k) => k.nama),
  };

  // Snapshot lama bisa tersimpan tanpa `komposisi` (lihat DataLaporan): ia
  // dikunci sebelum bagian itu ada dan TIDAK dihitung ulang. Dianggap tidak
  // memenuhi syarat, lalu jatuh ke angka live — bukan ditampilkan sebagai nol.
  if (snap?.data?.komposisi) {
    const k = snap.data.komposisi;
    return {
      ...dasar,
      tanggalAcuan: snap.cutoff,
      dariSnapshot: true,
      totalBibit: k.hidup,
      keadaan: k.keadaan,
      tersalur: snap.data.corong?.tersalur ?? 0,
    };
  }

  const komp = await komposisiPersemaian();
  const [salur] = (await db.execute(sql`
    select coalesce(sum(total_jumlah), 0)::int tersalur
    from bast where status = 'terbit'
  `)) as unknown as { tersalur: number }[];

  return {
    ...dasar,
    tanggalAcuan: hariIni(),
    dariSnapshot: false,
    totalBibit: komp.hidup,
    keadaan: komp.keadaan ?? nolKeadaan(),
    tersalur: Number(salur?.tersalur ?? 0),
  };
}

/**
 * Versi ber-cache. WAJIB dipakai halaman publik.
 *
 * Halaman tanpa login berarti setiap pengunjung — termasuk perayap dan siapa
 * pun yang menekan muat-ulang berulang kali — memukul Postgres langsung, dan
 * aplikasi ini belum punya pembatas laju sama sekali. Sumbernya laporan
 * mingguan yang hanya berubah sepekan sekali, jadi satu jam sangat longgar
 * dan tetap tidak akan menampilkan tanggal acuan yang keliru.
 *
 * `unstable_cache` dipilih, bukan direktif `use cache`, karena yang terakhir
 * menuntut `cacheComponents: true` di next.config — saklar yang mengubah
 * perilaku caching SELURUH aplikasi, terlalu jauh untuk satu panel. Panduan
 * bundel `caching-without-cache-components.md` memang menunjuk API ini untuk
 * kueri database pada proyek yang belum memakai Cache Components.
 */
export const ringkasPublik = unstable_cache(
  susunRingkasPublik,
  ["ringkas-publik"],
  { revalidate: 3600, tags: ["ringkas-publik"] },
);
