/**
 * Menguji perhitungan komposisi bedeng.
 *
 * Bagian A murni — tidak menyentuh database, jadi selalu bisa dijalankan.
 * Bagian B menguji PARITAS ke database bila DATABASE_URL terjangkau:
 * `komposisiBedeng()` (satu bedeng, untuk halaman detail) dan
 * `komposisiSemuaBedeng()` (himpunan, untuk daftar) wajib menjawab sama, dan
 * `populasiTerkini()` wajib sama dengan `hidup`. Kalau berbeda, operator
 * melihat dua kebenaran untuk hal yang sama.
 *
 *   npx tsx --conditions=react-server scripts/uji-komposisi-bedeng.ts
 */

import "dotenv/config";
import {
  susunKomposisi,
  type BarisMentah,
} from "../src/lib/komposisi-bedeng";
import { KEADAAN } from "../src/lib/keadaan-bedeng";

let gagal = 0;
const cek = (nama: string, benar: boolean, ket = "") => {
  console.log(`  ${benar ? "OK  " : "GAGAL"} ${nama}${ket ? " — " + ket : ""}`);
  if (!benar) gagal++;
};

const baris = (p: Partial<BarisMentah>): BarisMentah => ({
  bedeng_id: 1,
  semai_masuk: null,
  jumlah_siap: null,
  jumlah_belum_siap: null,
  disambung: null,
  jumlah_berhasil: null,
  jumlah_gagal: null,
  jumlah_layak: null,
  jumlah_perlu_perawatan: null,
  jumlah_reject: null,
  tersalur: null,
  tgl_terakhir: "2026-08-18",
  mati: 0,
  pindah_keluar: 0,
  pindah_masuk: 0,
  ada_selisih: false,
  ada_catatan: true,
  ...p,
});

async function bagianA() {
  console.log("\nA. Perhitungan murni");

  /* 1. Belum ada catatan sama sekali: TIDAK DIKETAHUI, bukan nol (PRD §9). */
  const kosong = susunKomposisi(baris({ ada_catatan: false }));
  cek("tanpa catatan -> keadaan null", kosong.keadaan === null);
  cek("tanpa catatan -> hidup null", kosong.hidup === null);

  /* 2. Kasus C-05: siap 10.000, baru 100 disambung. Inti dari seluruh
     perubahan ini — cara lama melaporkan populasi 100. */
  const sebagian = susunKomposisi(baris({ jumlah_siap: 10_000, disambung: 100 }));
  cek("sebagian: siap sambung 9.900", sebagian.keadaan?.siap_sambung === 9_900);
  cek("sebagian: tersambung 100", sebagian.keadaan?.tersambung === 100);
  cek("sebagian: hidup 10.000", sebagian.hidup === 10_000,
    `dapat ${sebagian.hidup}`);

  /* 3. Bedeng yang disambung penuh tidak menyisakan ember siap sambung. */
  const penuh = susunKomposisi(baris({ jumlah_siap: 6_500, disambung: 6_500 }));
  cek("penuh: siap sambung 0", penuh.keadaan?.siap_sambung === 0);
  cek("penuh: hidup 6.500", penuh.hidup === 6_500);

  /* 4. Semai yang kesiapannya belum dinilai tetap terhitung. */
  const semai = susunKomposisi(baris({ semai_masuk: 5_000 }));
  cek("semai murni: ember semai 5.000", semai.keadaan?.semai === 5_000);
  cek("semai murni: hidup 5.000", semai.hidup === 5_000);

  /* 5. Rantai penuh sampai siap salur. */
  const rantai = susunKomposisi(
    baris({
      semai_masuk: 10_000,
      jumlah_siap: 9_000,
      jumlah_belum_siap: 500,
      disambung: 8_000,
      jumlah_berhasil: 7_000,
      jumlah_gagal: 1_000,
      jumlah_layak: 6_000,
      jumlah_perlu_perawatan: 400,
      jumlah_reject: 600,
      tersalur: 2_000,
    }),
  );
  const k = rantai.keadaan!;
  cek("rantai: semai belum dinilai 500", k.semai === 500);
  cek("rantai: belum siap 500", k.belum_siap === 500);
  cek("rantai: siap sambung 1.000", k.siap_sambung === 1_000);
  cek("rantai: tersambung 0", k.tersambung === 0);
  cek("rantai: lolos monitoring 0", k.lolos_monitoring === 0);
  cek("rantai: perlu perawatan 400", k.perlu_perawatan === 400);
  cek("rantai: siap salur 4.000", k.siap_salur === 4_000);
  cek("rantai: tanpa angka janggal", rantai.janggal.length === 0,
    rantai.janggal.join(" | "));
  cek("rantai: gagal & reject masuk susut",
    rantai.susut.gagalSambung === 1_000 && rantai.susut.reject === 600);
  cek("rantai: tersalur 2.000", rantai.tersalur === 2_000);

  /* 6. Kematian dan mutasi setelah catatan terakhir mengurangi populasi,
     tetapi TIDAK mengubah ember mana pun — keduanya tak punya tahap. */
  const susut = susunKomposisi(
    baris({ jumlah_siap: 5_000, mati: 300, pindah_keluar: 200, pindah_masuk: 50 }),
  );
  cek("susut: ember tetap 5.000", susut.keadaan?.siap_sambung === 5_000);
  cek("susut: hidup 4.550", susut.hidup === 4_550, `dapat ${susut.hidup}`);
  cek("susut: mutasi bersih 150", susut.susut.mutasiBersih === 150);

  /* 6b. Tahap hulu yang MEMANG tidak pernah dicatat bukan kejanggalan.
     Import riwayat milestone mulai di `kesiapan_batang_bawah` tanpa catatan
     `semai`; sebelum syarat "ada hulu" dipasang, 102 dari 260 bedeng di
     database salah ditandai janggal karena ember semai jadi minus. */
  const tanpaSemai = susunKomposisi(baris({ jumlah_siap: 10_000, disambung: 100 }));
  cek("tanpa catatan semai: tidak ditandai janggal", tanpaSemai.janggal.length === 0,
    tanpaSemai.janggal.join(" | "));
  cek("tanpa catatan semai: ember semai 0", tanpaSemai.keadaan?.semai === 0);

  const sambungSaja = susunKomposisi(baris({ disambung: 800 }));
  cek("sambung tanpa kesiapan: tidak janggal", sambungSaja.janggal.length === 0);
  cek("sambung tanpa kesiapan: hidup 800", sambungSaja.hidup === 800);

  /* 6c. TAHAP ANTARA YANG BOLONG.
     Berkas riwayat boleh mencatat semai lalu langsung sambung tanpa kesiapan
     batang bawah. Bila ember hanya dikurangi tahap tepat sesudahnya, ember
     semai tidak pernah terkurangi — yang 100 disambung duduk di ember
     tersambung SEKALIGUS masih terhitung di ember semai, dan bedeng berisi
     5.000 dilaporkan berpopulasi 5.100. */
  const bolong = susunKomposisi(baris({ semai_masuk: 5_000, disambung: 100 }));
  cek("bolong semai->sambung: ember semai 4.900", bolong.keadaan?.semai === 4_900,
    `dapat ${bolong.keadaan?.semai}`);
  cek("bolong semai->sambung: tersambung 100", bolong.keadaan?.tersambung === 100);
  cek("bolong semai->sambung: hidup 5.000 (bukan 5.100)", bolong.hidup === 5_000,
    `dapat ${bolong.hidup}`);
  cek("bolong semai->sambung: tidak janggal", bolong.janggal.length === 0,
    bolong.janggal.join(" | "));

  /* Bolong dua tahap sekaligus: semai lalu langsung monitoring. Yang gagal
     memang hilang dari populasi, yang berhasil pindah ke embernya sendiri. */
  const bolong2 = susunKomposisi(
    baris({ semai_masuk: 5_000, jumlah_berhasil: 4_000, jumlah_gagal: 200 }),
  );
  cek("bolong semai->monitoring: ember semai 800", bolong2.keadaan?.semai === 800,
    `dapat ${bolong2.keadaan?.semai}`);
  cek("bolong semai->monitoring: hidup 4.800", bolong2.hidup === 4_800,
    `dapat ${bolong2.hidup}`);

  /* Bolong di tengah: kesiapan lalu langsung seleksi. */
  const bolong3 = susunKomposisi(
    baris({
      jumlah_siap: 6_000,
      jumlah_layak: 5_000,
      jumlah_perlu_perawatan: 300,
      jumlah_reject: 200,
    }),
  );
  cek("bolong kesiapan->seleksi: siap sambung 500",
    bolong3.keadaan?.siap_sambung === 500, `dapat ${bolong3.keadaan?.siap_sambung}`);
  cek("bolong kesiapan->seleksi: hidup 5.800", bolong3.hidup === 5_800,
    `dapat ${bolong3.hidup}`);

  /* Rantai yang LENGKAP tidak boleh berubah oleh perbaikan di atas. */
  const lengkap = susunKomposisi(
    baris({ semai_masuk: 10_000, jumlah_siap: 9_000, jumlah_belum_siap: 500, disambung: 8_000 }),
  );
  cek("rantai lengkap tetap: semai 500", lengkap.keadaan?.semai === 500);
  cek("rantai lengkap tetap: siap sambung 1.000",
    lengkap.keadaan?.siap_sambung === 1_000);

  /* 6d. KEMATIAN ANTAR-MILESTONE.
     Rekonsiliasi menuntut milestone hilir mencatat angka setelah kematian
     sejak hulunya. Sisa ember hulu karena itu berisi bibit yang sudah mati;
     sebelum perbaikan, semai 100 → mati 10 → kesiapan 90 tampil hidup 100. */
  const antara = susunKomposisi(baris({
    semai_masuk: 100, jumlah_siap: 90, jumlah_belum_siap: 0,
    tgl_semai: "2026-01-01", tgl_kesiapan: "2026-07-01",
    mati_riwayat: JSON.stringify([["2026-03-01", 10]]),
  }));
  cek("antar-milestone: ember semai 0 (bukan 10 bibit mati)", antara.keadaan?.semai === 0,
    `dapat ${antara.keadaan?.semai}`);
  cek("antar-milestone: hidup 90", antara.hidup === 90, `dapat ${antara.hidup}`);
  cek("antar-milestone: kematian terserap 10", antara.susut.kematianTerserap === 10);
  cek("antar-milestone: tanpa kematian belum tercermin", antara.susut.kematianAntara === 0);

  /* Rantai penuh semai → kesiapan → sambung dua tahap → seleksi, dengan
     kematian di tiap ruas dan setelah seleksi. Hidup = layak − mati sesudahnya. */
  const penuhMati = susunKomposisi(baris({
    semai_masuk: 1_000, jumlah_siap: 990, jumlah_belum_siap: 0, disambung: 970,
    jumlah_layak: 940, jumlah_reject: 0,
    tgl_semai: "2026-01-01", tgl_kesiapan: "2026-07-01", tgl_sambung: "2026-08-02",
    tgl_seleksi: "2026-11-10", tgl_terakhir: "2026-11-10", mati: 5,
    mati_riwayat: [["2026-06-20", 10], ["2026-07-15", 20], ["2026-09-01", 30]],
  }));
  cek("rantai bermati: semua ember hulu kosong",
    penuhMati.keadaan?.semai === 0 && penuhMati.keadaan?.siap_sambung === 0 &&
      penuhMati.keadaan?.tersambung === 0,
    JSON.stringify(penuhMati.keadaan));
  cek("rantai bermati: hidup 935", penuhMati.hidup === 935, `dapat ${penuhMati.hidup}`);

  /* Hilir yang TIDAK mengurangkan kematian (data tak seimbang): bibitnya tetap
     mati, jadi populasi tetap berkurang — tidak boleh hilang diam-diam. */
  const takTercermin = susunKomposisi(baris({
    semai_masuk: 100, jumlah_siap: 100, jumlah_belum_siap: 0,
    tgl_semai: "2026-01-01", tgl_kesiapan: "2026-07-01",
    mati_riwayat: [["2026-03-01", 10]],
  }));
  cek("tak tercermin: hidup 90", takTercermin.hidup === 90, `dapat ${takTercermin.hidup}`);
  cek("tak tercermin: dilaporkan sebagai kematian antar-catatan",
    takTercermin.susut.kematianAntara === 10);

  /* Kematian sebelum semai atau di luar ruas mana pun tidak dihitung dua kali. */
  const luarRuas = susunKomposisi(baris({
    semai_masuk: 100, jumlah_siap: 100, tgl_semai: "2026-01-01", tgl_kesiapan: "2026-07-01",
    mati_riwayat: [["2025-12-01", 10]],
  }));
  cek("di luar ruas: tidak mengubah hidup", luarRuas.hidup === 100, `dapat ${luarRuas.hidup}`);

  /* 7. Angka mustahil dilaporkan, bukan disembunyikan. */
  const janggal = susunKomposisi(baris({ jumlah_siap: 100, disambung: 500 }));
  cek("janggal: dijepit ke nol", janggal.keadaan?.siap_sambung === 0);
  cek("janggal: dilaporkan", janggal.janggal.length === 1, janggal.janggal[0]);

  /* 8. Populasi tidak pernah negatif. */
  const habis = susunKomposisi(baris({ jumlah_siap: 100, mati: 5_000 }));
  cek("kematian melebihi isi -> hidup 0", habis.hidup === 0);

  /* 9. Seluruh kunci ember selalu ada, supaya bar tidak pernah bolong. */
  cek(
    "seluruh keadaan terisi kunci",
    KEADAAN.every((x) => typeof sebagian.keadaan?.[x] === "number"),
  );
}

async function bagianB() {
  console.log("\nB. Paritas ke database");
  if (!process.env.DATABASE_URL) {
    console.log("  DILEWATI — DATABASE_URL tidak diset.");
    return;
  }

  let db, komposisiBedeng, komposisiSemuaBedeng, populasiTerkini, bedengTabel;
  try {
    ({ db } = await import("../src/db"));
    ({ komposisiBedeng, komposisiSemuaBedeng } = await import(
      "../src/lib/komposisi-bedeng"
    ));
    ({ populasiTerkini } = await import("../src/lib/milestone"));
    ({ bedeng: bedengTabel } = await import("../src/db/schema"));
    await db.select({ id: bedengTabel.id }).from(bedengTabel).limit(1);
  } catch (e) {
    console.log(`  DILEWATI — database tidak terjangkau (${(e as Error).message}).`);
    return;
  }

  const peta = await komposisiSemuaBedeng!();
  const semua = await db!.select({ id: bedengTabel!.id }).from(bedengTabel!);
  if (semua.length === 0) {
    console.log("  DILEWATI — belum ada bedeng di database.");
    return;
  }

  // Ambil contoh menyebar, bukan 10 pertama: bedeng awal cenderung seragam.
  const langkah = Math.max(1, Math.floor(semua.length / 12));
  const contoh = semua.filter((_, i) => i % langkah === 0).slice(0, 12);

  let bedaKomposisi = 0;
  let bedaPopulasi = 0;
  for (const b of contoh) {
    const satu = await komposisiBedeng!(b.id);
    const himpunan = peta.get(b.id);
    if (JSON.stringify(satu) !== JSON.stringify(himpunan)) bedaKomposisi++;
    const pop = await populasiTerkini!(b.id);
    if (pop !== satu.hidup) bedaPopulasi++;
  }
  cek(
    `komposisiBedeng == komposisiSemuaBedeng (${contoh.length} contoh)`,
    bedaKomposisi === 0,
    `${bedaKomposisi} berbeda`,
  );
  cek(
    "populasiTerkini == komposisi.hidup",
    bedaPopulasi === 0,
    `${bedaPopulasi} berbeda`,
  );

  /* Agregat dashboard wajib sama dengan penjumlahan per bedeng. Kalau tidak,
     dashboard dan halaman bedeng menyebut dua angka untuk hal yang sama. */
  const { komposisiPersemaian, rekapKlonPersemaian } = await import(
    "../src/lib/komposisi-bedeng"
  );
  const agg = await komposisiPersemaian();

  const dariBedeng = Object.fromEntries(KEADAAN.map((k) => [k, 0])) as Record<
    (typeof KEADAAN)[number],
    number
  >;
  let hidupBedeng = 0;
  for (const v of peta.values()) {
    if (!v.keadaan) continue;
    for (const k of KEADAAN) dariBedeng[k] += v.keadaan[k];
    hidupBedeng += v.hidup ?? 0;
  }
  cek(
    "agregat persemaian == jumlah per bedeng",
    KEADAAN.every((k) => agg.keadaan[k] === dariBedeng[k]),
    KEADAAN.filter((k) => agg.keadaan[k] !== dariBedeng[k])
      .map((k) => `${k}: ${agg.keadaan[k]} vs ${dariBedeng[k]}`)
      .join(", "),
  );
  cek("hidup persemaian == jumlah per bedeng", agg.hidup === hidupBedeng,
    `${agg.hidup} vs ${hidupBedeng}`);

  const dariBlok = Object.fromEntries(KEADAAN.map((k) => [k, 0])) as Record<
    (typeof KEADAAN)[number],
    number
  >;
  let hidupBlok = 0;
  let bedengBlok = 0;
  for (const b of agg.perBlok) {
    for (const k of KEADAAN) dariBlok[k] += b.keadaan[k];
    hidupBlok += b.hidup;
    bedengBlok += b.bedeng;
  }
  cek("pecahan per blok == agregat", KEADAAN.every((k) => dariBlok[k] === agg.keadaan[k]));
  cek("hidup per blok == agregat", hidupBlok === agg.hidup, `${hidupBlok} vs ${agg.hidup}`);
  cek(
    "jumlah bedeng per blok == bercatatan + tanpa catatan",
    bedengBlok === agg.bedengBercatatan + agg.bedengTanpaCatatan,
    `${bedengBlok} vs ${agg.bedengBercatatan + agg.bedengTanpaCatatan}`,
  );

  /*
   * Cutoff wajib benar-benar menyaring. Laporan mingguan membekukan angka ini
   * ke snapshot, jadi cutoff yang diam-diam tidak bekerja akan menaruh keadaan
   * hari ini ke dalam laporan pekan lampau — persis kesalahan yang pernah
   * terjadi pada `survivalRate()` karena postgres.js memetakan kolom `date`
   * menjadi objek Date.
   */
  const kosongCut = await komposisiPersemaian("1900-01-01");
  cek(
    "cutoff sangat lampau -> tidak ada bedeng bercatatan",
    kosongCut.bedengBercatatan === 0,
    `${kosongCut.bedengBercatatan} bercatatan`,
  );
  cek(
    "cutoff sangat lampau -> seluruh keadaan nol",
    KEADAAN.every((k) => kosongCut.keadaan[k] === 0),
  );

  const jauhCut = await komposisiPersemaian("2999-12-31");
  cek(
    "cutoff sangat jauh == tanpa cutoff",
    KEADAAN.every((k) => jauhCut.keadaan[k] === agg.keadaan[k]) &&
      jauhCut.hidup === agg.hidup,
    `${jauhCut.hidup} vs ${agg.hidup}`,
  );

  const klonJauh = await rekapKlonPersemaian("2999-12-31");
  const klonKosong = await rekapKlonPersemaian("1900-01-01");
  cek("rekap klon: cutoff lampau -> kosong", klonKosong.length === 0,
    `${klonKosong.length} baris`);
  cek("rekap klon: cutoff jauh -> ada isi", klonJauh.length > 0);

  const berisi = [...peta.values()].filter((x) => x.keadaan !== null);
  const campur = berisi.filter(
    (x) => KEADAAN.filter((y) => x.keadaan![y] > 0).length > 1,
  );
  const adaJanggal = berisi.filter((x) => x.janggal.length > 0);
  console.log(
    `  info: ${berisi.length} bedeng bercatatan, ${campur.length} berisi lebih ` +
      `dari satu keadaan, ${adaJanggal.length} punya angka janggal.`,
  );
}

async function main() {
  await bagianA();
  await bagianB();
  console.log(gagal === 0 ? "\nSEMUA LULUS.\n" : `\n${gagal} GAGAL.\n`);
  process.exit(gagal === 0 ? 0 : 1);
}
main();
