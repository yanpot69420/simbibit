import "server-only";
import { db } from "@/db";
import { catatanTahap, kematianBibit } from "@/db/schema";
import { and, asc, eq, gt, lte, sql } from "drizzle-orm";
import type { Tahap } from "@/db/schema";

/**
 * Urutan tahap milestone yang tunduk rekonsiliasi jumlah.
 * Pemeliharaan (tahap 2 & 6) TIDAK di sini — ia log berulang tanpa rekonsiliasi.
 */
export const TAHAP_URUT: Tahap[] = [
  "semai",
  "kesiapan_batang_bawah",
  "sambung",
  "monitoring",
  "seleksi",
  "distribusi",
];

export const LABEL_TAHAP: Record<Tahap, string> = {
  semai: "Penyemaian",
  kesiapan_batang_bawah: "Kesiapan batang bawah",
  sambung: "Sambung pucuk",
  monitoring: "Monitoring keberhasilan",
  seleksi: "Seleksi bibit",
  distribusi: "Distribusi",
};

/** Status bedeng setelah suatu milestone dicatat. */
export const STATUS_SETELAH: Record<Tahap, string> = {
  semai: "semai",
  kesiapan_batang_bawah: "siap_sambung",
  sambung: "tersambung",
  monitoring: "pemeliharaan_pasca",
  seleksi: "siap_salur",
  distribusi: "tersalur",
};

/**
 * Jumlah yang "keluar" dari sebuah milestone menuju milestone berikutnya.
 * Inilah dasar rekonsiliasi: masuk tahap-N = keluar tahap sebelumnya − kematian.
 */
export function hitungKeluar(
  tahap: Tahap,
  d: {
    jumlahMasuk?: number | null;
    jumlahDisambung?: number | null;
    jumlahBerhasil?: number | null;
    jumlahLayak?: number | null;
  },
): number | null {
  switch (tahap) {
    case "semai":
    case "kesiapan_batang_bawah":
      // Snapshot: tidak mengubah populasi; keluar = masuk.
      return d.jumlahMasuk ?? null;
    case "sambung":
      return d.jumlahDisambung ?? null;
    case "monitoring":
      return d.jumlahBerhasil ?? null;
    case "seleksi":
      return d.jumlahLayak ?? null;
    case "distribusi":
      return d.jumlahMasuk ?? null;
  }
}

export type Rekonsiliasi = {
  /** Jumlah yang diharapkan berdasarkan milestone sebelumnya − kematian. */
  diharapkan: number | null;
  keluarSebelumnya: number | null;
  kematianAntara: number;
  seimbang: boolean;
};

/**
 * Menghitung apakah `jumlahMasuk` sebuah milestone baru seimbang dengan
 * keluar milestone sebelumnya dikurangi kematian yang tercatat di antaranya.
 *
 * Rekonsiliasi ini PERINGATAN LUNAK (PRD §7.2): pemanggil menyimpan record
 * apa pun hasilnya, hanya menandai `selisihBelumDijelaskan` bila tidak seimbang.
 */
export async function hitungRekonsiliasi(
  bedengId: number,
  tahapBaru: Tahap,
  jumlahMasuk: number | null,
  tanggalBaru: string,
): Promise<Rekonsiliasi> {
  const kosong: Rekonsiliasi = {
    diharapkan: null, keluarSebelumnya: null, kematianAntara: 0, seimbang: true,
  };
  // Semai adalah hulu — tidak ada yang direkonsiliasi.
  if (tahapBaru === "semai" || jumlahMasuk === null) return kosong;

  const idxBaru = TAHAP_URUT.indexOf(tahapBaru);

  // Cari milestone sebelumnya yang paling dekat (tahap lebih awal) di bedeng ini.
  const sebelum = await db
    .select()
    .from(catatanTahap)
    .where(eq(catatanTahap.bedengId, bedengId))
    .orderBy(asc(catatanTahap.tanggalAktivitas), asc(catatanTahap.id));

  const kandidat = sebelum
    .filter((r) => TAHAP_URUT.indexOf(r.tahap) < idxBaru)
    .sort((a, b) => TAHAP_URUT.indexOf(b.tahap) - TAHAP_URUT.indexOf(a.tahap));

  const prev = kandidat[0];
  if (!prev) return kosong; // tak ada acuan sebelumnya

  const keluarSebelumnya = hitungKeluar(prev.tahap, prev);
  if (keluarSebelumnya === null) return { ...kosong, seimbang: true };

  // Jumlahkan kematian di log pemeliharaan antara tanggal milestone sebelumnya
  // dan tanggal milestone baru.
  const [mati] = await db
    .select({ total: sql<number>`coalesce(sum(${kematianBibit.jumlah}), 0)::int` })
    .from(kematianBibit)
    .where(
      and(
        eq(kematianBibit.bedengId, bedengId),
        gt(kematianBibit.tanggalAktivitas, prev.tanggalAktivitas),
        lte(kematianBibit.tanggalAktivitas, tanggalBaru),
      ),
    );

  const kematianAntara = mati?.total ?? 0;
  const diharapkan = keluarSebelumnya - kematianAntara;

  return {
    diharapkan,
    keluarSebelumnya,
    kematianAntara,
    seimbang: jumlahMasuk === diharapkan,
  };
}
