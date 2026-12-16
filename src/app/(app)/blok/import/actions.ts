"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import { batch, bedeng, blok, catatanTahap, masterVarietas } from "@/db/schema";
import { and, eq, inArray, isNull, or, sql } from "drizzle-orm";
import { sesiUntukAksi } from "@/lib/guard";
import { catatDenganUrung, perekam } from "@/lib/urung";
import type { TokenUrung } from "@/lib/hasil-aksi";
import { MAKS_JUMLAH, zTanggalLampau } from "@/lib/validasi";
import { hariIni } from "@/lib/utils";
import {
  CATATAN_IMPORT_BASELINE,
  parseBaseline,
  PENANDA_IMPORT_BASELINE,
  STATUS_VALID,
  type BarisBaseline,
} from "@/lib/excel/baseline";

/**
 * Tahap milestone yang diwakili sebuah status baseline.
 *
 * Menentukan pula ARTI kolom tanggal pada baris itu: `semai` berarti tanggal
 * semai, selebihnya tanggal sambung selesai.
 */
function tahapDariStatus(status: string): "semai" | "sambung" | "seleksi" {
  if (status === "siap_salur" || status === "seleksi") return "seleksi";
  if (status === "tersambung" || status === "pemeliharaan_pasca") return "sambung";
  return "semai";
}

export type BarisPratinjau = BarisBaseline & {
  cocok: boolean;
  bedengId?: number;
  klonId?: number | null;
  /** Bedeng belum ada tetapi bloknya ada — akan DIBUAT saat commit. */
  baru?: boolean;
  blokId?: number;
  peringatan?: string;
};

export type HasilPratinjau = {
  galat?: string;
  baris?: BarisPratinjau[];
  ringkas?: {
    total: number;
    cocok: number;
    baru: number;
    takCocok: number;
    formatSalah: number;
  };
};

/** Tahap 1: unggah + parse + cocokkan ke DB, TANPA menulis apa pun. */
export async function pratinjauImport(
  _prev: HasilPratinjau,
  formData: FormData,
): Promise<HasilPratinjau> {
  try {
    await sesiUntukAksi();
  } catch (e) {
    return { galat: (e as Error).message };
  }

  const file = formData.get("berkas");
  if (!(file instanceof File) || file.size === 0) {
    return { galat: "Pilih berkas Excel terlebih dahulu." };
  }
  if (file.size > 5_000_000) {
    return { galat: "Berkas terlalu besar (maks 5 MB)." };
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  let parsed;
  try {
    parsed = await parseBaseline(buffer);
  } catch {
    return { galat: "Berkas tidak bisa dibaca. Pastikan format .xlsx dan sesuai template." };
  }

  // Muat master untuk pencocokan.
  const [varietasRows, bedengRows, blokRows] = await Promise.all([
    db.select().from(masterVarietas),
    db
      .select({ id: bedeng.id, nomor: bedeng.nomor, kodeBlok: blok.kode })
      .from(bedeng)
      .innerJoin(blok, eq(blok.id, bedeng.blokId)),
    db.select({ id: blok.id, kode: blok.kode }).from(blok),
  ]);

  const petaBedeng = new Map(bedengRows.map((b) => [`${b.kodeBlok}-${b.nomor}`, b.id]));
  const petaBlok = new Map(blokRows.map((b) => [b.kode, b.id]));
  /*
   * Kolom "Klon Entres" menerima varietas batang bawah juga, khusus untuk
   * bedeng SEEDLING (tidak disambung): bibitnya memang varietas batang bawah
   * itu sendiri, mis. F1 Hybrida. Untuk status pasca-sambung ia ditolak di
   * bawah, karena bedeng yang sudah disambung selalu berklon entres.
   */
  const petaKlon = new Map(varietasRows.map((v) => [v.nama.toLowerCase(), v.id]));
  const idBatangBawah = new Set(
    varietasRows.filter((v) => v.tipe === "batang_bawah").map((v) => v.id),
  );

  /**
   * Bedeng yang belum ada TIDAK lagi didiamkan: bila bloknya dikenal, ia
   * ditandai `baru` dan akan dibuat saat commit. Jumlah bedeng sungguhan
   * bersumber dari papan lapangan yang masuk lewat berkas ini (PRD §18.3).
   *
   * Kategori `baru` sengaja dipisah dan ditonjolkan di pratinjau — kalau
   * digabung dengan yang cocok, satu salah ketik di Excel akan diam-diam
   * melahirkan bedeng yang tidak pernah ada di lapangan.
   */
  const baris: BarisPratinjau[] = parsed.valid.map((r) => {
    const kunci = `${r.blok}-${r.nomor}`;
    const bedengId = petaBedeng.get(kunci);
    const blokId = petaBlok.get(r.blok);
    const klonDikenal = r.klon ? petaKlon.get(r.klon.toLowerCase()) ?? null : null;
    const seedlingSalahTahap =
      klonDikenal !== null &&
      idBatangBawah.has(klonDikenal) &&
      tahapDariStatus(r.status) === "sambung";
    const klonId = seedlingSalahTahap ? null : klonDikenal;
    const baru = !bedengId && Boolean(blokId);

    const peringatan = !bedengId && !blokId
      ? `Blok "${r.blok}" tidak ada di master — baris dilewati.`
      : baru
        ? `Bedeng ${kunci} belum ada — AKAN DIBUAT BARU.`
        : seedlingSalahTahap
          ? `"${r.klon}" varietas batang bawah, padahal status ${r.status} berarti sudah disambung — klon akan dikosongkan.`
          : r.klon && klonId === null
            ? `Klon "${r.klon}" tidak dikenal — akan dikosongkan.`
            : undefined;

    return {
      ...r,
      cocok: Boolean(bedengId) || baru,
      bedengId,
      blokId,
      baru,
      klonId,
      peringatan,
    };
  });

  // Baris format-salah dijadikan entri tak-cocok agar operator melihat semuanya.
  for (const g of parsed.galat) {
    baris.push({
      baris: g.baris, blok: "", nomor: "", klon: null, status: "",
      jumlah: null, tanggal: null, cocok: false, peringatan: g.pesan,
    });
  }
  baris.sort((a, b) => a.baris - b.baris);

  return {
    baris,
    ringkas: {
      total: baris.length,
      cocok: baris.filter((b) => b.cocok && !b.baru).length,
      baru: baris.filter((b) => b.baru).length,
      takCocok: parsed.valid.length - baris.filter((b) => b.cocok).length,
      formatSalah: parsed.galat.length,
    },
  };
}

export type HasilCommit = {
  galat?: string;
  sukses?: string;
  peringatan?: string;
  urung?: TokenUrung;
};

/**
 * Payload commit pulang-pergi lewat browser antara pratinjau dan tulis —
 * divalidasi ulang di sini, bukan dipercaya: status dicek terhadap enum,
 * angka dibatasi, dan setiap id dicocokkan ulang ke database di bawah.
 */
const barisCommit = z.object({
  blok: z.string().trim().regex(/^[A-Z0-9]{1,4}$/, "Kode blok tidak sah"),
  nomor: z.string().trim().regex(/^\d{1,4}$/, "Nomor bedeng tidak sah"),
  status: z.enum(STATUS_VALID),
  jumlah: z.number().int().min(0).max(MAKS_JUMLAH).nullable(),
  // Diperiksa ulang dengan aturan form: payload commit datang dari peramban.
  tanggal: zTanggalLampau("Tanggal").nullable(),
  bedengId: z.number().int().positive().optional(),
  klonId: z.number().int().positive().nullable().optional(),
  baru: z.boolean().optional(),
  blokId: z.number().int().positive().optional(),
});

/**
 * Tahap 2: tulis baris yang cocok. IDEMPOTEN — memakai batch baseline
 * berkode deterministik `BL-{blok}{nomor}` yang diperbarui bila sudah ada,
 * dan mengganti catatan baseline bedeng itu, sehingga import berulang tidak
 * menggandakan data (Rencana Fase 2). Semua ditandai sumber_data=baseline.
 */
export async function commitImport(
  _prev: HasilCommit,
  formData: FormData,
): Promise<HasilCommit> {
  let sesi;
  try {
    sesi = await sesiUntukAksi();
  } catch (e) {
    return { galat: (e as Error).message };
  }

  let barisMentah: BarisPratinjau[];
  try {
    barisMentah = JSON.parse(String(formData.get("baris") ?? "[]"));
  } catch {
    return { galat: "Data pratinjau tidak terbaca. Ulangi unggah." };
  }
  if (!Array.isArray(barisMentah)) {
    return { galat: "Data pratinjau tidak terbaca. Ulangi unggah." };
  }

  const terpilih = barisMentah.filter(
    (b) => b?.cocok && (b.bedengId || (b.baru && b.blokId)),
  );
  if (terpilih.length === 0) return { galat: "Tidak ada baris yang cocok untuk disimpan." };

  const divalidasi = z.array(barisCommit).safeParse(terpilih);
  if (!divalidasi.success) {
    return { galat: "Data pratinjau rusak atau kadaluarsa. Ulangi dari langkah unggah." };
  }
  const cocok = divalidasi.data;

  // Cocokkan ulang setiap rujukan ke database — id dari klien bisa basi.
  const idBedeng = cocok.map((r) => r.bedengId).filter((x): x is number => Boolean(x));
  const idBlok = cocok.map((r) => r.blokId).filter((x): x is number => Boolean(x));
  const idKlon = cocok.map((r) => r.klonId).filter((x): x is number => Boolean(x));
  const [adaBedeng, adaBlok, adaKlon] = await Promise.all([
    idBedeng.length
      ? db.select({ id: bedeng.id }).from(bedeng).where(inArray(bedeng.id, idBedeng))
      : [],
    idBlok.length
      ? db.select({ id: blok.id }).from(blok).where(inArray(blok.id, idBlok))
      : [],
    idKlon.length
      ? db
          .select({ id: masterVarietas.id })
          .from(masterVarietas)
          .where(inArray(masterVarietas.id, idKlon))
      : [],
  ]);
  const setBedeng = new Set(adaBedeng.map((r) => r.id));
  const setBlok = new Set(adaBlok.map((r) => r.id));
  const setKlon = new Set(adaKlon.map((r) => r.id));
  for (const r of cocok) {
    const rusak =
      (r.bedengId && !setBedeng.has(r.bedengId)) ||
      (!r.bedengId && r.blokId && !setBlok.has(r.blokId)) ||
      (r.klonId && !setKlon.has(r.klonId));
    if (rusak) {
      return {
        galat:
          "Pratinjau tidak lagi cocok dengan database (data berubah sejak diunggah). " +
          "Ulangi dari langkah unggah.",
      };
    }
  }

  /*
   * Lingkup potret ditarik per BLOK, bukan per bedeng.
   *
   * Import ini melahirkan bedeng baru, dan id baris yang belum ada mustahil
   * dipakai sebagai predikat potret awal. `blok_id` sudah diketahui dari
   * berkasnya dan pasti mencakup baris-baris barunya. Batch dan catatan tahap
   * mengikut lewat subkueri ke bedeng, supaya keduanya ikut terpotret walau
   * bedengnya sendiri baru lahir di tengah proses.
   *
   * Berkas yang menyentuh banyak blok sekaligus akan melewati batas potret,
   * dan undo tidak ditawarkan — lihat BATAS_BARIS_POTRET di lib/urung.ts.
   */
  const blokTerlibat = [...new Set(cocok.map((r) => r.blokId).filter(Boolean))] as number[];
  const dalamBlok = sql`blok_id in (${sql.join(
    blokTerlibat.map((i) => sql`${i}`),
    sql`, `,
  )})`;
  const rekam = perekam(`Import baseline ${cocok.length} baris`, [
    "/blok",
    "/blok/[id]",
    "/blok/[id]/[bedengId]",
    "/dashboard",
  ])
    .lingkup("bedeng", dalamBlok)
    .lingkup("batch", sql`bedeng_awal_id in (select id from bedeng where ${dalamBlok})`)
    .lingkup("catatan_tahap", sql`bedeng_id in (select id from bedeng where ${dalamBlok})`);
  if (blokTerlibat.length > 0) await rekam.awal();

  // Buat lebih dulu bedeng yang belum ada, agar langkah berikutnya bisa
  // memperlakukan semua baris secara seragam.
  let dibuat = 0;
  for (const r of cocok) {
    if (!r.baru || !r.blokId || r.bedengId) continue;
    const [rec] = await db
      .insert(bedeng)
      .values({
        blokId: r.blokId,
        nomor: r.nomor,
        nomorKartu: `KB-${r.blok}-${r.nomor}`,
        status: "kosong",
      })
      // Bila baris yang sama muncul dua kali di berkas, yang kedua diabaikan.
      .onConflictDoNothing()
      .returning({ id: bedeng.id });

    if (rec) {
      r.bedengId = rec.id;
      dibuat++;
    } else {
      const [ada] = await db
        .select({ id: bedeng.id })
        .from(bedeng)
        .where(and(eq(bedeng.blokId, r.blokId), eq(bedeng.nomor, r.nomor)))
        .limit(1);
      r.bedengId = ada?.id;
    }
  }

  let ditulis = 0;
  for (const r of cocok) {
    if (!r.bedengId) continue;
    const bedengId = r.bedengId!;
    const kodeBatch = `BL-${r.blok}${r.nomor}`;

    /*
     * Arti kolom tanggal ditentukan TAHAP baris itu (lihat KOLOM_BASELINE).
     * Untuk baris pra-sambung ia adalah tanggal SEMAI, jadi
     * `tanggalSambungSelesai` sengaja TIDAK disentuh — menuliskan tanggal
     * semai ke sana menandai bedeng "selesai disambung" pada hari ia baru
     * ditanam, dan jendela monitoring H+14 dihitung dari kolom itu.
     */
    const tahap = tahapDariStatus(r.status);
    const sudahDisambung = tahap !== "semai";

    await db
      .update(bedeng)
      .set({
        klonEntresId: r.klonId ?? null,
        status: r.status as typeof bedeng.$inferInsert.status,
        ...(sudahDisambung ? { tanggalSambungSelesai: r.tanggal ?? null } : {}),
      })
      .where(eq(bedeng.id, bedengId));

    /*
     * Upsert batch baseline (idempoten via kode unik).
     *
     * Untuk baris SEMAI, jumlah dan tanggalnya adalah jumlah & tanggal semai
     * yang sesungguhnya, jadi keduanya disimpan ke batch. Sebelumnya
     * `jumlahAwal` selalu null dengan alasan "baseline: jumlah awal semai
     * tidak diketahui" — benar untuk baseline yang masuk sistem di tengah
     * jalan, tetapi keliru saat operator justru sedang memberikan angka semai
     * itu. Akibatnya Survival Rate seluruh bedeng tetap "tidak tersedia"
     * padahal datanya sudah ada.
     *
     * Baris pasca-sambung tidak menyentuh kedua kolom ini: jumlah pada baris
     * itu adalah populasi saat ini, bukan jumlah yang dulu disemai.
     */
    /*
     * `tanggalSemai` boleh diisi untuk SELURUH tahap semai — pada baris
     * pra-sambung, kolom tanggal memang berarti tanggal semai.
     *
     * `jumlahAwal` TIDAK. Ia hanya sah bila statusnya benar-benar `semai`,
     * karena hanya di sana kolom Jumlah berarti "jumlah yang disemai". Pada
     * `pemeliharaan_awal` atau `siap_sambung`, angka itu adalah populasi SAAT
     * INI — sudah dikurangi kematian sebelumnya. Memakainya sebagai penyebut
     * membuat Survival Rate tampil ~100% untuk bedeng yang sesungguhnya sudah
     * menyusut: kesalahan yang mengarah ke angka terlalu bagus, arah paling
     * berbahaya untuk laporan ke PPK.
     *
     * `tahapDariStatus` juga memetakan `tersalur` ke tahap semai; syarat
     * status eksplisit ini sekaligus menjaganya dari ikut mengisi jumlah awal.
     */
    const nilaiSemai =
      tahap === "semai"
        ? {
            tanggalSemai: r.tanggal ?? null,
            ...(r.status === "semai" ? { jumlahAwal: r.jumlah ?? null } : {}),
          }
        : null;

    const [batchAda] = await db.select().from(batch).where(eq(batch.kode, kodeBatch)).limit(1);
    let batchId: number;
    if (batchAda) {
      batchId = batchAda.id;
      // Import ulang harus ikut membetulkan angkanya, bukan hanya yang pertama.
      if (nilaiSemai) await db.update(batch).set(nilaiSemai).where(eq(batch.id, batchId));
    } else {
      const [baru] = await db
        .insert(batch)
        .values({
          kode: kodeBatch,
          bedengAwalId: bedengId,
          ...(nilaiSemai ?? { jumlahAwal: null }),
          sumberData: "baseline",
        })
        .returning({ id: batch.id });
      batchId = baru.id;
    }

    /*
     * Ganti HANYA potret milik import baseline, bukan seluruh catatan baseline
     * bedeng ini.
     *
     * Dulu penghapusannya menyapu semua baris ber-`sumber_data = baseline`,
     * yang benar selama import baseline satu-satunya penulisnya. Sejak ada
     * Import riwayat milestone — yang juga menulis catatan baseline karena
     * memang produksi sebelum sistem ada — sapuan itu akan menghapus riwayat
     * yang baru saja susah payah dimasukkan operator. Penanda `nomorForm`
     * membatasi penghapusan pada baris yang memang dibuat di sini; kolom itu
     * kosong pada potret baseline (tidak ada form kertasnya), jadi memakainya
     * tidak menutupi informasi apa pun dan asal-usulnya justru jadi terbaca.
     */
    await db
      .delete(catatanTahap)
      .where(
        and(
          eq(catatanTahap.bedengId, bedengId),
          eq(catatanTahap.sumberData, "baseline"),
          or(
            eq(catatanTahap.nomorForm, PENANDA_IMPORT_BASELINE),
            /*
             * Baris WARISAN: potret yang ditulis sebelum penanda ada, jadi
             * nomorForm-nya kosong. Tanpa cabang ini, database yang sudah
             * pernah menjalankan import baseline berhenti idempoten — import
             * ulang menumpuk alih-alih menimpa, dan `uji-import` tidak
             * menangkapnya karena kedua commit di satu jalan sama-sama
             * memakai kode baru.
             */
            and(
              isNull(catatanTahap.nomorForm),
              eq(catatanTahap.catatan, CATATAN_IMPORT_BASELINE),
            ),
          ),
        ),
      );

    if (r.jumlah !== null) {
      await db.insert(catatanTahap).values({
        bedengId,
        batchId,
        tahap,
        // hariIni() memakai tanggal setempat (WITA), bukan UTC — baris baseline
        // tanpa tanggal sambung tidak boleh distempel tanggal kemarin.
        tanggalAktivitas: r.tanggal ?? hariIni(),
        jumlahMasuk: r.jumlah,
        /*
         * Kolom jumlah per tahap harus ikut diisi, bukan hanya `jumlahMasuk`.
         * Populasi dan komposisi membaca kolom yang BERBEDA untuk tiap tahap
         * (lihat `hitungKeluar` dan `komposisi-bedeng.ts`): sambung dibaca dari
         * `jumlahDisambung`, seleksi dari `jumlahLayak`. Dulu hanya seleksi yang
         * diisi, sehingga bedeng baseline berstatus `tersambung` masuk dengan
         * `jumlahDisambung` kosong dan populasinya terbaca "belum diketahui"
         * padahal jumlahnya jelas tertulis di berkas import.
         */
        ...(tahap === "sambung" ? { jumlahDisambung: r.jumlah } : {}),
        ...(tahap === "seleksi" ? { jumlahLayak: r.jumlah } : {}),
        klonEntresId: r.klonId ?? null,
        sumberData: "baseline",
        nomorForm: PENANDA_IMPORT_BASELINE,
        catatan: CATATAN_IMPORT_BASELINE,
        createdBy: sesi.userId,
      });
    }
    ditulis++;
  }

  if (blokTerlibat.length > 0) await rekam.akhir();
  const urung = await catatDenganUrung(
    sesi,
    "impor",
    "bedeng",
    null,
    `Import baseline ${ditulis} bedeng (${dibuat} dibuat baru)`,
    rekam,
  );
  revalidatePath("/blok");
  revalidatePath("/blok/[id]", "page");
  return {
    urung,
    sukses:
      `${ditulis} bedeng berhasil diperbarui dari data baseline` +
      (dibuat > 0 ? `, termasuk ${dibuat} bedeng yang baru dibuat.` : "."),
    peringatan: urung
      ? undefined
      : "Berkas ini terlalu besar untuk direkam, jadi tidak bisa diurungkan sekali tekan.",
  };
}
