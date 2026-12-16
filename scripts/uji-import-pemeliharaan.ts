import assert from "node:assert/strict";
import ExcelJS from "exceljs";

const kasus: [string, () => Promise<void>][] = [];
kasus.push(["template dua sheet kosong dengan header ketat dan identifier teks", async () => {
  const modul = await import("../src/lib/excel/pemeliharaan").catch(() => null);
  assert.ok(modul, "Fitur template pemeliharaan belum tersedia");
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(await modul.bangunTemplatePemeliharaan() as unknown as ArrayBuffer);
  assert.deepEqual(wb.worksheets.map(s => s.name), ["Kegiatan", "Kematian"]);
  assert.equal(wb.getWorksheet("Kegiatan")!.getRow(1).getCell(6).value, "Pengendalian Hama");
  assert.equal(wb.getWorksheet("Kematian")!.getRow(1).getCell(2).value, "No. Bedeng");
  assert.equal(wb.getWorksheet("Kematian")!.rowCount, 1);
  assert.equal(wb.getWorksheet("Kematian")!.getColumn(2).numFmt, "@");
}]);

async function berkas(kegiatan: unknown[][] = [], kematian: unknown[][] = []): Promise<Buffer> {
  const m = await import("../src/lib/excel/pemeliharaan");
  const wb = new ExcelJS.Workbook();
  wb.addWorksheet("Kegiatan").addRows([Array.from(m.HEADER_KEGIATAN), ...kegiatan]);
  wb.addWorksheet("Kematian").addRows([Array.from(m.HEADER_KEMATIAN), ...kematian]);
  return Buffer.from(await wb.xlsx.writeBuffer());
}
const kegiatanSah = ["A", "2026-01-02", "Ya", "Tidak", "Tidak", "Ya", "Tidak", "0001", "Sumber asli"];
kasus.push(["parser mempertahankan grain, teks dan Ya/Tidak; kosong bukan Tidak", async () => {
  const m = await import("../src/lib/excel/pemeliharaan");
  assert.equal(typeof m.parsePemeliharaan, "function", "Parser belum tersedia");
  const p = await m.parsePemeliharaan(await berkas([kegiatanSah], [["A", "01", "2026-01-02", 3, "kering"]]));
  assert.equal(p.galat.length, 0);
  assert.equal(p.kegiatan.length, 1);
  assert.equal(p.kegiatan[0].siram, true);
  assert.equal(p.kegiatan[0].pupuk, false);
  assert.equal(p.kegiatan[0].nomorForm, "0001");
  assert.equal(p.kematian[0].nomor, "01");
  assert.equal(p.kematian[0].jumlah, 3);
  const kosong = [...kegiatanSah]; kosong[2] = "";
  assert.match((await m.parsePemeliharaan(await berkas([kosong]))).galat[0].pesan, /Ya.*Tidak/);
}]);

for (const [nama, ubah] of [
  ["template menu salah", (wb: ExcelJS.Workbook) => { wb.getWorksheet("Kegiatan")!.name = "Milestone"; }],
  ["header tertukar", (wb: ExcelJS.Workbook) => { wb.getWorksheet("Kegiatan")!.getCell("A1").value = "No. Bedeng"; }],
  ["sheet asing", (wb: ExcelJS.Workbook) => { wb.addWorksheet("Milestone"); }],
  ["header berlebih", (wb: ExcelJS.Workbook) => { wb.getWorksheet("Kegiatan")!.getCell("J1").value = "Lain"; }],
  ["duplikat kegiatan", (wb: ExcelJS.Workbook) => { wb.getWorksheet("Kegiatan")!.addRow(kegiatanSah); }],
  ["duplikat kematian", (wb: ExcelJS.Workbook) => { wb.getWorksheet("Kematian")!.addRows([["A", "01", "2026-01-02", 3, ""], ["A", "01", "2026-01-02", 3, ""]]); }],
  ["identifier numerik", (wb: ExcelJS.Workbook) => { wb.getWorksheet("Kegiatan")!.getCell("A2").value = 1; }],
  ["nomor bedeng numerik", (wb: ExcelJS.Workbook) => { wb.getWorksheet("Kematian")!.addRow(["A", 1, "2026-01-02", 3, ""]); }],
  ["formula dengan cached result", (wb: ExcelJS.Workbook) => { wb.getWorksheet("Kegiatan")!.getCell("C2").value = { formula: '"Ya"', result: "Ya" }; }],
  ["baris extra cell", (wb: ExcelJS.Workbook) => { wb.getWorksheet("Kegiatan")!.getCell("J2").value = "Tidak boleh diabaikan"; }],
] as const) kasus.push([`parser menolak ${nama}`, async () => {
  const m = await import("../src/lib/excel/pemeliharaan");
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(await berkas([kegiatanSah]) as unknown as ArrayBuffer); ubah(wb);
  const p = await m.parsePemeliharaan(Buffer.from(await wb.xlsx.writeBuffer()));
  assert.ok(p.galat.length > 0, `Harus menolak ${nama}`);
}]);
for (const nilai of [null, 0, -1, 1.5, "3,5", "1e2", 100001]) kasus.push([`jumlah kematian tidak sah ${nilai}`, async () => {
  const m = await import("../src/lib/excel/pemeliharaan");
  assert.ok((await m.parsePemeliharaan(await berkas([], [["A", "01", "2026-01-02", nilai, ""]]))).galat.length);
}]);
for (const tanggal of ["2026-02-31", "2099-01-01", "02/01/2026"]) kasus.push([`tanggal ditolak ${tanggal}`, async () => {
  const m = await import("../src/lib/excel/pemeliharaan"); const r = [...kegiatanSah]; r[1] = tanggal;
  assert.ok((await m.parsePemeliharaan(await berkas([r]))).galat.length);
}]);
kasus.push(["batas 5 MB dan 5000 baris gabungan; file rusak dan kosong ditolak", async () => {
  const m = await import("../src/lib/excel/pemeliharaan");
  assert.ok((await m.parsePemeliharaan(Buffer.alloc(m.MAKS_BERKAS_PEMELIHARAAN + 1))).galat.length);
  assert.ok((await m.parsePemeliharaan(Buffer.from("bukan zip"))).galat.length);
  assert.ok((await m.parsePemeliharaan(await berkas())).galat.length);
  const rows = Array.from({ length: 5001 }, (_, i) => ["A", String(i), "2026-01-02", 1, ""]);
  assert.match((await m.parsePemeliharaan(await berkas([], rows))).galat.map(g => g.pesan).join(" "), /5000/);
}]);

async function main() {
  let gagal = 0;
  for (const [nama, uji] of kasus) {
    try { await uji(); console.log(`PASS ${nama}`); }
    catch (e) { gagal++; console.error(`FAIL ${nama}: ${(e as Error).message}`); }
  }
  console.log(`${kasus.length - gagal}/${kasus.length} lulus`);
  process.exitCode = gagal ? 1 : 0;
}
void main();
