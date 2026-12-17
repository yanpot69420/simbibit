/**
 * Mesin cetak PDF: HTML -> Chromium headless.
 *
 * Dipilih HTML->PDF karena dokumen resmi Indonesia (kop surat, tabel rincian,
 * grid tanda tangan, stempel) paling mudah ditata dengan CSS biasa, dan
 * hasilnya paling setia saat dicetak.
 *
 * Render dijalankan BERANTRE, tidak paralel. VPS produksi hanya 2 vCPU / 8 GB
 * yang dipakai bersama Coolify dan Postgres; dua Chromium sekaligus cukup untuk
 * menumbangkannya (PRD §13.1).
 */

import "server-only";
import puppeteer, { type Browser } from "puppeteer";

let browserPromise: Promise<Browser> | null = null;

async function ambilBrowser(): Promise<Browser> {
  if (!browserPromise) {
    browserPromise = puppeteer.launch({
      headless: true,
      executablePath: process.env.PUPPETEER_EXECUTABLE_PATH || undefined,
      args: [
        "--no-sandbox",
        "--disable-setuid-sandbox",
        "--disable-dev-shm-usage", // /dev/shm kecil di container
        "--disable-gpu",
      ],
    });
    // Bila peluncuran gagal, jangan simpan promise yang menolak selamanya.
    browserPromise.catch(() => {
      browserPromise = null;
    });
  }
  return browserPromise;
}

/** Antrean sederhana: setiap permintaan menunggu permintaan sebelumnya selesai. */
let antrean: Promise<unknown> = Promise.resolve();

function berantre<T>(tugas: () => Promise<T>): Promise<T> {
  const hasil = antrean.then(tugas, tugas);
  // Rantai tetap berjalan walau satu tugas gagal.
  antrean = hasil.catch(() => undefined);
  return hasil;
}

export type OpsiCetak = {
  /** Margin CSS, mis. "12mm". */
  margin?: string;
  landscape?: boolean;
  /** Teks footer kecil di setiap halaman, mis. nomor dokumen. */
  footer?: string;
};

export async function htmlKePdf(
  html: string,
  opsi: OpsiCetak = {},
): Promise<Uint8Array> {
  const { margin = "14mm", landscape = false, footer } = opsi;

  return berantre(async () => {
    const browser = await ambilBrowser();
    const page = await browser.newPage();
    try {
      await page.setContent(html, { waitUntil: "load" });
      // Pastikan warna latar (arsiran judul tabel) ikut tercetak.
      await page.emulateMediaType("print");

      const pdf = await page.pdf({
        format: "A4",
        landscape,
        printBackground: true,
        margin: {
          top: margin,
          right: margin,
          bottom: footer ? "18mm" : margin,
          left: margin,
        },
        displayHeaderFooter: Boolean(footer),
        headerTemplate: "<div></div>",
        footerTemplate: footer
          ? `<div style="width:100%;font-size:8px;color:#555;padding:0 14mm;display:flex;justify-content:space-between">
               <span>${escapeHtml(footer)}</span>
               <span>Hal. <span class="pageNumber"></span> / <span class="totalPages"></span></span>
             </div>`
          : "<div></div>",
      });
      return pdf;
    } finally {
      await page.close();
    }
  });
}

/** Wajib dipakai untuk setiap nilai dari database yang disisipkan ke template. */
export function escapeHtml(s: string | number | null | undefined): string {
  if (s === null || s === undefined) return "";
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Gaya bersama semua dokumen cetak.
 *
 * `@page` sengaja TIDAK memuat margin. Margin halaman milik htmlKePdf (opsi
 * `margin`, dan 18 mm di bawah bila ada footer). Margin di CSS @page menang
 * atas opsi itu di Chromium — `margin: 0` yang dulu ada di sini membuat BAST,
 * surat jalan, dan laporan mingguan tercetak menempel ke tepi kertas dan
 * nomor halaman menimpa baris terakhir.
 */
export const GAYA_CETAK = `
  @page { size: A4; }
  /* Dokumen cetak selalu terang. Tanpa ini, pratinjau HTML ikut mode gelap
     browser dan tampak berbeda dari hasil cetaknya. */
  :root { color-scheme: light; }
  * { box-sizing: border-box; }
  html, body { background: #fff; }
  body {
    font-family: Arial, Helvetica, sans-serif;
    font-size: 11pt;
    line-height: 1.35;
    color: #000;
    margin: 0;
  }
  p { margin: 0 0 2.5mm; }
  h1 { font-size: 13pt; text-align: center; margin: 0 0 1.5mm; text-decoration: underline; }
  h2 { font-size: 11pt; text-align: center; margin: 0 0 1mm; font-weight: bold; }
  .kop { border-bottom: 2px solid #000; padding-bottom: 2.5mm; margin-bottom: 5mm; text-align: center; }
  .kop .nama { font-size: 13pt; font-weight: bold; letter-spacing: .5px; }
  .kop .alamat { font-size: 9pt; }
  .tengah { text-align: center; }
  .kanan { text-align: right; }
  table { width: 100%; border-collapse: collapse; }
  table.rincian { margin: 3mm 0; }
  table.rincian th, table.rincian td { border: 1px solid #000; padding: 1.2mm 2mm; font-size: 10pt; }
  table.rincian th { background: #ececec; text-align: center; font-weight: bold; }
  table.rincian td.angka { text-align: right; font-variant-numeric: tabular-nums; }
  table.pihak td { vertical-align: top; padding: .4mm 0; font-size: 10.5pt; }
  /* Blok tanda tangan tidak boleh terbelah antar halaman — nama saksi yang
     tercecer sendirian di halaman berikutnya membuat dokumen tampak cacat.
     Ketiga pihak diletakkan pada satu baris agar muat di satu halaman. */
  .ttd { width: 100%; margin-top: 5mm; page-break-inside: avoid; break-inside: avoid; }
  .ttd td { text-align: center; vertical-align: top; font-size: 10pt; padding: 0 3mm; }
  .ttd .ruang { height: 17mm; }
  /* Kalimat penutup ikut bersama tanda tangan. Bila isi terlalu panjang, yang
     pindah ke halaman berikutnya adalah penutup + tanda tangan sekaligus —
     halaman yang hanya berisi tanda tangan tanpa kalimat apa pun tidak sah dibaca. */
  .penutup { break-inside: avoid; page-break-inside: avoid; }
  .ttd .nama { border-bottom: 1px solid #000; display: inline-block; min-width: 42mm; }
  .ttd .jabatan { font-size: 8.5pt; }
  .catatan-kaki { margin-top: 5mm; font-size: 8pt; color: #444; }
  .batal {
    position: fixed; top: 40%; left: 50%; transform: translate(-50%,-50%) rotate(-24deg);
    font-size: 60pt; font-weight: bold; color: rgba(180,0,0,.16);
    letter-spacing: 6px; pointer-events: none;
  }
`;
