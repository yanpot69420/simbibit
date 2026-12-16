/** Data yang sama untuk layar, HTML dan PDF; tanpa akses DB atau penulisan. */
import 'server-only';
import { escapeHtml as e, GAYA_CETAK } from '@/lib/pdf';
import { KEADAAN, LABEL_KEADAAN } from '@/lib/keadaan-bedeng';
import { KEGIATAN_REKAP, type AngkaProduksi, type BarisProduksi, type DataRekapKerja, nolProduksi } from '@/lib/rekap-kerja';

const n = (x: number) => e(x.toLocaleString('id-ID'));
const td = (s: string) => `<td>${s}</td>`;
const num = (x: number) => `<td class="angka">${n(x)}</td>`;
const tanggal = (x: string) => e(new Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Makassar', day: '2-digit', month: 'long', year: 'numeric' }).format(new Date(`${x}T00:00:00Z`)));
const kegiatanLabel = ['Siram', 'Pupuk', 'Penyiangan', 'Pengendalian hama', 'Pemangkasan'];
function table(headers: string[], body: string) {
  return `<table class="rincian"><thead><tr>${headers.map(h => `<th scope="col">${e(h)}</th>`).join('')}</tr></thead><tbody>${body || `<tr><td colspan="${headers.length}">Tidak ada catatan sesuai filter.</td></tr>`}</tbody></table>`;
}
function total(rows: BarisProduksi[]): AngkaProduksi {
  const t = nolProduksi();
  for (const r of rows) for (const k of Object.keys(t) as (keyof AngkaProduksi)[]) {
    if (k === 'keadaan') for (const s of KEADAAN) t.keadaan[s] += r.keadaan[s];
    else t[k] += r[k];
  }
  return t;
}
function tabelProduksi(d: DataRekapKerja, stok: boolean) {
  const headers = stok ? ['Blok', 'Klon', ...KEADAAN.map(k => LABEL_KEADAAN[k]), 'Hidup bersih', 'Tersalur', 'Bedeng tanpa catatan'] :
    ['Blok', 'Klon', 'Bedeng', 'Semai dalam periode', 'Sambung dalam periode', 'Semai kumulatif', 'Sambung kumulatif', 'Kematian dalam periode', 'Bedeng selisih', 'Catatan baseline'];
  const cells = (r: AngkaProduksi) => stok ? KEADAAN.map(k => num(r.keadaan[k])).join('') + num(r.hidup) + num(r.tersalur) + num(r.tanpaCatatan) :
    [r.bedeng, r.semaiPeriode, r.sambungPeriode, r.semaiKumulatif, r.sambungKumulatif, r.kematianPeriode, r.selisih, r.baseline].map(num).join('');
  let body = '';
  for (const b of d.daftarBlok.filter(b => d.filter.blok === null || b.kode === d.filter.blok)) {
    const rows = d.produksi.filter(r => r.blok === b.kode);
    for (const r of rows) body += `<tr>${td(e(r.blok))}${td(e(r.klon ?? 'Klon belum diketahui'))}${cells(r)}</tr>`;
    body += `<tr class="subtotal"><th colspan="2" scope="row">Subtotal ${e(b.kode)}</th>${cells(total(rows))}</tr>`;
  }
  body += `<tr class="total"><th colspan="2" scope="row">Total</th>${cells(d.totalProduksi)}</tr>`;
  return table(headers, body);
}
function bagianPemeliharaan(d: DataRekapKerja) {
  const vals = (r: DataRekapKerja['pemeliharaan'][number]) => [r.hariTercatat, r.hariTanpaCatatan, ...KEGIATAN_REKAP.map(k => r[k]), r.kematian, r.kejadianKematian, r.baseline];
  const sum = new Array<number>(10).fill(0);
  let body = '';
  for (const r of d.pemeliharaan) {
    const v = vals(r); v.forEach((x, i) => sum[i] += x);
    body += `<tr>${td(e(r.blok))}${v.map(num).join('')}</tr><tr class="subtotal"><th scope="row">Subtotal ${e(r.blok)}</th>${v.map(num).join('')}</tr>`;
  }
  body += `<tr class="total"><th scope="row">Total (hari-blok)</th>${sum.map(num).join('')}</tr>`;
  return `<h3>Kegiatan dalam periode</h3><p>Hitungan hari per blok, bukan jumlah bedeng atau jumlah centang. Hari tanpa catatan: kegiatan belum diketahui, bukan tidak dilakukan. Jumlah hari total adalah hari-blok.</p>` +
    table(['Blok', 'Hari tercatat', 'Hari tanpa catatan', ...kegiatanLabel, 'Kematian (bibit)', 'Kejadian kematian', 'Catatan baseline'], body) +
    `<h3>Rincian kegiatan</h3>` + table(['Blok', 'Tanggal', ...kegiatanLabel, 'Sumber', 'Nomor form', 'Catatan'], d.rincianKegiatan.map(r =>
      `<tr>${td(e(r.blok))}${td(tanggal(r.tanggal))}${KEGIATAN_REKAP.map(k => td(r[k] ? 'Ya' : 'Tidak')).join('')}${td(e(r.sumber))}${td(e(r.nomorForm ?? 'Tidak tersedia'))}${td(e(r.catatan ?? '—'))}</tr>`).join('')) +
    `<h3>Rincian kematian per bedeng</h3>` + table(['Blok', 'Bedeng', 'Tanggal', 'Jumlah (bibit)', 'Sumber', 'Penyebab'], d.rincianKematian.map(r =>
      `<tr>${td(e(r.blok))}${td(e(r.bedeng))}${td(tanggal(r.tanggal))}${num(r.jumlah)}${td(e(r.sumber))}${td(e(r.penyebab ?? 'Tidak tercatat'))}</tr>`).join(''));
}

export function rekapKerjaKeHtml(d: DataRekapKerja): string {
  const f = d.filter;
  const waktu = e(new Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Makassar', dateStyle: 'long', timeStyle: 'medium', hour12: false }).format(new Date(d.dibuatPada)));
  const selected = d.daftarBlok.filter(b => f.blok === null || b.kode === f.blok);
  const content = f.jenis === 'produksi' ? `<h3>Aliran periode dan capaian kumulatif</h3><p>Semai/sambung adalah penjumlahan kejadian. Kumulatif mencakup semua tanggal aktivitas sampai cutoff, tidak dimulai ulang pada tanggal mulai.</p>${tabelProduksi(d, false)}
    <h3>Posisi stok sampai cutoff</h3><p>Kesiapan, monitoring, dan seleksi memakai penilaian terbaru (tanggal, lalu ID), bukan dijumlahkan. Kumulatif sambung bukan stok tersambung. Komposisi memakai formula aplikasi yang sama. Hidup bersih memperhitungkan kematian/mutasi setelah milestone terakhir; kematian yang telah tercakup milestone tidak dikurangkan lagi. Ember keadaan belum dialokasikan ulang untuk kematian/mutasi tersebut. Angka merupakan bagian yang tercatat; bedeng tanpa catatan belum diketahui, bukan stok nol yang telah diverifikasi.</p>${tabelProduksi(d, true)}` : bagianPemeliharaan(d);
  const sources = table(['Blok', 'Bedeng', 'Tanggal', 'Sumber', 'Selisih belum dijelaskan', 'Catatan sumber'], d.catatan.map(r =>
    `<tr>${td(e(r.blok))}${td(e(r.bedeng))}${td(tanggal(r.tanggal))}${td(e(r.sumber))}${td(r.selisih ? 'Ya' : 'Tidak')}${td(e(r.catatan ?? '—'))}</tr>`).join(''));
  const warnings = d.produksi.flatMap(r => r.janggal.map(s => `<li>${e(r.blok)} / ${e(r.klon ?? 'Klon belum diketahui')}: ${e(s)}</li>`)).join('');
  let signatures = '';
  for (let i = 0; i < d.penandaTangan.length; i += 3) signatures += `<table class="ttd"><tr>${d.penandaTangan.slice(i, i + 3).map(p => `<td><div>${e(p.jabatan === 'manager' ? 'Mengetahui' : 'Diperiksa')}</div><div class="ruang"></div><div class="nama">${e(p.nama)}</div><div class="jabatan">${e(p.jabatan)}${p.blok ? ` — Blok ${e(p.blok)}` : ''}</div></td>`).join('')}</tr></table>`;
  return `<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Rekap ${e(f.jenis)} — laporan kerja</title><style>${GAYA_CETAK}
    @page { size: A4 landscape; margin: 10mm 10mm 18mm; }
    body { font-size:9pt; padding:10mm; } h3 { margin:5mm 0 2mm; font-size:11pt; }
    table.rincian th, table.rincian td { font-size:8pt; padding:1.3mm; overflow-wrap:anywhere; }
    thead { display:table-header-group; } tr { break-inside:avoid; page-break-inside:avoid; }
    .subtotal { background:#f2f3f2; font-weight:bold; } .total { background:#e2e8e3; font-weight:bold; }
    .status { border:2px solid #333; padding:2mm; text-align:center; font-weight:bold; margin:3mm 0; }
    .meta { font-size:9pt; } .catatan-kaki { overflow-wrap:anywhere; } .ttd { table-layout:fixed; }
    @media screen { body { min-width:297mm; } }
    @media print { body { padding:0; } }
    </style></head><body><div class="kop"><div class="nama">${e(d.kontraktor ?? 'Nama perusahaan belum diatur')}</div><div>Rekap ${e(f.jenis)} persemaian</div></div>
    <h1>REKAP ${e(f.jenis.toUpperCase())}</h1><div class="status">LAPORAN KERJA — TIDAK TERKUNCI</div>
    <div class="meta"><p>Periode aktivitas: ${tanggal(f.mulai)} – ${tanggal(f.selesai)}. Cutoff: ${tanggal(f.selesai)}.</p>
    <p>Blok: ${f.blok === null ? 'Semua blok' : e(f.blok)}. ${selected.map(b => `${e(b.kode)}${b.nama ? `: ${e(b.nama)}` : ''}`).join('; ')}</p>
    <p>Dibuat: ${waktu} WITA. Sumber: catatan tahap, log pemeliharaan, kematian, dan mutasi sesuai tanggal aktivitas. Baseline adalah rekonstruksi, bukan form asli.</p></div>
    <p>Angka live dapat berubah karena input atau koreksi historis. Tidak bernomor resmi, tidak membuat/mengubah/membuka snapshot laporan resmi.</p>
    ${content}<h3>Sumber baseline & catatan selisih</h3><p>Penanda dan penjelasan sumber ditampilkan apa adanya; selisih tidak dihapus atau diisi dengan kematian rekaan.</p>${sources}
    ${warnings ? `<h3>Peringatan data</h3><ul>${warnings}</ul>` : ''}
    <h3>Pemeriksaan laporan kerja</h3>${signatures || '<p>Penanda tangan aktif belum tersedia di master; nama tidak diisi otomatis.</p>'}
    <p class="catatan-kaki">Laporan kerja ini bukan pengganti laporan mingguan resmi yang terkunci. Cetak ulang dapat menghasilkan angka berbeda.</p></body></html>`;
}
