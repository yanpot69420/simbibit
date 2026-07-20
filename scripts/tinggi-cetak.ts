// Mengukur tinggi konten cetak untuk mendiagnosis pemenggalan halaman.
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

  const info = await p.evaluate(`(() => {
    var px2mm = function (px) { return (px / 96) * 25.4; };
    var ttd = document.querySelectorAll('.ttd');
    var out = { total: px2mm(document.body.scrollHeight), blok: [], atasSaksi: 0 };
    for (var i = 0; i < ttd.length; i++) out.blok.push(px2mm(ttd[i].offsetHeight));
    if (ttd[1]) out.atasSaksi = px2mm(ttd[1].offsetTop);
    return out;
  })()`) as { total: number; blok: number[]; atasSaksi: number };

  console.log("Tinggi total konten :", info.total.toFixed(1), "mm");
  console.log("Tinggi blok ttd     :", info.blok.map((x) => x.toFixed(1)).join(" | "), "mm");
  console.log("Posisi atas SAKSI   :", info.atasSaksi.toFixed(1), "mm");
  console.log("Ruang halaman 1     : 265.0 mm");
  await b.close();
  process.exit(0);
}
main().catch((e) => { console.error(String(e).slice(0, 300)); process.exit(1); });
