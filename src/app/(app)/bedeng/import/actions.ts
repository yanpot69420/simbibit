"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { batch, bedeng, blok, catatanTahap, masterVarietas } from "@/db/schema";
import { and, eq } from "drizzle-orm";
import { sesiUntukAksi } from "@/lib/guard";
import { catatAudit } from "@/lib/audit";
import { parseBaseline, type BarisBaseline } from "@/lib/excel/baseline";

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
  const petaKlon = new Map(
    varietasRows
      .filter((v) => v.tipe === "entres")
      .map((v) => [v.nama.toLowerCase(), v.id]),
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
    const klonId = r.klon ? petaKlon.get(r.klon.toLowerCase()) ?? null : null;
    const baru = !bedengId && Boolean(blokId);

    const peringatan = !bedengId && !blokId
      ? `Blok "${r.blok}" tidak ada di master — baris dilewati.`
      : baru
        ? `Bedeng ${kunci} belum ada — AKAN DIBUAT BARU.`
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
      jumlah: null, tanggalSambung: null, cocok: false, peringatan: g.pesan,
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

export type HasilCommit = { galat?: string; sukses?: string };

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

  let baris: BarisPratinjau[];
  try {
    baris = JSON.parse(String(formData.get("baris") ?? "[]"));
  } catch {
    return { galat: "Data pratinjau tidak terbaca. Ulangi unggah." };
  }

  const cocok = baris.filter((b) => b.cocok && (b.bedengId || (b.baru && b.blokId)));
  if (cocok.length === 0) return { galat: "Tidak ada baris yang cocok untuk disimpan." };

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

    // Perbarui master bedeng.
    await db
      .update(bedeng)
      .set({
        klonEntresId: r.klonId ?? null,
        status: r.status as typeof bedeng.$inferInsert.status,
        tanggalSambungSelesai: r.tanggalSambung ?? null,
      })
      .where(eq(bedeng.id, bedengId));

    // Upsert batch baseline (idempoten via kode unik).
    const [batchAda] = await db.select().from(batch).where(eq(batch.kode, kodeBatch)).limit(1);
    let batchId: number;
    if (batchAda) {
      batchId = batchAda.id;
    } else {
      const [baru] = await db
        .insert(batch)
        .values({
          kode: kodeBatch,
          bedengAwalId: bedengId,
          jumlahAwal: null, // baseline: jumlah awal semai tidak diketahui
          sumberData: "baseline",
        })
        .returning({ id: batch.id });
      batchId = baru.id;
    }

    // Ganti catatan baseline bedeng ini (hapus lama, tulis satu baru).
    await db
      .delete(catatanTahap)
      .where(and(eq(catatanTahap.bedengId, bedengId), eq(catatanTahap.sumberData, "baseline")));

    // Petakan status bedeng ke tahap milestone yang relevan untuk snapshot jumlah.
    const tahap = r.status === "siap_salur" || r.status === "seleksi"
      ? "seleksi"
      : r.status === "tersambung" || r.status === "pemeliharaan_pasca"
        ? "sambung"
        : "semai";

    if (r.jumlah !== null) {
      await db.insert(catatanTahap).values({
        bedengId,
        batchId,
        tahap,
        tanggalAktivitas: r.tanggalSambung ?? new Date().toISOString().slice(0, 10),
        jumlahMasuk: r.jumlah,
        ...(tahap === "seleksi" ? { jumlahLayak: r.jumlah } : {}),
        klonEntresId: r.klonId ?? null,
        sumberData: "baseline",
        catatan: "Entri baseline (produksi berjalan sebelum sistem).",
        createdBy: sesi.userId,
      });
    }
    ditulis++;
  }

  await catatAudit(
    sesi,
    "impor",
    "bedeng",
    null,
    `Import baseline ${ditulis} bedeng (${dibuat} dibuat baru)`,
  );
  revalidatePath("/bedeng");
  return {
    sukses:
      `${ditulis} bedeng berhasil diperbarui dari data baseline` +
      (dibuat > 0 ? `, termasuk ${dibuat} bedeng yang baru dibuat.` : "."),
  };
}
