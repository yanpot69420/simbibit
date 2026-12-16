"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import { bedeng, catatanTahap, koreksi, masterVarietas } from "@/db/schema";
import { and, eq, sql } from "drizzle-orm";
import { sesiUntukAksi } from "@/lib/guard";
import { catatDenganUrung, perekam } from "@/lib/urung";
import type { TokenUrung } from "@/lib/hasil-aksi";

/**
 * Mengganti klon entres sebuah bedeng, dengan alasan yang tercatat permanen.
 *
 * Kenapa ada. Form milestone kini MENOLAK catatan sambung yang klonnya berbeda
 * dari klon bedeng — invariant PRD §7.1 (satu bedeng satu klon) yang sudah
 * lama ditegakkan pada mutasi, tetapi dulu bisa ditembus diam-diam lewat
 * dropdown pada form sambung. Menutup celah itu tanpa menyediakan jalur
 * perbaikan akan membuat bedeng yang klonnya SALAH tercatat terkunci selamanya,
 * karena `KOLOM_KOREKSI` hanya mencakup kolom angka.
 *
 * Jalur ini karena itu bukan kelonggaran, melainkan syarat agar penutupan celah
 * tadi tidak merugikan operator: perubahannya tetap terjadi, hanya kini
 * menuntut alasan dan meninggalkan jejak (PRD A1 — kontrolnya visibilitas,
 * bukan larangan).
 *
 * Catatan sambung yang sudah ada IKUT diperbarui. Bila hanya `bedeng` yang
 * diubah, kartu Rekap klon entres akan terus menampilkan klon lama sementara
 * kartu identitas menampilkan yang baru — dua kebenaran untuk hal yang sama,
 * dan yang paling menyesatkan justru pada bedeng yang baru saja dibetulkan.
 */
const skema = z.object({
  bedengId: z.coerce.number().int().positive(),
  klonEntresId: z.coerce.number().int().positive("Klon entres wajib dipilih"),
  // Sepuluh karakter, sama dengan buka kunci laporan dan bukan tiga seperti
  // koreksi angka: ini mengubah IDENTITAS bedeng, dan alasannya adalah
  // satu-satunya keterangan kenapa riwayat sambungnya ikut berubah.
  alasan: z
    .string()
    .trim()
    .min(10, "Alasan wajib diisi, minimal 10 karakter — ia tercatat permanen."),
});

export type HasilGantiKlon = { galat?: string; sukses?: string; urung?: TokenUrung };

export async function gantiKlonBedeng(
  _prev: HasilGantiKlon,
  formData: FormData,
): Promise<HasilGantiKlon> {
  let sesi;
  try {
    sesi = await sesiUntukAksi();
  } catch (e) {
    return { galat: (e as Error).message };
  }

  const parsed = skema.safeParse({
    bedengId: formData.get("bedengId"),
    klonEntresId: formData.get("klonEntresId"),
    alasan: formData.get("alasan"),
  });
  if (!parsed.success) {
    return { galat: parsed.error.issues[0]?.message ?? "Isian tidak sah" };
  }
  const d = parsed.data;

  const [bd] = await db.select().from(bedeng).where(eq(bedeng.id, d.bedengId)).limit(1);
  if (!bd) return { galat: "Bedeng tidak ditemukan." };
  if (!bd.aktif) {
    return { galat: "Bedeng ini nonaktif — riwayatnya dibekukan. Aktifkan kembali dahulu." };
  }

  const [klonBaru] = await db
    .select({ id: masterVarietas.id, nama: masterVarietas.nama, tipe: masterVarietas.tipe })
    .from(masterVarietas)
    .where(eq(masterVarietas.id, d.klonEntresId))
    .limit(1);
  if (!klonBaru) {
    return { galat: "Varietas tidak dikenal. Muat ulang halaman lalu pilih lagi." };
  }
  // Varietas batang bawah hanya sah untuk bedeng SEEDLING. Bedeng yang punya
  // catatan sambung pasti berklon entres — menimpanya dengan batang bawah
  // akan menulis F1 Hybrida ke catatan sambungnya di bawah.
  if (klonBaru.tipe === "batang_bawah") {
    const [{ n }] = await db
      .select({ n: sql<number>`count(*)::int` })
      .from(catatanTahap)
      .where(and(eq(catatanTahap.bedengId, d.bedengId), eq(catatanTahap.tahap, "sambung")));
    if (n > 0) {
      return {
        galat: `${klonBaru.nama} varietas batang bawah — hanya untuk bedeng seedling. Bedeng ini punya ${n} catatan sambung, jadi harus berklon entres.`,
      };
    }
  }
  if (bd.klonEntresId === d.klonEntresId) {
    return { galat: `Bedeng ini sudah berklon ${klonBaru.nama} — tidak ada yang perlu diubah.` };
  }

  let namaLama: string | null = null;
  if (bd.klonEntresId !== null) {
    const [lama] = await db
      .select({ nama: masterVarietas.nama })
      .from(masterVarietas)
      .where(eq(masterVarietas.id, bd.klonEntresId))
      .limit(1);
    namaLama = lama?.nama ?? null;
  }

  /*
   * Lingkupnya SELURUH catatan tahap bedeng ini, bukan hanya yang bertahap
   * sambung. Predikat potret dinilai dua kali dengan bunyi yang sama, dan
   * membatasinya ke `tahap = 'sambung'` tidak salah — hanya lebih rapuh
   * terhadap perubahan berikutnya di fungsi ini. Satu bedeng punya belasan
   * catatan; memotret semuanya tidak terasa.
   */
  const rekam = perekam(`Ganti klon entres bedeng #${d.bedengId}`, [
    "/blok",
    "/blok/[id]",
    "/blok/[id]/[bedengId]",
    "/laporan/rekonsiliasi",
  ])
    .lingkup("bedeng", sql`id = ${d.bedengId}`)
    .lingkup("catatan_tahap", sql`bedeng_id = ${d.bedengId}`)
    .lingkup("koreksi", sql`tabel = 'bedeng' and record_id = ${d.bedengId}`);
  await rekam.awal();

  // Catatan sambung ikut diperbarui agar rekap klon tidak berselisih dengan
  // identitas bedeng. Jumlahnya dilaporkan supaya cakupan perubahan terbaca.
  const catatanDiubah = await db
    .update(catatanTahap)
    .set({ klonEntresId: d.klonEntresId })
    .where(and(eq(catatanTahap.bedengId, d.bedengId), eq(catatanTahap.tahap, "sambung")))
    .returning({ id: catatanTahap.id });

  await db
    .update(bedeng)
    .set({ klonEntresId: d.klonEntresId })
    .where(eq(bedeng.id, d.bedengId));

  const ringkas =
    `${namaLama ?? "(belum berklon)"} → ${klonBaru.nama}` +
    (catatanDiubah.length > 0
      ? `; ${catatanDiubah.length} catatan sambung ikut diperbarui`
      : "");

  await db.insert(koreksi).values({
    tabel: "bedeng",
    recordId: d.bedengId,
    kolom: "klonEntresId",
    nilaiLama: namaLama,
    nilaiBaru: klonBaru.nama,
    alasan: `${d.alasan} [${ringkas}]`,
    userId: sesi.userId,
  });

  await rekam.akhir();
  const urung = await catatDenganUrung(
    sesi,
    "koreksi",
    "bedeng",
    d.bedengId,
    `Ganti klon entres bedeng #${d.bedengId}: ${ringkas}. Alasan: ${d.alasan}`,
    rekam,
  );

  revalidatePath("/blok/[id]/[bedengId]", "page");
  revalidatePath("/blok/[id]", "page");
  revalidatePath("/blok");

  return {
    urung,
    sukses:
      `Klon entres diubah: ${ringkas}. ` +
      `Perubahan ini tercatat permanen di laporan rekonsiliasi dan audit log.`,
  };
}
