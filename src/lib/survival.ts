/**
 * Survival bedeng — rumus dan skala warna, tanpa akses database.
 *
 * Dipisah dari `survival-bedeng.ts` (server-only) supaya komponen klien dan
 * skrip uji bisa memakainya. Rumusnya SAMA dengan `survivalRate()` di kpi.ts:
 * survival = (jumlah awal disemai − Σ kematian tercatat) ÷ jumlah awal disemai.
 * Seleksi yang ditolak dan bibit yang sudah tersalur BUKAN kematian, jadi tidak
 * menurunkan survival.
 */

/** Bawaan bila pengaturan `target_survival` belum ada (migrasi 0004 belum jalan). */
export const TARGET_SURVIVAL_BAWAAN = 85;

/** Survival dalam persen, atau `null` bila jumlah disemai tidak diketahui / nol. */
export function persenSurvival(disemai: number | null, mati: number): number | null {
  if (disemai === null || !(disemai > 0)) return null;
  return (Math.max(0, disemai - mati) / disemai) * 100;
}

/** Baca target dari nilai pengaturan; nilai rusak jatuh ke bawaan, bukan NaN. */
export function bacaTargetSurvival(nilai: string | null | undefined): number {
  // Koma desimal diterima, sama seperti setelan angka lain.
  const n = nilai == null || nilai.trim() === "" ? NaN : Number(nilai.replace(",", "."));
  return Number.isFinite(n) && n > 0 && n <= 100 ? n : TARGET_SURVIVAL_BAWAAN;
}

/**
 * Tangga warna survival: satu rona hijau, terang → pekat = survival rendah →
 * tinggi. Nilainya sama dengan `--color-tahap-1..5` (globals.css) yang sudah
 * diuji monoton dengan ujung teringan 2,07:1 terhadap kertas; teks di atasnya
 * dipilih per langkah dengan APCA (tinta Lc 62 di langkah 1, putih Lc ≥ 59 di
 * langkah 2–5).
 */
export const TANGGA_SURVIVAL = [
  { isi: "#63c88b", teks: "#111815" },
  { isi: "#47ad71", teks: "#ffffff" },
  { isi: "#279259", teks: "#ffffff" },
  { isi: "#017843", teks: "#ffffff" },
  { isi: "#005d32", teks: "#ffffff" },
] as const;

export type SkalaSurvival = {
  /** Enam batas untuk lima kelas, naik. Kelas i = [batas[i], batas[i+1]). */
  batas: number[];
  /** Indeks kelas 0..4 untuk sebuah persen. */
  kelas: (persen: number) => number;
};

/**
 * Lima kelas sama lebar yang MENGIKUTI DATA, bukan pita tetap.
 *
 * Survival antar bedeng biasanya rapat (data impor 2026: 85,3–89,2%). Pita tetap
 * seperti ≥95 / 90–95 / 85–90 / <85 akan mewarnai semua kotak sama, sehingga peta
 * tidak menunjukkan apa pun. Rentangnya dibulatkan ke persen bulat dan selalu
 * memuat target, jadi legenda tetap terbaca jujur ("85–86%"). Bedeng di bawah
 * target ditandai terpisah (bingkai + ikon), bukan lewat warna saja. Angka
 * persisnya tetap tertulis di setiap kotak, sehingga selisih satu poin tidak
 * bisa terbaca sebagai jurang.
 */
export function skalaSurvival(nilai: number[], target: number): SkalaSurvival {
  const ada = nilai.filter((v) => Number.isFinite(v));
  let bawah = Math.floor(Math.min(target, ...(ada.length ? ada : [target])));
  let atas = Math.ceil(Math.max(...(ada.length ? ada : [100])));
  if (atas > 100) atas = 100;
  // Lebar minimal 5 poin: dengan rentang lebih sempit, satu kelas < 1 poin dan
  // warna mulai membesar-besarkan selisih yang tidak berarti.
  if (atas - bawah < 5) {
    atas = Math.min(100, bawah + 5);
    bawah = atas - 5;
  }
  const lebar = (atas - bawah) / 5;
  const batas = Array.from({ length: 6 }, (_, i) => bawah + lebar * i);
  return {
    batas,
    kelas: (p) => Math.max(0, Math.min(4, Math.floor((p - bawah) / lebar))),
  };
}

/** Persen dengan satu desimal, gaya Indonesia: 87,6. */
export function persenSatu(p: number): string {
  return p.toLocaleString("id-ID", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
}

/** Label batas legenda: bulat bila bulat, selebihnya satu desimal. */
export function labelBatas(p: number): string {
  return Number.isInteger(p) ? String(p) : persenSatu(p);
}

/** Hari dari `dari` ke `sampai` (tanggal ISO), dihitung di UTC — bebas zona waktu. */
export function selisihHari(dari: string, sampai: string): number {
  return Math.round(
    (Date.parse(`${sampai.slice(0, 10)}T00:00:00Z`) - Date.parse(`${dari.slice(0, 10)}T00:00:00Z`)) / 86400000,
  );
}

/** `YYYY-MM` digeser `n` bulan. */
export function tambahBulan(bulan: string, n: number): string {
  const d = new Date(Date.UTC(+bulan.slice(0, 4), +bulan.slice(5, 7) - 1 + n, 1));
  return d.toISOString().slice(0, 7);
}

/**
 * Rentang sumbu bullet bar survival: memuat target dan seluruh nilai, dengan
 * satu poin ruang di kedua sisi dan lebar minimal 5 poin. Satu rentang untuk
 * SEMUA baris tabel — bullet yang berskala sendiri-sendiri tidak bisa
 * dibandingkan antar baris.
 */
export function rentangBullet(nilai: number[], target: number): [number, number] {
  const ada = nilai.filter((v) => Number.isFinite(v));
  let bawah = Math.floor(Math.min(target, ...ada)) - 1;
  let atas = Math.min(100, Math.ceil(Math.max(target, ...ada)) + 1);
  if (atas - bawah < 5) {
    bawah = Math.max(0, atas - 5);
    if (atas - bawah < 5) atas = Math.min(100, bawah + 5);
  }
  return [bawah, atas];
}
