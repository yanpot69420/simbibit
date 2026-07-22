"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { sesiUntukAksi } from "@/lib/guard";
import { db } from "@/db";
import { armada } from "@/db/schema";
import { eq } from "drizzle-orm";
import { catatAudit } from "@/lib/audit";

/**
 * Tambah armada. PRD S1 menyebut 5 truk, tetapi jumlah armada bisa berubah
 * (sewa tambahan saat puncak salur), jadi tidak dikunci di seed.
 */
const skemaTambah = z.object({
  kode: z.string().trim().min(1, "Kode armada wajib diisi").max(16),
  nomorPolisi: z.string().trim().max(16).optional(),
  kapasitas: z.coerce.number().int().positive("Kapasitas harus lebih dari nol"),
});

export type HasilArmada = { galat?: string; sukses?: string };

export async function tambahArmada(
  _prev: HasilArmada,
  formData: FormData,
): Promise<HasilArmada> {
  let sesi;
  try {
    sesi = await sesiUntukAksi();
  } catch (e) {
    return { galat: (e as Error).message };
  }

  const parsed = skemaTambah.safeParse({
    kode: formData.get("kode"),
    nomorPolisi: formData.get("nomorPolisi") || undefined,
    kapasitas: formData.get("kapasitas") || 8000,
  });
  if (!parsed.success) {
    return { galat: parsed.error.issues[0]?.message ?? "Isian tidak sah" };
  }
  const d = parsed.data;

  const [ada] = await db
    .select({ id: armada.id })
    .from(armada)
    .where(eq(armada.kode, d.kode))
    .limit(1);
  if (ada) return { galat: `Armada dengan kode "${d.kode}" sudah ada.` };

  const [rec] = await db
    .insert(armada)
    .values({
      kode: d.kode,
      nomorPolisi: d.nomorPolisi || null,
      kapasitas: d.kapasitas,
    })
    .returning({ id: armada.id });

  await catatAudit(sesi, "buat", "armada", rec.id, `Tambah armada ${d.kode}`);
  revalidatePath("/master/armada");
  return { sukses: `Armada ${d.kode} ditambahkan.` };
}

/**
 * Nonaktifkan / aktifkan armada. Bukan penghapusan: trip merujuk `armadaId`,
 * dan surat jalan yang sudah tercetak harus tetap bisa ditelusuri.
 */
export async function ubahAktifArmada(formData: FormData): Promise<void> {
  const sesi = await sesiUntukAksi();
  const id = Number(formData.get("id"));
  const jadikanAktif = String(formData.get("aktif")) === "true";
  if (!Number.isInteger(id)) return;

  await db.update(armada).set({ aktif: jadikanAktif }).where(eq(armada.id, id));
  await catatAudit(
    sesi,
    "ubah",
    "armada",
    id,
    `${jadikanAktif ? "Aktifkan" : "Nonaktifkan"} armada #${id}`,
  );
  revalidatePath("/master/armada");
}

export async function simpanNopol(formData: FormData) {
  const sesi = await sesiUntukAksi();
  const id = Number(formData.get("id"));
  const nomorPolisi = String(formData.get("nomorPolisi") ?? "").trim();
  if (!Number.isInteger(id)) return;
  await db.update(armada).set({ nomorPolisi: nomorPolisi || null }).where(eq(armada.id, id));
  await catatAudit(sesi, "ubah", "armada", id, `Ubah nomor polisi armada #${id}`);
  revalidatePath("/master/armada");
}
