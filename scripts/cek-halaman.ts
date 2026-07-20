// Memeriksa apakah blok tanda tangan tetap utuh saat dokumen melebihi satu halaman.
import "dotenv/config";
import puppeteer from "puppeteer";

async function main() {
  const { ambilDataBast, bastKeHtml } = await import("../src/lib/dokumen/bast");
  const d = await ambilDataBast(Number(process.argv[2] ?? 1));
  if (!d) throw new Error("tidak ditemukan");
  const b = await puppeteer.launch({ headless: true, args: ["--no-sandbox"] });
  const p = await b.newPage();
  await p.setContent(bastKeHtml(d), { waitUntil: "load" });
  await p.emulateMediaType("print");
  await p.setViewport({ width: Math.round((182 / 25.4) * 96), height: 1200 });
  const r = await p.evaluate(`(() => {
    var mm = function (px) { return (px / 96) * 25.4; };
    var t = document.querySelector('.ttd');
    return { atas: mm(t.offsetTop), tinggi: mm(t.offsetHeight), total: mm(document.body.scrollHeight) };
  })()`) as { atas: number; tinggi: number; total: number };

  const RUANG = 265; // tinggi cetak per halaman
  const halAtas = Math.floor(r.atas / RUANG);
  const halBawah = Math.floor((r.atas + r.tinggi) / RUANG);
  console.log(`Konten total   : ${r.total.toFixed(1)} mm`);
  console.log(`Blok ttd mulai : ${r.atas.toFixed(1)} mm (halaman ${halAtas + 1})`);
  console.log(`Blok ttd habis : ${(r.atas + r.tinggi).toFixed(1)} mm (halaman ${halBawah + 1})`);
  console.log(halAtas === halBawah ? "OK — blok ttd utuh dalam satu halaman." : "MASALAH — blok ttd terbelah!");
  await b.close();
  process.exit(0);
}
main().catch((e) => { console.error(String(e).slice(0, 300)); process.exit(1); });
