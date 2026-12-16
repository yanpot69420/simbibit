/** Kontrak statis wiring UI; keamanan HTTP/sesi tetap perlu E2E nyata. */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

async function main() {
  const baca = (p: string) => readFile(p, "utf8").catch(() => "");
  const path = "src/app/(app)/pemeliharaan";
  const manual = await baca(`${path}/actions.ts`);
  assert.match(manual, /simpanLogManualPemeliharaan/, "Aksi manual log wajib memakai writer berkunci yang telah diuji");
  assert.match(manual, /simpanKematianManualPemeliharaan/, "Aksi manual kematian wajib memakai writer berkunci");
  const page = await baca(`${path}/import/page.tsx`);
  assert.match(page, /await wajibBisaTulis\(\)/, "Page impor harus memiliki guard tulis");
  assert.match(page, /\/pemeliharaan\/import\/template/);
  assert.match(page, /<a\s+href="\/pemeliharaan\/import\/template"/, "Unduh Excel harus anchor biasa; prefetch Next Link membuat permintaan RSC unduhan menggantung");
  const ui = await baca(`${path}/import/ui.tsx`);
  for (const n of ["berkas", "sumberData", "konfirmasiDampak"]) assert.match(ui, new RegExp(`name="${n}"`));
  assert.match(ui, /Pratinjau/); assert.match(ui, /Simpan/);
  assert.match(ui, /dampak\.perBedengTanggal/); assert.match(ui, /ringkas\.ditolak/);
  const actions = await baca(`${path}/import/actions.ts`);
  assert.equal((actions.match(/await sesiUntukAksi\(\)/g) ?? []).length, 2, "Kedua action harus guard independen");
  assert.match(actions, /commitImporPemeliharaan\(/);
  assert.match(actions, /pratinjauImporPemeliharaan\(/);
  assert.match(actions, /konfirmasiDampak/);
  const template = await baca(`${path}/import/template/route.ts`);
  assert.match(template, /await wajibBisaTulis\(\)/);
  assert.match(template, /bangunTemplatePemeliharaan\(\)/);
  assert.match(template, /spreadsheetml.sheet/);
  console.log("PASS kontrak statis page/UI/action/template + wiring writer manual (bukan bukti otorisasi HTTP)");
}
void main().catch(e => { console.error(e); process.exitCode = 1; });
