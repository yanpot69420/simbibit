import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import type { ReactElement, ReactNode } from 'react';
import type { DataRekapKerja } from '../src/lib/rekap-kerja';

async function main() {
  const fixtures = JSON.parse(await readFile('keluaran/fitur-pemeliharaan-rekap/rekap/fixture-service.json', 'utf8')) as { production: DataRekapKerja; maintenance: DataRekapKerja };
  const mod = await import(pathToFileURL(`${process.cwd()}/src/app/(app)/laporan/rekap/tampilan.tsx`).href).catch(e => {
    if (e.code === 'ERR_MODULE_NOT_FOUND') return {};
    throw e;
  });
  assert.equal(typeof mod.TampilanRekap, 'function', 'UI filter/pratinjau wajib tersedia');
  for (const data of [fixtures.production, fixtures.maintenance]) {
    const root = mod.TampilanRekap({ data });
    const nodes: ReactElement<Record<string, unknown>>[] = [];
    function walk(x: ReactNode) {
      if (Array.isArray(x)) { x.forEach(walk); return; }
      if (!x || typeof x !== 'object' || !('props' in x)) return;
      const el = x as ReactElement<Record<string, unknown>>;
      nodes.push(el); walk(el.props.children as ReactNode);
    }
    walk(root);
    const byName = (name: string) => nodes.find(n => n.props.name === name)!;
    assert.equal(nodes.find(n => n.type === 'form')!.props.method, 'get');
    for (const field of ['jenis', 'mulai', 'selesai', 'blok']) assert.ok(byName(field), field);
    assert.equal(byName('jenis').props.defaultValue, data.filter.jenis);
    assert.equal(byName('mulai').props.defaultValue, data.filter.mulai);
    assert.equal(byName('selesai').props.defaultValue, data.filter.selesai);
    assert.equal(byName('blok').props.defaultValue, data.filter.blok);
    const print = nodes.find(n => n.type === 'a' && String(n.props.href).includes('/rekap/cetak?') && !String(n.props.href).includes('html=1'))!;
    assert.ok(print, 'plain anchor tanpa prefetch untuk cetak yang menulis audit');
    const q = new URL(String(print.props.href), 'http://localhost').searchParams;
    assert.equal(q.get('jenis'), data.filter.jenis);
    assert.equal(q.get('blok'), data.filter.blok);
    assert.equal(q.get('mulai'), data.filter.mulai);
    assert.equal(q.get('selesai'), data.filter.selesai);
    const iframe = nodes.find(n => n.type === 'iframe')!;
    assert.equal(iframe.props.sandbox, '');
    assert.match(String(iframe.props.srcDoc), /LAPORAN KERJA — TIDAK TERKUNCI/);
    assert.match(String(iframe.props.srcDoc), /356/);
  }
  const page = await readFile('src/app/(app)/laporan/rekap/page.tsx', 'utf8');
  const route = await readFile('src/app/(app)/laporan/rekap/cetak/route.ts', 'utf8');
  for (const source of [page, route]) assert.match(source, /await wajibSesi\(\)/, 'guard tiap route');
  assert.doesNotMatch(page, /insert\(|auditLog|ambilAtauKunci|bacaSnapshot/);
  assert.match(page, /Array\.isArray/);
  console.log('PASS UI dua jenis: form GET, filter diteruskan, iframe sandbox, plain anchor PDF tanpa prefetch, guard route (pemeriksaan komponen/source; HTTP E2E terpisah)');
}
main().catch(e => { console.error(e); process.exitCode = 1; });
