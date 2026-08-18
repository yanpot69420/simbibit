/**
 * Dua jebakan pada import baseline yang tidak terlihat dari typecheck maupun
 * tampilan — MEMBUTUHKAN database:
 *
 *   npx tsx --conditions=react-server scripts/uji-import-baseline-semai.ts
 *
 * 1. IDEMPOTEN TERMASUK BARIS WARISAN. Potret yang ditulis sebelum penanda
 *    `nomorForm` ada punya nomorForm kosong. Penghapusan yang hanya mencari
 *    penanda melewatinya, sehingga import ulang MENUMPUK alih-alih menimpa —
 *    di database mana pun yang sudah pernah dipakai. `uji-import` tidak
 *    menangkap ini karena kedua commit di satu jalan sama-sama memakai kode
 *    baru; jebakannya hanya muncul pada data yang sudah ada sebelumnya.
 *
 * 2. `jumlahAwal` HANYA UNTUK STATUS `semai`. `tahapDariStatus` memetakan
 *    lima status ke tahap semai, tetapi kolom Jumlah hanya berarti "jumlah
 *    disemai" pada status `semai`. Pada `pemeliharaan_awal` ia populasi SAAT
 *    INI — memakainya sebagai penyebut Survival Rate membuat bedeng yang sudah
 *    menyusut tampil ~100% hidup.
 *
 * Skrip ini menulis lalu membersihkan jejaknya sendiri.
 */
import "dotenv/config";
import { db } from "../src/db";
import { batch, bedeng, blok, catatanTahap } from "../src/db/schema";
import { and, eq, isNull, or, sql } from "drizzle-orm";
import {
  CATATAN_IMPORT_BASELINE,
  PENANDA_IMPORT_BASELINE,
} from "../src/lib/excel/baseline";

let gagal = 0;
function periksa(nama: string, syarat: boolean, detail = "") {
  if (syarat) console.log(`  ok    ${nama}`);
  else {
    gagal++;
    console.log(`  GAGAL ${nama}${detail ? ` — ${detail}` : ""}`);
  }
}

const hitungBaseline = async (id: number) => {
  const [r] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(catatanTahap)
    .where(and(eq(catatanTahap.bedengId, id), eq(catatanTahap.sumberData, "baseline")));
  return Number(r.n);
};

/** Kueri penghapusan milik commitImport, disalin persis. */
const hapusPotret = (bedengId: number) =>
  db
    .delete(catatanTahap)
    .where(
      and(
        eq(catatanTahap.bedengId, bedengId),
        eq(catatanTahap.sumberData, "baseline"),
        or(
          eq(catatanTahap.nomorForm, PENANDA_IMPORT_BASELINE),
          and(
            isNull(catatanTahap.nomorForm),
            eq(catatanTahap.catatan, CATATAN_IMPORT_BASELINE),
          ),
        ),
      ),
    );

async function bedengUji(kodeBlok: string, nomor: string) {
  const [bl] = await db.select().from(blok).where(eq(blok.kode, kodeBlok)).limit(1);
  const [bd] = await db
    .select()
    .from(bedeng)
    .where(and(eq(bedeng.blokId, bl.id), eq(bedeng.nomor, nomor)))
    .limit(1);
  return bd;
}

async function main() {
  console.log("1. IDEMPOTEN TERMASUK BARIS WARISAN");
  const bd = await bedengUji("C", "21");
  await hapusPotret(bd.id);
  const awal = await hitungBaseline(bd.id);

  // Persis bentuk yang ditulis commitImport VERSI LAMA: nomorForm kosong.
  await db.insert(catatanTahap).values({
    bedengId: bd.id,
    tahap: "semai",
    tanggalAktivitas: "2026-01-05",
    jumlahMasuk: 5000,
    sumberData: "baseline",
    catatan: CATATAN_IMPORT_BASELINE,
  });
  periksa("baris warisan tersisip", (await hitungBaseline(bd.id)) === awal + 1);

  await hapusPotret(bd.id);
  periksa(
    "penghapusan menjangkau baris warisan (tidak menumpuk saat import ulang)",
    (await hitungBaseline(bd.id)) === awal,
    `tersisa ${await hitungBaseline(bd.id)}, harusnya ${awal}`,
  );

  // Baris ber-penanda juga tetap terhapus.
  await db.insert(catatanTahap).values({
    bedengId: bd.id,
    tahap: "semai",
    tanggalAktivitas: "2026-01-05",
    jumlahMasuk: 5000,
    sumberData: "baseline",
    nomorForm: PENANDA_IMPORT_BASELINE,
    catatan: CATATAN_IMPORT_BASELINE,
  });
  await hapusPotret(bd.id);
  periksa("baris ber-penanda tetap terhapus", (await hitungBaseline(bd.id)) === awal);

  // Catatan baseline MILIK ORANG LAIN (mis. import riwayat milestone) selamat.
  await db.insert(catatanTahap).values({
    bedengId: bd.id,
    tahap: "sambung",
    tanggalAktivitas: "2026-06-01",
    jumlahDisambung: 4800,
    sumberData: "baseline",
    nomorForm: "KB-C-21 / Sambung",
    catatan: "__uji-baseline__",
  });
  await hapusPotret(bd.id);
  periksa("riwayat milestone tidak ikut tersapu", (await hitungBaseline(bd.id)) === awal + 1);
  await db
    .delete(catatanTahap)
    .where(and(eq(catatanTahap.bedengId, bd.id), eq(catatanTahap.catatan, "__uji-baseline__")));

  console.log("\n2. jumlahAwal HANYA UNTUK STATUS semai");
  /** Cerminan syarat di commitImport. */
  const nilaiSemai = (status: string, jumlah: number, tanggal: string) => {
    const tahap =
      status === "siap_salur" || status === "seleksi"
        ? "seleksi"
        : status === "tersambung" || status === "pemeliharaan_pasca"
          ? "sambung"
          : "semai";
    if (tahap !== "semai") return null;
    return {
      tanggalSemai: tanggal,
      ...(status === "semai" ? { jumlahAwal: jumlah } : {}),
    } as { tanggalSemai: string; jumlahAwal?: number };
  };

  const a = nilaiSemai("semai", 5000, "2026-01-05");
  periksa("status semai -> jumlahAwal terisi", a?.jumlahAwal === 5000);
  periksa("status semai -> tanggalSemai terisi", a?.tanggalSemai === "2026-01-05");

  for (const st of ["pemeliharaan_awal", "siap_sambung", "kosong", "tersalur"]) {
    const v = nilaiSemai(st, 5000, "2026-01-05");
    periksa(
      `status ${st} -> jumlahAwal TIDAK diisi (angkanya populasi kini, bukan semai)`,
      v !== null && v.jumlahAwal === undefined,
    );
  }
  for (const st of ["tersambung", "seleksi", "siap_salur"]) {
    periksa(`status ${st} -> tidak menyentuh batch sama sekali`, nilaiSemai(st, 1, "2026-01-05") === null);
  }

  // Pastikan syarat itu benar-benar berpengaruh pada batch.
  const kode = `BL-C21`;
  await db.delete(batch).where(eq(batch.kode, kode));
  const v = nilaiSemai("pemeliharaan_awal", 5000, "2026-01-05");
  await db.insert(batch).values({
    kode,
    bedengAwalId: bd.id,
    sumberData: "baseline",
    ...(v ?? {}),
  });
  const [bt] = await db.select().from(batch).where(eq(batch.kode, kode)).limit(1);
  periksa(
    "batch pemeliharaan_awal: tanggalSemai terisi, jumlahAwal tetap null",
    bt.tanggalSemai === "2026-01-05" && bt.jumlahAwal === null,
    `jumlahAwal=${bt.jumlahAwal} tanggalSemai=${bt.tanggalSemai}`,
  );
  await db.delete(batch).where(eq(batch.kode, kode));

  console.log(`\n${gagal === 0 ? "SEMUA LULUS" : `${gagal} PERIKSAAN GAGAL`}`);
  process.exit(gagal > 0 ? 1 : 0);
}

main();
