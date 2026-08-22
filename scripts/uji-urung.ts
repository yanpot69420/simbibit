/**
 * Menguji mesin "urungkan" (`lib/urung.ts`).
 *
 * Seluruh uji berjalan pada data SUNGGUHAN lalu membersihkan sendiri jejaknya:
 * mesin ini bekerja dengan potret jsonb, urutan serial, dan kunci asing —
 * tiruan dalam memori tidak akan menguji satu pun di antaranya.
 *
 * Sasarannya blok H yang tidak punya catatan tahap sama sekali (lihat
 * uji-komposisi-bedeng untuk alasan pemilihan bedeng kosong), plus satu baris
 * personel bikinan yang dihapus lagi di akhir.
 *
 *   npx tsx --conditions=react-server --env-file=.env.local scripts/uji-urung.ts
 */

import "dotenv/config";
import { db } from "../src/db";
import { sql } from "drizzle-orm";
import {
  catatDenganUrung,
  perekam,
  pulihkan,
  TabrakanUrung,
  urungkanEntri,
} from "../src/lib/urung";
import type { Sesi } from "../src/lib/auth";

let gagal = 0;
const cek = (nama: string, benar: boolean, ket = "") => {
  console.log(`  ${benar ? "OK  " : "GAGAL"} ${nama}${ket ? " — " + ket : ""}`);
  if (!benar) gagal++;
};

const JALUR = ["/uji"];

async function hitungPersonel(nama: string): Promise<number> {
  const [r] = (await db.execute(
    sql`select count(*)::int n from master_personel where nama = ${nama}`,
  )) as unknown as { n: number }[];
  return Number(r.n);
}

async function main() {
  console.log("\nA. Ubah baris lalu urungkan");

  const NAMA = "__uji-urung__";

  // Bersihkan sisa jalannya uji yang pernah berhenti di tengah. Skrip ini
  // menulis ke data sungguhan, jadi ia harus bisa dijalankan ulang dengan
  // aman berapa kali pun.
  await db.execute(sql`delete from master_personel where nama like '__uji-urung%'`);
  await db.execute(sql`update users set nama = replace(nama, ' (uji)', '') where nama like '% (uji)%'`);

  const [baru] = (await db.execute(sql`
    insert into master_personel (nama, jabatan) values (${NAMA}, 'petugas_sambung')
    returning id
  `)) as unknown as { id: number }[];
  const id = Number(baru.id);

  const rekamUbah = perekam("uji ubah", JALUR).lingkup("master_personel", sql`id = ${id}`);
  await rekamUbah.awal();
  await db.execute(sql`update master_personel set nama = ${NAMA + "-diubah"} where id = ${id}`);
  await rekamUbah.akhir();

  const pUbah = rekamUbah.perubahan();
  cek("perubahan terdeteksi", pUbah !== null);
  cek("hanya satu baris yang direkam", pUbah?.sebelum.length === 1, `${pUbah?.sebelum.length}`);

  await pulihkan(pUbah!);
  cek("nama kembali seperti semula", (await hitungPersonel(NAMA)) === 1);
  cek("nama hasil ubahan hilang", (await hitungPersonel(NAMA + "-diubah")) === 0);

  console.log("\nB. Aksi tanpa perubahan tidak direkam");
  const rekamDiam = perekam("uji diam", JALUR).lingkup("master_personel", sql`id = ${id}`);
  await rekamDiam.awal();
  await rekamDiam.akhir();
  cek("tanpa perubahan -> null", rekamDiam.perubahan() === null);

  console.log("\nC. Hapus lalu urungkan (baris kembali ber-id sama)");
  const rekamHapus = perekam("uji hapus", JALUR).lingkup("master_personel", sql`id = ${id}`);
  await rekamHapus.awal();
  await db.execute(sql`delete from master_personel where id = ${id}`);
  await rekamHapus.akhir();
  cek("baris benar-benar terhapus", (await hitungPersonel(NAMA)) === 0);

  await pulihkan(rekamHapus.perubahan()!);
  const [kembali] = (await db.execute(
    sql`select id::int id from master_personel where nama = ${NAMA}`,
  )) as unknown as { id: number }[];
  cek("baris kembali", Boolean(kembali));
  cek("id-nya sama persis", Number(kembali?.id) === id, `${kembali?.id} vs ${id}`);

  /*
   * Penyisipan ber-id eksplisit tidak menggerakkan urutan serial. Bila
   * `setval` di `pulihkan` tidak berjalan, penyimpanan BERIKUTNYA akan
   * bertabrakan kunci ganda — jauh dari tempat kejadian dan hampir mustahil
   * ditelusuri. Karena itu diuji dengan benar-benar menyisipkan satu baris.
   */
  const [lanjut] = (await db.execute(sql`
    insert into master_personel (nama, jabatan)
    values (${NAMA + "-setelah"}, 'petugas_sambung') returning id
  `)) as unknown as { id: number }[];
  cek("urutan serial ikut disetel ulang", Number(lanjut.id) > id, `id baru ${lanjut.id}`);
  await db.execute(sql`delete from master_personel where id = ${lanjut.id}`);

  console.log("\nD. Tabrakan: data berubah lagi -> undo DITOLAK");
  const rekamTabrak = perekam("uji tabrak", JALUR).lingkup("master_personel", sql`id = ${id}`);
  await rekamTabrak.awal();
  await db.execute(sql`update master_personel set jabatan = 'supervisor' where id = ${id}`);
  await rekamTabrak.akhir();
  const pTabrak = rekamTabrak.perubahan()!;

  // Orang lain menyunting baris yang sama sebelum Undo ditekan.
  await db.execute(sql`update master_personel set nama = ${NAMA + "-orang-lain"} where id = ${id}`);

  let ditolak = false;
  try {
    await pulihkan(pTabrak);
  } catch (e) {
    ditolak = e instanceof TabrakanUrung;
  }
  cek("undo ditolak saat data sudah berubah", ditolak);
  cek(
    "suntingan orang lain TIDAK tertimpa",
    (await hitungPersonel(NAMA + "-orang-lain")) === 1,
  );

  await db.execute(sql`delete from master_personel where id = ${id}`);

  console.log("\nE. Kolom rahasia tidak ikut dipotret");
  const [u] = (await db.execute(
    sql`select id::int id, nama from users order by id limit 1`,
  )) as unknown as { id: number; nama: string }[];

  const rekamUser = perekam("uji rahasia", JALUR).lingkup("users", sql`id = ${u.id}`);
  await rekamUser.awal();
  // Harus benar-benar BERUBAH: baris yang tidak berubah dibuang dari rekaman,
  // dan rekaman kosong akan lolos pemeriksaan ini tanpa menguji apa pun.
  await db.execute(sql`update users set nama = ${u.nama + " (uji)"} where id = ${u.id}`);
  await rekamUser.akhir();

  const pUser = rekamUser.perubahan();
  cek("perubahan users terekam", pUser !== null);
  const teks = JSON.stringify(pUser ?? {});
  cek("nama ikut terekam", teks.includes("(uji)"));
  cek("password_hash TIDAK ikut terekam", !teks.includes("password_hash"));

  await pulihkan(pUser!);
  const [uKembali] = (await db.execute(
    sql`select nama from users where id = ${u.id}`,
  )) as unknown as { nama: string }[];
  cek("nama users pulih", uKembali.nama === u.nama, uKembali.nama);

  // Sandi tetap bisa dipakai: kolomnya tidak pernah disentuh pemulihan.
  const [cekSandi] = (await db.execute(
    sql`select (password_hash is not null and length(password_hash) > 0) utuh from users where id = ${u.id}`,
  )) as unknown as { utuh: boolean }[];
  cek("password_hash tetap utuh setelah pemulihan", Boolean(cekSandi.utuh));

  console.log("\nF. Banyak tabel sekaligus (bedeng + catatan tahap + batch)");
  const [bd] = (await db.execute(sql`
    select b.id::int id from bedeng b join blok bl on bl.id = b.blok_id
    where bl.kode = 'H' order by b.nomor limit 1
  `)) as unknown as { id: number }[];

  if (!bd) {
    console.log("  DILEWATI — tidak ada bedeng blok H di database ini.");
  } else {
    const bId = Number(bd.id);
    const rekamMs = perekam("uji milestone", JALUR)
      .lingkup("bedeng", sql`id = ${bId}`)
      .lingkup("batch", sql`bedeng_awal_id = ${bId}`)
      .lingkup("catatan_tahap", sql`bedeng_id = ${bId}`);
    await rekamMs.awal();

    const [bt] = (await db.execute(sql`
      insert into batch (kode, bedeng_awal_id, sumber_data)
      values (${"UJI-URUNG"}, ${bId}, 'baseline') returning id
    `)) as unknown as { id: number }[];
    await db.execute(sql`
      insert into catatan_tahap
        (bedeng_id, batch_id, tahap, tanggal_aktivitas, sumber_data, jumlah_masuk, jumlah_keluar)
      values (${bId}, ${bt.id}, 'semai', '2026-03-01', 'baseline', 5000, 5000)
    `);
    await db.execute(sql`update bedeng set status = 'semai' where id = ${bId}`);
    await rekamMs.akhir();

    const pMs = rekamMs.perubahan()!;
    cek("tiga tabel ikut terekam", pMs.sebelum.length === 3, `${pMs.sebelum.length} baris`);

    await pulihkan(pMs);
    const [sisa] = (await db.execute(sql`
      select
        (select count(*) from catatan_tahap where bedeng_id = ${bId})::int catatan,
        (select count(*) from batch where bedeng_awal_id = ${bId})::int batch,
        (select status::text from bedeng where id = ${bId}) status
    `)) as unknown as { catatan: number; batch: number; status: string }[];
    cek("catatan tahap hilang lagi", Number(sisa.catatan) === 0, `${sisa.catatan}`);
    cek("batch hilang lagi", Number(sisa.batch) === 0, `${sisa.batch}`);
    cek("status bedeng kembali kosong", sisa.status === "kosong", sisa.status);
  }

  console.log("\nG. Alur penuh: catat -> urungkan -> tolak pengulangan");

  const [akun] = (await db.execute(
    sql`select id::int id, nama, peran::text peran from users order by id limit 1`,
  )) as unknown as { id: number; nama: string; peran: string }[];
  const sesi = { userId: akun.id, nama: akun.nama, peran: akun.peran } as Sesi;

  const [uji] = (await db.execute(sql`
    insert into master_personel (nama, jabatan) values (${NAMA + "-alur"}, 'petugas_sambung')
    returning id
  `)) as unknown as { id: number }[];
  const idAlur = Number(uji.id);

  const rekamAlur = perekam("Hapus personel uji", JALUR).lingkup(
    "master_personel",
    sql`id = ${idAlur}`,
  );
  await rekamAlur.awal();
  await db.execute(sql`delete from master_personel where id = ${idAlur}`);
  await rekamAlur.akhir();

  const token = await catatDenganUrung(
    sesi,
    "hapus",
    "master_personel",
    idAlur,
    "Hapus personel uji",
    rekamAlur,
  );
  cek("token urung diterbitkan", Boolean(token));
  cek("label ikut di token", token?.label === "Hapus personel uji", token?.label);

  const h1 = await urungkanEntri(sesi, token!.auditId);
  cek("urungkan berhasil", Boolean(h1.sukses), h1.galat ?? "");
  cek("jalur ikut dikembalikan", (h1.jalur ?? []).length > 0);
  cek("barisnya kembali", (await hitungPersonel(NAMA + "-alur")) === 1);

  const h2 = await urungkanEntri(sesi, token!.auditId);
  cek("token yang sama DITOLAK kedua kali", Boolean(h2.galat), h2.galat ?? "(malah berhasil)");

  const [jejak] = (await db.execute(sql`
    select count(*)::int n from audit_log
    where ringkasan like 'Urungkan: Hapus personel uji%'
  `)) as unknown as { n: number }[];
  cek("undo meninggalkan entri audit sendiri", Number(jejak.n) >= 1, `${jejak.n} entri`);

  const orangLain = { ...sesi, userId: sesi.userId + 999 } as Sesi;
  const rekamMilik = perekam("Ubah personel uji", JALUR).lingkup(
    "master_personel",
    sql`id = ${idAlur}`,
  );
  await rekamMilik.awal();
  await db.execute(sql`update master_personel set jabatan = 'supervisor' where id = ${idAlur}`);
  await rekamMilik.akhir();
  const token2 = await catatDenganUrung(
    sesi, "ubah", "master_personel", idAlur, "Ubah personel uji", rekamMilik,
  );
  const h3 = await urungkanEntri(orangLain, token2!.auditId);
  cek("orang lain tidak boleh mengurungkan", Boolean(h3.galat), h3.galat ?? "(malah berhasil)");

  // Bersihkan jejak uji alur.
  await db.execute(sql`delete from master_personel where nama like '__uji-urung%'`);
  await db.execute(
    sql`delete from audit_log where tabel = 'master_personel' and record_id = ${idAlur}`,
  );

  console.log("\nH. Penjagaan yang lahir dari tinjauan kode");

  /*
   * Potret awal yang KOSONG dan yang TIDAK PERNAH DIAMBIL menghasilkan larik
   * yang sama, tetapi artinya berlawanan. Tanpa penjagaan, pemanggil yang lupa
   * `awal()` menghasilkan rekaman yang menyatakan seluruh baris dalam
   * lingkupnya baru lahir — dan Urungkan akan menghapus semuanya.
   */
  const rekamLupa = perekam("uji lupa awal", JALUR).lingkup(
    "master_personel",
    sql`true`,
  );
  let dilempar = false;
  try {
    await rekamLupa.akhir();
  } catch {
    dilempar = true;
  }
  cek("akhir() tanpa awal() DITOLAK", dilempar);

  /*
   * Menyisipkan baris pada tabel ber-kolom rahasia harus ditolak: potretnya
   * tidak memuat kolom itu, jadi barisnya akan lahir tanpa hash sandi.
   */
  const [uUji] = (await db.execute(
    sql`select id::int id, to_jsonb(t.*) baris from users t order by id limit 1`,
  )) as unknown as { id: number; baris: Record<string, unknown> }[];
  const tanpaSandi = { ...uUji.baris };
  delete tanpaSandi.password_hash;

  let ditolakSisip = false;
  try {
    await pulihkan({
      versi: 1,
      label: "uji sisip rahasia",
      jalur: JALUR,
      // Berpura-pura barisnya sudah terhapus, sehingga pemulihan harus MENYISIPKAN.
      sesudah: [{ tabel: "users", id: 999999, baris: null }],
      sebelum: [{ tabel: "users", id: 999999, baris: tanpaSandi }],
    });
  } catch {
    ditolakSisip = true;
  }
  cek("menyisipkan baris users DITOLAK", ditolakSisip);

  const [masih] = (await db.execute(
    sql`select count(*)::int n from users where id = 999999`,
  )) as unknown as { n: number }[];
  cek("tidak ada akun tanpa sandi yang tercipta", Number(masih.n) === 0);

  console.log(gagal === 0 ? "\nSEMUA LULUS.\n" : `\n${gagal} GAGAL.\n`);
  process.exit(gagal === 0 ? 0 : 1);
}

main();
