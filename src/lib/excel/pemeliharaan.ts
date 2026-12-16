import "server-only";
import ExcelJS from "exceljs";
import { alasanTanggalTidakSah, MAKS_JUMLAH } from "@/lib/validasi";

export type KegiatanPemeliharaan = { baris: number; blok: string; tanggal: string; siram: boolean; pupuk: boolean; penyiangan: boolean; hama: boolean; pemangkasan: boolean; nomorForm: string | null; catatan: string | null };
export type KematianPemeliharaan = { baris: number; blok: string; nomor: string; tanggal: string; jumlah: number; penyebab: string | null };
export type GalatPemeliharaan = { sheet: string; baris: number; pesan: string };
export type HasilParsePemeliharaan = { kegiatan: KegiatanPemeliharaan[]; kematian: KematianPemeliharaan[]; galat: GalatPemeliharaan[] };

export async function parsePemeliharaan(buffer: Buffer): Promise<HasilParsePemeliharaan> {
  const hasil: HasilParsePemeliharaan = { kegiatan: [], kematian: [], galat: [] };
  const gagalBerkas = (pesan: string) => { hasil.galat.push({ sheet: "Berkas", baris: 0, pesan }); return hasil; };
  if (buffer.length > MAKS_BERKAS_PEMELIHARAAN) return gagalBerkas("Berkas melebihi 5 MB.");
  const wb = new ExcelJS.Workbook();
  try { await wb.xlsx.load(buffer as unknown as ArrayBuffer); }
  catch { return gagalBerkas("Berkas .xlsx rusak atau tidak dapat dibaca."); }
  if (wb.worksheets.length !== 2 || !wb.getWorksheet("Kegiatan") || !wb.getWorksheet("Kematian")) return gagalBerkas("Gunakan template pemeliharaan dengan tepat dua sheet: Kegiatan dan Kematian.");
  let jumlahBaris = 0;
  for (const nama of ["Kegiatan", "Kematian"]) {
    const ws = wb.getWorksheet(nama)!;
    const header = nama === "Kegiatan" ? HEADER_KEGIATAN : HEADER_KEMATIAN;
    const rowHeader = ws.getRow(1);
    if (rowHeader.cellCount !== header.length || header.some((h, i) => rowHeader.getCell(i + 1).value !== h)) {
      hasil.galat.push({ sheet: nama, baris: 1, pesan: "Header harus persis sesuai template, termasuk urutan dan jumlah kolom." });
      continue;
    }
    const kunci = new Set<string>();
    ws.eachRow((row, n) => {
      if (n === 1 || !row.hasValues) return;
      const terisi = Array.from({ length: row.cellCount }, (_, i) => row.getCell(i + 1).value).some(v => v != null && v !== "");
      if (!terisi) return;
      jumlahBaris++;
      if (jumlahBaris > MAKS_BARIS_PEMELIHARAAN) return;
      const v = (i: number) => row.getCell(i).value;
      const t = (i: number) => v(i) == null ? "" : String(v(i)).trim();
      const tanggal = t(nama === "Kegiatan" ? 2 : 3);
      try {
        row.eachCell(cell => {
          if (cell.value != null && typeof cell.value !== "string" && typeof cell.value !== "number") throw new Error("Formula, tanggal Excel, dan sel nonteks/nonangka tidak didukung; gunakan teks YYYY-MM-DD.");
          if (Number(cell.col) > header.length && cell.value !== "") throw new Error("Kolom tambahan tidak boleh diisi.");
        });
        if (typeof v(1) !== "string" || !t(1) || t(1).length > 8) throw new Error("Blok wajib kode teks, maksimal 8 karakter.");
        if (nama === "Kematian" && (typeof v(2) !== "string" || !t(2) || t(2).length > 16)) throw new Error("No. Bedeng wajib teks persis seperti master (termasuk nol awal).");
        if (alasanTanggalTidakSah(tanggal)) throw new Error(`Tanggal ${tanggal} ${alasanTanggalTidakSah(tanggal)}.`);
        const key = JSON.stringify([t(1), ...(nama === "Kematian" ? [t(2)] : []), tanggal]);
        if (kunci.has(key)) throw new Error("Duplikat kunci di dalam workbook; satu blok/bedeng per tanggal.");
        kunci.add(key);
        if (nama === "Kegiatan") {
          const ya = (i: number) => {
            if (!["Ya", "Tidak"].includes(t(i))) throw new Error("Kegiatan wajib Ya atau Tidak secara eksplisit");
            return t(i) === "Ya";
          };
          if (v(8) != null && (typeof v(8) !== "string" || t(8).length > 32)) throw new Error("Nomor Form harus teks maksimal 32 karakter; jangan karang nomor.");
          hasil.kegiatan.push({ baris: n, blok: t(1), tanggal, siram: ya(3), pupuk: ya(4), penyiangan: ya(5), hama: ya(6), pemangkasan: ya(7), nomorForm: t(8) || null, catatan: t(9) || null });
        } else {
          const jumlah = Number(t(4));
          if (!/^\d+$/.test(t(4)) || !Number.isInteger(jumlah) || jumlah <= 0 || jumlah > MAKS_JUMLAH) throw new Error("Jumlah Mati wajib bilangan bulat positif");
          hasil.kematian.push({ baris: n, blok: t(1), nomor: t(2), tanggal, jumlah, penyebab: t(5) || null });
        }
      } catch (e) { hasil.galat.push({ sheet: nama, baris: n, pesan: (e as Error).message }); }
    });
  }
  if (jumlahBaris === 0) gagalBerkas("Workbook kosong; isi setidaknya satu kegiatan atau kematian.");
  if (jumlahBaris > MAKS_BARIS_PEMELIHARAAN) gagalBerkas("Maksimal 5000 baris gabungan Kegiatan dan Kematian.");
  return hasil;
}


export const HEADER_KEGIATAN = ["Blok", "Tanggal (YYYY-MM-DD)", "Siram", "Pupuk", "Penyiangan", "Pengendalian Hama", "Pemangkasan", "Nomor Form", "Catatan"] as const;
export const HEADER_KEMATIAN = ["Blok", "No. Bedeng", "Tanggal (YYYY-MM-DD)", "Jumlah Mati", "Penyebab"] as const;
export const MAKS_BERKAS_PEMELIHARAAN = 5 * 1024 * 1024;
export const MAKS_BARIS_PEMELIHARAAN = 5000;

export async function bangunTemplatePemeliharaan(): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "SIMBIBIT";
  for (const [nama, header] of [["Kegiatan", HEADER_KEGIATAN], ["Kematian", HEADER_KEMATIAN]] as const) {
    const ws = wb.addWorksheet(nama);
    ws.columns = header.map(h => ({ header: h, width: h === "Catatan" || h === "Penyebab" ? 35 : 24, style: { numFmt: "@" } }));
    ws.getRow(1).font = { bold: true };
    ws.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE5E5E5" } };
    ws.views = [{ state: "frozen", ySplit: 1 }];
    if (nama === "Kegiatan") {
      for (let col = 3; col <= 7; col++) {
        for (let row = 2; row <= 5001; row++) ws.getCell(row, col).dataValidation = { type: "list", allowBlank: false, formulae: ['"Ya,Tidak"'], showErrorMessage: true, error: "Wajib Ya atau Tidak" };
      }
    }
  }
  return Buffer.from(await wb.xlsx.writeBuffer());
}
