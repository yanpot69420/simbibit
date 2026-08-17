/**
 * Membuktikan `ringkasSemuaBedeng()` menjawab persis sama dengan
 * `populasiTerkini()` — MEMBUTUHKAN database berisi data:
 *
 *   npx tsx --conditions=react-server scripts/uji-ringkas-bedeng.ts
 *
 * Kenapa uji ini ada. Populasi kini dihitung di DUA tempat dengan cara
 * berbeda: `populasiTerkini()` satu kueri per bedeng untuk halaman detail, dan
 * `ringkasSemuaBedeng()` satu kueri himpunan untuk daftar. Keduanya harus
 * menjawab sama. Kalau tidak, operator melihat satu bedeng bernilai 6.400 di
 * daftar dan 6.362 saat dibuka — dan tidak punya cara tahu mana yang benar.
 * Perbedaan seperti itu tidak akan ketahuan dari typecheck maupun tampilan.
 *
 * HANYA MEMBACA.
 */
import "dotenv/config";
import { db } from "../src/db";
import { sql } from "drizzle-orm";
import { populasiTerkini } from "../src/lib/milestone";
import { ringkasSemuaBedeng } from "../src/lib/ringkas-bedeng";

let gagal = 0;
function periksa(nama: string, syarat: boolean, detail = "") {
  if (syarat) console.log(`  ok    ${nama}`);
  else {
    gagal++;
    console.log(`  GAGAL ${nama}${detail ? ` — ${detail}` : ""}`);
  }
}

async function main() {
  const peta = await ringkasSemuaBedeng();
  const semua = (await db.execute(
    sql`select id from bedeng order by id`,
  )) as unknown as { id: number }[];

  periksa(
    `peta memuat seluruh ${semua.length} bedeng`,
    peta.size === semua.length,
    `${peta.size} vs ${semua.length}`,
  );

  /*
   * Dibandingkan untuk SETIAP bedeng, bukan sampel: bedeng yang punya mutasi
   * atau kematian sesudah milestone terakhir justru yang paling mungkin
   * berbeda, dan jumlahnya sedikit — sampel acak gampang melewatkannya.
   */
  let beda = 0;
  const contoh: string[] = [];
  for (const { id } of semua) {
    const acuan = await populasiTerkini(Number(id));
    const ringkas = peta.get(Number(id))!.populasi;
    if (acuan !== ringkas) {
      beda++;
      if (contoh.length < 5) {
        contoh.push(`#${id}: daftar ${ringkas} vs detail ${acuan}`);
      }
    }
  }
  periksa(
    "populasi tiap bedeng sama dengan halaman detail",
    beda === 0,
    `${beda} bedeng berbeda. ${contoh.join(" | ")}`,
  );

  const berangka = [...peta.values()].filter((r) => r.populasi !== null);
  const total = berangka.reduce((s, r) => s + (r.populasi ?? 0), 0);
  periksa(
    "ada bedeng yang populasinya terhitung",
    berangka.length > 0,
    "seluruh bedeng null — kueri kemungkinan tidak berkorelasi",
  );
  periksa("populasi tidak pernah negatif", berangka.every((r) => (r.populasi ?? 0) >= 0));

  const selisih = [...peta.values()].filter((r) => r.adaSelisih).length;
  const [acuanSelisih] = await db.execute(
    sql`select count(distinct bedeng_id)::int n from catatan_tahap where selisih_belum_dijelaskan`,
  );
  periksa(
    `penanda selisih cocok (${selisih})`,
    selisih === Number((acuanSelisih as { n: number }).n),
    `ringkas ${selisih} vs SQL ${(acuanSelisih as { n: number }).n}`,
  );

  console.log(
    `\n   ${berangka.length} bedeng berangka · total ${total.toLocaleString("id-ID")} bibit · ` +
      `${peta.size - berangka.length} belum diketahui · ${selisih} berselisih`,
  );
  console.log(`\n${gagal === 0 ? "SEMUA LULUS" : `${gagal} PERIKSAAN GAGAL`}`);
  process.exit(gagal > 0 ? 1 : 0);
}

main();
