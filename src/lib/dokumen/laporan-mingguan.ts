/**
 * Template cetak laporan mingguan (PDF via Puppeteer).
 * Dua bagian berlabel jelas mengikuti pemakainya (PRD §5.3):
 *   A. Realisasi & Kontrak (PPK/Kementerian)
 *   B. Mutu & Ketertelusuran (BPSB)
 */

import "server-only";
import { escapeHtml, GAYA_CETAK } from "@/lib/pdf";
import { angka, tanggalPanjang } from "@/lib/utils";
import type { DataLaporan } from "@/lib/laporan-mingguan";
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

  const bagianKomposisi = !komp
    ? `<p class="na" style="font-size:9pt;margin:1mm 0 3mm">
         Rincian komposisi tidak tersedia untuk laporan ini — snapshot dikunci
         sebelum bagian ini ada, dan angka beku tidak dihitung ulang.
       </p>`
    : `<p style="font-size:8.5pt;color:#555;margin:0 0 1mm">
         Corong di atas kumulatif: berapa yang PERNAH melewati tiap tahap.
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
         ${KEADAAN.map(
           (k) => `<tr>
             <td class="kecil"><span class="swatch" style="background:${WARNA_TAHAP[k]}"></span>${escapeHtml(LABEL_KEADAAN[k])}</td>
             <td class="kecil angka">${angka(komp.keadaan[k])}</td>
             <td class="kecil angka">${fp(totalKomp ? (komp.keadaan[k] / totalKomp) * 100 : null)}</td>
           </tr>`,
         ).join("")}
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

<!-- ===================== BAGIAN A ===================== -->
<h3>A. Realisasi &amp; Kontrak</h3>

<div class="kpi-grid">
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
</div>

<div class="proy">
  <b>Proyeksi capaian s.d. Desember 2026:</b> ±${angka(proy.proyeksiCapaian)} bibit
  (${fp(proy.target ? (proy.proyeksiCapaian / proy.target) * 100 : null)} dari target ${angka(proy.target)}).
  Selisih terhadap target <b>${angka(Math.abs(proy.selisihTarget))} bibit</b>
  (${proy.selisihTarget < 0 ? "di bawah" : "di atas"} target).
  Dasar hitung (Lampiran B): ${angka(proy.kapasitasSambungMinggu)}/minggu × ${proy.jendelaMinggu} minggu ×
  yield ${fp(proy.yieldPersen)} + stok siap salur. Pembatas: kapasitas penyambungan.
</div>

<table class="rincian">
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
</table>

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
    <div class="ket">${sv.batchTerhitung} batch terhitung · ${sv.takTersedia} batch baseline
      <span class="na">tidak tersedia</span></div>
  </div>
</div>

<p style="font-size:8.5pt;color:#555;margin:0 0 2mm">
  Survival rate hanya dihitung untuk batch yang jumlah semainya tercatat sejak go-live.
  Untuk ${sv.takTersedia} batch baseline, jumlah awal disemai tidak diketahui sehingga
  survival <span class="na">tidak tersedia</span> — bukan diisi angka.
</p>

<p style="font-size:9.5pt;margin:2mm 0 1mm"><b>Corong produksi (aktual s.d. cutoff):</b></p>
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
</div>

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

<p style="font-size:9.5pt;margin:3mm 0 1mm"><b>Success rate per klon entres:</b></p>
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
</table>

<!-- ===================== AKTIVITAS PEKAN ===================== -->
<h3>Aktivitas pekan ini (${tanggalPanjang(d.periodeMulai)} – ${tanggalPanjang(d.periodeSelesai)})</h3>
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
</table>

<p style="font-size:9pt;margin:3mm 0 0">
  <b>Catatan integritas:</b> ${d.integritas.selisih === 0
    ? "tidak ada selisih menggantung"
    : `${d.integritas.selisih} selisih belum dijelaskan`}
  · ${d.integritas.koreksi} koreksi resmi tercatat. Rincian pada Laporan Rekonsiliasi.
</p>

<!-- ===================== TANDA TANGAN ===================== -->
<table class="ttd">
  <tr>
    <td style="width:50%">Dibuat oleh,<br>Penanggung Jawab Lapangan
      <div class="ruang"></div>
      <span class="nama">&nbsp;</span><br>
      <span class="jabatan">${escapeHtml(d.kontraktor)}</span>
    </td>
    <td style="width:50%">Mengetahui,<br>Manager Persemaian
      <div class="ruang"></div>
      <span class="nama">${escapeHtml(d.manager ?? " ")}</span><br>
      <span class="jabatan">Manager</span>
    </td>
  </tr>
</table>

<p class="catatan-kaki">
  Angka laporan ini dibekukan (snapshot) pada ${tanggalPanjang(d.dibuatPada)} dan tidak berubah
  oleh data yang diinput belakangan. Cutoff berdasarkan tanggal aktivitas lapangan.
  Klaim audit trail penuh berlaku sejak go-live ${tanggalPanjang("2026-08-01")};
  data baseline (sebelum go-live) ditandai terpisah. Dihasilkan oleh SIMBIBIT.
</p>

</body></html>`;
}
