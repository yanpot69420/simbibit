import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/** Format angka gaya Indonesia: 1.234.567 */
export function angka(n: number | null | undefined): string {
  if (n === null || n === undefined) return "—";
  return new Intl.NumberFormat("id-ID").format(n);
}

/**
 * Angka ringkas untuk kartu ringkasan: 1.966.940 -> "1,97 jt", 745.864 -> "746 rb".
 * Dipakai HANYA di kartu KPI. Tabel, dokumen cetak, dan ekspor Excel tetap
 * memakai angka penuh — pemeriksa harus bisa menjumlahkan sendiri.
 */
export function angkaRingkas(n: number | null | undefined): string {
  if (n === null || n === undefined) return "—";
  const abs = Math.abs(n);
  if (abs >= 1_000_000) {
    return `${(n / 1_000_000).toFixed(2).replace(".", ",")} jt`;
  }
  if (abs >= 10_000) {
    return `${Math.round(n / 1000).toLocaleString("id-ID")} rb`;
  }
  return angka(n);
}

/** Persentase satu desimal; mengembalikan "—" bila penyebut nol/tidak ada. */
export function persen(
  pembilang: number | null | undefined,
  penyebut: number | null | undefined,
): string {
  if (!penyebut || pembilang === null || pembilang === undefined) return "—";
  return `${((pembilang / penyebut) * 100).toFixed(1)}%`;
}

/**
 * Label tampilan sebuah blok: namanya bila diisi, selain itu "Blok {kode}".
 *
 * Sengaja bukan gabungan keduanya. Seed mengisi nama dengan "Blok A".."Blok H",
 * sehingga menampilkan kode dan nama sekaligus akan terbaca "Blok A · Blok A".
 * Dengan satu label, tampilan data lama persis seperti sebelumnya dan langsung
 * ikut berubah begitu operator mengganti nama bloknya.
 *
 * Label padat bedeng (`A-07`) dan nomor kartu (`KB-A-07`) TETAP memakai kode,
 * bukan fungsi ini — keduanya harus sama persis dengan yang tertulis di kartu
 * fisik lapangan.
 */
export function labelBlok(kode: string, nama?: string | null): string {
  return nama?.trim() || `Blok ${kode}`;
}

const BULAN = [
  "Januari", "Februari", "Maret", "April", "Mei", "Juni",
  "Juli", "Agustus", "September", "Oktober", "November", "Desember",
];

/** "2026-07-20" -> "20 Juli 2026" */
export function tanggalPanjang(iso: string | Date | null | undefined): string {
  if (!iso) return "—";
  const d = typeof iso === "string" ? new Date(iso + "T00:00:00") : iso;
  if (Number.isNaN(d.getTime())) return "—";
  return `${d.getDate()} ${BULAN[d.getMonth()]} ${d.getFullYear()}`;
}

/**
 * Tanggal sebuah `Date` sebagai YYYY-MM-DD menurut ZONA WAKTU SETEMPAT.
 *
 * Sengaja bukan `toISOString().slice(0,10)`, yang selalu memakai UTC. Seluruh
 * tanggal di aplikasi ini adalah tanggal lapangan di Konawe Selatan (WITA,
 * UTC+8); dengan UTC, sepanjang 00:00–08:00 WITA sistem menyebut hari kemarin.
 * Container produksi menyetel `TZ=Asia/Makassar` (lihat Dockerfile) sehingga
 * "setempat" di server berarti WITA, sama dengan yang dilihat operator.
 */
export function tanggalLokal(d: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** Tanggal hari ini dalam format YYYY-MM-DD (waktu setempat, bukan UTC). */
export function hariIni(): string {
  return tanggalLokal(new Date());
}

/** Selisih hari antara dua tanggal ISO (b - a). */
export function selisihHari(a: string, b: string): number {
  const ms =
    new Date(b + "T00:00:00").getTime() - new Date(a + "T00:00:00").getTime();
  return Math.round(ms / 86_400_000);
}

/** Tambah n hari ke tanggal ISO, hasil ISO. */
export function tambahHari(iso: string, n: number): string {
  const d = new Date(iso + "T00:00:00");
  d.setDate(d.getDate() + n);
  return tanggalLokal(d);
}

const SATUAN = [
  "", "satu", "dua", "tiga", "empat", "lima",
  "enam", "tujuh", "delapan", "sembilan", "sepuluh", "sebelas",
];

/**
 * Angka menjadi kata — dipakai pada baris "Terbilang" di BAST.
 * Dokumen serah terima resmi di Indonesia hampir selalu memuatnya.
 */
export function terbilang(n: number): string {
  const f = (x: number): string => {
    if (x < 12) return SATUAN[x];
    if (x < 20) return `${f(x - 10)} belas`;
    if (x < 100) return `${f(Math.floor(x / 10))} puluh ${f(x % 10)}`.trim();
    if (x < 200) return `seratus ${f(x - 100)}`.trim();
    if (x < 1000) return `${f(Math.floor(x / 100))} ratus ${f(x % 100)}`.trim();
    if (x < 2000) return `seribu ${f(x - 1000)}`.trim();
    if (x < 1_000_000)
      return `${f(Math.floor(x / 1000))} ribu ${f(x % 1000)}`.trim();
    if (x < 1_000_000_000)
      return `${f(Math.floor(x / 1_000_000))} juta ${f(x % 1_000_000)}`.trim();
    return String(x);
  };
  if (n === 0) return "nol";
  const hasil = f(Math.trunc(Math.abs(n))).replace(/\s+/g, " ").trim();
  return hasil.charAt(0).toUpperCase() + hasil.slice(1);
}
