/**
 * Komposisi satu bedeng: berapa bibit yang SEKARANG berada di tiap keadaan.
 *
 * Kenapa ada. `bedeng.status` hanya satu enum, dan `populasiTerkini()` hanya
 * membaca milestone TERAKHIR. Keduanya berangkat dari anggapan bahwa satu
 * bedeng bergerak utuh dari tahap ke tahap. Di lapangan penyambungan berjalan
 * sebagian — satu bedeng bisa berisi 9.900 batang bawah yang masih menunggu
 * dan 100 yang sudah tersambung — dan anggapan itu menyembunyikan keduanya:
 * layar menulis "Tersambung" untuk bedeng yang baru 1% dikerjakan, dan
 * populasinya dilaporkan 100 dari 10.000.
 *
 * Angkanya sudah tersimpan; yang belum ada hanya penjumlahannya. Tiap
 * milestone mencatat sepasang kolom — yang maju dan yang tertinggal
 * (`jumlahSiap`/`jumlahBelumSiap`, `jumlahDisambung`, `jumlahBerhasil`/
 * `jumlahGagal`, `jumlahLayak`/`jumlahReject`). Berkas ini memakai keduanya,
 * bukan hanya kolom kiri.
 *
 * TIDAK ada kolom baru dan tidak ada angka yang dikarang: bila hulunya belum
 * pernah dicatat, embernya nol dan selisihnya dilaporkan apa adanya lewat
 * `janggal` (PRD §7.2 — rekonsiliasi itu peringatan lunak, bukan blokir).
 */

import "server-only";
import { db } from "@/db";
import { sql } from "drizzle-orm";
import { KEADAAN, type Keadaan } from "./keadaan-bedeng";

export type Susut = {
  /** Gagal pada monitoring — sambungan tidak jadi. */
  gagalSambung: number;
  /** Ditolak pada seleksi. */
  reject: number;
  /** Kematian tercatat SETELAH milestone terakhir; sebelum itu sudah terhitung. */
  kematian: number;
  /**
   * Kematian di ANTARA dua milestone yang sudah tercermin pada angka milestone
   * hilirnya (rekonsiliasi seimbang). Tidak lagi dikurangkan dari populasi —
   * ditampilkan hanya agar jumlah awal tetap bisa ditelusuri.
   */
  kematianTerserap: number;
  /**
   * Kematian di antara dua milestone yang BELUM tercermin pada angka milestone
   * hilirnya — hilir mencatat lebih banyak dari yang mungkin masih hidup.
   * Tetap mengurangi populasi, karena bibitnya memang mati.
   */
  kematianAntara: number;
  /** Mutasi keluar dikurangi masuk setelah milestone terakhir. Negatif = bertambah. */
  mutasiBersih: number;
};

export type KomposisiBedeng = {
  /** `null` bila bedeng belum punya satu pun catatan — bukan nol. */
  keadaan: Record<Keadaan, number> | null;
  /** Jumlah seluruh keadaan, dikurangi kematian & mutasi setelah catatan terakhir. */
  hidup: number | null;
  /** Sudah keluar lewat BAST; tidak lagi menghuni bedeng. */
  tersalur: number;
  susut: Susut;
  tanggalTerakhir: string | null;
  /** Ada catatan yang jumlahnya tidak balance dan belum dijelaskan. */
  adaSelisih: boolean;
  /**
   * Angka yang tidak masuk akal, mis. disambung melebihi yang siap. Ditampilkan
   * apa adanya alih-alih dirapikan diam-diam — operator yang harus memutuskan.
   */
  janggal: string[];
};

export const komposisiKosong = (): KomposisiBedeng => ({
  keadaan: null,
  hidup: null,
  tersalur: 0,
  susut: {
    gagalSambung: 0, reject: 0, kematian: 0,
    kematianTerserap: 0, kematianAntara: 0, mutasiBersih: 0,
  },
  tanggalTerakhir: null,
  adaSelisih: false,
  janggal: [],
});

export type BarisMentah = {
  bedeng_id: number;
  semai_masuk: number | null;
  jumlah_siap: number | null;
  jumlah_belum_siap: number | null;
  disambung: number | null;
  jumlah_berhasil: number | null;
  jumlah_gagal: number | null;
  jumlah_layak: number | null;
  jumlah_perlu_perawatan: number | null;
  jumlah_reject: number | null;
  tersalur: number | null;
  tgl_terakhir: string | null;
  mati: number;
  pindah_keluar: number;
  pindah_masuk: number;
  ada_selisih: boolean;
  ada_catatan: boolean;
  /*
   * Tanggal catatan TERAKHIR tiap tahap dan riwayat kematian sampai catatan
   * terakhir bedeng. Opsional: tanpa keduanya, kematian antar-milestone tidak
   * diperhitungkan sama sekali (perilaku lama), sehingga baris uji lama tetap
   * bermakna.
   */
  tgl_semai?: string | null;
  tgl_kesiapan?: string | null;
  tgl_sambung?: string | null;
  tgl_monitoring?: string | null;
  tgl_seleksi?: string | null;
  tgl_distribusi?: string | null;
  /** `[[tanggal, jumlah], ...]` — JSON teks dari kueri, atau sudah terurai. */
  mati_riwayat?: string | [string, number][] | null;
};

const n = (v: number | null | undefined) => (v === null || v === undefined ? 0 : Number(v));

/** Urai riwayat kematian dari kueri; bentuk yang tidak dikenal dianggap kosong. */
function bacaRiwayatMati(v: BarisMentah["mati_riwayat"]): [string, number][] {
  if (!v) return [];
  let isi: unknown = v;
  if (typeof v === "string") {
    try { isi = JSON.parse(v); } catch { return []; }
  }
  if (!Array.isArray(isi)) return [];
  return isi
    .filter((x): x is [unknown, unknown] => Array.isArray(x) && x.length === 2)
    .map(([t, j]) => [String(t), Number(j)] as [string, number])
    .filter(([t, j]) => /^\d{4}-\d{2}-\d{2}$/.test(t) && Number.isFinite(j));
}
const ang = (v: number) => v.toLocaleString("id-ID");

/**
 * Menyusun satu baris mentah menjadi komposisi.
 *
 * Tiap ember adalah SISA tahapnya: yang sudah sampai di tahap itu tetapi belum
 * diproses tahap berikutnya. Dijepit di nol supaya bar tidak pernah digambar
 * terbalik; nilai negatifnya tetap dilaporkan lewat `janggal` agar tidak
 * hilang tanpa jejak.
 */
export function susunKomposisi(r: BarisMentah): KomposisiBedeng {
  if (!r.ada_catatan) return komposisiKosong();

  const semaiMasuk = n(r.semai_masuk);
  const siap = n(r.jumlah_siap);
  const belumSiap = n(r.jumlah_belum_siap);
  const disambung = n(r.disambung);
  const berhasil = n(r.jumlah_berhasil);
  const gagal = n(r.jumlah_gagal);
  const layak = n(r.jumlah_layak);
  const perluRawat = n(r.jumlah_perlu_perawatan);
  const reject = n(r.jumlah_reject);
  const tersalur = n(r.tersalur);

  const janggal: string[] = [];
  const jepit = (nilai: number, pesan: string) => {
    if (nilai < 0) {
      janggal.push(pesan);
      return 0;
    }
    return nilai;
  };

  /*
   * Sebuah ember hanya berisi bila tahap HULUNYA pernah dicatat.
   *
   * Tanpa syarat ini, tahap yang memang tidak pernah diisi ikut dihitung
   * sebagai nol lalu dikurangi tahap sesudahnya, sehingga hasilnya minus dan
   * ditandai janggal. Itu bukan data yang salah, melainkan data yang belum
   * ada — dan pada basis data produksi keadaannya justru lazim: import
   * baseline lewat berkas riwayat langsung mulai di `kesiapan_batang_bawah`
   * tanpa satu pun catatan `semai`. Uji paritas menandai 102 dari 260 bedeng
   * sebelum syarat ini dipasang, seluruhnya salah tuduh.
   */
  const adaSemai = r.semai_masuk !== null;
  const adaKesiapan = r.jumlah_siap !== null;
  const adaSambung = r.disambung !== null;
  const adaMonitoring = r.jumlah_berhasil !== null;
  const adaSeleksi = r.jumlah_layak !== null;
  const adaDistribusi = r.tersalur !== null;

  /*
   * Rantai tahap dari hulu ke hilir, beserta populasi yang MASING-MASING
   * pertanggungjawabkan. Kesiapan menilai yang siap dan yang belum siap;
   * monitoring menilai yang jadi dan yang gagal; seleksi menilai yang layak,
   * yang perlu perawatan, dan yang ditolak. Sambung hanya "mengambil" yang
   * benar-benar disambung — sisanya sengaja tertinggal di ember siap sambung,
   * sebab memang di situlah bibitnya berada.
   */
  const rantai = [
    { ada: adaKesiapan, nama: "Kesiapan batang bawah", dinilai: siap + belumSiap, tgl: r.tgl_kesiapan },
    { ada: adaSambung, nama: "Penyambungan", dinilai: disambung, tgl: r.tgl_sambung },
    { ada: adaMonitoring, nama: "Monitoring", dinilai: berhasil + gagal, tgl: r.tgl_monitoring },
    { ada: adaSeleksi, nama: "Seleksi", dinilai: layak + perluRawat + reject, tgl: r.tgl_seleksi },
    { ada: adaDistribusi, nama: "Distribusi", dinilai: tersalur, tgl: r.tgl_distribusi },
  ];

  /*
   * Kematian di ANTARA dua milestone.
   *
   * Rekonsiliasi menuntut milestone hilir mencatat angka SETELAH dikurangi
   * kematian sejak milestone hulunya (lib/milestone.ts). Akibatnya sisa ember
   * hulu = milik − dinilai hilir memuat persis bibit yang mati itu. Tanpa
   * langkah di bawah, bibit mati tersebut tetap tampil sebagai "semai" atau
   * "tersambung" dan populasi hidup menggelembung: semai 100, mati 10,
   * kesiapan 90 dilaporkan hidup 100.
   *
   * Tiap kematian dipasangkan ke SATU ruas saja — (tanggal terakhir tahap
   * hulu, tanggal terakhir tahap hilir] — sehingga tidak pernah dikurangkan
   * dua kali. Bagian yang masuk ke sisa ember disebut "terserap". Bila hilir
   * justru tidak mengurangkannya (sisa ember lebih kecil dari kematian),
   * kelebihannya tetap mengurangi populasi lewat `kematianAntara`: bibitnya
   * mati, apa pun yang dicatat milestone sesudahnya.
   */
  const riwayatMati = bacaRiwayatMati(r.mati_riwayat);
  const matiDalam = (dari?: string | null, sampai?: string | null) => {
    if (!dari || !sampai || sampai <= dari) return 0;
    let total = 0;
    for (const [t, j] of riwayatMati) if (t > dari && t <= sampai) total += j;
    return total;
  };
  let kematianTerserap = 0;
  let kematianAntara = 0;

  /*
   * Sisa sebuah tahap = miliknya dikurangi tahap hilir TERDEKAT YANG TERCATAT
   * — bukan tahap tepat sesudahnya.
   *
   * Bedanya baru terasa ketika ada tahap antara yang bolong, dan itu mungkin:
   * berkas riwayat boleh mencatat semai lalu langsung sambung tanpa kesiapan
   * batang bawah. Dengan "tepat sesudahnya", ember semai tidak pernah
   * terkurangi karena kesiapan memang tak ada, sementara yang disambung sudah
   * duduk di ember tersambung — bibit yang sama dihitung dua kali. Bedeng
   * berisi 5.000 yang 100 di antaranya disambung dilaporkan berpopulasi 5.100.
   */
  const sisa = (
    adaHulu: boolean,
    milik: number,
    sebutan: string,
    dariIndeks: number,
    tglHulu?: string | null,
  ): number => {
    if (!adaHulu) return 0;
    const hilir = rantai.slice(dariIndeks).find((t) => t.ada);
    if (!hilir) return milik;
    const mentah = jepit(
      milik - hilir.dinilai,
      `${hilir.nama} mencakup ${ang(hilir.dinilai)} bibit, melebihi ` +
        `${ang(milik)} yang ${sebutan}.`,
    );
    const mati = matiDalam(tglHulu, hilir.tgl);
    const terserap = Math.min(mati, mentah);
    kematianTerserap += terserap;
    kematianAntara += mati - terserap;
    return mentah - terserap;
  };

  const keadaan: Record<Keadaan, number> = {
    semai: sisa(adaSemai, semaiMasuk, "tercatat disemai", 0, r.tgl_semai),
    belum_siap: belumSiap,
    siap_sambung: sisa(adaKesiapan, siap, "tercatat siap sambung", 1, r.tgl_kesiapan),
    tersambung: sisa(adaSambung, disambung, "tercatat disambung", 2, r.tgl_sambung),
    lolos_monitoring: sisa(adaMonitoring, berhasil, "lolos monitoring", 3, r.tgl_monitoring),
    perlu_perawatan: perluRawat,
    siap_salur: sisa(adaSeleksi, layak, "tercatat layak salur", 4, r.tgl_seleksi),
  };

  const kematian = n(r.mati);
  const mutasiBersih = n(r.pindah_keluar) - n(r.pindah_masuk);
  const jumlahEmber = KEADAAN.reduce((s, k) => s + keadaan[k], 0);

  return {
    keadaan,
    hidup: Math.max(0, jumlahEmber - kematian - kematianAntara - mutasiBersih),
    tersalur,
    susut: {
      gagalSambung: gagal, reject, kematian,
      kematianTerserap, kematianAntara, mutasiBersih,
    },
    tanggalTerakhir: r.tgl_terakhir,
    adaSelisih: Boolean(r.ada_selisih),
    janggal,
  };
}

/*
 * Satu kueri himpunan untuk SELURUH bedeng.
 *
 * Tahap peristiwa (semai, sambung, distribusi) DIJUMLAH: penyambungan sebagian
 * memang menghasilkan banyak catatan dan semuanya harus ikut terhitung.
 * Tahap penilaian (kesiapan, monitoring, seleksi) diambil catatan TERBARU saja
 * — ia potret keadaan, bukan tambahan, sehingga menjumlahkan penilaian ulang
 * akan menggandakan populasi.
 *
 * `cutoff` memakai TANGGAL AKTIVITAS, sama seperti seluruh agregat di
 * `kpi.ts`, dan mengikat SEMUA sisinya: catatan tahap, kematian, mutasi, dan
 * penanda selisih. Mengikat sebagian saja menghasilkan komposisi campur
 * periode — persis jenis kesalahan yang pernah terjadi pada `survivalRate()`.
 */
function kueriKomposisi(cutoff?: string) {
  const ct = cutoff ? sql`and tanggal_aktivitas <= ${cutoff}` : sql``;
  const ck = cutoff ? sql`and k.tanggal_aktivitas <= ${cutoff}` : sql``;
  const cp = cutoff ? sql`and p.tanggal <= ${cutoff}` : sql``;
  const cs = cutoff ? sql`and s.tanggal_aktivitas <= ${cutoff}` : sql``;

  return sql`
  with
  sem as (
    select bedeng_id, sum(jumlah_masuk)::int m, max(tanggal_aktivitas)::text t
    from catatan_tahap where tahap = 'semai' ${ct} group by bedeng_id
  ),
  kes as (
    select distinct on (bedeng_id) bedeng_id, jumlah_siap, jumlah_belum_siap,
      tanggal_aktivitas::text t
    from catatan_tahap where tahap = 'kesiapan_batang_bawah' ${ct}
    order by bedeng_id, tanggal_aktivitas desc, id desc
  ),
  sam as (
    select bedeng_id, sum(jumlah_disambung)::int d, max(tanggal_aktivitas)::text t
    from catatan_tahap where tahap = 'sambung' ${ct} group by bedeng_id
  ),
  mon as (
    select distinct on (bedeng_id) bedeng_id, jumlah_berhasil, jumlah_gagal,
      tanggal_aktivitas::text t
    from catatan_tahap where tahap = 'monitoring' ${ct}
    order by bedeng_id, tanggal_aktivitas desc, id desc
  ),
  sel as (
    select distinct on (bedeng_id) bedeng_id, jumlah_layak, jumlah_perlu_perawatan, jumlah_reject,
      tanggal_aktivitas::text t
    from catatan_tahap where tahap = 'seleksi' ${ct}
    order by bedeng_id, tanggal_aktivitas desc, id desc
  ),
  dis as (
    select bedeng_id, sum(jumlah_masuk)::int m, max(tanggal_aktivitas)::text t
    from catatan_tahap where tahap = 'distribusi' ${ct} group by bedeng_id
  ),
  akhir as (
    select bedeng_id, max(tanggal_aktivitas) tgl, count(*)::int jml
    from catatan_tahap where 1=1 ${ct} group by bedeng_id
  )
  select
    b.id                        bedeng_id,
    sem.m                       semai_masuk,
    kes.jumlah_siap             jumlah_siap,
    kes.jumlah_belum_siap       jumlah_belum_siap,
    sam.d                       disambung,
    mon.jumlah_berhasil         jumlah_berhasil,
    mon.jumlah_gagal            jumlah_gagal,
    sel.jumlah_layak            jumlah_layak,
    sel.jumlah_perlu_perawatan  jumlah_perlu_perawatan,
    sel.jumlah_reject           jumlah_reject,
    dis.m                       tersalur,
    akhir.tgl::text             tgl_terakhir,
    (akhir.jml is not null)     ada_catatan,
    sem.t                       tgl_semai,
    kes.t                       tgl_kesiapan,
    sam.t                       tgl_sambung,
    mon.t                       tgl_monitoring,
    sel.t                       tgl_seleksi,
    dis.t                       tgl_distribusi,
    coalesce((select sum(k.jumlah) from kematian_bibit k
              where k.bedeng_id = b.id
                and k.tanggal_aktivitas > akhir.tgl ${ck}), 0)::int  mati,
    -- Kematian SAMPAI catatan terakhir, dijumlah per tanggal: bahan untuk
    -- memasangkan tiap kematian ke ruas antar-milestone (susunKomposisi).
    (select coalesce(json_agg(json_build_array(x.t, x.j) order by x.t), '[]'::json)::text
       from (select k.tanggal_aktivitas::text t, sum(k.jumlah)::int j
               from kematian_bibit k
              where k.bedeng_id = b.id
                and k.tanggal_aktivitas <= akhir.tgl ${ck}
              group by k.tanggal_aktivitas) x)                     mati_riwayat,
    coalesce((select sum(p.jumlah) from perpindahan_bibit p
              where p.bedeng_asal_id = b.id
                and p.tanggal > akhir.tgl ${cp}), 0)::int            pindah_keluar,
    coalesce((select sum(p.jumlah) from perpindahan_bibit p
              where p.bedeng_tujuan_id = b.id
                and p.tanggal > akhir.tgl ${cp}), 0)::int            pindah_masuk,
    exists(select 1 from catatan_tahap s
           where s.bedeng_id = b.id and s.selisih_belum_dijelaskan ${cs})  ada_selisih
  from bedeng b
  left join sem   on sem.bedeng_id   = b.id
  left join kes   on kes.bedeng_id   = b.id
  left join sam   on sam.bedeng_id   = b.id
  left join mon   on mon.bedeng_id   = b.id
  left join sel   on sel.bedeng_id   = b.id
  left join dis   on dis.bedeng_id   = b.id
  left join akhir on akhir.bedeng_id = b.id
`;
}

/** Komposisi seluruh bedeng, dikunci id bedeng. */
export async function komposisiSemuaBedeng(
  cutoff?: string,
  executor: Pick<typeof db, "execute"> = db,
): Promise<Map<number, KomposisiBedeng>> {
  const rows = (await executor.execute(kueriKomposisi(cutoff))) as unknown as BarisMentah[];
  const peta = new Map<number, KomposisiBedeng>();
  for (const r of rows) peta.set(Number(r.bedeng_id), susunKomposisi(r));
  return peta;
}

/** Komposisi satu bedeng. Memakai kueri yang sama agar angkanya tidak bercabang. */
export async function komposisiBedeng(bedengId: number): Promise<KomposisiBedeng> {
  const rows = (await db.execute(
    sql`select * from (${kueriKomposisi()}) k where k.bedeng_id = ${bedengId}`,
  )) as unknown as BarisMentah[];
  const r = rows[0];
  return r ? susunKomposisi(r) : komposisiKosong();
}

export type KomposisiBlok = {
  kode: string;
  nama: string | null;
  bedeng: number;
  /** Bedeng yang belum punya catatan — penyebutnya karenanya belum utuh. */
  tanpaCatatan: number;
  hidup: number;
  keadaan: Record<Keadaan, number>;
};

export type KomposisiPersemaian = {
  keadaan: Record<Keadaan, number>;
  hidup: number;
  bedengBercatatan: number;
  bedengTanpaCatatan: number;
  /** Bedeng yang isinya lebih dari satu keadaan — pokok soalnya ada di sini. */
  bedengCampur: number;
  bedengJanggal: number;
  perBlok: KomposisiBlok[];
};

const nolKeadaan = () =>
  Object.fromEntries(KEADAAN.map((k) => [k, 0])) as Record<Keadaan, number>;

/**
 * Komposisi seluruh persemaian, beserta pecahannya per blok.
 *
 * Berbeda dari `corong()` di `kpi.ts`, yang KUMULATIF — berapa yang pernah
 * melewati tiap tahap sejak awal. Fungsi ini menjawab pertanyaan lain: di mana
 * bibitnya BERADA. Corong yang menyebut 1,2 juta pernah disambung tidak
 * memberi tahu berapa yang masih menunggu disambung, dan justru angka itulah
 * yang menentukan pekerjaan pekan depan.
 *
 * Tanpa `cutoff` ia menjawab "sekarang", dipakai dashboard. Dengan `cutoff` ia
 * menjawab "pada tanggal itu", dipakai laporan mingguan — di sana angkanya
 * ikut dibekukan ke snapshot, sehingga cetak ulang laporan lama tidak boleh
 * menampilkan keadaan hari ini.
 */
export async function komposisiPersemaian(
  cutoff?: string,
): Promise<KomposisiPersemaian> {
  const [peta, blokRows] = await Promise.all([
    komposisiSemuaBedeng(cutoff),
    db.execute(sql`
      select b.id, bl.kode, bl.nama
      from bedeng b join blok bl on bl.id = b.blok_id
      order by bl.urutan, bl.kode, b.nomor
    `) as unknown as Promise<{ id: number; kode: string; nama: string | null }[]>,
  ]);

  const total = nolKeadaan();
  let hidup = 0;
  let bedengBercatatan = 0;
  let bedengTanpaCatatan = 0;
  let bedengCampur = 0;
  let bedengJanggal = 0;

  const perBlokMap = new Map<string, KomposisiBlok>();

  for (const b of blokRows) {
    let blok = perBlokMap.get(b.kode);
    if (!blok) {
      blok = {
        kode: b.kode,
        nama: b.nama,
        bedeng: 0,
        tanpaCatatan: 0,
        hidup: 0,
        keadaan: nolKeadaan(),
      };
      perBlokMap.set(b.kode, blok);
    }
    blok.bedeng++;

    const k = peta.get(Number(b.id));
    if (!k || k.keadaan === null) {
      bedengTanpaCatatan++;
      blok.tanpaCatatan++;
      continue;
    }

    bedengBercatatan++;
    if (k.janggal.length > 0) bedengJanggal++;
    if (KEADAAN.filter((x) => k.keadaan![x] > 0).length > 1) bedengCampur++;

    for (const x of KEADAAN) {
      total[x] += k.keadaan[x];
      blok.keadaan[x] += k.keadaan[x];
    }
    hidup += k.hidup ?? 0;
    blok.hidup += k.hidup ?? 0;
  }

  return {
    keadaan: total,
    hidup,
    bedengBercatatan,
    bedengTanpaCatatan,
    bedengCampur,
    bedengJanggal,
    perBlok: [...perBlokMap.values()],
  };
}

export type RekapKlonPersemaian = {
  klon: string | null;
  bedeng: number;
  disambung: number;
  tanggalAwal: string | null;
  tanggalAkhir: string | null;
};

/**
 * Rekap klon entres se-persemaian pada tahap sambung.
 *
 * Beda dari `successRate().perKlon`, yang menjoin sambung dengan monitoring
 * sehingga hanya memuat bedeng yang SUDAH dimonitor. Selama penyambungan masih
 * berjalan, sebagian besar bedeng belum punya catatan monitoring dan karenanya
 * hilang sama sekali dari rekap klon di dashboard — padahal justru itu yang
 * sedang dikerjakan.
 */
export async function rekapKlonPersemaian(
  cutoff?: string,
): Promise<RekapKlonPersemaian[]> {
  const rows = (await db.execute(sql`
    select
      mv.nama                                     klon,
      count(distinct ct.bedeng_id)::int           bedeng,
      coalesce(sum(ct.jumlah_disambung), 0)::int  disambung,
      min(ct.tanggal_aktivitas)::text             tanggal_awal,
      max(ct.tanggal_aktivitas)::text             tanggal_akhir
    from catatan_tahap ct
    left join master_varietas mv on mv.id = ct.klon_entres_id
    where ct.tahap = 'sambung'
      ${cutoff ? sql`and ct.tanggal_aktivitas <= ${cutoff}` : sql``}
    group by mv.nama
    order by disambung desc, klon nulls last
  `)) as unknown as {
    klon: string | null;
    bedeng: number;
    disambung: number;
    tanggal_awal: string | null;
    tanggal_akhir: string | null;
  }[];

  return rows.map((r) => ({
    klon: r.klon,
    bedeng: Number(r.bedeng),
    disambung: Number(r.disambung),
    tanggalAwal: r.tanggal_awal,
    tanggalAkhir: r.tanggal_akhir,
  }));
}

export type RekapKlon = {
  klon: string | null;
  jumlah: number;
  tanggalAwal: string;
  tanggalAkhir: string;
  catatan: number;
};

/**
 * Rekap klon entres pada tahap sambung untuk satu bedeng.
 *
 * `catatanTahap.klonEntresId` disimpan per catatan, jadi bedeng yang disambung
 * bertahap bisa punya lebih dari satu klon. PRD menetapkan 1 bedeng = 1 klon
 * entres; bila fungsi ini mengembalikan lebih dari satu baris berklon, aturan
 * itu dilanggar dan halaman detail menampilkannya sebagai peringatan.
 */
export async function rekapKlonSambung(bedengId: number): Promise<RekapKlon[]> {
  const rows = (await db.execute(sql`
    select
      mv.nama                                     klon,
      coalesce(sum(ct.jumlah_disambung), 0)::int  jumlah,
      min(ct.tanggal_aktivitas)::text             tanggal_awal,
      max(ct.tanggal_aktivitas)::text             tanggal_akhir,
      count(*)::int                               catatan
    from catatan_tahap ct
    left join master_varietas mv on mv.id = ct.klon_entres_id
    where ct.bedeng_id = ${bedengId} and ct.tahap = 'sambung'
    group by mv.nama
    order by jumlah desc, klon nulls last
  `)) as unknown as {
    klon: string | null;
    jumlah: number;
    tanggal_awal: string;
    tanggal_akhir: string;
    catatan: number;
  }[];

  return rows.map((r) => ({
    klon: r.klon,
    jumlah: Number(r.jumlah),
    tanggalAwal: r.tanggal_awal,
    tanggalAkhir: r.tanggal_akhir,
    catatan: Number(r.catatan),
  }));
}
