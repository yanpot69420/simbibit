/**
 * Ringkasan KEADAAN tiap bedeng untuk ditampilkan di daftar.
 *
 * Daftar blok dan daftar bedeng selama ini hanya menampilkan identitas — kode,
 * nomor kartu, klon, status. Semuanya label, tidak satu pun angka. Padahal di
 * persemaian fakta paling pokok adalah berapa bibit yang hidup, dan untuk
 * mengetahuinya operator harus membuka bedeng satu per satu.
 *
 * Berkas ini menghitung yang sama dengan `populasiTerkini()` di `milestone.ts`,
 * tetapi SEKALI untuk seluruh bedeng alih-alih satu kueri per bedeng — 302
 * bedeng lewat jalur lama berarti ratusan perjalanan ke database hanya untuk
 * menggambar satu halaman.
 *
 * Angkanya WAJIB sama dengan yang tampil di halaman detail bedeng; kalau
 * berbeda, operator melihat dua kebenaran untuk hal yang sama. Kesamaan itu
 * dijaga uji `scripts/uji-ringkas-bedeng.ts`.
 */

import "server-only";
import { db } from "@/db";
import { sql } from "drizzle-orm";
import { hariIni, tambahHari } from "./utils";

export type RingkasBedeng = {
  /** Bibit hidup terkini; null bila bedeng belum punya milestone berangka. */
  populasi: number | null;
  /** Tanggal aktivitas milestone terakhir — penanda bedeng yang terlupakan. */
  tanggalTerakhir: string | null;
  /** Ada catatan yang jumlahnya tidak balance dan belum dijelaskan. */
  adaSelisih: boolean;
  /** Sudah masuk jendela monitoring H+14..H+21 dan belum dimonitor. */
  jatuhTempoMonitoring: boolean;
  /** Jendela H+21 sudah terlampaui — lebih mendesak. */
  lewatJendela: boolean;
};

type BarisMentah = {
  bedeng_id: number;
  keluar: number | null;
  tgl_terakhir: string | null;
  mati: number;
  pindah_keluar: number;
  pindah_masuk: number;
  ada_selisih: boolean;
  status: string;
  tgl_sambung: string | null;
};

const KOSONG: RingkasBedeng = {
  populasi: null,
  tanggalTerakhir: null,
  adaSelisih: false,
  jatuhTempoMonitoring: false,
  lewatJendela: false,
};

/**
 * Ringkasan untuk SELURUH bedeng, dikunci berdasarkan id bedeng.
 * Bedeng tanpa satu pun catatan tetap muncul, dengan populasi `null` —
 * "belum diketahui", bukan nol (PRD §9: angka tidak dikarang).
 */
export async function ringkasSemuaBedeng(): Promise<Map<number, RingkasBedeng>> {
  /*
   * `keluar` memakai CASE per tahap, bukan coalesce berurutan, supaya persis
   * sama dengan `hitungKeluar()` di milestone.ts. Coalesce akan salah memilih
   * begitu sebuah catatan kebetulan mengisi lebih dari satu kolom jumlah.
   *
   * Urutan `distinct on` mengikuti `populasiTerkini()`: tahap tertinggi lebih
   * dulu, lalu tanggal terbaru, lalu id terbesar.
   */
  const rows = (await db.execute(sql`
    with terakhir as (
      select distinct on (ct.bedeng_id)
        ct.bedeng_id,
        ct.tanggal_aktivitas,
        case ct.tahap
          when 'sambung'    then ct.jumlah_disambung
          when 'monitoring' then ct.jumlah_berhasil
          when 'seleksi'    then ct.jumlah_layak
          else ct.jumlah_masuk
        end as keluar
      from catatan_tahap ct
      order by
        ct.bedeng_id,
        array_position(
          array['semai','kesiapan_batang_bawah','sambung','monitoring','seleksi','distribusi']::text[],
          ct.tahap::text) desc,
        ct.tanggal_aktivitas desc,
        ct.id desc
    )
    select
      bedeng.id                                bedeng_id,
      bedeng.status::text                      status,
      bedeng.tanggal_sambung_selesai::text     tgl_sambung,
      t.keluar                                 keluar,
      t.tanggal_aktivitas::text                tgl_terakhir,
      coalesce((select sum(k.jumlah) from kematian_bibit k
                where k.bedeng_id = bedeng.id
                  and k.tanggal_aktivitas > t.tanggal_aktivitas), 0)::int  mati,
      coalesce((select sum(p.jumlah) from perpindahan_bibit p
                where p.bedeng_asal_id = bedeng.id
                  and p.tanggal > t.tanggal_aktivitas), 0)::int            pindah_keluar,
      coalesce((select sum(p.jumlah) from perpindahan_bibit p
                where p.bedeng_tujuan_id = bedeng.id
                  and p.tanggal > t.tanggal_aktivitas), 0)::int            pindah_masuk,
      exists(select 1 from catatan_tahap s
             where s.bedeng_id = bedeng.id and s.selisih_belum_dijelaskan)  ada_selisih
    from bedeng
    left join terakhir t on t.bedeng_id = bedeng.id
  `)) as unknown as BarisMentah[];

  // Jendela monitoring H+14..H+21 dihitung dari tanggal sambung (PRD §8.2),
  // memakai tanggal setempat — sama dengan daftar tunggakan.
  const kini = hariIni();
  const batasSiap = tambahHari(kini, -14);
  const batasLewat = tambahHari(kini, -21);

  const peta = new Map<number, RingkasBedeng>();
  for (const r of rows) {
    const keluar = r.keluar === null ? null : Number(r.keluar);
    const populasi =
      keluar === null
        ? null
        : Math.max(
            0,
            keluar - Number(r.mati) - (Number(r.pindah_keluar) - Number(r.pindah_masuk)),
          );

    const menungguMonitoring =
      r.status === "tersambung" &&
      r.tgl_sambung !== null &&
      r.tgl_sambung <= batasSiap;

    peta.set(Number(r.bedeng_id), {
      populasi,
      tanggalTerakhir: r.tgl_terakhir,
      adaSelisih: Boolean(r.ada_selisih),
      jatuhTempoMonitoring: menungguMonitoring,
      lewatJendela: menungguMonitoring && (r.tgl_sambung as string) < batasLewat,
    });
  }
  return peta;
}

export const ringkasKosong = (): RingkasBedeng => ({ ...KOSONG });
