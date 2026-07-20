import "dotenv/config";
async function main() {
  const { bangunTemplate } = await import("../src/lib/excel/baseline");
  const buf = await bangunTemplate();
  const ExcelJS = (await import("exceljs")).default;
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buf as unknown as ArrayBuffer);
  const ws = wb.getWorksheet("Baseline Bedeng");
  console.log("Template valid. Ukuran:", (buf.length / 1024).toFixed(1), "KB");
  console.log("Header:", JSON.stringify(ws?.getRow(1).values));
  console.log("Sheet:", wb.worksheets.map((w) => w.name).join(", "));
  process.exit(0);
}
main().catch((e) => { console.error(String(e).slice(0, 200)); process.exit(1); });
