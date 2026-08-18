"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import { catatanTahap, koreksi } from "@/db/schema";
import { eq } from "drizzle-orm";
import { sesiUntukAksi } from "@/lib/guard";
import { catatAudit } from "@/lib/audit";
import { hitungUlangSelisih, KOLOM_KOREKSI, type KolomKoreksi } from "@/lib/koreksi";
import { MAKS_JUMLAH, PESAN_MAKS } from "@/lib/validasi";
import { hariIni, selisihHari, tanggalLokal } from "@/lib/utils";

/**
 * Koreksi angka sebuah milestone dengan alasan wajib (PRD A1).
 * Kontrolnya visibilitas: koreksi tercatat permanen dan tampil di laporan
 * rekonsiliasi. Aturan 3 hari (D14) berlaku untuk data ber-form; data
 * baseline dikecualikan. Lewat 3 hari tetap boleh, hanya ditandai di alasan.
 */
const koreksiSkema = z.object({
  catatanId: z.coerce.number().int().positive(),
  kolom: z.enum(["jumlahMasuk", "jumlahDisambung", "jumlahBerhasil", "jumlahLayak", "jumlahMatiGagal"]),
  nilaiBaru: z.coerce.number().int().min(0).max(MAKS_JUMLAH, PESAN_MAKS),
  alasan: z.string().trim().min(3, "Alasan wajib diisi"),
});

export type HasilKoreksi = { galat?: string; sukses?: string };

export async function koreksiAngka(
  _prev: HasilKoreksi,
  formData: FormData,
): Promise<HasilKoreksi> {
  let sesi;
  try {
    sesi = await sesiUntukAksi();
  } catch (e) {
    return { galat: (e as Error).message };
  }

  const parsed = koreksiSkema.safeParse({
    catatanId: formData.get("catatanId"),
    kolom: formData.get("kolom"),
    nilaiBaru: formData.get("nilaiBaru"),
    alasan: formData.get("alasan"),
  });
  if (!parsed.success) {
    return { galat: parsed.error.issues[0]?.message ?? "Isian tidak sah" };
  }
  const { catatanId, kolom, nilaiBaru, alasan } = parsed.data;

  const [rec] = await db.select().from(catatanTahap).where(eq(catatanTahap.id, catatanId)).limit(1);
  if (!rec) return { galat: "Catatan tidak ditemukan." };

  const nilaiLama = rec[kolom as KolomKoreksi] as number | null;

  // Aturan 3 hari untuk data ber-form (baseline dikecualikan).
  let catatanTerlambat = "";
  if (rec.sumberData === "form") {
    // Tanggal setempat di kedua sisi: batas 3 hari harus dihitung menurut
    // kalender operator, bukan kalender UTC yang tertinggal 8 jam darinya.
    const umur = selisihHari(tanggalLokal(rec.createdAt), hariIni());
    if (umur > 3) catatanTerlambat = ` [koreksi terlambat: ${umur} hari sejak input]`;
  }

  await db.update(catatanTahap).set({ [kolom]: nilaiBaru }).where(eq(catatanTahap.id, catatanId));

  await db.insert(koreksi).values({
    tabel: "catatan_tahap",
    recordId: catatanId,
    kolom,
    nilaiLama: nilaiLama === null ? null : String(nilaiLama),
    nilaiBaru: String(nilaiBaru),
    alasan: alasan + catatanTerlambat,
    userId: sesi.userId,
  });

  const seimbang = await hitungUlangSelisih(catatanId);
  await catatAudit(
    sesi, "koreksi", "catatan_tahap", catatanId,
    `Koreksi ${KOLOM_KOREKSI[kolom as KolomKoreksi]} ${nilaiLama} → ${nilaiBaru}: ${alasan}`,
  );
  revalidatePath(`/bedeng/${rec.bedengId}`);
  return {
    sukses: seimbang
      ? "Koreksi tersimpan. Jumlah kini seimbang — flag selisih dihapus."
      : "Koreksi tersimpan. Masih ada selisih.",
  };
}

/**
 * Menjelaskan selisih tanpa mengubah angka (penyesuaian resmi PRD A1):
 * mengakui selisih dengan alasan, menghapus flag. Tercatat di koreksi & audit.
 */
const jelaskanSkema = z.object({
  catatanId: z.coerce.number().int().positive(),
  alasan: z.string().trim().min(3, "Alasan wajib diisi"),
});

export async function jelaskanSelisih(
  _prev: HasilKoreksi,
  formData: FormData,
): Promise<HasilKoreksi> {
  let sesi;
  try {
    sesi = await sesiUntukAksi();
  } catch (e) {
    return { galat: (e as Error).message };
  }

  const parsed = jelaskanSkema.safeParse({
    catatanId: formData.get("catatanId"),
    alasan: formData.get("alasan"),
  });
  if (!parsed.success) {
    return { galat: parsed.error.issues[0]?.message ?? "Isian tidak sah" };
  }
  const { catatanId, alasan } = parsed.data;

  const [rec] = await db.select().from(catatanTahap).where(eq(catatanTahap.id, catatanId)).limit(1);
  if (!rec) return { galat: "Catatan tidak ditemukan." };

  await db.update(catatanTahap).set({ selisihBelumDijelaskan: false }).where(eq(catatanTahap.id, catatanId));
  await db.insert(koreksi).values({
    tabel: "catatan_tahap",
    recordId: catatanId,
    kolom: "(penjelasan selisih)",
    nilaiLama: String(rec.jumlahMasuk ?? ""),
    nilaiBaru: String(rec.jumlahMasuk ?? ""),
    alasan,
    userId: sesi.userId,
  });
  await catatAudit(sesi, "koreksi", "catatan_tahap", catatanId, `Jelaskan selisih: ${alasan}`);
  revalidatePath(`/bedeng/${rec.bedengId}`);
  return { sukses: "Selisih dijelaskan dan diakui. Flag dihapus; penjelasan tercatat di laporan rekonsiliasi." };
}
