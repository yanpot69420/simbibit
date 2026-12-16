import "server-only";
import { db } from "@/db";
import { catatanTahap, kematianBibit, perpindahanBibit } from "@/db/schema";
import { and, asc, eq, gt, lte, sql } from "drizzle-orm";
import type { Tahap } from "@/db/schema";
import { komposisiBedeng } from "./komposisi-bedeng";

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
 * Indeks tahap (TAHAP_URUT) tertinggi yang sudah dicapai sebuah status bedeng;
 * -1 = belum ada tahap tercatat. Dipakai untuk mendeteksi input "mundur":
 * milestone bertahap lebih awal dari posisi bedeng adalah data susulan yang
 * sah untuk DICATAT, tetapi tidak boleh MENURUNKAN status bedeng.
 */
export const TAHAP_TERCAPAI: Record<string, number> = {
  kosong: -1,
  semai: 0,
  pemeliharaan_awal: 0,
  siap_sambung: 1,
  tersambung: 2,
  pemeliharaan_pasca: 3,
  seleksi: 3,
  siap_salur: 4,
  tersalur: 5,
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

/**
 * Bolehkah `bedeng.tanggalSambungSelesai` diganti oleh catatan sambung baru?
 *
 * Jawabannya selalu: hanya bila MAJU. Kolom itu berarti "tanggal selesai
 * penyambungan" (PRD §8.1) dan jendela monitoring H+14..H+21 dihitung darinya,
 * sehingga catatan sambung susulan yang bertanggal lebih tua akan menarik
 * kolom ini ke belakang dan memunculkan tunggakan palsu untuk bedeng yang
 * sudah selesai dimonitor.
 *
 * Fungsi ini ada karena aturannya sempat ditulis DUA KALI — di jalur import
 * riwayat milestone dan di jalur form — lalu yang kedua tertinggal: import
 * menjaganya, form menimpa tanpa syarat. Aturan yang disalin adalah aturan
 * yang akan menyimpang; satu definisi yang dipakai kedua jalur menutup
 * kemungkinan itu.
 */
export function bolehMajuTanggalSambung(
  tanggalSekarang: string | null,
  tanggalBaru: string,
): boolean {
  return !tanggalSekarang || tanggalBaru > tanggalSekarang;
}

/**
 * Yang boleh menjalankan kueri: `db` biasa, atau `tx` di dalam transaksi.
 *
 * Import riwayat milestone menulis seluruh barisnya dalam satu transaksi, lalu
 * menghitung rekonsiliasi atas baris-baris itu. Perhitungan itu HARUS membaca
 * lewat `tx` yang sama — dari luar transaksi, baris yang belum di-commit tidak
 * terlihat, dan hasilnya akan menghitung keadaan sebelum import.
 *
 * Tipenya diambil dari tanda tangan `db.transaction` sendiri, bukan ditulis
 * ulang, supaya ia tidak bisa menyimpang saat drizzle berubah versi.
 */
export type Pelaksana =
  | typeof db
  | Parameters<Parameters<typeof db.transaction>[0]>[0];

type AngkaRekonsiliasi = Partial<Pick<typeof catatanTahap.$inferSelect,
  "jumlahMasuk" | "jumlahSiap" | "jumlahDisambung" | "sisaTidakDisambung" |
  "jumlahBerhasil" | "jumlahGagal" | "jumlahLayak" | "jumlahPerluPerawatan" |
  "jumlahReject" | "bpsbJumlahLolos"
>>;

/** Nilai acuan hitung; tidak menulis jumlahMasuk impor yang sengaja nullable. */
export function jumlahMasukRekonsiliasi(tahap: Tahap, d: AngkaRekonsiliasi): number | null {
  // Pertahankan arti form kesiapan: yang direkonsiliasi adalah jumlah SIAP.
  if (tahap === "kesiapan_batang_bawah") return d.jumlahSiap ?? d.jumlahMasuk ?? null;
  if (d.jumlahMasuk != null) return d.jumlahMasuk;
  switch (tahap) {
    case "sambung": return d.jumlahDisambung == null ? null
      : d.jumlahDisambung + (d.sisaTidakDisambung ?? 0);
    case "monitoring": return d.jumlahBerhasil == null ? null
      : d.jumlahBerhasil + (d.jumlahGagal ?? 0);
    case "seleksi": return d.jumlahLayak == null ? null
      : d.jumlahLayak + (d.jumlahPerluPerawatan ?? 0) + (d.jumlahReject ?? 0);
    default: return null;
  }
}

/** Penjagaan antarkolom yang sama untuk form dan hitung ulang setelah koreksi. */
export function peringatanKonsistensiMilestone(tahap: Tahap, d: AngkaRekonsiliasi): string | undefined {
  if (tahap === "sambung" && d.jumlahMasuk != null && d.jumlahDisambung != null) {
    const sisa = d.sisaTidakDisambung ?? 0;
    if (d.jumlahDisambung + sisa !== d.jumlahMasuk) {
      return `Siap sambung (${d.jumlahMasuk}) ≠ disambung (${d.jumlahDisambung}) + sisa (${sisa}).`;
    }
  }
  if (tahap === "monitoring" && d.jumlahMasuk != null && d.jumlahBerhasil != null) {
    const gagal = d.jumlahGagal ?? 0;
    if (d.jumlahBerhasil + gagal !== d.jumlahMasuk) {
      return `Berhasil (${d.jumlahBerhasil}) + gagal (${gagal}) ≠ populasi acuan (${d.jumlahMasuk}).`;
    }
  }
  if (tahap === "seleksi" && d.bpsbJumlahLolos != null && d.jumlahLayak != null && d.bpsbJumlahLolos > d.jumlahLayak) {
    return `Lolos BPSB (${d.bpsbJumlahLolos}) melebihi jumlah layak salur (${d.jumlahLayak}).`;
  }
}

export type Rekonsiliasi = {
  /** Jumlah yang diharapkan: keluar sebelumnya − kematian − pindah bersih. */
  diharapkan: number | null;
  keluarSebelumnya: number | null;
  kematianAntara: number;
  /** Keluar − masuk lewat mutasi antar bedeng pada rentang yang sama. */
  pindahBersihAntara: number;
  seimbang: boolean;
};

/**
 * Selisih bersih bibit yang berpindah KELUAR dari sebuah bedeng pada rentang
 * tanggal (keluar − masuk). Positif berarti populasi bedeng ini berkurang.
 *
 * Tanpa angka ini, satu mutasi yang dicatat jujur akan tampak sebagai selisih
 * pada milestone berikutnya — persis kebalikan dari tujuan mencatatnya
 * (PRD §7.1: setiap sortir/pindah dicatat agar asal-usul tetap terlacak).
 */
export async function pindahBersih(
  bedengId: number,
  dariTanggalEksklusif: string,
  sampaiTanggalInklusif: string,
  pelaksana: Pelaksana = db,
): Promise<number> {
  const [row] = await pelaksana
    .select({
      keluar: sql<number>`coalesce(sum(${perpindahanBibit.jumlah}) filter (where ${perpindahanBibit.bedengAsalId} = ${bedengId}), 0)::int`,
      masuk: sql<number>`coalesce(sum(${perpindahanBibit.jumlah}) filter (where ${perpindahanBibit.bedengTujuanId} = ${bedengId}), 0)::int`,
    })
    .from(perpindahanBibit)
    .where(
      and(
        gt(perpindahanBibit.tanggal, dariTanggalEksklusif),
        lte(perpindahanBibit.tanggal, sampaiTanggalInklusif),
        sql`(${perpindahanBibit.bedengAsalId} = ${bedengId} or ${perpindahanBibit.bedengTujuanId} = ${bedengId})`,
      ),
    );
  return (row?.keluar ?? 0) - (row?.masuk ?? 0);
}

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
  pelaksana: Pelaksana = db,
  catatanId?: number,
): Promise<Rekonsiliasi> {
  const kosong: Rekonsiliasi = {
    diharapkan: null, keluarSebelumnya: null, kematianAntara: 0,
    pindahBersihAntara: 0, seimbang: true,
  };
  // Semai adalah hulu — tidak ada yang direkonsiliasi.
  if (tahapBaru === "semai" || jumlahMasuk === null) return kosong;

  const idxBaru = TAHAP_URUT.indexOf(tahapBaru);

  // Cari milestone sebelumnya yang paling dekat (tahap lebih awal) di bedeng ini.
  const sebelum = await pelaksana
    .select()
    .from(catatanTahap)
    .where(and(
      eq(catatanTahap.bedengId, bedengId),
      lte(catatanTahap.tanggalAktivitas, tanggalBaru),
    ))
    .orderBy(asc(catatanTahap.tanggalAktivitas), asc(catatanTahap.id));

  // Acuan = catatan TERAKHIR dari tahap tertinggi di bawah tahap baru.
  // Tanpa pengurut kedua (tanggal, lalu id), tahap yang tercatat dua kali —
  // mis. monitoring susulan — membuat rekonsiliasi memakai catatan terawal.
  const kandidat = sebelum
    .filter((r) => TAHAP_URUT.indexOf(r.tahap) < idxBaru)
    .sort(
      (a, b) =>
        TAHAP_URUT.indexOf(b.tahap) - TAHAP_URUT.indexOf(a.tahap) ||
        b.tanggalAktivitas.localeCompare(a.tanggalAktivitas) ||
        b.id - a.id,
    );

  const prev = kandidat[0];
  if (!prev) return kosong; // tak ada acuan sebelumnya

  // Semai dan sambung adalah peristiwa, bukan potret. Penilaian berikutnya
  // mencakup seluruh tambahan sampai tanggal target. Penilaian tetap TERBARU.
  const acuan = prev.tahap === "sambung" || prev.tahap === "semai"
    ? sebelum.filter((r) => r.tahap === prev.tahap)
    : [prev];
  const angkaAcuan = acuan.map((r) => hitungKeluar(r.tahap, r));
  const keluarAcuan = angkaAcuan.every((angka) => angka === null)
    ? null
    : angkaAcuan.reduce<number>((total, angka) => total + (angka ?? 0), 0);
  if (keluarAcuan === null) return { ...kosong, seimbang: true };
  // Peristiwa incremental tidak menyerap kematian seperti potret penilaian.
  // Mulai dari peristiwa pertama; kematian antarfragmen tidak boleh hilang.
  const tanggalAcuan = acuan[0].tanggalAktivitas;

  // Sambung adalah peristiwa incremental: yang sudah disambung bukan lagi
  // saldo untuk sambung berikutnya. Sisa tidak disambung tidak dijumlahkan.
  const disambungSebelumnya = tahapBaru === "sambung"
    ? sebelum
        .filter((r) => r.tahap === "sambung" && (
          r.tanggalAktivitas < tanggalBaru ||
          (r.tanggalAktivitas === tanggalBaru && (catatanId === undefined || r.id < catatanId))
        ))
        .reduce((total, r) => total + (r.jumlahDisambung ?? 0), 0)
    : 0;
  const keluarSebelumnya = keluarAcuan - disambungSebelumnya;

  // Jumlahkan kematian di log pemeliharaan antara tanggal milestone sebelumnya
  // dan tanggal milestone baru.
  const [mati] = await pelaksana
    .select({ total: sql<number>`coalesce(sum(${kematianBibit.jumlah}), 0)::int` })
    .from(kematianBibit)
    .where(
      and(
        eq(kematianBibit.bedengId, bedengId),
        gt(kematianBibit.tanggalAktivitas, tanggalAcuan),
        lte(kematianBibit.tanggalAktivitas, tanggalBaru),
      ),
    );

  const kematianAntara = mati?.total ?? 0;

  // Mutasi antar bedeng ikut menjelaskan penyusutan/penambahan populasi.
  const pindahBersihAntara = await pindahBersih(
    bedengId,
    tanggalAcuan,
    tanggalBaru,
    pelaksana,
  );

  const diharapkan = keluarSebelumnya - kematianAntara - pindahBersihAntara;

  return {
    diharapkan,
    keluarSebelumnya,
    kematianAntara,
    pindahBersihAntara,
    seimbang: jumlahMasuk === diharapkan,
  };
}

/**
 * Populasi bibit terkini sebuah bedeng. `null` bila bedeng belum punya catatan
 * — populasi tidak diketahui, bukan nol.
 *
 * Dulu dihitung dari milestone TERAKHIR saja: keluar tahap tertinggi dikurangi
 * kematian dan mutasi sesudahnya. Cara itu benar hanya bila satu bedeng
 * bergerak utuh dari tahap ke tahap. Begitu penyambungan berjalan sebagian,
 * ia salah besar: bedeng berisi 10.000 batang bawah yang baru 100 tersambung
 * punya milestone tertinggi `sambung` dengan `jumlahDisambung = 100`, sehingga
 * populasinya dilaporkan 100 — 9.900 sisanya lenyap dari seluruh layar dan
 * dari penjaga mutasi maupun penjaga kematian yang memakai angka ini.
 *
 * Sekarang ia menjumlahkan SELURUH keadaan yang dihitung `komposisi-bedeng.ts`,
 * jadi bedeng yang tahapnya campur ikut terhitung utuh.
 */
export async function populasiTerkini(bedengId: number): Promise<number | null> {
  const { hidup } = await komposisiBedeng(bedengId);
  return hidup;
}
