/**
 * Rencana penyaluran kumulatif — garis lurus dari `mulai` (0 bibit) ke
 * `batas` (target penuh). Aman dipakai di klien (Kurva S) maupun server
 * (beranda, dashboard pemeriksa), supaya angka deviasi di kartu dan di grafik
 * berasal dari rumus yang sama.
 *
 * Sistem belum menyimpan rencana salur per bulan; garis lurus adalah rencana
 * paling netral yang bisa diturunkan dari target dan dua tanggal di
 * pengaturan (mulai_salur, batas_kontrak).
 */
import { selisihHari } from "./survival";

export function rencanaPada(tanggal: string, mulai: string, batas: string, target: number): number {
  if (tanggal <= mulai) return 0;
  if (tanggal >= batas) return target;
  const total = selisihHari(mulai, batas);
  return total > 0 ? Math.round((target * selisihHari(mulai, tanggal)) / total) : target;
}
