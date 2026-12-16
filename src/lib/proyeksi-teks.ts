/**
 * Kalimat "dasar" proyeksi, dipakai bersama oleh dashboard pemeriksa dan
 * dokumen laporan mingguan supaya keduanya tidak berbeda.
 *
 * Snapshot laporan yang dikunci sebelum proyeksi ditetapkan tidak punya
 * penanda `tetap`; untuk itu kalimat rumus Lampiran B yang lama tetap dipakai
 * agar bukti yang sudah dikirim tidak berubah makna.
 */
import { angka } from "@/lib/utils";

type ProyeksiTeks = {
  proyeksiCapaian: number;
  tetap?: true;
  kapasitasSambungMinggu?: number;
  jendelaMinggu?: number;
  yieldPersen?: number;
};

export function dasarHitungProyeksi(p: ProyeksiTeks): string {
  if (p.tetap) {
    return `Proyeksi ${angka(p.proyeksiCapaian)} bibit adalah angka tetap yang ditetapkan manajemen (Master data → Pengaturan)`;
  }
  const yieldTeks = (p.yieldPersen ?? 0).toLocaleString("id-ID", { maximumFractionDigits: 1 });
  return `Dasar hitung (Lampiran B): ${angka(p.kapasitasSambungMinggu)}/minggu × ${p.jendelaMinggu} minggu × yield ${yieldTeks}% + stok siap salur. Pembatas: kapasitas penyambungan`;
}
