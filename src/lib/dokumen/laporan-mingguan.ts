/**
 * Template cetak laporan mingguan (PDF via Puppeteer).
 * Dua bagian berlabel jelas mengikuti pemakainya (PRD §5.3):
 *   A. Realisasi & Kontrak (PPK/Kementerian)
 *   B. Mutu & Ketertelusuran (BPSB)
 */

import "server-only";
import { escapeHtml, GAYA_CETAK } from "@/lib/pdf";
import { angka, angkaRingkas, tanggalPanjang } from "@/lib/utils";
import { dasarHitungProyeksi } from "@/lib/proyeksi-teks";
import type { DataLaporan, TrenPekan } from "@/lib/laporan-mingguan";
import type { Tenggat } from "@/lib/beranda";
import type { DataKurvaSalur } from "@/components/kurva-salur";
import { KEADAAN, LABEL_KEADAAN } from "@/lib/keadaan-bedeng";

/*
 * Warna tangga tahap ditulis ulang di sini sebagai hex, bukan var(--color-*).
 * Dokumen ini berdiri sendiri: Puppeteer merendernya tanpa globals.css, jadi
 * variabel tema akan menghasilkan batang tak berwarna pada PDF yang diserahkan
 * ke PPK. Nilainya wajib sama dengan @theme di globals.css.
 */
const WARNA_TAHAP: Record<string, string> = {
  semai: "#d7e3db",
  belum_siap: "#bcd0c2",
  siap_sambung: "#94b8a1",
  tersambung: "#5f9d7d",
  lolos_monitoring: "#2f7d54",
  perlu_perawatan: "#c08a2e",
  siap_salur: "#15653a",
};

/** Persen bergaya Indonesia; "tidak tersedia" bila null (bukan 0%). */
function fp(n: number | null): string {
  if (n === null || n === undefined) return "tidak tersedia";
  return `${n.toFixed(1).replace(".", ",")}%`;
}


const BULAN_PENDEK = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
const msTanggal = (s: string) => Date.parse(`${s}T00:00:00Z`);
const tanggalPendek = (s: string) => {
  const d = new Date(msTanggal(s));
  return `${d.getUTCDate()} ${BULAN_PENDEK[d.getUTCMonth()]}`;
};
const bertanda = (n: number) => `${n < 0 ? "−" : n > 0 ? "+" : ""}${angka(Math.abs(n))}`;

/**
 * Kurva S statis untuk kertas: rencana garis lurus (putus-putus) dari mulai
 * salur ke batas kontrak, realisasi kumulatif BAST sah (anak tangga), garis
 * cutoff, dan deviasi di cutoff. Tanpa hover — angka yang perlu dibaca ada di
 * kotak angka di atasnya. Bentuk garis (putus vs utuh) membedakan rencana dan
 * realisasi pada cetakan hitam-putih.
 */
function kurvaSvg(k: DataKurvaSalur, t: Tenggat): string {
  const W = 680, H = 168, ki = 50, ka = 74, at = 14, ba = 22;
  const x0 = msTanggal(k.mulai);
  const x1 = Math.max(msTanggal(k.batas), msTanggal(k.hariIni));
  const maksY = Math.max(k.target, ...k.realisasi.map((r) => r[1]), 1);
  const X = (s: string) => (ki + ((msTanggal(s) - x0) / (x1 - x0 || 1)) * (W - ki - ka)).toFixed(1);
  const Y = (v: number) => (at + (1 - v / maksY) * (H - at - ba)).toFixed(1);
  let g = "";
  for (const f of [0, 0.5, 1]) {
    const v = k.target * f;
    g += `<line x1="${ki}" x2="${W - ka}" y1="${Y(v)}" y2="${Y(v)}" stroke="${f ? "#e3e3e3" : "#999"}"/>` +
      `<text x="${ki - 5}" y="${Y(v)}" dy="0.32em" text-anchor="end" font-size="9" fill="#555">${escapeHtml(f ? angkaRingkas(v) : "0")}</text>`;
  }
  const d = new Date(x0);
  if (d.getUTCDate() !== 1) d.setUTCMonth(d.getUTCMonth() + 1, 1);
  while (d.getTime() <= x1) {
    const s = d.toISOString().slice(0, 10);
    g += `<line x1="${X(s)}" x2="${X(s)}" y1="${Y(0)}" y2="${+Y(0) + 3}" stroke="#999"/>` +
      `<text x="${X(s)}" y="${H - 6}" text-anchor="middle" font-size="9" fill="#555">${BULAN_PENDEK[d.getUTCMonth()]}</text>`;
    d.setUTCMonth(d.getUTCMonth() + 1, 1);
  }
  // Rencana
  g += `<line x1="${X(k.mulai)}" y1="${Y(0)}" x2="${X(k.batas)}" y2="${Y(k.target)}" stroke="#555" stroke-width="1.4" stroke-dasharray="6 4"/>` +
    `<text x="${+X(k.batas) + 5}" y="${Y(k.target)}" dy="0.32em" font-size="9" fill="#333">Rencana ${escapeHtml(angkaRingkas(k.target))}</text>`;
  // Realisasi: anak tangga sampai cutoff
  let awal = 0;
  const titik = k.realisasi.filter(([tgl, kum]) => (tgl < k.mulai ? ((awal = kum), false) : true));
  let path = `M${X(k.mulai)},${Y(awal)}`;
  let akhir = awal;
  for (const [tgl, kum] of titik) {
    path += ` H${X(tgl)} V${Y(kum)}`;
    akhir = kum;
  }
  path += ` H${X(k.hariIni)}`;
  g += `<line x1="${X(k.hariIni)}" x2="${X(k.hariIni)}" y1="${at - 6}" y2="${Y(0)}" stroke="#999" stroke-width="0.8"/>` +
    `<text x="${+X(k.hariIni) - 4}" y="${at - 2}" text-anchor="end" font-size="8.5" fill="#555">cutoff ${escapeHtml(tanggalPendek(k.hariIni))}</text>`;
  if (t.deviasi !== 0) {
    const yA = +Y(t.tersalur), yB = +Y(t.rencanaKini);
    g += `<line x1="${X(k.hariIni)}" x2="${X(k.hariIni)}" y1="${yA}" y2="${yB}" stroke="#a3231d" stroke-width="2.2"/>` +
      `<text x="${+X(k.hariIni) - 5}" y="${((yA + yB) / 2).toFixed(1)}" dy="0.32em" text-anchor="end" font-size="9" fill="#a3231d">deviasi ${escapeHtml(bertanda(t.deviasi))}</text>`;
  }
  g += `<path d="${path}" stroke="#15653a" stroke-width="2.4" fill="none"/>` +
    `<text x="${+X(k.hariIni) + 5}" y="${+Y(akhir) - 5}" font-size="9" fill="#15653a">Realisasi ${escapeHtml(angkaRingkas(akhir))}</text>`;
  return `<svg class="kurva" viewBox="0 0 ${W} ${H}" role="img" aria-label="Kurva S penyaluran: rencana dan realisasi kumulatif">${g}</svg>`;
}

/** Batang mini 8 pekan; pekan laporan (terakhir) digelapkan. */
function sparkPekan(nilai: number[]): string {
  const maks = Math.max(...nilai, 0);
  const batang = nilai
    .map((v, i) => {
      const tinggi = maks > 0 && v > 0 ? Math.max(1.5, (v / maks) * 15) : 1;
      const warna = v === 0 ? "#cfcfcf" : i === nilai.length - 1 ? "#111" : "#7d8a82";
      return `<rect x="${i * 10}" y="${(16 - tinggi).toFixed(1)}" width="8" height="${tinggi.toFixed(1)}" fill="${warna}"/>`;
    })
    .join("");
  return `<svg class="spark" viewBox="0 0 80 16" aria-hidden="true">${batang}</svg>`;
}

function barisTren(label: string, tren: TrenPekan[], ambil: (p: TrenPekan) => number): string {
  const nilai = tren.map(ambil);
  const ini = nilai[nilai.length - 1] ?? 0;
  const lalu = nilai[nilai.length - 2] ?? 0;
  const maks = Math.max(...nilai, 0);
  const iMaks = nilai.indexOf(maks);
  const ket = maks === 0 ? "nihil 8 pekan" : `puncak ${tanggalPendek(tren[iMaks].mulai)}–${tanggalPendek(tren[iMaks].selesai)}: ${angka(maks)}`;
  return `<tr>
    <td class="kecil">${escapeHtml(label)}</td>
    <td class="kecil angka"><b>${angka(ini)}</b></td>
    <td class="kecil angka">${angka(lalu)}</td>
    <td class="kecil">${sparkPekan(nilai)}</td>
    <td class="kecil redup">${escapeHtml(ket)}</td>
  </tr>`;
}

type Mata = { label: string; nilai: string; ket: string; keadaan: "ada" | "kosong" | "belum" };

const GAYA_LAPORAN = `
  h3 { font-size: 11pt; margin: 5mm 0 2mm; padding-bottom: 1mm; border-bottom: 1.5px solid #000; }
  .sub { text-align:center; font-size: 9.5pt; color:#333; margin:0 0 1mm; }
  .kpi-grid { display:flex; gap:3mm; margin:2mm 0 3mm; }
  .kpi { flex:1; border:1px solid #bbb; border-radius:2mm; padding:2mm 3mm; }
  .kpi .lbl { font-size:8pt; color:#444; text-transform:uppercase; letter-spacing:.3px; }
  .kpi .val { font-size:15pt; font-weight:bold; font-variant-numeric:tabular-nums; }
  .kpi .ket { font-size:8pt; color:#555; }
  .corong .baris { display:flex; align-items:center; gap:2mm; margin:.6mm 0; }
  .corong .nama { width:34mm; font-size:9pt; }
  /* flex:none wajib. Sebagai flex item, batang yang lebarnya berlebihan tidak
     meluber melainkan DISUSUTKAN proporsional — dan yang paling berlebihan
     menyusut paling banyak, sehingga urutan panjangnya bisa terbalik terhadap
     angkanya sendiri. Itu lebih berbahaya daripada meluber: cetakannya tampak
     rapi padahal grafiknya membantah angkanya. */
  .corong .bar { height:5mm; background:#16653a; border-radius:1mm; min-width:1px; flex:none; }
  .corong .num { font-size:9pt; font-variant-numeric:tabular-nums; }
  .proy { border:1px solid #8a5a00; background:#fdf3e0; border-radius:2mm; padding:2mm 3mm; margin:2mm 0; font-size:9.5pt; }
  .na { color:#8a5a00; font-style:italic; }
  table.rincian td.kecil, table.rincian th.kecil { font-size:9pt; padding:1.2mm 2mm; }
  /* print-color-adjust wajib: tanpa ini peramban membuang warna latar saat
     mencetak dan bar komposisi jadi deretan kotak putih tanpa arti. */
  .kompbar { display:flex; width:182mm; height:6mm; border-radius:1mm; overflow:hidden;
             margin:1mm 0 2mm; -webkit-print-color-adjust:exact; print-color-adjust:exact; }
  .kompbar span { height:100%; flex:none; }
  .swatch { display:inline-block; width:3mm; height:3mm; border-radius:.5mm; margin-right:1.5mm;
            vertical-align:-.3mm; -webkit-print-color-adjust:exact; print-color-adjust:exact; }
  .kpi.ingat { border-left:3px solid #8a5a00; } .kpi.bahaya { border-left:3px solid #a3231d; }
  .pita { border:1px solid #8a5a00; background:#fdf3e0; border-radius:1.5mm; padding:1.8mm 3mm; margin:3mm 0 0;
          font-size:8.5pt; color:#4a2e05; -webkit-print-color-adjust:exact; print-color-adjust:exact; }
  .pita ul { margin:.8mm 0 0; padding-left:4.5mm; } .pita li { margin:.2mm 0; }
  .catatan-tenggat { font-size:8.5pt; color:#333; margin:0 0 1mm; }
  svg.kurva { display:block; width:100%; height:auto; margin:1mm 0 0; }
  .ket-grafik { font-size:7.5pt; color:#555; margin:0 0 2mm; }
  svg.spark { display:block; width:34mm; height:5mm; }
  .redup { color:#555; }
  .rantai { display:flex; align-items:stretch; gap:.8mm; margin:1.5mm 0 1mm; break-inside:avoid; }
  .rantai .mata { flex:1; border:1px solid #9a9a9a; border-radius:1.2mm; padding:1.2mm 1mm; text-align:center;
                  -webkit-print-color-adjust:exact; print-color-adjust:exact; }
  .rantai .mata .lbl { font-size:7pt; color:#444; }
  .rantai .mata .nil { font-size:10.5pt; font-weight:bold; font-variant-numeric:tabular-nums; }
  .rantai .mata .ket { font-size:6.8pt; color:#555; }
  .rantai .mata.kosong { background:#fdf3e0; border-color:#8a5a00; } .rantai .mata.kosong .ket { color:#8a5a00; font-weight:bold; }
  .rantai .mata.belum { border-style:dashed; color:#777; }
  .rantai .panah { align-self:center; color:#888; font-size:9pt; }
  table.ttd2 { width:100%; margin-top:4mm; table-layout:fixed; break-inside:avoid; page-break-inside:avoid; }
  table.ttd2 td { text-align:center; vertical-align:top; font-size:10pt; padding:0 6mm; }
  table.ttd2 .ruang { height:15mm; }
  table.ttd2 .garis { border-bottom:1px solid #000; width:62mm; min-height:5mm; margin:0 auto; }
  .blok-rantai { break-inside:avoid; page-break-inside:avoid; }
  table.ttd2 .jabatan { font-size:8.5pt; padding-top:.8mm; }
`;

export function laporanKeHtml(d: DataLaporan): string {
  const { corong: c, successRate: sr, survival: sv, realisasi: real, proyeksi: proy, aktivitas: akt } = d;

  const tahapCorong: [string, number][] = [
    ["Populasi", c.populasi],
    ["Siap sambung", c.siapSambung],
    ["Disambung", c.disambung],
    ["Berhasil sambung", c.berhasil],
    ["Lolos seleksi", c.lolosSeleksi],
    ["Siap salur (stok)", c.siapSalur],
    ["Tersalur", c.tersalur],
  ];

  /*
   * Penyebut = nilai TERBESAR di corong, bukan populasi.
   *
   * Populasi tidak dijamin yang terbesar: ia hanya dihitung dari bedeng yang
   * punya milestone ber-`jumlah_masuk`, sedangkan tahap sesudahnya
   * menjumlahkan kolom lain di seluruh bedeng. Bedeng baseline yang masuk
   * sistem langsung pada tahap akhir menyumbang ke "lolos seleksi" dan
   * "tersalur" tetapi nol ke populasi. Dengan populasi sebagai penyebut,
   * batang bisa diminta selebar 900mm di atas kertas A4.
   *
   * 90mm dijepit agar batang terpanjang tetap muat bersama nama (34mm) dan
   * angkanya di dalam lebar cetak (182mm).
   */
  const maks = Math.max(...tahapCorong.map(([, n]) => n), 1);
  const lebar = (n: number) => `${Math.min(90, Math.max(0.5, (n / maks) * 90))}mm`;

  /*
   * Laporan "baru" = snapshot yang memuat tenggat/kurva. Snapshot lama tetap
   * dirender dengan susunan lamanya (corong, tabel aktivitas satu baris);
   * hanya perbaikan tata letak (margin, tanda tangan, kalimat proyeksi) yang
   * berlaku untuk keduanya. Angkanya tidak pernah dihitung ulang.
   */
  const t = d.tenggat;
  const baru = t !== undefined && d.kurva !== undefined;

  const st = d.statusData;
  const jarakInput = st?.inputTerakhir
    ? Math.round((msTanggal(d.cutoff) - msTanggal(st.inputTerakhir)) / 86400000)
    : null;
  const pitaStatus = !st
    ? ""
    : `<div class="pita" role="note"><b>Status data per cutoff.</b>
        ${st.inputTerakhir
          ? `Input lapangan terakhir bertanggal ${tanggalPanjang(st.inputTerakhir)}${jarakInput ? ` (${angka(jarakInput)} hari sebelum cutoff)` : " (hari cutoff)"}.`
          : "Belum ada input lapangan sampai cutoff."}
        ${angka(st.catatanBaseline)} catatan tahap baseline (rekonstruksi sebelum go-live, tanpa form asli)
        dan ${angka(st.catatanForm)} catatan ber-form.
        ${st.belumLengkap.length
          ? `Belum lengkap:<ul>${st.belumLengkap.map((b) => `<li><b>${escapeHtml(b.judul)}</b> — ${escapeHtml(b.ket)}</li>`).join("")}</ul>`
          : "Semua mata data utama sudah tercatat."}
      </div>`;

  const lajuMelebihi = t && t.lajuPerlu !== null && t.kapasitasHarian > 0 && t.lajuPerlu > t.kapasitasHarian;
  const nadaDeviasi = !t ? "" : t.deviasi >= 0 ? "" : -t.deviasi <= t.target * 0.1 ? "ingat" : "bahaya";
  const kotakA = !t
    ? `<div class="kpi-grid">
  <div class="kpi">
    <div class="lbl">Realisasi penyaluran</div>
    <div class="val">${fp(real.persen)}</div>
    <div class="ket">${angka(real.tersalur)} dari target ${angka(real.target)} bibit</div>
  </div>
  <div class="kpi">
    <div class="lbl">Tersalur pekan ini</div>
    <div class="val">${angka(akt.bastJumlah)}</div>
    <div class="ket">${angka(akt.bastTerbit)} BAST terbit</div>
  </div>
  <div class="kpi">
    <div class="lbl">Stok siap salur</div>
    <div class="val">${angka(c.siapSalur)}</div>
    <div class="ket">lolos seleksi belum teralokasi</div>
  </div>
</div>`
    : `<div class="kpi-grid">
  <div class="kpi">
    <div class="lbl">Realisasi penyaluran</div>
    <div class="val">${fp(real.persen)}</div>
    <div class="ket">${angka(real.tersalur)} dari ${angka(real.target)} bibit · pekan ini ${angka(akt.bastJumlah)}</div>
  </div>
  <div class="kpi ${nadaDeviasi}">
    <div class="lbl">Deviasi thd rencana</div>
    <div class="val">${bertanda(t.deviasi)}</div>
    <div class="ket">rencana s.d. cutoff ${angka(t.rencanaKini)}</div>
  </div>
  <div class="kpi ${t.lewat || lajuMelebihi ? "bahaya" : ""}">
    <div class="lbl">Sisa waktu kontrak</div>
    <div class="val">${t.lewat ? "Lewat" : `${angka(t.sisaHari)} hari`}</div>
    <div class="ket">batas ${tanggalPanjang(t.batas)}${t.lajuPerlu !== null ? ` · perlu ${angka(t.lajuPerlu)}/hari` : ""}</div>
  </div>
  <div class="kpi">
    <div class="lbl">Stok siap salur</div>
    <div class="val">${angka(c.siapSalur)}</div>
    <div class="ket">lolos seleksi belum teralokasi</div>
  </div>
</div>
<p class="catatan-tenggat">${
        t.lajuPerlu === null
          ? t.sisa === 0
            ? "Target kontrak sudah tercapai."
            : `Batas kontrak ${tanggalPanjang(t.batas)} sudah lewat dengan sisa ${angka(t.sisa)} bibit.`
          : `Untuk menyalurkan sisa ${angka(t.sisa)} bibit sebelum batas, dibutuhkan ${angka(t.lajuPerlu)} bibit/hari. ` +
            (t.armadaAktif === 0
              ? "Armada aktif belum tercatat, sehingga kapasitas angkut belum bisa dibandingkan."
              : `Taksiran kapasitas armada ±${angka(t.kapasitasHarian)} bibit/hari (${angka(t.armadaAktif)} truk aktif, satu trip ${String(t.siklus).replace(".", ",")} hari)` +
                (lajuMelebihi ? ` — <b>laju yang dibutuhkan ${fp((t.lajuPerlu / t.kapasitasHarian) * 100)} dari kapasitas</b>.` : "."))
      }</p>
${kurvaSvg(d.kurva!, t)}
<p class="ket-grafik">Rencana: garis lurus ${tanggalPanjang(t.mulai)} → ${tanggalPanjang(t.batas)} (Pengaturan). Realisasi: kumulatif BAST sah menurut tanggal terbit, sampai cutoff.</p>`;

  const htmlCorong = `<p style="font-size:9.5pt;margin:2mm 0 1mm"><b>Corong produksi (aktual s.d. cutoff):</b></p>
<div class="corong">
  ${tahapCorong
    .map(
      ([nama, n]) => `<div class="baris">
        <span class="nama">${nama}</span>
        <span class="bar" style="width:${lebar(n)}"></span>
        <span class="num">${angka(n)}</span>
      </div>`,
    )
    .join("")}
</div>`;

  /*
   * Rantai ketertelusuran menggantikan corong pada laporan baru: urutannya
   * sama dengan dashboard pemeriksa, dan mata rantai yang kosong padahal
   * tahap sesudahnya berisi ditandai di tempatnya — itulah yang ditanyakan
   * BPSB. "kosong" ditulis juga sebagai teks agar terbaca hitam-putih.
   */
  const tl = d.telusur;
  const rantai: Mata[] | null = !tl
    ? null
    : [
        tl.doJumlah > 0
          ? { label: "Benih diterima", nilai: angkaRingkas(tl.doBibit), ket: `${angka(tl.doJumlah)} DO`, keadaan: "ada" }
          : { label: "Benih diterima", nilai: "0 DO", ket: c.populasi > 0 ? "belum dicatat" : "belum ada", keadaan: c.populasi > 0 ? "kosong" : "belum" },
        { label: "Populasi awal", nilai: angkaRingkas(c.populasi), ket: "semai / batang bawah", keadaan: c.populasi > 0 ? "ada" : "belum" },
        { label: "Disambung", nilai: angkaRingkas(c.disambung), ket: "kumulatif", keadaan: c.disambung > 0 ? "ada" : "belum" },
        sr.disambung > 0
          ? { label: "Monitoring", nilai: angkaRingkas(sr.berhasil), ket: "berhasil sambung", keadaan: "ada" }
          : { label: "Monitoring", nilai: "0", ket: c.disambung > 0 ? "belum dicatat" : "belum ada", keadaan: c.disambung > 0 ? "kosong" : "belum" },
        { label: "Lolos seleksi", nilai: angkaRingkas(c.lolosSeleksi), ket: "layak salur", keadaan: c.lolosSeleksi > 0 ? "ada" : "belum" },
        tl.bpsbLolos > 0
          ? { label: "Label BPSB", nilai: angkaRingkas(tl.bpsbLolos), ket: `${angka(tl.bpsbKunjungan)} kunjungan`, keadaan: "ada" }
          : { label: "Label BPSB", nilai: "0", ket: c.lolosSeleksi > 0 ? "belum dicatat" : "belum ada", keadaan: c.lolosSeleksi > 0 ? "kosong" : "belum" },
        { label: "Tersalur (BAST)", nilai: angkaRingkas(c.tersalur), ket: c.tersalur > 0 ? "BAST sah" : "belum ada BAST", keadaan: c.tersalur > 0 ? "ada" : "belum" },
      ];
  const htmlRantai = (r: Mata[]) => `<div class="blok-rantai"><p style="font-size:9.5pt;margin:2mm 0 0"><b>Rantai ketertelusuran (kumulatif s.d. cutoff):</b></p>
<div class="rantai">${r
    .map((m) => `<div class="mata ${m.keadaan}"><div class="lbl">${escapeHtml(m.label)}</div><div class="nil">${escapeHtml(m.nilai)}</div><div class="ket">${escapeHtml(m.ket)}</div></div>`)
    .join('<div class="panah">›</div>')}</div>
<p class="ket-grafik">Berlatar kuning: belum dicatat padahal tahap sesudahnya sudah berisi — jejak terputus di titik itu. Bergaris putus: tahap belum dicapai.</p></div>`;

  const barisKabupaten = real.perKabupaten
    .map(
      (k) => `<tr>
        <td class="kecil">${escapeHtml(k.label)}</td>
        <td class="kecil angka">${angka(k.target)}</td>
        <td class="kecil angka">${angka(k.tersalur)}</td>
        <td class="kecil angka">${fp(k.target ? (k.tersalur / k.target) * 100 : null)}</td>
      </tr>`,
    )
    .join("");

  /*
   * Komposisi menjawab pertanyaan yang TIDAK dijawab corong: di mana bibitnya
   * berada pada tanggal cutoff. Corong kumulatif — "disambung 679 rb" berarti
   * pernah disambung sebanyak itu, bukan sebanyak itu yang kini menunggu
   * langkah berikutnya. Keduanya mudah tertukar, jadi bedanya ditulis di
   * halaman cetaknya sendiri, bukan hanya di kode.
   *
   * `d.komposisi` bisa tidak ada: snapshot yang dikunci sebelum bagian ini
   * dibuat tersimpan tanpa bidang tersebut dan TIDAK dihitung ulang (PRD §9.2).
   */
  const komp = d.komposisi;
  const totalKomp = komp ? KEADAAN.reduce((t, k) => t + komp.keadaan[k], 0) : 0;
  const keadaanTerisi = komp ? KEADAAN.filter((k) => komp.keadaan[k] > 0) : [];
  // Laporan baru: baris keadaan bernilai nol diringkas jadi satu baris, dan
  // batang tidak digambar bila seluruh bibit berada pada satu keadaan (batang
  // satu warna 100% tidak menyampaikan apa pun).
  const barisKeadaan = baru ? keadaanTerisi : [...KEADAAN];
  const keadaanNol = komp ? KEADAAN.filter((k) => komp.keadaan[k] === 0) : [];

  const bagianKomposisi = !komp
    ? `<p class="na" style="font-size:9pt;margin:1mm 0 3mm">
         Rincian komposisi tidak tersedia untuk laporan ini — snapshot dikunci
         sebelum bagian ini ada, dan angka beku tidak dihitung ulang.
       </p>`
    : baru && keadaanTerisi.length <= 1
      ? `<p style="font-size:9pt;margin:0 0 1mm">
         ${keadaanTerisi.length === 1
           ? `Seluruh ${angka(totalKomp)} bibit tercatat berada pada keadaan <b>${escapeHtml(LABEL_KEADAAN[keadaanTerisi[0]])}</b>; keadaan lain nol.`
           : "Belum ada bibit tercatat pada keadaan mana pun."}
         ${totalKomp - komp.hidup !== 0
           ? `Dikurangi kematian &amp; mutasi setelah catatan terakhir (${angka(totalKomp - komp.hidup)}), <b>bibit hidup ${angka(komp.hidup)}</b>.`
           : `<b>Bibit hidup ${angka(komp.hidup)}</b>.`}
       </p>
       <p style="font-size:8.5pt;color:#555;margin:0">
         ${angka(komp.bedengBercatatan)} bedeng bercatatan;
         ${angka(komp.bedengTanpaCatatan)} bedeng belum punya catatan sehingga tidak
         ikut terhitung — <span class="na">belum diketahui</span>, bukan nol.
       </p>`
      : `<p style="font-size:8.5pt;color:#555;margin:0 0 1mm">
         ${rantai ? "Rantai" : "Corong"} di atas kumulatif: berapa yang PERNAH melewati tiap tahap.
         Tabel ini menyebut di mana bibitnya BERADA pada tanggal cutoff.
       </p>
       <div class="kompbar">
         ${keadaanTerisi
           .map(
             (k) =>
               `<span style="width:${((komp.keadaan[k] / totalKomp) * 100).toFixed(3)}%;background:${WARNA_TAHAP[k]}"></span>`,
           )
           .join("")}
       </div>
       <table class="rincian">
         <tr><th class="kecil">Keadaan</th><th class="kecil">Jumlah bibit</th><th class="kecil">Porsi</th></tr>
         ${barisKeadaan.map(
           (k) => `<tr>
             <td class="kecil"><span class="swatch" style="background:${WARNA_TAHAP[k]}"></span>${escapeHtml(LABEL_KEADAAN[k])}</td>
             <td class="kecil angka">${angka(komp.keadaan[k])}</td>
             <td class="kecil angka">${fp(totalKomp ? (komp.keadaan[k] / totalKomp) * 100 : null)}</td>
           </tr>`,
         ).join("")}
         ${baru && keadaanNol.length
           ? `<tr><td class="kecil redup" colspan="3">Keadaan lain bernilai 0: ${escapeHtml(keadaanNol.map((k) => LABEL_KEADAAN[k]).join(", "))}.</td></tr>`
           : ""}
         <tr><td class="kecil"><b>Jumlah seluruh keadaan</b></td>
             <td class="kecil angka"><b>${angka(totalKomp)}</b></td>
             <td class="kecil angka"><b>100,0%</b></td></tr>
         ${
           totalKomp - komp.hidup !== 0
             ? `<tr>
                  <td class="kecil">Kematian &amp; mutasi setelah catatan terakhir</td>
                  <td class="kecil angka">&minus;${angka(totalKomp - komp.hidup)}</td>
                  <td class="kecil angka">&mdash;</td>
                </tr>`
             : ""
         }
         <tr><td class="kecil"><b>Bibit hidup</b></td>
             <td class="kecil angka"><b>${angka(komp.hidup)}</b></td>
             <td class="kecil angka">&mdash;</td></tr>
       </table>
       <p style="font-size:8pt;color:#555;margin:.5mm 0 0">
         Kematian dan mutasi yang tercatat setelah milestone terakhir sebuah bedeng
         tidak dapat ditempatkan pada tahap tertentu, karena kematian tidak menyimpan
         tahap. Karena itu keduanya ditampilkan terpisah, bukan dibagi rata ke tahap.
       </p>
       <p style="font-size:8.5pt;color:#555;margin:1mm 0 0">
         ${angka(komp.bedengBercatatan)} bedeng bercatatan;
         ${angka(komp.bedengTanpaCatatan)} bedeng belum punya catatan sehingga tidak
         ikut terhitung — <span class="na">belum diketahui</span>, bukan nol.
         ${angka(komp.bedengCampur)} bedeng berisi lebih dari satu keadaan sekaligus.
       </p>`;

  const barisSambungKlon = (d.klonSambung ?? [])
    .map(
      (k) => `<tr>
        <td class="kecil">${escapeHtml(k.klon ?? "(belum dicatat)")}</td>
        <td class="kecil angka">${angka(k.bedeng)}</td>
        <td class="kecil angka">${angka(k.disambung)}</td>
        <td class="kecil">${k.tanggalAwal ? tanggalPanjang(k.tanggalAwal) : "—"}${
          k.tanggalAkhir && k.tanggalAkhir !== k.tanggalAwal
            ? " – " + tanggalPanjang(k.tanggalAkhir)
            : ""
        }</td>
      </tr>`,
    )
    .join("");

  const barisKlon = sr.perKlon
    .map(
      (k) => `<tr>
        <td class="kecil">${escapeHtml(k.klon)}</td>
        <td class="kecil angka">${angka(k.disambung)}</td>
        <td class="kecil angka">${angka(k.berhasil)}</td>
        <td class="kecil angka">${fp(k.persen)}</td>
      </tr>`,
    )
    .join("");

  return `<!doctype html>
<html lang="id"><head><meta charset="utf-8"><style>${GAYA_CETAK}${GAYA_LAPORAN}</style></head>
<body>

<div class="kop">
  <div class="nama">${escapeHtml(d.kontraktor)}</div>
  <div class="alamat">Persemaian Benih Kakao Sambung Pucuk — Desa Alebo, Kecamatan Konda, Konawe Selatan</div>
</div>

<h1>LAPORAN MINGGUAN PRODUKSI &amp; PENYALURAN</h1>
<p class="sub">Nomor: ${escapeHtml(d.nomor)}</p>
<p class="sub">Periode ${tanggalPanjang(d.periodeMulai)} – ${tanggalPanjang(d.periodeSelesai)}
  · Angka dihitung s.d. tanggal aktivitas <b>${tanggalPanjang(d.cutoff)}</b></p>
${pitaStatus}

<!-- ===================== BAGIAN A ===================== -->
<h3>A. Realisasi &amp; Kontrak</h3>

${kotakA}

<div class="proy">
  <b>Proyeksi capaian s.d. Desember 2026:</b> ±${angka(proy.proyeksiCapaian)} bibit
  (${fp(proy.target ? (proy.proyeksiCapaian / proy.target) * 100 : null)} dari target ${angka(proy.target)}).
  ${proy.selisihTarget === 0
    ? "Proyeksi sama dengan target kontrak."
    : `Selisih terhadap target <b>${angka(Math.abs(proy.selisihTarget))} bibit</b>
  (${proy.selisihTarget < 0 ? "di bawah" : "di atas"} target).`}
  ${escapeHtml(dasarHitungProyeksi(proy))}.
</div>

${baru && real.perKabupaten.length === 0
  ? `<p style="font-size:9pt;margin:1mm 0"><b>Realisasi per kabupaten:</b> <span class="na">belum tersedia</span> — master kelompok tani belum berisi alokasi.</p>`
  : `<table class="rincian">
  <tr>
    <th class="kecil">Kabupaten</th>
    <th class="kecil">Target alokasi</th>
    <th class="kecil">Tersalur (BAST sah)</th>
    <th class="kecil">Realisasi</th>
  </tr>
  ${barisKabupaten}
  <tr>
    <td class="kecil"><b>Total</b></td>
    <td class="kecil angka"><b>${angka(real.target)}</b></td>
    <td class="kecil angka"><b>${angka(real.tersalur)}</b></td>
    <td class="kecil angka"><b>${fp(real.persen)}</b></td>
  </tr>
</table>`}

<!-- ===================== BAGIAN B ===================== -->
<h3>B. Mutu &amp; Ketertelusuran</h3>

<div class="kpi-grid">
  <div class="kpi">
    <div class="lbl">Success rate sambung (tertimbang)</div>
    <div class="val">${fp(sr.agregatTertimbang)}</div>
    <div class="ket">Σ berhasil ${angka(sr.berhasil)} ÷ Σ disambung ${angka(sr.disambung)}
      · rata-rata antar bedeng ${fp(sr.rataRataPersen)}</div>
  </div>
  <div class="kpi">
    <div class="lbl">Survival rate (batch ber-form)</div>
    <div class="val">${fp(sv.persen)}</div>
    <div class="ket">${d.survivalBedeng
      ? `target ${fp(d.survivalBedeng.target)} · ${angka(d.survivalBedeng.diBawahTarget)} dari ${angka(d.survivalBedeng.bedengDiketahui)} bedeng di bawah target · `
      : ""}${sv.batchTerhitung} batch terhitung · ${sv.takTersedia} batch baseline
      <span class="na">tidak tersedia</span></div>
  </div>
</div>

<p style="font-size:8.5pt;color:#555;margin:0 0 2mm">
  Survival rate hanya dihitung untuk batch yang jumlah semainya tercatat sejak go-live.
  Untuk ${sv.takTersedia} batch baseline, jumlah awal disemai tidak diketahui sehingga
  survival <span class="na">tidak tersedia</span> — bukan diisi angka.
</p>

${rantai ? htmlRantai(rantai) : htmlCorong}

<p style="font-size:9.5pt;margin:3mm 0 1mm"><b>Komposisi bibit per ${tanggalPanjang(d.cutoff)}:</b></p>
${bagianKomposisi}

<p style="font-size:9.5pt;margin:3mm 0 1mm"><b>Penyambungan per klon entres (seluruh catatan sambung):</b></p>
${
  d.klonSambung
    ? `<table class="rincian">
        <tr>
          <th class="kecil">Klon entres</th>
          <th class="kecil">Bedeng</th>
          <th class="kecil">Disambung</th>
          <th class="kecil">Rentang tanggal</th>
        </tr>
        ${barisSambungKlon || `<tr><td class="kecil" colspan="4">Belum ada catatan sambung.</td></tr>`}
      </table>`
    : `<p class="na" style="font-size:9pt">Tidak tersedia untuk laporan ini.</p>`
}

${baru && !barisKlon
  ? `<p style="font-size:9.5pt;margin:3mm 0 1mm"><b>Success rate per klon entres:</b> <span class="na">tidak tersedia</span> — belum ada catatan monitoring sambung sampai cutoff.</p>`
  : `<p style="font-size:9.5pt;margin:3mm 0 1mm"><b>Success rate per klon entres:</b></p>
<p style="font-size:8.5pt;color:#555;margin:0 0 1mm">
  Hanya bedeng yang sudah dimonitor. Angka "Disambung" karenanya lebih kecil
  daripada tabel di atas selama penyambungan masih berjalan.
</p>
<table class="rincian">
  <tr>
    <th class="kecil">Klon entres</th>
    <th class="kecil">Disambung</th>
    <th class="kecil">Berhasil</th>
    <th class="kecil">Success rate</th>
  </tr>
  ${barisKlon || `<tr><td class="kecil" colspan="4">Belum ada data monitoring.</td></tr>`}
</table>`}

<!-- ===================== AKTIVITAS PEKAN ===================== -->
${d.tren && d.tren.length
  ? `<h3>Aktivitas pekan ini dan 8 pekan terakhir</h3>
<table class="rincian">
  <tr>
    <th class="kecil">Indikator</th><th class="kecil">Pekan ini</th><th class="kecil">Pekan lalu</th>
    <th class="kecil">8 pekan (${tanggalPendek(d.tren[0].mulai)} – ${tanggalPendek(d.tren[d.tren.length - 1].selesai)})</th>
    <th class="kecil">Keterangan</th>
  </tr>
  ${barisTren("Disambung", d.tren, (p) => p.disambung)}
  ${barisTren("Berhasil dimonitor", d.tren, (p) => p.berhasil)}
  ${barisTren("Lolos seleksi", d.tren, (p) => p.lolosSeleksi)}
  ${barisTren("Kematian tercatat", d.tren, (p) => p.kematian)}
  ${barisTren("Bibit tersalur (BAST)", d.tren, (p) => p.tersalur)}
</table>
<p class="ket-grafik">Pekan ini = ${tanggalPanjang(d.periodeMulai)} – ${tanggalPanjang(d.periodeSelesai)}. Batang: satu pekan Senin–Minggu menurut tanggal aktivitas; batang hitam = pekan laporan; abu-abu tipis = nol.</p>`
  : `<h3>Aktivitas pekan ini (${tanggalPanjang(d.periodeMulai)} – ${tanggalPanjang(d.periodeSelesai)})</h3>
<table class="rincian">
  <tr>
    <th class="kecil">Disambung</th><th class="kecil">Berhasil dimonitor</th>
    <th class="kecil">Lolos seleksi</th><th class="kecil">Kematian tercatat</th>
    <th class="kecil">Bibit tersalur</th>
  </tr>
  <tr>
    <td class="kecil angka">${angka(akt.disambung)}</td>
    <td class="kecil angka">${angka(akt.berhasil)}</td>
    <td class="kecil angka">${angka(akt.lolosSeleksi)}</td>
    <td class="kecil angka">${angka(akt.kematian)}</td>
    <td class="kecil angka">${angka(akt.bastJumlah)}</td>
  </tr>
</table>`}

<p style="font-size:9pt;margin:3mm 0 0">
  <b>Catatan integritas:</b> ${d.integritas.selisih === 0
    ? "tidak ada selisih menggantung"
    : `${d.integritas.selisih} selisih belum dijelaskan`}
  · ${d.integritas.koreksi} koreksi resmi tercatat. Rincian pada Laporan Rekonsiliasi.
</p>

<!-- ===================== TANDA TANGAN ===================== -->
<!-- Satu baris tabel per unsur (peran, ruang, nama, jabatan) supaya garis nama
     kedua pihak selalu sejajar, berapa pun panjang teks di atas atau di bawahnya. -->
<table class="ttd2">
  <tr><td>Dibuat oleh,</td><td>Mengetahui,</td></tr>
  <tr><td class="ruang"></td><td class="ruang"></td></tr>
  <tr><td><div class="garis"></div></td><td><div class="garis">${escapeHtml(d.manager ?? "")}</div></td></tr>
  <tr><td class="jabatan">Penanggung Jawab Lapangan<br>${escapeHtml(d.kontraktor)}</td>
      <td class="jabatan">Manager Persemaian<br>${escapeHtml(d.kontraktor)}</td></tr>
</table>

<p class="catatan-kaki">
  Angka laporan ini dibekukan (snapshot) pada ${tanggalPanjang(d.dibuatPada)} dan tidak berubah
  oleh data yang diinput belakangan. Cutoff berdasarkan tanggal aktivitas lapangan.
  Klaim audit trail penuh berlaku sejak go-live ${tanggalPanjang("2026-08-01")};
  data baseline (sebelum go-live) ditandai terpisah. Dihasilkan oleh SIMBIBIT.
</p>

</body></html>`;
}
