/**
 * Ringkasan KEADAAN tiap bedeng untuk ditampilkan di daftar.
 *
 * Daftar blok dan daftar bedeng selama ini hanya menampilkan identitas — kode,
 * nomor kartu, klon, status. Semuanya label, tidak satu pun angka. Padahal di
 * persemaian fakta paling pokok adalah berapa bibit yang hidup, dan untuk
 * mengetahuinya operator harus membuka bedeng satu per satu.
 *
 * Populasi dan komposisinya diambil dari `komposisi-bedeng.ts` — SATU kueri
 * himpunan untuk seluruh bedeng, bukan satu kueri per bedeng; 302 bedeng lewat
 * jalur per-baris berarti ratusan perjalanan ke database hanya untuk menggambar
 * satu halaman.
 *
 * Angkanya WAJIB sama dengan yang tampil di halaman detail bedeng; kalau
 * berbeda, operator melihat dua kebenaran untuk hal yang sama. Kesamaan itu
 * sekarang dijamin oleh sumbernya — keduanya memanggil kueri yang sama — dan
 * tetap dijaga uji `scripts/uji-ringkas-bedeng.ts`.
 */

import "server-only";
import { db } from "@/db";
import { sql } from "drizzle-orm";
import { hariIni, tambahHari } from "./utils";
import { komposisiSemuaBedeng } from "./komposisi-bedeng";
import type { Keadaan } from "./keadaan-bedeng";

export type RingkasBedeng = {
  /** Bibit hidup terkini; null bila bedeng belum punya catatan tahap. */
  populasi: number | null;
  /** Rincian populasi per keadaan — bahan bar bertumpuk di daftar. */
  keadaan: Record<Keadaan, number> | null;
  /** Tanggal aktivitas milestone terakhir — penanda bedeng yang terlupakan. */
  tanggalTerakhir: string | null;
  /** Ada catatan yang jumlahnya tidak balance dan belum dijelaskan. */
  adaSelisih: boolean;
  /** Angka komposisi yang tidak masuk akal, mis. disambung melebihi yang siap. */
  adaJanggal: boolean;
  /** Sudah masuk jendela monitoring H+14..H+21 dan belum dimonitor. */
  jatuhTempoMonitoring: boolean;
  /** Jendela H+21 sudah terlampaui — lebih mendesak. */
  lewatJendela: boolean;
};

const KOSONG: RingkasBedeng = {
  populasi: null,
  keadaan: null,
  tanggalTerakhir: null,
  adaSelisih: false,
  adaJanggal: false,
  jatuhTempoMonitoring: false,
  lewatJendela: false,
};

/**
 * Ringkasan untuk SELURUH bedeng, dikunci berdasarkan id bedeng.
 * Bedeng tanpa satu pun catatan tetap muncul, dengan populasi `null` —
 * "belum diketahui", bukan nol (PRD §9: angka tidak dikarang).
 */
export async function ringkasSemuaBedeng(): Promise<Map<number, RingkasBedeng>> {
  const [komposisi, posisi] = await Promise.all([
    komposisiSemuaBedeng(),
    db.execute(sql`
      select id, status::text status, tanggal_sambung_selesai::text tgl_sambung
      from bedeng
    `) as unknown as Promise<
      { id: number; status: string; tgl_sambung: string | null }[]
    >,
  ]);

  // Jendela monitoring H+14..H+21 dihitung dari tanggal sambung (PRD §8.2),
  // memakai tanggal setempat — sama dengan daftar tunggakan.
  const kini = hariIni();
  const batasSiap = tambahHari(kini, -14);
  const batasLewat = tambahHari(kini, -21);

  const peta = new Map<number, RingkasBedeng>();
  for (const b of posisi) {
    const k = komposisi.get(Number(b.id));
    const menungguMonitoring =
      b.status === "tersambung" && b.tgl_sambung !== null && b.tgl_sambung <= batasSiap;

    peta.set(Number(b.id), {
      populasi: k?.hidup ?? null,
      keadaan: k?.keadaan ?? null,
      tanggalTerakhir: k?.tanggalTerakhir ?? null,
      adaSelisih: k?.adaSelisih ?? false,
      adaJanggal: (k?.janggal.length ?? 0) > 0,
      jatuhTempoMonitoring: menungguMonitoring,
      lewatJendela: menungguMonitoring && (b.tgl_sambung as string) < batasLewat,
    });
  }
  return peta;
}

export const ringkasKosong = (): RingkasBedeng => ({ ...KOSONG });
