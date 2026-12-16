/** Integrasi nyata; HARUS memakai DB E2E kosong dan build lokal yang sudah selesai.
 * Tidak memakai browser/profile milik pengguna, tidak menyimpan cookie/credential.
 */
import assert from "node:assert/strict";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { randomUUID } from "node:crypto";
import postgres from "postgres";
import bcrypt from "bcryptjs";
import { SignJWT } from "jose";
import ExcelJS from "exceljs";
import puppeteer from "puppeteer";

process.loadEnvFile(".env.local");
const url = new URL(process.env.DATABASE_URL);
assert.ok(["127.0.0.1", "localhost", "[::1]"].includes(url.hostname), "Transport DB wajib loopback");
assert.equal(url.port, "5433", "Port DB uji wajib 5433");
url.pathname = "/simbibit_uji_fitur_e2e_20261215";
const namaDb = url.pathname.slice(1);
assert.equal(namaDb, "simbibit_uji_fitur_e2e_20261215");
assert.ok(process.env.AUTH_SECRET?.length >= 32, "Kunci sesi lokal belum tersedia");
const sql = postgres(url.toString(), { max: 3 });
const stamp = new Date().toISOString().replace(/[:.]/g, "-");
const out = resolve("keluaran/fitur-pemeliharaan-rekap/e2e", stamp);
await mkdir(out, { recursive: true });
const hasil = [];
const required = ["target", "anonymous", "navigation", "download-template", "preview-nonmutating", "commit", "reimport", "conflict", "viewer-no-write", "filter-invalid", "report-production", "report-maintenance", "responsive", "protected-state", "cleanup"];
let refs, server, browser, fatal;
let serverLog = "";
let base, activePage;
const pendingRequests = new Map();
const pageErrors = [];

const delay = ms => new Promise(r => setTimeout(r, ms));
async function check(name, fn) {
  try { await fn(); hasil.push({ name, passed: true }); console.log(`PASS E2E ${name}`); }
  catch (e) { hasil.push({ name, passed: false, error: e.message }); throw e; }
}
async function counts() {
  const [r] = await sql`select (select count(*)::int from log_pemeliharaan) kegiatan,
    (select count(*)::int from kematian_bibit) kematian,
    (select coalesce(sum(jumlah),0)::int from kematian_bibit) jumlah,
    (select count(*)::int from audit_log) audit`;
  return { ...r };
}
async function dilindungi() {
  const result = {};
  for (const tabel of ["catatan_tahap", "laporan_snapshot"]) {
    result[tabel] = await sql`select row_to_json(t) data from ${sql(tabel)} t order by id`;
  }
  return JSON.parse(JSON.stringify(result));
}
async function token(userId) {
  return new SignJWT({ userId }).setProtectedHeader({ alg: "HS256" }).setIssuedAt()
    .setExpirationTime("15m").sign(new TextEncoder().encode(process.env.AUTH_SECRET));
}
async function ambil(path, sesi, extra = {}) {
  return fetch(base + path, { redirect: "manual", ...extra,
    headers: { ...(sesi ? { cookie: `simbibit_sesi=${sesi}` } : {}), ...extra.headers } });
}
async function klik(page, kata) {
  const buttons = await page.$$("button");
  for (const button of buttons) {
    const cocok = await button.evaluate((el, teks) => !el.disabled && el.textContent.includes(teks), kata);
    if (cocok && await button.isIntersectingViewport()) {
      await button.click(); await page.waitForNetworkIdle({ idleTime: 500, timeout: 60000 }); return;
    }
  }
  throw new Error(`Tombol aktif ${kata} tidak ditemukan`);
}
async function pratinjau(page, berkas) {
  await page.goto(base + "/pemeliharaan/import", { waitUntil: "networkidle0" });
  await page.select('[name="sumberData"]', "baseline");
  const file = await page.$('input[name="berkas"]'); assert.ok(file, "Input berkas tidak ada");
  await file.uploadFile(berkas);
  await klik(page, "Pratinjau");
}
async function simpan(page) {
  const setuju = await page.$('input[name="konfirmasiDampak"]');
  if (setuju && !(await setuju.evaluate(el => el.checked))) await setuju.click();
  await klik(page, "Simpan");
}
try {
  await check("target", async () => {
    const [r] = await sql`select current_database() nama`;
    assert.equal(r.nama, namaDb);
    for (const tabel of ["users", "blok", "bedeng", "master_varietas", "catatan_tahap", "log_pemeliharaan", "kematian_bibit", "laporan_snapshot", "audit_log"]) {
      const [c] = await sql`select count(*)::int n from ${sql(tabel)}`;
      assert.equal(c.n, 0, `DB E2E harus kosong; tidak akan menimpa ${tabel}`);
    }
    await readFile(".next/BUILD_ID");
  });
  const passwordHash = await bcrypt.hash(randomUUID(), 4); // akun fixture, tanpa sandi operasional
  refs = await sql.begin(async tx => {
    const users = await tx`insert into users (username,password_hash,nama,peran) values
      ('uji_fitur_operator',${passwordHash},'UJI FITUR OPERATOR','operator'),
      ('uji_fitur_viewer',${passwordHash},'UJI FITUR VIEWER','viewer') returning id,peran`;
    const bs = await tx`insert into blok(kode,nama,urutan) values ('UJA','Uji <b>blok</b>',1),('UJB','Blok uji kedua',2) returning id,kode`;
    const [klon] = await tx`insert into master_varietas(nama,tipe) values ('Entres uji E2E','entres') returning id`;
    const beds = await tx`insert into bedeng(blok_id,nomor,klon_entres_id) values
      (${bs[0].id},'01',${klon.id}),(${bs[0].id},'02',NULL),(${bs[1].id},'01',NULL) returning id,nomor`;
    await tx`insert into catatan_tahap(bedeng_id,tahap,tanggal_aktivitas,jumlah_masuk,sumber_data,selisih_belum_dijelaskan) values
      (${beds[0].id},'semai','2026-01-01',500,'baseline',false),
      (${beds[1].id},'semai','2026-01-01',200,'baseline',true)`;
    await tx`insert into catatan_tahap(bedeng_id,tahap,tanggal_aktivitas,jumlah_siap,jumlah_belum_siap) values (${beds[0].id},'kesiapan_batang_bawah','2026-01-02',400,100)`;
    await tx`insert into catatan_tahap(bedeng_id,tahap,tanggal_aktivitas,jumlah_disambung,klon_entres_id) values (${beds[0].id},'sambung','2026-01-03',100,${klon.id})`;
    await tx`insert into log_pemeliharaan(blok_id,tanggal_aktivitas,siram,catatan,sumber_data,created_by) values (${bs[0].id},'2026-01-06',true,'Fikstur input manual','form',${users[0].id})`;
    const [snapshot] = await tx`insert into laporan_snapshot(nomor_laporan,periode_mulai,periode_selesai,cutoff_tanggal,data) values ('UJI-FITUR-SENTINEL','2026-01-01','2026-01-10','2026-01-10',${sql.json({ tetap: "snapshot resmi lama" })}) returning id`;
    return { users, blok: bs.map(b => b.id), bedeng: beds.map(b => b.id), klon: klon.id, snapshot: snapshot.id };
  });
  const stateAwal = await dilindungi();
  const port = await new Promise((res, rej) => {
    const s = createServer(); s.once("error", rej); s.listen(3001, "127.0.0.1", () => s.close(() => res(3001)));
  });
  base = `http://127.0.0.1:${port}`;
  server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "--hostname", "127.0.0.1", "--port", String(port)], {
    env: { ...process.env, DATABASE_URL: url.toString(), NODE_ENV: "production", LINGKUNGAN: "pengembangan", NEXT_TELEMETRY_DISABLED: "1" }, stdio: ["ignore", "pipe", "pipe"],
  });
  server.stdout.on("data", d => { serverLog += d; }); server.stderr.on("data", d => { serverLog += d; });
  server.on("error", e => { serverLog += e.message; });
  let ready = false;
  for (let i = 0; i < 120; i++) {
    if (server.exitCode !== null) throw new Error("Server E2E berhenti sebelum siap; lihat server.log privat");
    try { if ((await fetch(base + "/sehat", { signal: AbortSignal.timeout(1000) })).ok) { ready = true; break; } } catch { /* menunggu listener milik proses ini */ }
    await delay(250);
  }
  assert.ok(ready, "Server E2E belum siap");
  const operator = await token(refs.users.find(u => u.peran === "operator").id);
  const viewer = await token(refs.users.find(u => u.peran === "viewer").id);
  await check("anonymous", async () => {
    for (const path of ["/pemeliharaan/import", "/pemeliharaan/import/template", "/laporan/rekap", "/laporan/rekap/cetak?html=1"]) {
      const r = await ambil(path); assert.ok([303,307,308].includes(r.status), `${path}: akses anonim tidak ditolak`);
      assert.match(r.headers.get("location") ?? "", /login/);
    }
  });
  browser = await puppeteer.launch({ headless: true, executablePath: process.env.PUPPETEER_EXECUTABLE_PATH || undefined, args: ["--no-sandbox"] });
  const context = await browser.createBrowserContext();
  await context.setCookie({ name: "simbibit_sesi", value: operator, domain: "127.0.0.1", path: "/", httpOnly: true, sameSite: "Lax" });
  const page = await context.newPage(); activePage = page; await page.setViewport({ width: 1365, height: 900 });
  page.on("pageerror", e => pageErrors.push(e.message));
  page.on("requestfinished", req => pendingRequests.delete(req));
  page.on("requestfailed", req => pendingRequests.delete(req));
  page.on("request", req => {
    pendingRequests.set(req, { method: req.method(), url: req.url() });
  });
  await check("navigation", async () => {
    await page.goto(base + "/pemeliharaan", { waitUntil: "networkidle0" });
    assert.match(await page.$eval("body", el => el.innerText), /UJI FITUR OPERATOR/, "Server tidak membaca akun fixture DB E2E");
    assert.ok(await page.$('a[href="/pemeliharaan/import"]'));
    await page.goto(base + "/laporan", { waitUntil: "networkidle0" });
    assert.ok(await page.$('a[href="/laporan/rekap"]'));
  });
  let workbook;
  const berkas = resolve(out, "fixture-pemeliharaan.xlsx");
  await check("download-template", async () => {
    const r = await ambil("/pemeliharaan/import/template", operator); assert.equal(r.status, 200);
    assert.match(r.headers.get("content-type"), /spreadsheetml/);
    const bytes = Buffer.from(await r.arrayBuffer()); assert.equal(bytes.subarray(0,2).toString(), "PK");
    workbook = new ExcelJS.Workbook(); await workbook.xlsx.load(bytes);
    assert.deepEqual(workbook.worksheets.map(s => s.name), ["Kegiatan", "Kematian"]);
    workbook.getWorksheet("Kegiatan").addRow(["UJA","2026-01-05","Ya","Tidak","Tidak","Ya","Tidak","","Fikstur impor E2E"]);
    workbook.getWorksheet("Kematian").addRows([["UJA","01","2026-01-05",3,"Fikstur"],["UJA","02","2026-01-05",2,"Fikstur"]]);
    await workbook.xlsx.writeFile(berkas);
  });
  await check("preview-nonmutating", async () => {
    const before = await counts(); await pratinjau(page, berkas); assert.deepEqual(await counts(), before);
    assert.match(await page.$eval("body", el => el.innerText), /UJA/);
    await page.screenshot({ path: resolve(out,"pratinjau-impor.png"), fullPage: true });
  });
  await check("commit", async () => {
    await simpan(page); const c = await counts();
    assert.equal(c.kegiatan, 2); assert.equal(c.kematian, 2); assert.equal(c.jumlah, 5); assert.ok(c.audit >= 1);
    const rows = await sql`select k.sumber_data,k.created_by,k.log_pemeliharaan_id,l.tanggal_aktivitas::text tanggal from kematian_bibit k left join log_pemeliharaan l on l.id=k.log_pemeliharaan_id`;
    for (const row of rows) { assert.equal(row.sumber_data,"baseline"); assert.ok(row.created_by); assert.ok(row.log_pemeliharaan_id); assert.equal(row.tanggal,"2026-01-05"); }
    await page.screenshot({ path: resolve(out,"hasil-impor.png"), fullPage: true });
  });

  await check("reimport", async () => {
    const before = await counts(); await pratinjau(page, berkas); await simpan(page); const after = await counts();
    for (const key of ["kegiatan","kematian","jumlah"]) assert.equal(after[key],before[key],key);
  });
  await check("conflict", async () => {
    const wb = new ExcelJS.Workbook(); await wb.xlsx.readFile(berkas);
    const row = wb.getWorksheet("Kegiatan").getRow(2); row.getCell(2).value="2026-01-06"; row.getCell(4).value="Ya";
    const path = resolve(out,"fixture-konflik.xlsx"); await wb.xlsx.writeFile(path);
    const before = await counts(); await pratinjau(page,path); assert.deepEqual(await counts(),before);
    assert.match(await page.$eval("body",el=>el.innerText),/konflik/i);
    const canSave=await page.$$eval("button",bs=>bs.some(b=>b.textContent.includes("Simpan")&&!b.disabled)); assert.equal(canSave,false);
  });
  await check("viewer-no-write", async () => {
    const r = await ambil("/pemeliharaan/import/template",viewer); assert.ok([303,307,308].includes(r.status)); assert.match(r.headers.get("location")??"",/tidak-berwenang/);
    // UI lama masih dimiliki operator, tetapi request nyata dikirim sebagai viewer.
    // Ini menguji guard action, bukan sekadar menu tersembunyi atau replay multipart rusak.
    await pratinjau(page,berkas);
    const before = await counts();
    await context.setCookie({ name:"simbibit_sesi",value:viewer,domain:"127.0.0.1",path:"/",httpOnly:true,sameSite:"Lax" });
    await simpan(page);
    const text=await page.$eval("body",el=>el.innerText);
    assert.match(text,/Peran Anda tidak boleh mengubah data|tidak berwenang/i);
    assert.deepEqual(await counts(),before);
    await context.setCookie({ name:"simbibit_sesi",value:operator,domain:"127.0.0.1",path:"/",httpOnly:true,sameSite:"Lax" });
  });
  await check("filter-invalid", async () => {
    for (const q of ["mulai=2026-02-31","mulai=2026-02-01&selesai=2026-01-01","blok=TIDAK","jenis=asing","mulai=2026-01-01&mulai=2026-01-02"]) {
      const r=await ambil(`/laporan/rekap/cetak?${q}`,operator); assert.equal(r.status,400,q); assert.doesNotMatch(await r.text(),/password_hash|DATABASE_URL|postgres:\/\//i);
    }
  });
  for (const [jenis,name] of [["produksi","report-production"],["pemeliharaan","report-maintenance"]]) await check(name,async()=>{
    const q=new URLSearchParams({jenis,mulai:"2026-01-01",selesai:"2026-01-10",blok:"UJA"});
    const before=await counts(); const h=await ambil(`/laporan/rekap/cetak?${q}&html=1`,viewer); assert.equal(h.status,200); const html=await h.text();
    assert.match(html.toUpperCase(),/LAPORAN KERJA/); assert.match(html,/UJA/); assert.doesNotMatch(html,/<b>blok<\/b>/); assert.deepEqual(await counts(),before,"Pratinjau HTML tidak boleh menulis audit");
    await writeFile(resolve(out,`${jenis}.html`),html);
    const pdf=await ambil(`/laporan/rekap/cetak?${q}`,viewer); assert.equal(pdf.status,200); assert.match(pdf.headers.get("content-type"),/application\/pdf/);
    const bytes=Buffer.from(await pdf.arrayBuffer()); assert.equal(bytes.subarray(0,5).toString(),"%PDF-"); assert.ok(bytes.length>1024);
    await writeFile(resolve(out,`${jenis}.pdf`),bytes);
    await page.goto(base+`/laporan/rekap?${q}`,{waitUntil:"networkidle0"});
    assert.match((await page.$eval("body",el=>el.innerText)).toUpperCase(),/LAPORAN KERJA/);
    await page.screenshot({path:resolve(out,`${jenis}-desktop.png`),fullPage:true});
  });
  await check("responsive",async()=>{
    await page.setViewport({width:390,height:844});
    await page.goto(base+"/laporan/rekap?jenis=pemeliharaan&mulai=2026-01-01&selesai=2026-01-10&blok=UJA",{waitUntil:"networkidle0"});
    await page.select('[name="jenis"]',"produksi");
    await Promise.all([page.waitForNavigation({waitUntil:"networkidle0"}),page.$eval('form[action="/laporan/rekap"]',form=>form.requestSubmit())]);
    assert.match(page.url(),/jenis=produksi/);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),"Halaman mobile meluber");
    const preview = await (await page.$('iframe')).contentFrame();
    assert.ok(await preview.evaluate(()=>document.body.scrollWidth>innerWidth),"Dokumen A4 harus dapat digeser dalam iframe, bukan dipersempit menjadi huruf bertumpuk");
    await page.screenshot({path:resolve(out,"rekap-mobile.png"),fullPage:true}); assert.deepEqual(pageErrors,[]);
  });
  await check("protected-state",async()=>assert.deepEqual(await dilindungi(),stateAwal,"Milestone/flag/snapshot lama berubah"));
} catch(e) {
  fatal=e.message; console.error(`FAIL E2E: ${fatal}`); process.exitCode=1;
  await writeFile(resolve(out,"diagnosis.json"),JSON.stringify({stack:e.stack,url:activePage?.url(),pending:[...pendingRequests.values()]},null,2));
  if(activePage) {
    await writeFile(resolve(out,"failure.html"),await activePage.content());
    await activePage.screenshot({path:resolve(out,"failure.png"),fullPage:true});
  }
}
finally {
  if(browser) await browser.close();
  if(server) { const exit=new Promise(r=>server.once("exit",r)); server.kill("SIGTERM"); await Promise.race([exit,delay(5000).then(()=>server.exitCode===null&&server.kill("SIGKILL"))]); }
  if(refs) try { await check("cleanup",async()=>{
    await sql.begin(async tx=>{
      await tx`delete from audit_log where user_id in ${sql(refs.users.map(u=>u.id))}`;
      await tx`delete from kematian_bibit where bedeng_id in ${sql(refs.bedeng)}`;
      await tx`delete from log_pemeliharaan where blok_id in ${sql(refs.blok)}`;
      await tx`delete from catatan_tahap where bedeng_id in ${sql(refs.bedeng)}`;
      await tx`delete from laporan_snapshot where id=${refs.snapshot}`;
      await tx`delete from bedeng where id in ${sql(refs.bedeng)}`;
      await tx`delete from master_varietas where id=${refs.klon}`;
      await tx`delete from blok where id in ${sql(refs.blok)}`;
      await tx`delete from users where id in ${sql(refs.users.map(u=>u.id))}`;
    });
    assert.deepEqual(await counts(),{kegiatan:0,kematian:0,jumlah:0,audit:0});
  }); } catch(e) { fatal??=e.message; process.exitCode=1; }
  await sql.end();
  const passed=!fatal&&required.every(name=>hasil.some(r=>r.name===name&&r.passed));
  if(!passed) process.exitCode=1;
  await writeFile(resolve(out,"server.log"),serverLog,{mode:0o600});
  await writeFile(resolve(out,"hasil.json"),JSON.stringify({passed,sourceBranch:"feat/impor-pemeliharaan-rekap",database:namaDb,base,required,results:hasil,pageErrors,fatal},null,2)+"\n");
  console.log(`Bukti E2E: ${out}`);
}
// Seluruh assertion, cleanup SQL, penutupan browser/server, dan bukti ditunggu
// di atas. Sesi renderer PDF/HTTP keep-alive tidak boleh menahan runner CLI.
process.exit(process.exitCode ?? 0);
