/**
 * Uji `lib/bedeng-terpakai` terhadap database sungguhan — MEMBUTUHKAN data
 * (jalankan `npm run db:seed-realistis` lebih dulu bila database masih kosong):
 *
 *   npx tsx --conditions=react-server scripts/uji-bedeng-terpakai.ts
 *
 * Kenapa uji ini ada. Versi pertama helper itu memakai `${bedeng.id}` di dalam
 * template `sql` pada `db.select`. Drizzle merendernya sebagai `"id"` polos,
 * sehingga subkueri korelasinya berbunyi `where bedeng_awal_id = "id"` — yang
 * di dalam subkueri menunjuk kolom milik tabel yang sedang dihitung, bukan
 * bedeng di baris luar. Postgres menerimanya tanpa keluhan dan menjawab NOL
 * untuk semuanya, sehingga SETIAP bedeng tampak belum terpakai dan layar
 * menawarkan penghapusan massal atas bedeng yang penuh riwayat produksi.
 *
 * Tidak ada typecheck, lint, atau build yang bisa menangkap kegagalan seperti
 * itu: kuerinya sah, tipenya benar, dan galatnya nihil. Hanya membandingkan
 * hasilnya dengan kenyataan yang bisa. Karena itu uji ini membandingkan helper
 * dengan SQL yang ditulis terpisah, untuk SELURUH bedeng, bukan sampel.
 *
 * HANYA MEMBACA — tidak menulis apa pun.
 */
import "dotenv/config";
import { db } from "../src/db";
import { sql } from "drizzle-orm";
import {
  rincianPakaiBedeng,
  teksPakai,
  totalPakai,
} from "../src/lib/bedeng-terpakai";

type BarisAcuan = {
  id: number;
  batch: number;
  tahap: number;
  kematian: number;
  mutasi: number;
  muatan: number;
  alokasi: number;
};

let gagal = 0;
function periksa(nama: string, syarat: boolean, detail = "") {
  if (syarat) console.log(`  ok    ${nama}`);
  else {
    gagal++;
    console.log(`  GAGAL ${nama}${detail ? ` — ${detail}` : ""}`);
  }
}

async function main() {
  // Acuan ditulis ulang di sini dengan alias tabel yang berbeda (`b`), supaya
  // ia tidak bisa gagal dengan cara yang sama seperti kode yang diuji.
  const acuan = (await db.execute(sql`
    select
      b.id,
      (select count(*) from batch             where bedeng_awal_id = b.id)::int  batch,
      (select count(*) from catatan_tahap     where bedeng_id      = b.id)::int  tahap,
      (select count(*) from kematian_bibit    where bedeng_id      = b.id)::int  kematian,
      (select count(*) from perpindahan_bibit
         where bedeng_asal_id = b.id or bedeng_tujuan_id = b.id)::int            mutasi,
      (select count(*) from trip_muatan       where bedeng_id      = b.id)::int  muatan,
      (select count(*) from alokasi_bast      where bedeng_id      = b.id)::int  alokasi
    from bedeng b
    order by b.id
  `)) as unknown as BarisAcuan[];

  if (acuan.length === 0) {
    console.log("LEWAT — tidak ada bedeng di database.");
    process.exit(0);
  }

  const ids = acuan.map((r) => Number(r.id));
  const peta = await rincianPakaiBedeng(ids);

  console.log(`Membandingkan ${ids.length} bedeng dengan hitungan SQL terpisah.`);
  periksa("peta memuat seluruh id yang diminta", peta.size === ids.length,
    `${peta.size} vs ${ids.length}`);

  let beda = 0;
  const contohBeda: string[] = [];
  for (const r of acuan) {
    const p = peta.get(Number(r.id))!;
    const cocok =
      p.batch === Number(r.batch) &&
      p.tahap === Number(r.tahap) &&
      p.kematian === Number(r.kematian) &&
      p.mutasi === Number(r.mutasi) &&
      p.muatan === Number(r.muatan) &&
      p.alokasi === Number(r.alokasi);
    if (!cocok) {
      beda++;
      if (contohBeda.length < 3) {
        contohBeda.push(
          `#${r.id}: helper {${teksPakai(p) || "kosong"}} vs SQL {batch ${r.batch}, tahap ${r.tahap}, kematian ${r.kematian}, mutasi ${r.mutasi}, muatan ${r.muatan}, alokasi ${r.alokasi}}`,
        );
      }
    }
  }
  periksa("setiap rincian per bedeng cocok", beda === 0,
    `${beda} bedeng berbeda. ${contohBeda.join(" | ")}`);

  const terpakaiHelper = ids.filter((i) => totalPakai(peta.get(i)!) > 0).length;
  const terpakaiAcuan = acuan.filter(
    (r) =>
      Number(r.batch) + Number(r.tahap) + Number(r.kematian) +
      Number(r.mutasi) + Number(r.muatan) + Number(r.alokasi) > 0,
  ).length;
  periksa(
    `jumlah bedeng terpakai cocok (${terpakaiHelper})`,
    terpakaiHelper === terpakaiAcuan,
    `helper ${terpakaiHelper} vs SQL ${terpakaiAcuan}`,
  );

  // Penjaga utama: bila SEMUA bedeng dilaporkan bebas padahal databasenya
  // berisi produksi, helper-nya pasti salah korelasi — persis bug yang dulu.
  const [adaProduksi] = await db.execute(
    sql`select count(*)::int n from catatan_tahap`,
  );
  const punyaData = Number((adaProduksi as { n: number }).n) > 0;
  periksa(
    "tidak melaporkan seluruh bedeng bebas padahal ada data produksi",
    !punyaData || terpakaiHelper > 0,
    "seluruh bedeng dilaporkan belum terpakai — korelasi subkueri putus",
  );

  // Peta harus tetap utuh untuk id yang tidak ada di tabel.
  const petaHantu = await rincianPakaiBedeng([-1, -2]);
  periksa(
    "id yang tidak ada tetap terpetakan sebagai nol",
    petaHantu.size === 2 && totalPakai(petaHantu.get(-1)!) === 0,
  );
  periksa("daftar id kosong menghasilkan peta kosong",
    (await rincianPakaiBedeng([])).size === 0);

  console.log(`\n${gagal === 0 ? "SEMUA LULUS" : `${gagal} PERIKSAAN GAGAL`}`);
  process.exit(gagal > 0 ? 1 : 0);
}

main();
