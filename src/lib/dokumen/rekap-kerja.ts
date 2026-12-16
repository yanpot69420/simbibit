/**
 * Dokumen rekap kerja (HTML → PDF A4 landscape). Data yang sama untuk layar,
 * HTML dan PDF; tanpa akses DB atau penulisan.
 *
 * Susunan: halaman pertama ringkasan untuk pimpinan (angka utama, tabel per
 * blok, tanda tangan), lalu rincian yang masih ringkas (per klon / kalender
 * kegiatan), lalu LAMPIRAN baris-per-baris yang hanya ikut bila diminta.
 * Dulu seluruh catatan sumber sejak awal musim dan setiap baris harian ikut
 * tercetak, sehingga rekap satu bulan mencapai 60–95 halaman.
 */
import 'server-only';
import { escapeHtml as e, GAYA_CETAK } from '@/lib/pdf';
import { KEADAAN, LABEL_KEADAAN } from '@/lib/keadaan-bedeng';
import {
  KEGIATAN_REKAP, nolProduksi,
  type AngkaProduksi, type BarisProduksi, type DataRekapKerja, type KegiatanRekap, type OpsiDokumenRekap,
} from '@/lib/rekap-kerja';

/* ---------------- format ---------------- */

const fmt = (x: number) => x.toLocaleString('id-ID');
/** Angka nol ditulis "–" supaya angka yang berarti menonjol. */
const n = (x: number) => (x === 0 ? '–' : e(fmt(x)));
const td = (s: string, kelas = '') => `<td${kelas ? ` class="${kelas}"` : ''}>${s}</td>`;
const num = (x: number) => `<td class="angka">${n(x)}</td>`;
const persen = (a: number, b: number) =>
  b > 0 ? `${(a / b * 100).toLocaleString('id-ID', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%` : '–';
const tanggal = (x: string) => e(new Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Makassar', day: '2-digit', month: 'long', year: 'numeric' }).format(new Date(`${x}T00:00:00Z`)));
const tanggalPendek = (x: string) => e(new Intl.DateTimeFormat('id-ID', { timeZone: 'UTC', day: 'numeric', month: 'short' }).format(new Date(`${x}T00:00:00Z`)));
const bulanTahun = (ym: string) => e(new Intl.DateTimeFormat('id-ID', { timeZone: 'UTC', month: 'long', year: 'numeric' }).format(new Date(`${ym}-01T00:00:00Z`)));

const LABEL_KEGIATAN: Record<KegiatanRekap, string> = {
  siram: 'Siram', pupuk: 'Pupuk', penyiangan: 'Penyiangan', hama: 'Pengendalian hama', pemangkasan: 'Pemangkasan',
};
/** Kode kalender; siram tidak berkode karena hampir harian — ditandai warna sel. */
const KODE_KEGIATAN: Partial<Record<KegiatanRekap, string>> = { pupuk: 'P', penyiangan: 'G', hama: 'H', pemangkasan: 'K' };

function table(headers: string[], body: string, kelas = 'rincian') {
  return `<table class="${kelas}"><thead><tr>${headers.map(h => `<th scope="col">${e(h)}</th>`).join('')}</tr></thead><tbody>${body || `<tr><td colspan="${headers.length}">Tidak ada catatan sesuai filter.</td></tr>`}</tbody></table>`;
}

function kartuAngka(isi: { label: string; nilai: string; ket?: string }[]) {
  return `<table class="kpi"><tr>${isi.map(k => `<td><div class="label">${e(k.label)}</div><div class="nilai">${k.nilai}</div>${k.ket ? `<div class="ket">${k.ket}</div>` : ''}</td>`).join('')}</tr></table>`;
}

function hariDalam(mulai: string, selesai: string): string[] {
  const hasil: string[] = [];
  for (let t = Date.parse(`${mulai}T00:00:00Z`); t <= Date.parse(`${selesai}T00:00:00Z`); t += 86400000) {
    hasil.push(new Date(t).toISOString().slice(0, 10));
  }
  return hasil;
}

function blokTerpilih(d: DataRekapKerja) {
  return d.daftarBlok.filter(b => d.filter.blok === null || b.kode === d.filter.blok);
}

/* ---------------- produksi ---------------- */

function jumlahkan(rows: AngkaProduksi[]): AngkaProduksi {
  const t = nolProduksi();
  for (const r of rows) for (const k of Object.keys(t) as (keyof AngkaProduksi)[]) {
    if (k === 'keadaan') for (const s of KEADAAN) t.keadaan[s] += r.keadaan[s];
    else t[k] += r[k];
  }
  return t;
}

/** Baris yang isinya hanya bedeng tanpa catatan — tidak ditampilkan sebagai deretan "0". */
const hanyaKosong = (r: BarisProduksi) =>
  r.klon === null && r.tanpaCatatan === r.bedeng && r.semaiKumulatif === 0 && r.sambungKumulatif === 0 &&
  r.kematianPeriode === 0 && r.hidup === 0 && r.tersalur === 0 && r.baseline === 0;

function ringkasanProduksi(d: DataRekapKerja) {
  const t = d.totalProduksi;
  const target = d.target ?? null;
  const proyeksi = d.proyeksi ?? null;
  const kpi = kartuAngka([
    { label: 'Bibit hidup per cutoff', nilai: n(t.hidup), ket: `${n(t.bedeng - t.tanpaCatatan)} bedeng bercatatan` },
    { label: 'Siap salur', nilai: n(t.keadaan.siap_salur), ket: 'lolos seleksi' },
    { label: 'Kematian dalam periode', nilai: n(t.kematianPeriode), ket: `${n(d.rincianKematian.length)} kejadian` },
    { label: 'Survival', nilai: persen(t.hidup, t.semaiKumulatif), ket: 'hidup ÷ semai kumulatif' },
    { label: 'Tersalur', nilai: n(t.tersalur), ket: target ? `${persen(t.tersalur, target)} dari target ${e(fmt(target))}` : 'target belum diatur' },
    ...(proyeksi ? [{ label: 'Proyeksi s.d. Des 2026', nilai: n(proyeksi), ket: 'angka tetap (pengaturan)' }] : []),
  ]);
  let body = '';
  for (const b of blokTerpilih(d)) {
    const rows = d.produksi.filter(r => r.blok === b.kode);
    if (rows.length === 0) continue;
    const s = jumlahkan(rows);
    const klon = [...new Set(rows.map(r => r.klon).filter((k): k is string => k !== null))];
    body += `<tr>${td(e(b.kode))}${td(klon.length ? e(klon.join(', ')) : '<span class="redup">belum diketahui</span>')}` +
      `<td class="angka">${n(s.bedeng)}${s.tanpaCatatan ? ` <span class="redup">(${n(s.tanpaCatatan)} tanpa catatan)</span>` : ''}</td>` +
      [s.semaiKumulatif, s.sambungKumulatif, s.kematianPeriode, s.hidup, s.keadaan.siap_salur, s.tersalur, s.selisih].map(num).join('') + '</tr>';
  }
  body += `<tr class="total"><th colspan="2" scope="row">Total</th><td class="angka">${n(t.bedeng)}</td>` +
    [t.semaiKumulatif, t.sambungKumulatif, t.kematianPeriode, t.hidup, t.keadaan.siap_salur, t.tersalur, t.selisih].map(num).join('') + '</tr>';
  return kpi + `<h3>Ringkasan per blok</h3>` +
    table(['Blok', 'Klon / varietas', 'Bedeng', 'Semai kumulatif', 'Sambung kumulatif', 'Kematian dalam periode', 'Hidup bersih', 'Siap salur', 'Tersalur', 'Bedeng selisih'], body);
}

function tabelPerKlon(d: DataRekapKerja, stok: boolean) {
  const headers = stok ? ['Blok', 'Klon / varietas', ...KEADAAN.map(k => LABEL_KEADAAN[k]), 'Hidup bersih', 'Tersalur', 'Bedeng tanpa catatan'] :
    ['Blok', 'Klon / varietas', 'Bedeng', 'Semai dalam periode', 'Sambung dalam periode', 'Semai kumulatif', 'Sambung kumulatif', 'Kematian dalam periode', 'Bedeng selisih', 'Catatan baseline'];
  const cells = (r: AngkaProduksi) => stok ? KEADAAN.map(k => num(r.keadaan[k])).join('') + num(r.hidup) + num(r.tersalur) + num(r.tanpaCatatan) :
    [r.bedeng, r.semaiPeriode, r.sambungPeriode, r.semaiKumulatif, r.sambungKumulatif, r.kematianPeriode, r.selisih, r.baseline].map(num).join('');
  let body = '';
  for (const b of blokTerpilih(d)) {
    const rows = d.produksi.filter(r => r.blok === b.kode);
    if (rows.length === 0) continue;
    const tampil = rows.filter(r => !hanyaKosong(r));
    for (const r of tampil) body += `<tr>${td(e(r.blok))}${td(e(r.klon ?? 'Klon belum diketahui'))}${cells(r)}</tr>`;
    const kosong = jumlahkan(rows.filter(hanyaKosong)).bedeng;
    if (tampil.length > 1) {
      // Subtotal hanya bila menjumlahkan lebih dari satu baris berisi; satu baris saja tidak perlu diulang.
      body += `<tr class="subtotal"><th colspan="2" scope="row">Subtotal ${e(b.kode)}</th>${cells(jumlahkan(rows))}</tr>`;
    } else if (kosong > 0) {
      body += `<tr class="redup-baris"><td>${e(b.kode)}</td><td colspan="${headers.length - 1}">${n(kosong)} bedeng tanpa catatan tahap</td></tr>`;
    }
  }
  body += `<tr class="total"><th colspan="2" scope="row">Total</th>${cells(d.totalProduksi)}</tr>`;
  return table(headers, body);
}

function isiProduksi(d: DataRekapKerja) {
  return `<h2 class="bagian">Rincian per klon / varietas</h2>
    <h3>Aliran periode dan capaian kumulatif</h3>
    <p class="ket-tabel">Semai/sambung dalam periode adalah penjumlahan kejadian ${tanggal(d.filter.mulai)} – ${tanggal(d.filter.selesai)}. Kumulatif mencakup semua tanggal aktivitas sampai cutoff.</p>
    ${tabelPerKlon(d, false)}
    <h3>Posisi stok sampai cutoff</h3>
    <p class="ket-tabel">Kesiapan, monitoring dan seleksi memakai penilaian terbaru, bukan dijumlahkan. Hidup bersih memperhitungkan kematian/mutasi setelah milestone terakhir. Bedeng tanpa catatan belum diketahui, bukan stok nol.</p>
    ${tabelPerKlon(d, true)}`;
}

/* ---------------- pemeliharaan ---------------- */

function ringkasanPemeliharaan(d: DataRekapKerja) {
  const hari = hariDalam(d.filter.mulai, d.filter.selesai).length;
  const rows = d.pemeliharaan;
  const jml = (f: (r: typeof rows[number]) => number) => rows.reduce((a, r) => a + f(r), 0);
  const tercatat = jml(r => r.hariTercatat);
  const kpi = kartuAngka([
    { label: 'Hari-blok tercatat', nilai: n(tercatat), ket: `${persen(tercatat, hari * rows.length)} dari ${n(hari * rows.length)} hari-blok` },
    { label: 'Pemupukan', nilai: n(jml(r => r.pupuk)), ket: 'hari-blok' },
    { label: 'Penyiangan', nilai: n(jml(r => r.penyiangan)), ket: 'hari-blok' },
    { label: 'Pengendalian hama', nilai: n(jml(r => r.hama)), ket: 'hari-blok' },
    { label: 'Kematian', nilai: n(jml(r => r.kematian)), ket: `${n(jml(r => r.kejadianKematian))} kejadian` },
  ]);
  const vals = (r: typeof rows[number]) => [r.hariTercatat, r.hariTanpaCatatan, ...KEGIATAN_REKAP.map(k => r[k]), r.kematian, r.kejadianKematian];
  const sum = new Array<number>(9).fill(0);
  let body = '';
  for (const r of rows) {
    const v = vals(r); v.forEach((x, i) => sum[i] += x);
    body += `<tr>${td(e(r.blok))}${v.map(num).join('')}</tr>`;
  }
  body += `<tr class="total"><th scope="row">Total (hari-blok)</th>${sum.map(num).join('')}</tr>`;
  return kpi + `<h3>Ringkasan per blok</h3><p class="ket-tabel">Hitungan hari per blok. Hari tanpa catatan: kegiatan belum diketahui, bukan tidak dilakukan.</p>` +
    table(['Blok', 'Hari tercatat', 'Hari tanpa catatan', ...KEGIATAN_REKAP.map(k => LABEL_KEGIATAN[k]), 'Kematian (bibit)', 'Kejadian kematian'], body);
}

function kalenderKegiatan(d: DataRekapKerja) {
  const blok = blokTerpilih(d).map(b => b.kode);
  const peta = new Map<string, Record<KegiatanRekap, boolean>>();
  for (const l of d.rincianKegiatan) {
    const k = `${l.blok}|${l.tanggal}`;
    const v = peta.get(k) ?? { siram: false, pupuk: false, penyiangan: false, hama: false, pemangkasan: false };
    for (const g of KEGIATAN_REKAP) v[g] ||= l[g];
    peta.set(k, v);
  }
  const perBulan = new Map<string, string[]>();
  for (const t of hariDalam(d.filter.mulai, d.filter.selesai)) {
    const ym = t.slice(0, 7);
    perBulan.set(ym, [...(perBulan.get(ym) ?? []), t]);
  }
  let html = '';
  for (const [ym, hari] of perBulan) {
    const kepala = `<tr><th scope="col" class="kal-blok">Blok</th>${hari.map(h => `<th scope="col">${Number(h.slice(8))}</th>`).join('')}</tr>`;
    const isi = blok.map(b => `<tr><th scope="row" class="kal-blok">${e(b)}</th>${hari.map(h => {
      const v = peta.get(`${b}|${h}`);
      if (!v) return '<td class="kal-kosong">·</td>';
      const kode = (Object.keys(KODE_KEGIATAN) as KegiatanRekap[]).filter(g => v[g]).map(g => KODE_KEGIATAN[g]).join('');
      return `<td class="${v.siram ? 'kal-siram' : 'kal-ada'}">${kode}</td>`;
    }).join('')}</tr>`).join('');
    html += `<h4>${bulanTahun(ym)}</h4><table class="kalender"><thead>${kepala}</thead><tbody>${isi}</tbody></table>`;
  }
  return `<h3>Kalender kegiatan</h3>
    <p class="ket-tabel legenda"><span class="kotak kal-siram"></span> disiram &nbsp; <span class="kotak kal-ada"></span> tercatat tanpa siram &nbsp; <span class="kotak kal-kosong"></span> tidak ada catatan (belum diketahui) &nbsp;·&nbsp; <b>P</b> pupuk &nbsp; <b>G</b> penyiangan gulma &nbsp; <b>H</b> pengendalian hama &nbsp; <b>K</b> pemangkasan</p>${html}`;
}

function catatanKegiatan(d: DataRekapKerja) {
  const grup = new Map<string, { blok: string; tanggal: string }[]>();
  for (const l of d.rincianKegiatan) {
    if (!l.catatan) continue;
    grup.set(l.catatan, [...(grup.get(l.catatan) ?? []), { blok: l.blok, tanggal: l.tanggal }]);
  }
  if (grup.size === 0) return '';
  const body = [...grup.entries()].sort((a, b) => b[1].length - a[1].length).map(([teks, ada]) => {
    const perBlok = new Map<string, string[]>();
    for (const x of ada) perBlok.set(x.blok, [...(perBlok.get(x.blok) ?? []), x.tanggal]);
    const kapan = [...perBlok.entries()].map(([b, t]) => `<b>${e(b)}</b> ${t.map(tanggalPendek).join(', ')}`).join('; ');
    return `<tr>${td(e(teks))}${num(ada.length)}${td(kapan)}</tr>`;
  }).join('');
  return `<h3>Catatan kegiatan</h3><p class="ket-tabel">Isi kolom catatan log pemeliharaan (mis. pengendalian penyakit), dikelompokkan per isi catatan.</p>` +
    table(['Catatan', 'Hari-blok', 'Blok dan tanggal'], body, 'rincian catatan-kegiatan');
}

function kematianPerPenyebab(d: DataRekapKerja) {
  const grup = new Map<string, { kejadian: number; jumlah: number; blok: Set<string> }>();
  for (const k of d.rincianKematian) {
    const kunci = k.penyebab ?? 'Tidak tercatat';
    const v = grup.get(kunci) ?? { kejadian: 0, jumlah: 0, blok: new Set<string>() };
    v.kejadian++; v.jumlah += k.jumlah; v.blok.add(k.blok);
    grup.set(kunci, v);
  }
  const body = [...grup.entries()].sort((a, b) => b[1].jumlah - a[1].jumlah)
    .map(([p, v]) => `<tr>${td(e(p))}${num(v.kejadian)}${num(v.jumlah)}${td(e([...v.blok].join(', ')))}</tr>`).join('');
  return `<h3>Kematian per penyebab</h3>` + table(['Penyebab', 'Kejadian', 'Jumlah (bibit)', 'Blok'], body);
}

/* ---------------- bagian bersama ---------------- */

function catatanSelisih(d: DataRekapKerja) {
  const rows = d.catatan.filter(r => r.selisih);
  if (rows.length === 0) return '';
  return `<h3>Catatan selisih belum dijelaskan</h3><p class="ket-tabel">Ditampilkan apa adanya; selisih tidak dihapus atau diisi dengan kematian rekaan.</p>` +
    table(['Blok', 'Bedeng', 'Tanggal', 'Sumber', 'Catatan sumber'], rows.map(r =>
      `<tr>${td(e(r.blok))}${td(e(r.bedeng))}${td(tanggal(r.tanggal))}${td(e(r.sumber))}${td(e(r.catatan ?? '—'))}</tr>`).join(''));
}

function tandaTangan(d: DataRekapKerja) {
  let html = '';
  for (let i = 0; i < d.penandaTangan.length; i += 4) {
    html += `<table class="ttd"><tr>${d.penandaTangan.slice(i, i + 4).map(p => `<td><div>${e(p.jabatan === 'manager' ? 'Mengetahui' : 'Diperiksa')}</div><div class="ruang"></div><div class="nama">${e(p.nama)}</div><div class="jabatan">${e(p.jabatan)}${p.blok ? ` — Blok ${e(p.blok)}` : ''}</div></td>`).join('')}</tr></table>`;
  }
  return `<div class="blok-ttd">${html || '<p>Penanda tangan aktif belum tersedia di master; nama tidak diisi otomatis.</p>'}</div>`;
}

function lampiran(d: DataRekapKerja, opsi: OpsiDokumenRekap) {
  const f = d.filter;
  const sumberPeriode = d.catatan.filter(r => !r.selisih && r.tanggal >= f.mulai && r.tanggal <= f.selesai);
  const pemeliharaan = f.jenis === 'pemeliharaan';
  if (!opsi.lampiran) {
    const bagian = [`${n(sumberPeriode.length)} catatan sumber baseline dalam periode`];
    if (pemeliharaan) bagian.push(`${n(d.rincianKegiatan.length)} baris kegiatan harian`, `${n(d.rincianKematian.length)} kejadian kematian per bedeng`);
    return `<p class="info-lampiran">Lampiran rincian tidak disertakan (${bagian.join(', ')}). Centang "Sertakan lampiran rincian" sebelum mencetak untuk menyertakannya.</p>`;
  }
  let html = `<div class="lampiran"><h2 class="bagian">Lampiran rincian</h2>`;
  if (pemeliharaan) {
    html += `<h3>Rincian kegiatan</h3>` + table(['Blok', 'Tanggal', ...KEGIATAN_REKAP.map(k => LABEL_KEGIATAN[k]), 'Sumber', 'Nomor form', 'Catatan'], d.rincianKegiatan.map(r =>
      `<tr>${td(e(r.blok))}${td(tanggal(r.tanggal))}${KEGIATAN_REKAP.map(k => td(r[k] ? 'Ya' : '–', 'tengah')).join('')}${td(e(r.sumber))}${td(e(r.nomorForm ?? '—'))}${td(e(r.catatan ?? '—'))}</tr>`).join(''));
    html += `<h3>Rincian kematian per bedeng</h3>` + table(['Blok', 'Bedeng', 'Tanggal', 'Jumlah (bibit)', 'Sumber', 'Penyebab'], d.rincianKematian.map(r =>
      `<tr>${td(e(r.blok))}${td(e(r.bedeng))}${td(tanggal(r.tanggal))}${num(r.jumlah)}${td(e(r.sumber))}${td(e(r.penyebab ?? 'Tidak tercatat'))}</tr>`).join(''));
  }
  html += `<h3>Catatan sumber baseline dalam periode</h3><p class="ket-tabel">Baseline adalah rekonstruksi produksi sebelum sistem, bukan form asli.</p>` +
    table(['Blok', 'Bedeng', 'Tanggal', 'Sumber', 'Catatan sumber'], sumberPeriode.map(r =>
      `<tr>${td(e(r.blok))}${td(e(r.bedeng))}${td(tanggal(r.tanggal))}${td(e(r.sumber))}${td(e(r.catatan ?? '—'))}</tr>`).join(''));
  return html + '</div>';
}

/* ---------------- dokumen ---------------- */

export function rekapKerjaKeHtml(d: DataRekapKerja, opsi: OpsiDokumenRekap = { lampiran: false }): string {
  const f = d.filter;
  const waktu = e(new Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Makassar', dateStyle: 'long', timeStyle: 'short', hour12: false }).format(new Date(d.dibuatPada)));
  const blok = f.blok === null ? 'Semua blok' : `Blok ${e(f.blok)}`;
  const ringkasan = f.jenis === 'produksi' ? ringkasanProduksi(d) : ringkasanPemeliharaan(d);
  const rincian = f.jenis === 'produksi' ? isiProduksi(d)
    : `<h2 class="bagian">Rincian kegiatan &amp; kematian</h2>${kalenderKegiatan(d)}${catatanKegiatan(d)}${kematianPerPenyebab(d)}`;
  const peringatan = d.produksi.flatMap(r => r.janggal.map(s => `<li>${e(r.blok)} / ${e(r.klon ?? 'Klon belum diketahui')}: ${e(s)}</li>`)).join('');
  return `<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Rekap ${e(f.jenis)} — laporan kerja</title><style>${GAYA_CETAK}
    @page { size: A4 landscape; margin: 10mm 10mm 16mm; }
    body { font-size:9pt; padding:8mm; color:#1b1f1c; }
    .kop { display:flex; justify-content:space-between; align-items:flex-end; text-align:left; border-bottom:2.5px solid #2f5d3a; padding-bottom:2mm; margin-bottom:3mm; }
    .kop .nama { font-size:14pt; color:#2f5d3a; } .kop .alamat { font-size:8.5pt; color:#444; }
    .kop .kanan { text-align:right; font-size:8.5pt; color:#444; }
    .judul { display:flex; align-items:center; gap:4mm; margin:0 0 1.5mm; }
    h1 { text-align:left; text-decoration:none; font-size:15pt; margin:0; letter-spacing:.5px; }
    .status { border:1.2px solid #8a5a00; color:#8a5a00; padding:.6mm 2.5mm; font-size:7.5pt; font-weight:bold; border-radius:1mm; letter-spacing:.4px; }
    .meta { font-size:8.5pt; color:#333; margin-bottom:3mm; } .meta b { color:#000; }
    h2.bagian { font-size:12pt; text-align:left; color:#2f5d3a; border-bottom:1px solid #2f5d3a; padding-bottom:1mm; margin:0 0 3mm; break-before:page; page-break-before:always; }
    h3 { margin:4mm 0 1.5mm; font-size:10.5pt; color:#2f5d3a; } h4 { margin:3mm 0 1mm; font-size:9pt; }
    .ket-tabel { font-size:7.5pt; color:#555; margin:0 0 1.5mm; }
    h3, h4, .ket-tabel { break-after:avoid; page-break-after:avoid; }
    .judul-tabel { break-inside:avoid; page-break-inside:avoid; }
    table.kpi { table-layout:fixed; margin:1mm 0 2mm; border-collapse:separate; border-spacing:2mm 0; }
    table.kpi td { border:1px solid #c8d3ca; border-top:3px solid #2f5d3a; padding:2mm 2.5mm; vertical-align:top; background:#f7faf7; }
    table.kpi .label { font-size:7.5pt; text-transform:uppercase; letter-spacing:.3px; color:#555; }
    table.kpi .nilai { font-size:15pt; font-weight:bold; margin-top:.8mm; font-variant-numeric:tabular-nums; }
    table.kpi .ket { font-size:7.5pt; color:#555; }
    table.rincian { margin:1mm 0 2mm; }
    table.rincian th, table.rincian td { font-size:8pt; padding:1.1mm 1.6mm; border:.6px solid #9aa79c; overflow-wrap:anywhere; }
    table.rincian th { background:#2f5d3a; color:#fff; font-weight:bold; }
    table.rincian tbody tr:nth-child(even) td { background:#f4f7f4; }
    table.rincian td.tengah { text-align:center; }
    thead { display:table-header-group; } tr { break-inside:avoid; page-break-inside:avoid; }
    tr.subtotal th, tr.subtotal td { background:#e6ece7 !important; color:#000; font-weight:bold; }
    tr.total th, tr.total td { background:#d3e0d5 !important; color:#000; font-weight:bold; border-top:1.5px solid #2f5d3a; }
    tr.redup-baris td, .redup { color:#777; font-style:italic; }
    table.catatan-kegiatan td:first-child { width:28%; } table.catatan-kegiatan td:nth-child(2) { width:8%; }
    table.kalender { table-layout:fixed; margin:0 0 2mm; }
    table.kalender th, table.kalender td { border:.6px solid #b9c4bb; font-size:6.8pt; padding:.6mm 0; text-align:center; }
    table.kalender thead th { background:#2f5d3a; color:#fff; } table.kalender .kal-blok { width:9mm; background:#e6ece7; color:#000; }
    .kal-siram { background:#d5ead8; font-weight:bold; } .kal-ada { background:#fff4d6; font-weight:bold; } .kal-kosong { background:#f1f1f1; color:#999; }
    .legenda .kotak { display:inline-block; width:3mm; height:3mm; border:.6px solid #999; vertical-align:middle; }
    .blok-ttd { break-inside:avoid; page-break-inside:avoid; margin-top:3mm; }
    .ttd { table-layout:fixed; margin-top:2mm; } .ttd .ruang { height:16mm; }
    .info-lampiran { margin-top:4mm; font-size:8pt; color:#555; border-left:3px solid #c8d3ca; padding-left:2mm; }
    .catatan-kaki { overflow-wrap:anywhere; font-size:7pt; color:#666; margin-top:3mm; border-top:.6px solid #ccc; padding-top:1.5mm; }
    @media screen { body { min-width:297mm; } }
    @media print { body { padding:0; } }
    </style></head><body>
    <div class="kop"><div><div class="nama">${e(d.kontraktor ?? 'Nama perusahaan belum diatur')}</div>
      <div class="alamat">Persemaian Benih Kakao Sambung Pucuk — Desa Alebo, Kecamatan Konda, Konawe Selatan</div></div>
      <div class="kanan">Dibuat ${waktu} WITA</div></div>
    <div class="judul"><h1>REKAP ${e(f.jenis.toUpperCase())}</h1><span class="status">LAPORAN KERJA — TIDAK TERKUNCI</span></div>
    <div class="meta">Periode <b>${tanggal(f.mulai)} – ${tanggal(f.selesai)}</b> · cutoff ${tanggal(f.selesai)} · <b>${blok}</b></div>
    ${ringkasan}
    ${catatanSelisih(d)}
    ${peringatan ? `<h3>Peringatan data</h3><ul>${peringatan}</ul>` : ''}
    ${tandaTangan(d)}
    <p class="catatan-kaki">Laporan kerja ini angka live: input atau koreksi historis dapat mengubah cetak ulang. Tidak bernomor resmi dan tidak menggantikan laporan mingguan yang terkunci. Sumber: catatan tahap, log pemeliharaan, kematian dan mutasi menurut tanggal aktivitas; baseline adalah rekonstruksi, bukan form asli.</p>
    ${rincian}
    ${lampiran(d, opsi)}
    </body></html>`;
}
