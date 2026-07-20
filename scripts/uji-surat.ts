import "dotenv/config";
import { writeFile, mkdir } from "node:fs/promises";
import puppeteer from "puppeteer";
async function main() {
  const id = Number(process.argv[2] ?? 1);
  const { ambilDataSuratJalan, suratJalanKeHtml } = await import("../src/lib/dokumen/surat-jalan");
  const data = await ambilDataSuratJalan(id);
  if (!data) throw new Error(`Trip #${id} tidak ditemukan.`);
  const b = await puppeteer.launch({ headless: true, args: ["--no-sandbox", "--disable-setuid-sandbox"] });
  const p = await b.newPage();
  await p.setContent(suratJalanKeHtml(data), { waitUntil: "load" });
  await p.emulateMediaType("print");
  const pdf = await p.pdf({ format: "A4", printBackground: true, margin: { top: "14mm", right: "14mm", bottom: "18mm", left: "14mm" } });
  await b.close();
  await mkdir("keluaran", { recursive: true });
  await writeFile(`keluaran/uji-surat-${id}.pdf`, pdf);
  console.log(`PDF ditulis: keluaran/uji-surat-${id}.pdf (${(pdf.length/1024).toFixed(1)} KB)`);
  process.exit(0);
}
main().catch((e) => { console.error(String(e).slice(0,300)); process.exit(1); });
