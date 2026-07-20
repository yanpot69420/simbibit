/**
 * Uji cetak di luar HTTP: menghasilkan PDF ke berkas supaya tata letaknya
 * bisa diperiksa langsung tanpa perlu sesi login.
 *
 *   npx tsx scripts/uji-cetak.ts 1
 */

import "dotenv/config";
import { writeFile, mkdir } from "node:fs/promises";
import puppeteer from "puppeteer";

async function main() {
  const id = Number(process.argv[2] ?? 1);

  // Diimpor dinamis agar "server-only" tidak dievaluasi lebih awal.
  const { ambilDataBast, bastKeHtml } = await import("../src/lib/dokumen/bast");

  const data = await ambilDataBast(id);
  if (!data) throw new Error(`BAST #${id} tidak ditemukan.`);

  const html = bastKeHtml(data);

  const browser = await puppeteer.launch({
    headless: true,
    args: ["--no-sandbox", "--disable-setuid-sandbox", "--disable-dev-shm-usage"],
  });
  const page = await browser.newPage();
  await page.setContent(html, { waitUntil: "load" });
  await page.emulateMediaType("print");
  const pdf = await page.pdf({
    format: "A4",
    printBackground: true,
    margin: { top: "14mm", right: "14mm", bottom: "18mm", left: "14mm" },
  });
  await browser.close();

  await mkdir("keluaran", { recursive: true });
  const berkas = `keluaran/uji-bast-${id}.pdf`;
  await writeFile(berkas, pdf);
  console.log(`PDF ditulis: ${berkas} (${(pdf.length / 1024).toFixed(1)} KB)`);
  process.exit(0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
