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
  KEGIATAN_JADWAL, KEGIATAN_LOG, nolProduksi, tindakanUntukPenyebab,
  type AngkaProduksi, type BarisPemeliharaan, type BarisProduksi, type DataRekapKerja, type KegiatanJadwal, type KegiatanLog, type OpsiDokumenRekap,
} from '@/lib/rekap-kerja';

/* ---------------- format ---------------- */

const fmt = (x: number) => x.toLocaleString('id-ID');
/** Angka nol ditulis "–" supaya angka yang berarti menonjol. */
const n = (x: number) => (x === 0 ? '–' : e(fmt(x)));
const td = (s: string, kelas = '') => `<td${kelas ? ` class="${kelas}"` : ''}>${s}</td>`;
const fmtSatu = (x: number) => x.toLocaleString('id-ID', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const num = (x: number) => `<td class="angka">${n(x)}</td>`;
const persen = (a: number, b: number) =>
  b > 0 ? `${(a / b * 100).toLocaleString('id-ID', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%` : '–';
const tanggal = (x: string) => e(new Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Makassar', day: '2-digit', month: 'long', year: 'numeric' }).format(new Date(`${x}T00:00:00Z`)));
const tanggalPendek = (x: string) => e(new Intl.DateTimeFormat('id-ID', { timeZone: 'UTC', day: 'numeric', month: 'short' }).format(new Date(`${x}T00:00:00Z`)));
const bulanTahun = (ym: string) => e(new Intl.DateTimeFormat('id-ID', { timeZone: 'UTC', month: 'long', year: 'numeric' }).format(new Date(`${ym}-01T00:00:00Z`)));

const LABEL_KEGIATAN: Record<KegiatanLog, string> = {
  siram: 'Siram', pupuk: 'Pupuk', penyiangan: 'Penyiangan', hama: 'Pengendalian hama', penyakit: 'Pengendalian penyakit', pemangkasan: 'Pemangkasan',
};
/** Kode kalender; siram tidak berkode karena hampir harian — ditandai warna sel. */
const KODE_KEGIATAN: Record<KegiatanJadwal, string> = { pupuk: 'P', penyiangan: 'G', hama: 'H', penyakit: 'D', pemangkasan: 'K' };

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

type KolomAngka = { judul: string; nilai: (r: AngkaProduksi) => number };

/**
 * Kolom yang kosong di SEMUA baris tidak dicetak; namanya disebut di keterangan
 * supaya pembaca tahu kolom itu ada dan nol, bukan lupa dihitung. Semua angka
 * produksi ≥ 0, jadi total nol berarti setiap baris nol.
 */
function pisahKolom(kolom: KolomAngka[], total: AngkaProduksi) {
  return {
    tampil: kolom.filter(k => k.nilai(total) !== 0),
    sembunyi: kolom.filter(k => k.nilai(total) === 0).map(k => k.judul),
  };
}
const ketSembunyi = (s: string[]) =>
  s.length ? ` Kolom yang nol di semua baris tidak dicetak: <b>${e(s.join(', '))}</b>.` : '';

/** Batang mini di sel tabel: panjang relatif terhadap nilai terbesar di kolom itu. */
function batangMini(nilai: number, maks: number) {
  const w = maks > 0 && nilai > 0 ? Math.max(1, nilai / maks * 112) : 0;
  return `<svg class="mini" viewBox="0 0 112 8" aria-hidden="true"><rect width="${w.toFixed(1)}" height="8" rx="1.5" fill="#2f5d3a"/></svg>`;
}

/**
 * Skala survival mini: lintasan lo–100%, garis tegak = target, titik = nilai.
 * Di bawah target digambar × (bukan hanya merah) agar terbaca di cetakan
 * hitam-putih — sama dengan sebaran di rekap pemeliharaan.
 */
function skalaSurvival(p: number, target: number, lo: number, hi: number) {
  const x = (v: number) => (4 + (Math.min(hi, Math.max(lo, v)) - lo) / (hi - lo) * 104).toFixed(1);
  const titik = p < target
    ? `<path d="M${+x(p) - 3},1l6,6m0,-6l-6,6" stroke="#a3231d" stroke-width="1.8"/>`
    : `<circle cx="${x(p)}" cy="4" r="3.2" fill="#2f5d3a" stroke="#fff" stroke-width="1"/>`;
  return `<svg class="mini" viewBox="0 0 112 8" aria-hidden="true"><line x1="4" x2="108" y1="4" y2="4" stroke="#c9d2cc" stroke-width="2"/>` +
    `<line x1="${x(target)}" x2="${x(target)}" y1="0" y2="8" stroke="#111" stroke-width="1.2" stroke-dasharray="2 1.5"/>${titik}</svg>`;
}

const persenAngka = (a: number, b: number) => (b > 0 ? a / b * 100 : null);

function ringkasanProduksi(d: DataRekapKerja) {
  const t = d.totalProduksi;
  const target = d.target ?? null;
  const proyeksi = d.proyeksi ?? null;
  const tSv = d.targetSurvival;
  const kpi = kartuAngka([
    { label: 'Bibit hidup per cutoff', nilai: n(t.hidup), ket: `${n(t.bedeng - t.tanpaCatatan)} bedeng bercatatan` },
    { label: 'Siap salur', nilai: n(t.keadaan.siap_salur), ket: 'lolos seleksi' },
    { label: 'Kematian dalam periode', nilai: n(t.kematianPeriode), ket: `${n(d.rincianKematian.length)} kejadian` },
    { label: 'Survival', nilai: persen(t.hidupSemai, t.disemai), ket: `hidup ÷ disemai · target ${e(fmtSatu(tSv).replace(/,0$/, ''))}%` },
    { label: 'Tersalur', nilai: t.tersalur ? n(t.tersalur) : '0', ket: target ? `${persen(t.tersalur, target)} dari target ${e(fmt(target))}` : 'target belum diatur' },
    ...(proyeksi ? [{ label: 'Proyeksi s.d. Des 2026', nilai: n(proyeksi), ket: 'angka tetap (pengaturan)' }] : []),
  ]);
  const depan = pisahKolom([
    { judul: 'Disemai', nilai: r => r.disemai },
    { judul: 'Sambung kumulatif', nilai: r => r.sambungKumulatif },
    { judul: 'Kematian dalam periode', nilai: r => r.kematianPeriode },
  ], t);
  const belakang = pisahKolom([
    { judul: 'Siap salur', nilai: r => r.keadaan.siap_salur },
    { judul: 'Tersalur', nilai: r => r.tersalur },
    { judul: 'Bedeng selisih', nilai: r => r.selisih },
  ], t);
  const perBlok = blokTerpilih(d).map(b => {
    const rows = d.produksi.filter(r => r.blok === b.kode);
    return { b, rows, s: jumlahkan(rows) };
  }).filter(x => x.rows.length > 0);
  const maksHidup = Math.max(0, ...perBlok.map(x => x.s.hidup));
  const nilaiSv = perBlok.map(x => persenAngka(x.s.hidupSemai, x.s.disemai)).filter((v): v is number => v !== null);
  // Skala titik (bukan batang), jadi boleh tidak berawal dari nol: rentang data + target, dibulatkan.
  const lo = Math.max(0, Math.floor(Math.min(tSv, ...nilaiSv)) - 1);
  const hi = Math.min(100, Math.ceil(Math.max(tSv, ...nilaiSv)) + 1);
  // Batang di SAMPING angka, bukan di bawahnya: baris tetap satu tinggi teks dan
  // tabel 11 blok muat di halaman pertama.
  const selHidup = (s: AngkaProduksi, bar: boolean) =>
    bar ? `<td class="angka"><div class="sel-mini">${batangMini(s.hidup, maksHidup)}<span>${n(s.hidup)}</span></div></td>` : num(s.hidup);
  const selSurvival = (s: AngkaProduksi, skala: boolean) => {
    const p = persenAngka(s.hidupSemai, s.disemai);
    if (p === null) return '<td class="angka redup">tidak diketahui</td>';
    const teks = `${e(fmtSatu(p))}%${p < tSv ? ' ×' : ''}`;
    return `<td class="angka${p < tSv ? ' teks-telat' : ''}">${skala ? `<div class="sel-mini">${skalaSurvival(p, tSv, lo, hi)}<span>${teks}</span></div>` : teks}</td>`;
  };
  let body = '';
  for (const { b, rows, s } of perBlok) {
    const klon = [...new Set(rows.map(r => r.klon).filter((k): k is string => k !== null))];
    body += `<tr>${td(e(b.kode))}${td(klon.length ? e(klon.join(', ')) : '<span class="redup">belum diketahui</span>')}` +
      `<td class="angka">${n(s.bedeng)}</td>` +
      depan.tampil.map(k => num(k.nilai(s))).join('') + selHidup(s, true) + selSurvival(s, true) +
      belakang.tampil.map(k => num(k.nilai(s))).join('') + '</tr>';
  }
  body += `<tr class="total"><th colspan="2" scope="row">Total</th><td class="angka">${n(t.bedeng)}</td>` +
    depan.tampil.map(k => num(k.nilai(t))).join('') + selHidup(t, false) + selSurvival(t, false) +
    belakang.tampil.map(k => num(k.nilai(t))).join('') + '</tr>';
  const kepala = ['Blok', 'Klon / varietas', 'Bedeng', ...depan.tampil.map(k => k.judul), 'Hidup bersih', 'Survival',
    ...belakang.tampil.map(k => k.judul)];
  return kpi + `<h3>Ringkasan per blok</h3><p class="ket-tabel">Disemai = Σ jumlah awal batch, hanya bedeng yang jumlah disemainya diketahui; survival = (disemai − kematian) ÷ disemai, basis yang sama dengan dashboard dan laporan mingguan. ` +
    `Batang hidup bersih relatif terhadap blok terbesar. Skala survival ${lo}–${hi}%: garis putus = target ${e(fmtSatu(tSv).replace(/,0$/, ''))}%, × = di bawah target.` +
    `${ketSembunyi([...depan.sembunyi, ...belakang.sembunyi])}</p>` +
    table(kepala, body, 'rincian ringkas-produksi');
}

function tabelPerKlon(d: DataRekapKerja, stok: boolean) {
  const kolom: KolomAngka[] = stok
    ? [...KEADAAN.map(k => ({ judul: LABEL_KEADAAN[k], nilai: (r: AngkaProduksi) => r.keadaan[k] })),
      { judul: 'Hidup bersih', nilai: r => r.hidup }, { judul: 'Tersalur', nilai: r => r.tersalur }]
    : [{ judul: 'Bedeng', nilai: r => r.bedeng }, { judul: 'Semai dalam periode', nilai: r => r.semaiPeriode },
      { judul: 'Sambung dalam periode', nilai: r => r.sambungPeriode }, { judul: 'Disemai', nilai: r => r.disemai },
      { judul: 'Sambung kumulatif', nilai: r => r.sambungKumulatif }, { judul: 'Kematian dalam periode', nilai: r => r.kematianPeriode },
      { judul: 'Bedeng selisih', nilai: r => r.selisih }, { judul: 'Catatan baseline', nilai: r => r.baseline }];
  const { tampil, sembunyi } = pisahKolom(kolom, d.totalProduksi);
  const cells = (r: AngkaProduksi) => tampil.map(k => num(k.nilai(r))).join('');
  let body = '';
  const tanpaCatatan: string[] = [];
  for (const b of blokTerpilih(d)) {
    const rows = d.produksi.filter(r => r.blok === b.kode);
    if (rows.length === 0) continue;
    const isi = rows.filter(r => !hanyaKosong(r));
    for (const r of isi) body += `<tr>${td(e(r.blok))}${td(e(r.klon ?? 'Klon belum diketahui'))}${cells(r)}</tr>`;
    // Subtotal hanya bila menjumlahkan lebih dari satu baris berisi; satu baris saja tidak perlu diulang.
    if (isi.length > 1) body += `<tr class="subtotal"><th colspan="2" scope="row">Subtotal ${e(b.kode)}</th>${cells(jumlahkan(rows))}</tr>`;
    const kosong = jumlahkan(rows).tanpaCatatan;
    if (kosong > 0) tanpaCatatan.push(`${e(b.kode)} ${e(fmt(kosong))}`);
  }
  body += `<tr class="total"><th colspan="2" scope="row">Total</th>${cells(d.totalProduksi)}</tr>`;
  return { html: table(['Blok', 'Klon / varietas', ...tampil.map(k => k.judul)], body), sembunyi, tanpaCatatan };
}

function isiProduksi(d: DataRekapKerja) {
  const aliran = tabelPerKlon(d, false);
  const stok = tabelPerKlon(d, true);
  const totalTanpa = d.totalProduksi.tanpaCatatan;
  return `<h2 class="bagian">Rincian per klon / varietas</h2>
    <h3>Aliran periode dan capaian kumulatif</h3>
    <p class="ket-tabel">Semai/sambung dalam periode adalah penjumlahan kejadian ${tanggal(d.filter.mulai)} – ${tanggal(d.filter.selesai)}. Disemai dan sambung kumulatif mencakup semua tanggal aktivitas sampai cutoff.${ketSembunyi(aliran.sembunyi)}</p>
    ${aliran.html}
    <h3>Posisi stok sampai cutoff</h3>
    <p class="ket-tabel">Kesiapan, monitoring dan seleksi memakai penilaian terbaru, bukan dijumlahkan. Hidup bersih memperhitungkan kematian/mutasi setelah milestone terakhir.${ketSembunyi(stok.sembunyi)}</p>
    ${stok.html}
    ${totalTanpa ? `<p class="ket-tabel"><b>${n(totalTanpa)} bedeng tanpa catatan tahap</b> — stoknya belum diketahui, bukan nol: ${stok.tanpaCatatan.join(' · ')}.</p>` : ''}`;
}

/* ---------------- pemeliharaan ---------------- */

const selisihHari = (dari: string, sampai: string) =>
  Math.round((Date.parse(`${sampai}T00:00:00Z`) - Date.parse(`${dari}T00:00:00Z`)) / 86400000);

/** Terlambat = kegiatan terakhir (sampai cutoff) lebih lama dari selang di pengaturan, atau belum pernah. */
function terlambat(d: DataRekapKerja, r: BarisPemeliharaan, g: KegiatanJadwal) {
  const selang = d.jadwal.selang[g];
  if (selang === null) return false;
  const t = r.terakhir[g];
  return t === null || selisihHari(t, d.filter.selesai) > selang;
}

/** Laju kematian periode: kematian ÷ (hidup per cutoff + kematian periode). */
const laju = (mati: number, hidupAkhir: number) => (mati + hidupAkhir > 0 ? mati / (mati + hidupAkhir) * 100 : 0);
/** Batas bulanan disesuaikan panjang periode (per 30 hari). */
const batasUntuk = (d: DataRekapKerja, hari: number) =>
  d.jadwal.batasKematianBulanan === null ? null : d.jadwal.batasKematianBulanan * hari / 30;
const fmtPersen = (x: number) => `${x.toLocaleString('id-ID', { minimumFractionDigits: 1, maximumFractionDigits: 2 })}%`;

function hariTanpaSiram(d: DataRekapKerja, blok: string) {
  const hari = new Map<string, boolean>();
  for (const l of d.rincianKegiatan) if (l.blok === blok) hari.set(l.tanggal, (hari.get(l.tanggal) ?? false) || l.siram);
  return [...hari.values()].filter(s => !s).length;
}

function selKegiatan(d: DataRekapKerja, r: BarisPemeliharaan, g: KegiatanJadwal) {
  const t = r.terakhir[g];
  const telat = terlambat(d, r, g);
  const kapan = t === null ? 'belum pernah' : `${tanggalPendek(t)} · ${e(fmt(selisihHari(t, d.filter.selesai)))} hr`;
  return `<td class="jadwal${telat ? ' telat' : ''}"><b>${r[g] ? `${e(fmt(r[g]))}×` : '–'}</b> <span class="kecil">${kapan}${telat ? ' · <b>terlambat</b>' : ''}</span></td>`;
}

function ringkasanPemeliharaan(d: DataRekapKerja) {
  const hari = hariDalam(d.filter.mulai, d.filter.selesai).length;
  const rows = d.pemeliharaan;
  const jml = (f: (r: BarisPemeliharaan) => number) => rows.reduce((a, r) => a + f(r), 0);
  const tercatat = jml(r => r.hariTercatat);
  const tanpaSiram = rows.map(r => hariTanpaSiram(d, r.blok));
  const mati = jml(r => r.kematian);
  const lajuTotal = laju(mati, jml(r => r.hidupAkhir));
  const batas = batasUntuk(d, hari);
  const blokLewatBatas = rows.filter(r => batas !== null && laju(r.kematian, r.hidupAkhir) > batas);
  const telatPer = KEGIATAN_JADWAL.map(g => [g, rows.filter(r => terlambat(d, r, g)).length] as const);
  const blokTelat = rows.filter(r => KEGIATAN_JADWAL.some(g => terlambat(d, r, g))).length;
  const kpi = kartuAngka([
    { label: 'Blok terlambat jadwal', nilai: n(blokTelat), ket: blokTelat ? telatPer.filter(([, x]) => x).map(([g, x]) => `${e(LABEL_KEGIATAN[g].toLowerCase())} ${x}`).join(' · ') : `dari ${n(rows.length)} blok, semua dalam selang` },
    { label: 'Laju kematian', nilai: e(fmtPersen(lajuTotal)), ket: batas === null ? 'batas belum diatur' : `batas ${e(fmtPersen(batas))} untuk ${n(hari)} hari · ${blokLewatBatas.length ? `<b>${n(blokLewatBatas.length)} blok melewati</b>` : 'tidak ada blok melewati'}` },
    { label: 'Kematian', nilai: n(mati), ket: `${n(jml(r => r.kejadianKematian))} kejadian` },
    { label: 'Hari tanpa siram', nilai: n(tanpaSiram.reduce((a, x) => a + x, 0)), ket: `dari ${n(tercatat)} hari-blok tercatat` },
    { label: 'Hari tanpa catatan', nilai: n(jml(r => r.hariTanpaCatatan)), ket: 'belum diketahui, bukan tidak dilakukan' },
  ]);
  /*
   * Kolom yang isinya sama untuk semua blok tidak membawa informasi per blok:
   * dipindah ke satu kalimat keterangan. Kegiatan yang tidak dinilai dan belum
   * pernah tercatat di blok mana pun ("belum pernah" berderet) juga begitu.
   */
  const hariSeragam = rows.length > 1 && rows.every(r => r.hariTercatat === rows[0].hariTercatat);
  const totalTanpaSiram = tanpaSiram.reduce((a, x) => a + x, 0);
  const kolomSiram = totalTanpaSiram > 0;
  const kegiatanTampil = KEGIATAN_JADWAL.filter(g => d.jadwal.selang[g] !== null || rows.some(r => r.terakhir[g] !== null));
  const kegiatanKosong = KEGIATAN_JADWAL.filter(g => !kegiatanTampil.includes(g));
  const ket: string[] = [];
  if (hariSeragam) ket.push(`Semua blok: <b>${n(rows[0].hariTercatat)} hari tercatat</b>${rows[0].hariTanpaCatatan ? ` dari ${n(hari)} hari (${n(rows[0].hariTanpaCatatan)} hari tanpa catatan, belum diketahui)` : ` dari ${n(hari)} hari`}.`);
  if (!kolomSiram && tercatat > 0) ket.push('Setiap hari tercatat di semua blok disiram.');
  if (kegiatanKosong.length) ket.push(`${e(kegiatanKosong.map(g => LABEL_KEGIATAN[g]).join(', '))}: belum pernah tercatat sampai cutoff dan tidak dinilai jadwalnya.`);
  let body = '';
  rows.forEach((r, i) => {
    const l = laju(r.kematian, r.hidupAkhir);
    const lewat = batas !== null && l > batas;
    body += `<tr>${td(e(r.blok))}` +
      (hariSeragam ? '' : `<td class="angka">${n(r.hariTercatat)}${r.hariTanpaCatatan ? ` <span class="redup">(${n(r.hariTanpaCatatan)} tanpa catatan)</span>` : ''}</td>`) +
      (kolomSiram ? num(tanpaSiram[i]) : '') +
      kegiatanTampil.map(g => selKegiatan(d, r, g)).join('') +
      `${num(r.kematian)}<td class="angka${lewat ? ' telat' : ''}">${r.kematian ? e(fmtPersen(l)) : '–'}${lewat ? ' <b>!</b>' : ''}</td></tr>`;
  });
  body += `<tr class="total"><th scope="row">Total</th>${hariSeragam ? '' : num(tercatat)}${kolomSiram ? num(totalTanpaSiram) : ''}` +
    telatPer.filter(([g]) => kegiatanTampil.includes(g)).map(([g, x]) => d.jadwal.selang[g] === null ? td(jml(r => r[g]) ? `${n(jml(r => r[g]))}×` : '–', 'tengah') : td(x ? `${n(x)} blok terlambat` : 'semua sesuai', 'tengah')).join('') +
    `${num(mati)}<td class="angka">${e(fmtPersen(lajuTotal))}</td></tr>`;
  const kepala = kegiatanTampil.map(g => d.jadwal.selang[g] === null ? `${LABEL_KEGIATAN[g]} (tidak dinilai)` : `${LABEL_KEGIATAN[g]} (≤ ${d.jadwal.selang[g]} hr)`);
  return kpi + `<h3>Jadwal dan kondisi per blok</h3><p class="ket-tabel">Tiap kegiatan: jumlah hari dalam periode · tanggal terakhir sampai cutoff · jaraknya ke cutoff. <b>Terlambat</b> bila jarak melebihi selang di Pengaturan. Pengendalian penyakit dibaca dari kata kunci catatan (${e(d.jadwal.kataKunciPenyakit.join(', '))}). Laju kematian = kematian periode ÷ (hidup per cutoff + kematian periode).${ket.length ? ` ${ket.join(' ')}` : ''}</p>` +
    table(['Blok', ...(hariSeragam ? [] : ['Hari tercatat']), ...(kolomSiram ? ['Hari tanpa siram'] : []), ...kepala, 'Kematian (bibit)', 'Laju kematian'], body, 'rincian ringkas-pemeliharaan');
}

function kalenderKegiatan(d: DataRekapKerja) {
  const blok = blokTerpilih(d).map(b => b.kode);
  const peta = new Map<string, Record<KegiatanLog, boolean>>();
  for (const l of d.rincianKegiatan) {
    const k = `${l.blok}|${l.tanggal}`;
    const v = peta.get(k) ?? { siram: false, pupuk: false, penyiangan: false, hama: false, penyakit: false, pemangkasan: false };
    for (const g of KEGIATAN_LOG) v[g] ||= l[g];
    peta.set(k, v);
  }
  const perBulan = new Map<string, string[]>();
  for (const t of hariDalam(d.filter.mulai, d.filter.selesai)) {
    const ym = t.slice(0, 7);
    perBulan.set(ym, [...(perBulan.get(ym) ?? []), t]);
  }
  let html = '';
  for (const [ym, hari] of perBulan) {
    if (!blok.some(b => hari.some(h => peta.has(`${b}|${h}`)))) {
      // Sebulan penuh sel abu-abu tidak menambah informasi; satu kalimat cukup.
      html += `<h4>${bulanTahun(ym)}</h4><p class="ket-tabel kal-hampa">${tanggalPendek(hari[0])} – ${tanggalPendek(hari[hari.length - 1])}: tidak ada catatan pemeliharaan di blok mana pun (belum diketahui, bukan tidak dilakukan).</p>`;
      continue;
    }
    const kepala = `<tr><th scope="col" class="kal-blok">Blok</th>${hari.map(h => `<th scope="col">${Number(h.slice(8))}</th>`).join('')}</tr>`;
    const isi = blok.map(b => `<tr><th scope="row" class="kal-blok">${e(b)}</th>${hari.map(h => {
      const v = peta.get(`${b}|${h}`);
      if (!v) return '<td class="kal-kosong">·</td>';
      const kode = KEGIATAN_JADWAL.filter(g => v[g]).map(g => KODE_KEGIATAN[g]).join('');
      return `<td class="${v.siram ? 'kal-siram' : 'kal-ada'}">${kode}</td>`;
    }).join('')}</tr>`).join('');
    html += `<h4>${bulanTahun(ym)}</h4><table class="kalender"><thead>${kepala}</thead><tbody>${isi}</tbody></table>`;
  }
  return `<h3>Kalender kegiatan</h3>
    <p class="ket-tabel legenda"><span class="kotak kal-siram"></span> disiram &nbsp; <span class="kotak kal-ada"></span> tercatat, <b>tidak disiram</b> &nbsp; <span class="kotak kal-kosong"></span> tidak ada catatan (belum diketahui) &nbsp;·&nbsp; ${KEGIATAN_JADWAL.map(g => `<b>${KODE_KEGIATAN[g]}</b> ${e(LABEL_KEGIATAN[g].toLowerCase())}`).join(' &nbsp; ')}</p>${html}`;
}

function lajuMingguan(d: DataRekapKerja) {
  const hari = hariDalam(d.filter.mulai, d.filter.selesai);
  if (hari.length <= 7) return '';
  const minggu: string[][] = [];
  for (let i = 0; i < hari.length; i += 7) minggu.push(hari.slice(i, i + 7));
  const rows = d.pemeliharaan;
  const perSel = (blok: string | null, m: string[]) => d.rincianKematian
    .filter(k => (blok === null || k.blok === blok) && k.tanggal >= m[0] && k.tanggal <= m[m.length - 1]).reduce((a, k) => a + k.jumlah, 0);
  const sel = (mati: number, hidup: number, hariMinggu: number) => {
    if (!mati) return '<td class="angka">–</td>';
    const l = laju(mati, hidup); const b = batasUntuk(d, hariMinggu);
    const lewat = b !== null && l > b;
    return `<td class="angka${lewat ? ' telat' : ''}">${e(fmtPersen(l))}<span class="kecil">${e(fmt(mati))} bibit</span></td>`;
  };
  const hidupTotal = rows.reduce((a, r) => a + r.hidupAkhir + r.kematian, 0);
  let body = rows.map(r => `<tr>${td(e(r.blok))}${minggu.map(m => sel(perSel(r.blok, m), r.hidupAkhir + r.kematian - perSel(r.blok, m), m.length)).join('')}</tr>`).join('');
  body += `<tr class="total"><th scope="row">Total</th>${minggu.map(m => sel(perSel(null, m), hidupTotal - perSel(null, m), m.length)).join('')}</tr>`;
  const b7 = batasUntuk(d, 7);
  return `<h3>Laju kematian per minggu</h3><p class="ket-tabel">Kematian minggu itu ÷ (bibit hidup per cutoff + kematian periode).${b7 === null ? '' : ` Sel merah melewati batas ${e(fmtPersen(b7))} per 7 hari.`}</p>` +
    table(['Blok', ...minggu.map(m => `${tanggalPendek(m[0])} – ${tanggalPendek(m[m.length - 1])}`)], body, 'rincian mingguan');
}

function catatanKegiatan(d: DataRekapKerja) {
  const grup = new Map<string, { blok: string; tanggal: string; penyakit: boolean }[]>();
  for (const l of d.rincianKegiatan) {
    if (!l.catatan) continue;
    grup.set(l.catatan, [...(grup.get(l.catatan) ?? []), { blok: l.blok, tanggal: l.tanggal, penyakit: l.penyakit }]);
  }
  if (grup.size === 0) return '';
  const body = [...grup.entries()].sort((a, b) => b[1].length - a[1].length).map(([teks, ada]) => {
    const perBlok = new Map<string, string[]>();
    for (const x of ada) perBlok.set(x.blok, [...(perBlok.get(x.blok) ?? []), x.tanggal]);
    const kapan = [...perBlok.entries()].map(([b, t]) => `<b>${e(b)}</b> ${t.map(tanggalPendek).join(', ')}`).join('; ');
    return `<tr><td>${e(teks)}${ada[0].penyakit ? ' <span class="label-d">D</span>' : ''}</td>${num(ada.length)}${td(kapan)}</tr>`;
  }).join('');
  return `<h3>Catatan kegiatan</h3><p class="ket-tabel">Isi kolom catatan log pemeliharaan, dikelompokkan per isi. <span class="label-d">D</span> = dihitung sebagai pengendalian penyakit karena memuat kata kunci.</p>` +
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
  const penanganan = (penyebab: string, blok: Set<string>) => {
    const g = tindakanUntukPenyebab(penyebab === 'Tidak tercatat' ? null : penyebab);
    if (g === null) return [td('<span class="redup">tidak dipasangkan</span>'), td('–')];
    const rows = d.pemeliharaan.filter(r => blok.has(r.blok));
    if (g === 'siram') {
      const kurang = rows.filter(r => hariTanpaSiram(d, r.blok) > 0).map(r => r.blok);
      return [td(e(LABEL_KEGIATAN[g])), td(kurang.length ? `ada hari tanpa siram: <b>${e(kurang.join(', '))}</b>` : 'disiram setiap hari tercatat')];
    }
    const telat = rows.filter(r => terlambat(d, r, g)).map(r => r.blok);
    const status = d.jadwal.selang[g] === null ? 'selang tidak diatur'
      : telat.length ? `<span class="teks-telat">terlambat: <b>${e(telat.join(', '))}</b></span>` : `semua blok terdampak dalam selang ${n(d.jadwal.selang[g]!)} hari`;
    return [td(e(LABEL_KEGIATAN[g])), td(status)];
  };
  const body = [...grup.entries()].sort((a, b) => b[1].jumlah - a[1].jumlah)
    .map(([p, v]) => `<tr>${td(e(p))}${num(v.kejadian)}${num(v.jumlah)}${td(e([...v.blok].join(', ')))}${penanganan(p, v.blok).join('')}</tr>`).join('');
  return `<h3>Kematian per penyebab dan penanganannya</h3><p class="ket-tabel">Tindakan terkait dipasangkan dari teks penyebab (mis. jamur/busuk → pengendalian penyakit, terhambat → pemupukan). Status memakai tanggal terakhir sampai cutoff dan selang di Pengaturan.</p>` +
    table(['Penyebab', 'Kejadian', 'Jumlah (bibit)', 'Blok terdampak', 'Tindakan terkait', 'Status penanganan'], body);
}


/**
 * Survival per bedeng sejak semai s.d. cutoff: sebaran per blok (satu titik
 * satu bedeng, garis = median blok, garis putus = target) lalu 10 bedeng
 * terendah. Gambar statis — di kertas tidak ada hover, jadi angka yang perlu
 * dibaca ada di tabel, dan titik di bawah target ditandai bentuk (×) selain
 * warna supaya tetap terbaca pada cetakan hitam-putih.
 */
function survivalBedeng(d: DataRekapKerja) {
  const data = d.survival;
  const target = d.targetSurvival;
  if (data.length === 0) {
    return `<h3>Survival per bedeng</h3><p class="ket-tabel">Belum ada bedeng dengan jumlah disemai yang diketahui sampai cutoff.</p>`;
  }
  const grup: { blok: string; nilai: number[] }[] = [];
  for (const s of data) {
    const g = grup.at(-1);
    if (g && g.blok === s.blok) g.nilai.push(s.persen); else grup.push({ blok: s.blok, nilai: [s.persen] });
  }
  const semua = data.map(s => s.persen);
  const yMin = Math.floor(Math.min(target, ...semua)) - 1;
  const yMaks = Math.min(100, Math.ceil(Math.max(target, ...semua)) + 1);
  const W = 1000, H = 230, ki = 46, ka = 96, at = 10, ba = 26;
  const lebarPlot = W - ki - ka, tinggiPlot = H - at - ba;
  const pita = Math.min(lebarPlot / grup.length, 140);
  const awal = ki + (lebarPlot - pita * grup.length) / 2;
  const y = (p: number) => (at + (1 - (p - yMin) / (yMaks - yMin)) * tinggiPlot).toFixed(1);
  const langkah = yMaks - yMin > 10 ? 5 : yMaks - yMin > 4 ? 2 : 1;
  let svg = '';
  for (let v = Math.ceil(yMin / langkah) * langkah; v <= yMaks; v += langkah) {
    svg += `<line x1="${ki}" x2="${ki + lebarPlot}" y1="${y(v)}" y2="${y(v)}" stroke="#dde3df"/>` +
      `<text x="${ki - 6}" y="${y(v)}" dy="0.32em" text-anchor="end" font-size="12" fill="#555">${v}%</text>`;
  }
  svg += `<line x1="${ki}" x2="${ki + lebarPlot}" y1="${y(target)}" y2="${y(target)}" stroke="#a3231d" stroke-width="1.5" stroke-dasharray="6 4"/>` +
    `<text x="${ki + lebarPlot + 6}" y="${y(target)}" dy="0.32em" font-size="12" fill="#a3231d">Target ${e(fmtSatu(target).replace(/,0$/, ''))}%</text>`;
  grup.forEach((g, i) => {
    const tengah = awal + pita * (i + 0.5);
    g.nilai.forEach((p, j) => {
      const x = (tengah + (((j * 0.618034) % 1) - 0.5) * pita * 0.62).toFixed(1);
      svg += p < target
        ? `<path d="M${+x - 4},${+y(p) - 4}l8,8m0,-8l-8,8" stroke="#a3231d" stroke-width="2"/>`
        : `<circle cx="${x}" cy="${y(p)}" r="3.4" fill="#2f5d3a" fill-opacity=".75"/>`;
    });
    const s = [...g.nilai].sort((a, b) => a - b), m = Math.floor(s.length / 2);
    const med = s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
    svg += `<line x1="${(tengah - pita * 0.36).toFixed(1)}" x2="${(tengah + pita * 0.36).toFixed(1)}" y1="${y(med)}" y2="${y(med)}" stroke="#111" stroke-width="2.5"/>` +
      `<text x="${tengah.toFixed(1)}" y="${H - 6}" text-anchor="middle" font-size="12" fill="#333">${e(g.blok)}</text>`;
  });
  const diBawah = data.filter(s => s.persen < target).length;
  const totalDisemai = data.reduce((a, s) => a + s.disemai, 0);
  const totalHidup = data.reduce((a, s) => a + s.hidup, 0);
  const terendah = [...data].sort((a, b) => a.persen - b.persen).slice(0, 10);
  const body = terendah.map(s => `<tr${s.persen < target ? ' class="di-bawah"' : ''}>${td(e(s.blok))}${td(e(s.bedeng))}${num(s.disemai)}${num(s.hidup)}` +
    `<td class="angka"><b>${e(fmtSatu(s.persen))}%</b>${s.persen < target ? ' ×' : ''}</td>${td(e(s.penyebabUtama ?? '—'))}</tr>`).join('');
  return `<div class="judul-tabel"><h3>Survival per bedeng sampai cutoff</h3>
    <p class="ket-tabel">Hidup ÷ disemai sejak semai, ${n(data.length)} bedeng dengan jumlah disemai diketahui · keseluruhan <b>${e(persen(totalHidup, totalDisemai))}</b> · ${diBawah ? `<b class="teks-telat">${n(diBawah)} bedeng di bawah target</b>` : 'semua bedeng mencapai target'}. Satu titik satu bedeng; garis hitam = median blok; × = di bawah target.</p>
    <svg class="sebaran" viewBox="0 0 ${W} ${H}" role="img" aria-label="Sebaran survival per bedeng per blok">${svg}</svg></div>
    <h4>10 bedeng dengan survival terendah</h4>` +
    table(['Blok', 'Bedeng', 'Disemai', 'Hidup', 'Survival', 'Penyebab kematian terbesar'], body, 'rincian terendah');
}

/* ---------------- bagian bersama ---------------- */

function catatanSelisih(d: DataRekapKerja) {
  const rows = d.catatan.filter(r => r.selisih);
  if (rows.length === 0) return '';
  return `<h3>Catatan selisih belum dijelaskan</h3><p class="ket-tabel">Ditampilkan apa adanya; selisih tidak dihapus atau diisi dengan kematian rekaan.</p>` +
    table(['Blok', 'Bedeng', 'Tanggal', 'Sumber', 'Catatan sumber'], rows.map(r =>
      `<tr>${td(e(r.blok))}${td(e(r.bedeng))}${td(tanggal(r.tanggal))}${td(e(r.sumber))}${td(e(r.catatan ?? '—'))}</tr>`).join(''));
}

const LABEL_JABATAN: Record<string, string> = { manager: 'Manager', supervisor: 'Supervisor' };

/**
 * Bila master personel belum berisi penanda tangan aktif, kolom tanda tangan
 * tetap dicetak dengan nama kosong untuk diisi tangan — dokumen yang dibawa ke
 * lapangan tetap bisa ditandatangani, bukan berisi kalimat "belum tersedia".
 */
function tandaTangan(d: DataRekapKerja) {
  const kosong = d.penandaTangan.length === 0;
  const daftar = kosong
    ? [{ nama: '', jabatan: 'supervisor', blok: null }, { nama: '', jabatan: 'manager', blok: null }]
    : d.penandaTangan;
  let html = '';
  for (let i = 0; i < daftar.length; i += 4) {
    html += `<table class="ttd"><tr>${daftar.slice(i, i + 4).map(p => `<td><div>${e(p.jabatan === 'manager' ? 'Mengetahui' : 'Diperiksa')}</div><div class="ruang"></div><div class="nama">${p.nama ? e(p.nama) : '&nbsp;'}</div><div class="jabatan">${e(LABEL_JABATAN[p.jabatan] ?? p.jabatan)}${p.blok ? ` — Blok ${e(p.blok)}` : ''}</div></td>`).join('')}</tr></table>`;
  }
  // Keterangan "nama diisi tangan" ada di catatan atas dokumen, bukan di sini:
  // satu baris ekstra di blok ini cukup untuk mendorongnya ke halaman berikutnya.
  return `<div class="blok-ttd">${html}</div>`;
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
    html += `<h3>Rincian kegiatan</h3>` + table(['Blok', 'Tanggal', ...KEGIATAN_LOG.map(k => LABEL_KEGIATAN[k]), 'Sumber', 'Nomor form', 'Catatan'], d.rincianKegiatan.map(r =>
      `<tr>${td(e(r.blok))}${td(tanggal(r.tanggal))}${KEGIATAN_LOG.map(k => td(r[k] ? 'Ya' : '–', 'tengah')).join('')}${td(e(r.sumber))}${td(e(r.nomorForm ?? '—'))}${td(e(r.catatan ?? '—'))}</tr>`).join(''));
    html += `<h3>Rincian kematian per bedeng</h3>` + table(['Blok', 'Bedeng', 'Tanggal', 'Jumlah (bibit)', 'Sumber', 'Penyebab'], d.rincianKematian.map(r =>
      `<tr>${td(e(r.blok))}${td(e(r.bedeng))}${td(tanggal(r.tanggal))}${num(r.jumlah)}${td(e(r.sumber))}${td(e(r.penyebab ?? 'Tidak tercatat'))}</tr>`).join(''));
  }
  html += `<h3>Catatan sumber baseline dalam periode</h3><p class="ket-tabel">Baseline adalah rekonstruksi produksi sebelum sistem, bukan form asli.</p>` +
    table(['Blok', 'Bedeng', 'Tanggal', 'Sumber', 'Catatan sumber'], sumberPeriode.map(r =>
      `<tr>${td(e(r.blok))}${td(e(r.bedeng))}${td(tanggal(r.tanggal))}${td(e(r.sumber))}${td(e(r.catatan ?? '—'))}</tr>`).join(''));
  return html + '</div>';
}

/* ---------------- dokumen ---------------- */

/** Judul dokumen per jenis — dipakai judul halaman, <title> dan footer PDF. */
export function judulRekap(jenis: DataRekapKerja['filter']['jenis']): string {
  return jenis === 'produksi' ? 'Rekapitulasi Rekam Produksi Benih' : 'Rekap Pemeliharaan';
}

export function rekapKerjaKeHtml(d: DataRekapKerja, opsi: OpsiDokumenRekap = { lampiran: false }): string {
  const f = d.filter;
  const waktu = e(new Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Makassar', dateStyle: 'long', timeStyle: 'short', hour12: false }).format(new Date(d.dibuatPada)));
  const blok = f.blok === null ? 'Semua blok' : `Blok ${e(f.blok)}`;
  const ringkasan = f.jenis === 'produksi' ? ringkasanProduksi(d) : ringkasanPemeliharaan(d);
  const rincian = f.jenis === 'produksi' ? isiProduksi(d)
    : `<h2 class="bagian">Rincian kegiatan &amp; kematian</h2>${survivalBedeng(d)}${kalenderKegiatan(d)}${lajuMingguan(d)}${kematianPerPenyebab(d)}${catatanKegiatan(d)}`;
  const peringatan = d.produksi.flatMap(r => r.janggal.map(s => `<li>${e(r.blok)} / ${e(r.klon ?? 'Klon belum diketahui')}: ${e(s)}</li>`)).join('');
  return `<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${e(judulRekap(f.jenis))} — laporan kerja</title><style>${GAYA_CETAK}
    @page { size: A4 landscape; margin: 10mm 10mm 16mm; }
    body { font-size:9pt; padding:8mm; color:#1b1f1c; }
    .kop { display:flex; justify-content:space-between; align-items:flex-end; text-align:left; border-bottom:2.5px solid #2f5d3a; padding-bottom:2mm; margin-bottom:3mm; }
    .kop .nama { font-size:14pt; color:#2f5d3a; } .kop .alamat { font-size:8.5pt; color:#444; }
    .kop .kanan { text-align:right; font-size:8.5pt; color:#444; }
    .judul { display:flex; align-items:center; gap:4mm; margin:0 0 1.5mm; }
    h1 { text-align:left; text-decoration:none; font-size:15pt; margin:0; letter-spacing:.5px; }
    .status { border:1.2px solid #8a5a00; color:#8a5a00; padding:.6mm 2.5mm; font-size:7.5pt; font-weight:bold; border-radius:1mm; letter-spacing:.4px; }
    .meta { font-size:8.5pt; color:#333; margin-bottom:3mm; } .meta b { color:#000; }
    h2.bagian { font-size:12pt; text-align:left; color:#2f5d3a; border-bottom:1px solid #2f5d3a; padding-bottom:1mm; margin:5mm 0 3mm; break-after:avoid; page-break-after:avoid; }
    /* Hanya lampiran yang dipaksa mulai di halaman baru. Rincian menyambung
       setelah tanda tangan: bila tanda tangan terdorong ke halaman 2, halaman itu
       tidak tersisa kosong dengan satu blok tanda tangan saja. */
    .lampiran h2.bagian { break-before:page; page-break-before:always; margin-top:0; }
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
    .kecil { font-size:6.8pt; color:#555; font-weight:normal; } table.mingguan .kecil { display:block; }
    td.jadwal, table.ringkas-pemeliharaan tr.total th { white-space:nowrap; }
    table.rincian td.telat { background:#fbe3e0 !important; color:#8b1a10; } td.telat .kecil { color:#8b1a10; }
    .teks-telat { color:#8b1a10; }
    .label-d { display:inline-block; border:.6px solid #2f5d3a; color:#2f5d3a; font-size:6.5pt; font-weight:bold; padding:0 1mm; border-radius:.8mm; }
    table.ringkas-pemeliharaan th, table.ringkas-pemeliharaan td { font-size:7.6pt; padding:.9mm 1.3mm; }
    table.mingguan td.angka .kecil { text-align:right; }
    table.catatan-kegiatan td:first-child { width:28%; } table.catatan-kegiatan td:nth-child(2) { width:8%; }
    table.kalender { table-layout:fixed; margin:0 0 2mm; }
    table.kalender th, table.kalender td { border:.6px solid #b9c4bb; font-size:6.8pt; padding:.6mm 0; text-align:center; }
    table.kalender thead th { background:#2f5d3a; color:#fff; } table.kalender .kal-blok { width:9mm; background:#e6ece7; color:#000; }
    .kal-siram { background:#d5ead8; font-weight:bold; } .kal-ada { background:#fff4d6; font-weight:bold; } .kal-kosong { background:#f1f1f1; color:#999; }
    .legenda .kotak { display:inline-block; width:3mm; height:3mm; border:.6px solid #999; vertical-align:middle; }
    .blok-ttd { break-inside:avoid; page-break-inside:avoid; margin-top:2mm; }
    .blok-ttd .ket-tabel { margin:.5mm 0 0; break-after:auto; page-break-after:auto; }
    .ttd { table-layout:fixed; margin-top:1mm; } .ttd .ruang { height:11mm; }
    .ttd td { font-size:9pt; } .ttd .jabatan { font-size:8pt; }
    .kal-hampa { border:.6px dashed #b9c4bb; background:#f6f6f6; padding:1.5mm 2mm; font-size:8pt; }
    .info-lampiran { margin-top:4mm; font-size:8pt; color:#555; border-left:3px solid #c8d3ca; padding-left:2mm; }
    .sel-mini { display:flex; align-items:center; justify-content:flex-end; gap:2mm; }
    .sel-mini span { min-width:15mm; text-align:right; }
    svg.mini { display:block; width:24mm; height:1.8mm; flex:none; }
    table.ringkas-produksi td.angka { white-space:nowrap; }
    table.ringkas-produksi th, table.ringkas-produksi td { padding:.75mm 1.6mm; }
    svg.sebaran { display:block; width:100%; height:auto; max-height:62mm; margin:0 0 1mm; }
    table.terendah tr.di-bawah td { color:#8b1a10; }
    /* Catatan "angka live" diletakkan di bawah baris periode, bukan di akhir:
       di akhir ia sering terdorong sendirian ke halaman berikutnya. */
    .catatan-kaki.atas { margin:-1.5mm 0 2mm; border-top:none; padding-top:0; }
    .catatan-kaki { overflow-wrap:anywhere; font-size:7pt; color:#666; margin-top:1.5mm; border-top:.6px solid #ccc; padding-top:1mm; }
    @media screen { body { min-width:297mm; } }
    @media print { body { padding:0; } }
    </style></head><body>
    <div class="kop"><div><div class="nama">${e(d.kontraktor ?? 'Nama perusahaan belum diatur')}</div>
      <div class="alamat">Persemaian Benih Kakao Sambung Pucuk — Desa Alebo, Kecamatan Konda, Konawe Selatan</div></div>
      <div class="kanan">Dibuat ${waktu} WITA</div></div>
    <div class="judul"><h1>${e(judulRekap(f.jenis).toUpperCase())}</h1><span class="status">LAPORAN KERJA — TIDAK TERKUNCI</span></div>
    <div class="meta">Periode <b>${tanggal(f.mulai)} – ${tanggal(f.selesai)}</b> · cutoff ${tanggal(f.selesai)} · <b>${blok}</b></div>
    <p class="catatan-kaki atas">Laporan kerja ini angka live: input atau koreksi historis dapat mengubah cetak ulang. Tidak bernomor resmi dan tidak menggantikan laporan mingguan yang terkunci. Sumber: catatan tahap, log pemeliharaan, kematian dan mutasi menurut tanggal aktivitas; baseline adalah rekonstruksi, bukan form asli.${d.penandaTangan.length === 0 ? ' Nama penanda tangan diisi tangan: personel aktif (manager/supervisor) belum tercatat di Master personel.' : ''}</p>
    ${ringkasan}
    ${catatanSelisih(d)}
    ${peringatan ? `<h3>Peringatan data</h3><ul>${peringatan}</ul>` : ''}
    ${tandaTangan(d)}
    ${rincian}
    ${lampiran(d, opsi)}
    </body></html>`;
}
