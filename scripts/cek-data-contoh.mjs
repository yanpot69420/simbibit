/**
 * Periksa apakah DATA KARANGAN pernah masuk ke database yang sedang dituju.
 *
 *   node scripts/cek-data-contoh.mjs
 *
 * HANYA MEMBACA. Tidak menulis, tidak menghapus, tidak mengubah apa pun —
 * jadi aman dijalankan langsung di produksi, dan memang untuk itu ia dibuat.
 *
 * Kenapa perlu: sebelum ada pengaman di `src/db/contoh.ts` dan
 * `src/db/seed-realistis.ts`, kedua skrip itu menulis ke DATABASE_URL apa pun
 * yang kebetulan terpasang. Bila salah satunya pernah dijalankan sementara
 * .env masih menunjuk produksi, ada BAST karangan berstatus "terbit" di sana —
 * dan BAST terbit ikut dijumlahkan sebagai realisasi penyaluran pada laporan
 * ke PPK. Skrip ini menyebutkan apa yang ditemukan; penghapusannya tidak
 * dikerjakan otomatis karena menghapus BAST adalah keputusan yang harus
 * diambil sadar (nomor BAST tidak boleh didaur ulang — PRD §7).
 *
 * Ditulis sebagai .mjs polos yang hanya memakai dependency PRODUKSI, dengan
 * alasan sama seperti migrate.mjs: tsx tidak ikut ke image.
 */

import postgres from "postgres";
import { muatEnv, urlDatabase, hostDari } from "./lingkungan.mjs";

muatEnv();
const url = urlDatabase();
const sql = postgres(url, { max: 1 });

/** Penanda khas data karangan. Bukan tebakan: diambil dari kedua skrip demo. */
const BAST_CONTOH = "001/BAST-BNS/VIII/2026";
const PIHAK_CONTOH = "Reyhan Ahmad";
const KELOMPOK_DEMO = [
  "Mekar Jaya", "Sumber Rejeki", "Tani Makmur", "Harapan Baru",
  "Cahaya Tani", "Subur Makmur", "Bina Usaha", "Karya Bersama",
  "Tunas Harapan",
];

let temuan = 0;
const lapor = (judul, baris) => {
  temuan++;
  console.log(`\n  [!] ${judul}`);
  baris.forEach((b) => console.log(`      ${b}`));
};

console.log(`Memeriksa data contoh di ${hostDari(url)}…`);
console.log("─".repeat(60));

try {
  /* --- 1. BAST karangan dari src/db/contoh.ts --- */
  // `tanggal::text` — postgres.js menerjemahkan kolom `date` menjadi objek
  // Date, yang tercetak sebagai "Tue Aug 11 2026 08:00:00 GMT+0800 (...)".
  // Yang dibutuhkan di laporan sesingkat ini adalah tanggalnya saja.
  const bastContoh = await sql`
    select id, nomor, tanggal::text tanggal, status, total_jumlah, pihak_pertama_nama
    from bast
    where nomor = ${BAST_CONTOH} or pihak_pertama_nama = ${PIHAK_CONTOH}`;

  if (bastContoh.length > 0) {
    lapor(
      `${bastContoh.length} BAST bertanda data contoh`,
      bastContoh.map(
        (b) =>
          `#${b.id} ${b.nomor} · ${b.tanggal} · ${b.status} · ` +
          `${Number(b.total_jumlah).toLocaleString("id-ID")} bibit · ${b.pihak_pertama_nama ?? "—"}`,
      ),
    );
    const terbit = bastContoh.filter((b) => b.status === "terbit");
    if (terbit.length > 0) {
      const jml = terbit.reduce((s, b) => s + Number(b.total_jumlah), 0);
      console.log(
        `      -> ${terbit.length} di antaranya BERSTATUS TERBIT dan menambah ` +
          `${jml.toLocaleString("id-ID")} bibit ke realisasi penyaluran.`,
      );
    }
  }

  /* --- 2. Kelompok tani karangan --- */
  const kelompok = await sql`
    select k.id, k.nama, k.ketua, k.kabupaten, k.target_alokasi,
      (select count(*)::int from bast b where b.kelompok_tani_id = k.id) jml_bast,
      (select count(*)::int from trip t where t.kelompok_tani_id = k.id) jml_trip
    from kelompok_tani k
    where k.nama in ${sql(KELOMPOK_DEMO)}
    order by k.nama`;

  if (kelompok.length > 0) {
    lapor(
      `${kelompok.length} kelompok tani bernama sama dengan data contoh`,
      kelompok.map(
        (k) =>
          `#${k.id} ${k.nama} (ketua ${k.ketua}) · target ` +
          `${Number(k.target_alokasi).toLocaleString("id-ID")} · ` +
          `${k.jml_bast} BAST, ${k.jml_trip} trip`,
      ),
    );
    console.log(
      "      -> Nama bisa saja kebetulan sama dengan kelompok sungguhan.",
    );
    console.log(
      "         Cocokkan ketua & desanya dengan CPCL sebelum menyimpulkan.",
    );
  }

  /* --- 3. Bedeng tanpa papan lapangan (sisa seed placeholder) --- */
  const [yatim] = await sql`
    select count(*)::int n from bedeng b
    where not exists (select 1 from batch             where bedeng_awal_id = b.id)
      and not exists (select 1 from catatan_tahap     where bedeng_id      = b.id)
      and not exists (select 1 from kematian_bibit    where bedeng_id      = b.id)
      and not exists (select 1 from perpindahan_bibit where bedeng_asal_id = b.id or bedeng_tujuan_id = b.id)
      and not exists (select 1 from trip_muatan       where bedeng_id      = b.id)
      and not exists (select 1 from alokasi_bast      where bedeng_id      = b.id)`;

  if (yatim.n > 0) {
    lapor(`${yatim.n} bedeng belum punya data sama sekali`, [
      "Seed memakai pembagian sementara 6x38 + 2x37 (PRD §18.3). Bedeng yang",
      "tidak ada papannya di lapangan tetap tinggal setelah import baseline.",
      "Hapus lewat Master data -> Blok -> pilih blok -> Hapus bedeng.",
      "Catatan: bedeng yang memang belum ditanami juga ikut terhitung di sini.",
    ]);
  }

  console.log("\n" + "─".repeat(60));
  if (temuan === 0) {
    console.log("Bersih. Tidak ada penanda data contoh yang ditemukan.");
  } else {
    console.log(
      `${temuan} hal perlu diperiksa. Tidak ada yang diubah oleh skrip ini.`,
    );
  }
} catch (e) {
  // Sertakan `code`: galat koneksi postgres.js sering ber-message kosong,
  // dan "GAGAL memeriksa:" tanpa keterangan apa pun tidak menolong siapa pun.
  console.error("\nGAGAL memeriksa:");
  console.error(
    [e?.code, e instanceof Error ? e.message : String(e)]
      .filter(Boolean)
      .join(" — ") || "galat tidak dikenal",
  );
  process.exitCode = 1;
} finally {
  await sql.end();
}
