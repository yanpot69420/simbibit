/**
 * Export laporan mingguan ke Excel (ExcelJS).
 * Beberapa sheet agar pemeriksa bisa menyortir/menyaring sendiri:
 * Ringkasan, Corong, Success per klon, Realisasi per kabupaten & kelompok.
 */

import "server-only";
import ExcelJS from "exceljs";
import type { DataLaporan } from "@/lib/laporan-mingguan";

const JUDUL = "FFE8F3EC";
const num = "#,##0";

function headerBaris(ws: ExcelJS.Worksheet, judul: string[]) {
  const row = ws.addRow(judul);
  row.font = { bold: true };
  row.eachCell((c) => {
    c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: JUDUL } };
    c.border = { bottom: { style: "thin" } };
  });
}

export async function laporanKeExcel(d: DataLaporan): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "SIMBIBIT";
  wb.created = new Date();

  /* --- Ringkasan --- */
  const ws = wb.addWorksheet("Ringkasan");
  ws.columns = [{ width: 34 }, { width: 20 }, { width: 40 }];
  ws.addRow([d.kontraktor]).font = { bold: true, size: 13 };
  ws.addRow(["Laporan Mingguan Produksi & Penyaluran"]).font = { bold: true };
  ws.addRow(["Nomor", d.nomor]);
  ws.addRow(["Periode", `${d.periodeMulai} s.d. ${d.periodeSelesai}`]);
  ws.addRow(["Cutoff (tanggal aktivitas)", d.cutoff]);
  ws.addRow(["Dibekukan pada", d.dibuatPada]);
  ws.addRow([]);

  headerBaris(ws, ["Indikator", "Nilai", "Keterangan"]);
  const pct = (n: number | null) => (n === null ? "tidak tersedia" : `${n.toFixed(1)}%`);
  const rows: [string, string | number, string][] = [
    ["Realisasi penyaluran", pct(d.realisasi.persen), `${d.realisasi.tersalur} dari target ${d.realisasi.target}`],
    ["Success rate sambung (tertimbang)", pct(d.successRate.agregatTertimbang), `Σ berhasil ${d.successRate.berhasil} ÷ Σ disambung ${d.successRate.disambung}`],
    ["  — rata-rata persen antar bedeng", pct(d.successRate.rataRataPersen), "kontras; angka resmi adalah yang tertimbang"],
    ["Survival rate (batch ber-form)", pct(d.survival.persen), `${d.survival.batchTerhitung} batch terhitung; ${d.survival.takTersedia} batch baseline tidak tersedia`],
    ["Proyeksi capaian s.d. Des 2026", d.proyeksi.proyeksiCapaian, `${pct(d.proyeksi.target ? (d.proyeksi.proyeksiCapaian / d.proyeksi.target) * 100 : null)} dari target; pembatas kapasitas penyambungan`],
    ["Selisih belum dijelaskan", d.integritas.selisih, "lihat Laporan Rekonsiliasi"],
    ["Koreksi resmi tercatat", d.integritas.koreksi, "permanen di audit log"],
  ];
  rows.forEach((r) => ws.addRow(r));

  /* --- Corong --- */
  const wc = wb.addWorksheet("Corong");
  wc.columns = [{ width: 24 }, { width: 16 }];
  headerBaris(wc, ["Tahap", "Jumlah bibit"]);
  const c = d.corong;
  (
    [
      ["Populasi", c.populasi],
      ["Siap sambung", c.siapSambung],
      ["Disambung", c.disambung],
      ["Berhasil sambung", c.berhasil],
      ["Lolos seleksi", c.lolosSeleksi],
      ["Siap salur (stok)", c.siapSalur],
      ["Tersalur", c.tersalur],
    ] as [string, number][]
  ).forEach(([nama, n]) => {
    const row = wc.addRow([nama, n]);
    row.getCell(2).numFmt = num;
  });

  /* --- Success per klon --- */
  const wk = wb.addWorksheet("Success per klon");
  wk.columns = [{ width: 20 }, { width: 14 }, { width: 14 }, { width: 14 }];
  headerBaris(wk, ["Klon entres", "Disambung", "Berhasil", "Success rate"]);
  d.successRate.perKlon.forEach((k) => {
    const row = wk.addRow([k.klon, k.disambung, k.berhasil, k.persen === null ? "—" : k.persen / 100]);
    row.getCell(2).numFmt = num;
    row.getCell(3).numFmt = num;
    if (k.persen !== null) row.getCell(4).numFmt = "0.0%";
  });

  /* --- Realisasi per kabupaten --- */
  const wkab = wb.addWorksheet("Realisasi kabupaten");
  wkab.columns = [{ width: 18 }, { width: 16 }, { width: 16 }, { width: 12 }];
  headerBaris(wkab, ["Kabupaten", "Target alokasi", "Tersalur", "Realisasi"]);
  d.realisasi.perKabupaten.forEach((k) => {
    const row = wkab.addRow([k.label, k.target, k.tersalur, k.target ? k.tersalur / k.target : 0]);
    row.getCell(2).numFmt = num;
    row.getCell(3).numFmt = num;
    row.getCell(4).numFmt = "0.0%";
  });

  /* --- Realisasi per kelompok --- */
  const wkel = wb.addWorksheet("Realisasi kelompok");
  wkel.columns = [{ width: 24 }, { width: 16 }, { width: 16 }, { width: 16 }, { width: 12 }];
  headerBaris(wkel, ["Kelompok tani", "Kabupaten", "Target alokasi", "Tersalur", "Realisasi"]);
  d.realisasi.perKelompok.forEach((k) => {
    const row = wkel.addRow([k.nama, k.label, k.target, k.tersalur, k.target ? k.tersalur / k.target : 0]);
    row.getCell(3).numFmt = num;
    row.getCell(4).numFmt = num;
    row.getCell(5).numFmt = "0.0%";
  });

  const buf = await wb.xlsx.writeBuffer();
  return Buffer.from(buf);
}
