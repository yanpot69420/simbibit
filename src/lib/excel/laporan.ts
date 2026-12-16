/**
 * Export laporan mingguan ke Excel (ExcelJS).
 * Beberapa sheet agar pemeriksa bisa menyortir/menyaring sendiri:
 * Ringkasan, Corong, Komposisi, Komposisi per blok, Sambung per klon,
 * Success per klon, Realisasi per kabupaten & kelompok.
 */

import "server-only";
import ExcelJS from "exceljs";
import type { DataLaporan } from "@/lib/laporan-mingguan";
import { KEADAAN, LABEL_KEADAAN, KET_KEADAAN } from "@/lib/keadaan-bedeng";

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
    ["Proyeksi capaian s.d. Des 2026", d.proyeksi.proyeksiCapaian, `${pct(d.proyeksi.target ? (d.proyeksi.proyeksiCapaian / d.proyeksi.target) * 100 : null)} dari target; ${d.proyeksi.tetap ? "angka tetap (pengaturan)" : "pembatas kapasitas penyambungan"}`],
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

  /* --- Komposisi: di mana bibitnya berada pada tanggal cutoff ---
   *
   * Sheet Corong di atas KUMULATIF — berapa yang pernah melewati tiap tahap.
   * Sheet ini menjawab pertanyaan lain dan itulah yang dipakai merencanakan
   * pekerjaan pekan berikutnya. Keduanya sengaja dipisah supaya angkanya tidak
   * dijumlahkan silang oleh pembaca.
   *
   * Snapshot yang dikunci sebelum bagian ini ada tidak memuat `komposisi`;
   * sheetnya diganti keterangan, bukan diisi nol.
   */
  const komp = d.komposisi;
  const wkomp = wb.addWorksheet("Komposisi");
  wkomp.columns = [{ width: 24 }, { width: 16 }, { width: 10 }, { width: 56 }];
  if (!komp) {
    wkomp.addRow(["Tidak tersedia untuk laporan ini."]).font = { bold: true };
    wkomp.addRow([
      "Snapshot laporan ini dikunci sebelum rincian komposisi ada, dan angka beku tidak dihitung ulang (PRD §9.2).",
    ]);
  } else {
    const totalKomp = KEADAAN.reduce((s, k) => s + komp.keadaan[k], 0);
    wkomp.addRow([`Komposisi bibit per ${d.cutoff}`]).font = { bold: true, size: 12 };
    wkomp.addRow([
      "Di mana bibitnya berada pada tanggal cutoff — berbeda dari sheet Corong, yang menghitung berapa yang pernah melewati tiap tahap.",
    ]);
    wkomp.addRow([]);
    headerBaris(wkomp, ["Keadaan", "Jumlah bibit", "Porsi", "Keterangan"]);
    KEADAAN.forEach((k) => {
      const row = wkomp.addRow([
        LABEL_KEADAAN[k],
        komp.keadaan[k],
        totalKomp ? komp.keadaan[k] / totalKomp : 0,
        KET_KEADAAN[k],
      ]);
      row.getCell(2).numFmt = num;
      row.getCell(3).numFmt = "0.0%";
    });
    const totalRow = wkomp.addRow(["Jumlah seluruh keadaan", totalKomp, totalKomp ? 1 : 0, ""]);
    totalRow.font = { bold: true };
    totalRow.getCell(2).numFmt = num;
    totalRow.getCell(3).numFmt = "0.0%";

    /*
     * Jembatan menuju "bibit hidup" di sheet per blok.
     *
     * Kematian dan mutasi yang tercatat SETELAH milestone terakhir sebuah
     * bedeng mengurangi populasinya, tetapi `kematian_bibit` tidak menyimpan
     * tahap sehingga keduanya tidak bisa ditempatkan pada ember mana pun.
     * Tanpa baris ini, dua sheet bersebelahan menampilkan dua total berbeda
     * tanpa keterangan — dan pemeriksa yang menjumlahkan sendiri akan
     * menganggapnya kesalahan hitung.
     */
    const susut = totalKomp - komp.hidup;
    if (susut !== 0) {
      const rowSusut = wkomp.addRow([
        "Kematian & mutasi setelah catatan terakhir",
        -susut,
        "",
        "Tidak dapat ditempatkan pada tahap tertentu — kematian tidak menyimpan tahap.",
      ]);
      rowSusut.getCell(2).numFmt = num;
    }
    const rowHidup = wkomp.addRow([
      "Bibit hidup",
      komp.hidup,
      "",
      "Angka yang dipakai sheet Komposisi per blok dan layar daftar bedeng.",
    ]);
    rowHidup.font = { bold: true };
    rowHidup.getCell(2).numFmt = num;

    wkomp.addRow([]);
    wkomp.addRow(["Bedeng bercatatan", komp.bedengBercatatan]);
    wkomp.addRow([
      "Bedeng tanpa catatan",
      komp.bedengTanpaCatatan,
      "",
      "Tidak ikut terhitung — belum diketahui, bukan nol (PRD §9).",
    ]);
    wkomp.addRow([
      "Bedeng berisi >1 keadaan",
      komp.bedengCampur,
      "",
      "Bedeng yang isinya campur; label tahapnya hanya menyebut yang terjauh.",
    ]);
    wkomp.addRow([
      "Bedeng berangka janggal",
      komp.bedengJanggal,
      "",
      "Jumlah antar tahap tidak masuk akal — lihat Laporan Rekonsiliasi.",
    ]);

    /* --- Komposisi per blok --- */
    const wblok = wb.addWorksheet("Komposisi per blok");
    wblok.columns = [
      { width: 10 },
      { width: 10 },
      { width: 14 },
      { width: 14 },
      ...KEADAAN.map(() => ({ width: 16 })),
    ];
    headerBaris(wblok, [
      "Blok",
      "Bedeng",
      "Tanpa catatan",
      "Bibit hidup",
      ...KEADAAN.map((k) => LABEL_KEADAAN[k]),
    ]);
    komp.perBlok.forEach((b) => {
      const row = wblok.addRow([
        b.kode,
        b.bedeng,
        b.tanpaCatatan,
        b.hidup,
        ...KEADAAN.map((k) => b.keadaan[k]),
      ]);
      for (let i = 2; i <= 4 + KEADAAN.length; i++) row.getCell(i).numFmt = num;
    });
    const jml = wblok.addRow([
      "Jumlah",
      komp.bedengBercatatan + komp.bedengTanpaCatatan,
      komp.bedengTanpaCatatan,
      komp.hidup,
      ...KEADAAN.map((k) => komp.keadaan[k]),
    ]);
    jml.font = { bold: true };
    for (let i = 2; i <= 4 + KEADAAN.length; i++) jml.getCell(i).numFmt = num;
  }

  /* --- Sambung per klon: SELURUH catatan sambung ---
   *
   * Berbeda dari sheet "Success per klon" di bawah, yang menjoin sambung
   * dengan monitoring sehingga hanya memuat bedeng yang sudah dimonitor.
   * Selama penyambungan berjalan, sebagian besar bedeng belum punya catatan
   * monitoring dan karenanya tidak muncul di sana sama sekali.
   */
  const wsam = wb.addWorksheet("Sambung per klon");
  wsam.columns = [{ width: 20 }, { width: 12 }, { width: 16 }, { width: 12 }, { width: 16 }, { width: 16 }];
  if (!d.klonSambung) {
    wsam.addRow(["Tidak tersedia untuk laporan ini."]).font = { bold: true };
    wsam.addRow(["Snapshot dikunci sebelum bagian ini ada; angka beku tidak dihitung ulang."]);
  } else {
    headerBaris(wsam, [
      "Klon entres",
      "Bedeng",
      "Disambung",
      "Porsi",
      "Tanggal awal",
      "Tanggal akhir",
    ]);
    const totalSam = d.klonSambung.reduce((s, k) => s + k.disambung, 0);
    d.klonSambung.forEach((k) => {
      const row = wsam.addRow([
        k.klon ?? "(belum dicatat)",
        k.bedeng,
        k.disambung,
        totalSam ? k.disambung / totalSam : 0,
        k.tanggalAwal ?? "—",
        k.tanggalAkhir ?? "—",
      ]);
      row.getCell(2).numFmt = num;
      row.getCell(3).numFmt = num;
      row.getCell(4).numFmt = "0.0%";
    });
    const totalRow = wsam.addRow(["Jumlah", "", totalSam, totalSam ? 1 : 0, "", ""]);
    totalRow.font = { bold: true };
    totalRow.getCell(3).numFmt = num;
    totalRow.getCell(4).numFmt = "0.0%";
  }

  /* --- Success per klon --- */
  const wk = wb.addWorksheet("Success per klon");
  wk.columns = [{ width: 20 }, { width: 14 }, { width: 14 }, { width: 14 }];
  // Angka "Disambung" di sini SENGAJA berbeda dari sheet "Sambung per klon":
  // hanya bedeng yang sudah dimonitor yang boleh masuk rasio keberhasilan.
  // Tanpa keterangan ini, selisih keduanya terbaca sebagai kesalahan hitung.
  wk.addRow([
    "Hanya bedeng yang sudah dimonitor. Untuk seluruh penyambungan termasuk yang belum dimonitor, lihat sheet \"Sambung per klon\".",
  ]);
  wk.addRow([]);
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
