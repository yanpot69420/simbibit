import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import type { DataRekapKerja } from '../src/lib/rekap-kerja';

async function main() {
  const base = 'keluaran/fitur-pemeliharaan-rekap/rekap/';
  const fixture = JSON.parse(await readFile(`${base}fixture-service.json`, 'utf8')) as { production: DataRekapKerja; maintenance: DataRekapKerja };
  const mod = await import(pathToFileURL(`${process.cwd()}/src/lib/dokumen/rekap-kerja.ts`).href).catch(e => {
    if (e.code === 'ERR_MODULE_NOT_FOUND') return {};
    throw e;
  });
  assert.equal(typeof mod.rekapKerjaKeHtml, 'function', 'template rekap wajib tersedia');
  const html = mod.rekapKerjaKeHtml(fixture.production);
  const maintenance = mod.rekapKerjaKeHtml(fixture.maintenance);
  const maintenanceLampiran = mod.rekapKerjaKeHtml(fixture.maintenance, { lampiran: true });
  for (const h of [html, maintenance]) {
    assert.match(h, /LAPORAN KERJA — TIDAK TERKUNCI/);
    assert.match(h, /WITA/);
    assert.match(h, /A4 landscape/);
    assert.match(h, /table-header-group/);
    assert.match(h, /@media screen\s*\{\s*body\s*\{\s*min-width:\s*297mm/, 'Pratinjau A4 landscape di layar kecil harus bergeser horizontal, bukan memecah setiap huruf tabel');
    assert.match(h, /Total/);
    assert.match(h, /Ringkasan per blok|Jadwal dan kondisi per blok/);
    assert.match(h, /class="kpi"/, 'halaman pertama memuat angka utama');
    assert.match(h, /Manajer &lt;uji&gt;/);
    assert.doesNotMatch(h, /Nonaktif|Supervisor B/);
    assert.doesNotMatch(h, /<img|<script|<iframe|https?:\/\//i);
    assert.match(h, /356/);
    assert.match(h, /koreksi historis/);
  }
  assert.match(html, /Subtotal/, 'blok dengan lebih dari satu klon tetap bersubtotal');
  assert.match(html, /Klon &lt;uji&gt;/);
  assert.match(html, /Klon belum diketahui/);
  assert.match(html, /Semai dalam periode/);
  assert.match(html, /Sambung kumulatif/);
  assert.match(maintenance, /belum diketahui/);
  assert.match(maintenance, /Catatan &lt;uji&gt;/);
  assert.doesNotMatch(maintenance, /Subtotal/, 'satu baris per blok: subtotal identik tidak diulang');
  assert.match(maintenance, /Kalender kegiatan/);
  assert.match(maintenance, /Jadwal dan kondisi per blok/);
  assert.match(maintenance, /Laju kematian/);
  assert.match(maintenance, /Status penanganan/);
  assert.match(maintenance, /Pemangkasan \(tidak dinilai\)/);
  assert.match(maintenance, /Kematian per penyebab/);
  assert.doesNotMatch(maintenance, /Rincian kematian per bedeng/, 'rincian per bedeng hanya di lampiran');
  assert.match(maintenance, /Lampiran rincian tidak disertakan/);
  assert.match(maintenanceLampiran, /Rincian kematian per bedeng/);
  assert.match(maintenanceLampiran, /Rincian kegiatan/);
  await writeFile(`${base}produksi.html`, html);
  await writeFile(`${base}pemeliharaan.html`, maintenance);
  console.log('PASS template dua jenis: escape, labels, filter, sumber, subtotal/total, ttd master');
  if (process.env.REKAP_UJI_HTML === '1') return;
  const { htmlKePdf } = await import('../src/lib/pdf');
  for (const [name, h] of [['produksi', html], ['pemeliharaan', maintenance]]) {
    const bytes = await htmlKePdf(h, { landscape: true, margin: '10mm', footer: 'Laporan kerja — tidak terkunci' });
    assert.equal(Buffer.from(bytes).subarray(0, 5).toString(), '%PDF-');
    await writeFile(`${base}${name}.pdf`, bytes);
  }
  // Stress pagination only: repeated synthetic rows, not represented as real DB results.
  const stress = structuredClone(fixture.maintenance);
  stress.rincianKematian = Array.from({ length: 150 }, (_, i) => ({ ...stress.rincianKematian[i % 2], id: i + 1, penyebab: `UJI PANJANG ${i + 1} — bukan data operasional` }));
  const stressHtml = mod.rekapKerjaKeHtml(stress, { lampiran: true });
  await writeFile(`${base}panjang.html`, stressHtml);
  await writeFile(`${base}panjang.pdf`, await htmlKePdf(stressHtml, { landscape: true, margin: '10mm', footer: 'UJI PANJANG — BUKAN DATA OPERASIONAL' }));
  console.log('PASS Chromium nyata: produksi.pdf, pemeliharaan.pdf, panjang.pdf (150 baris stress sintetis)');
}
main().then(() => process.exit(0)).catch(e => { console.error(e); process.exit(1); });
