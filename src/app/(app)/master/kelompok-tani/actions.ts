"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import { kelompokTani } from "@/db/schema";
import { eq } from "drizzle-orm";
import { sesiUntukAksi } from "@/lib/guard";
import { catatAudit } from "@/lib/audit";

const skema = z.object({
  nama: z.string().trim().min(1, "Nama kelompok wajib diisi"),
  ketua: z.string().trim().min(1, "Nama ketua wajib diisi"),
  desa: z.string().trim().optional(),
  kecamatan: z.string().trim().optional(),
  kabupaten: z.enum(["buton_utara", "buton", "kabaena"]),
  targetAlokasi: z.coerce.number().int().min(0, "Target tidak boleh negatif"),
  terkunci: z.coerce.boolean().optional(),
  catatan: z.string().trim().optional(),
});

export type HasilForm = { galat?: string; sukses?: boolean };

function baca(formData: FormData) {
  return skema.safeParse({
    nama: formData.get("nama"),
    ketua: formData.get("ketua"),
    desa: formData.get("desa") || undefined,
    kecamatan: formData.get("kecamatan") || undefined,
    kabupaten: formData.get("kabupaten"),
    targetAlokasi: formData.get("targetAlokasi") || 0,
    terkunci: formData.get("terkunci") === "on",
    catatan: formData.get("catatan") || undefined,
  });
}

export async function simpanKelompok(
  _prev: HasilForm,
  formData: FormData,
): Promise<HasilForm> {
  let sesi;
  try {
    sesi = await sesiUntukAksi();
  } catch (e) {
    return { galat: (e as Error).message };
  }

  const parsed = baca(formData);
  if (!parsed.success) {
    return { galat: parsed.error.issues[0]?.message ?? "Isian tidak sah" };
  }

  const idRaw = formData.get("id");
  const id = idRaw ? Number(idRaw) : null;
  const nilai = parsed.data;

  if (id) {
    await db.update(kelompokTani).set(nilai).where(eq(kelompokTani.id, id));
    await catatAudit(sesi, "ubah", "kelompok_tani", id, `Ubah kelompok "${nilai.nama}"`);
  } else {
    const [baru] = await db.insert(kelompokTani).values(nilai).returning();
    await catatAudit(sesi, "buat", "kelompok_tani", baru.id, `Tambah kelompok "${nilai.nama}"`);
  }

  revalidatePath("/master/kelompok-tani");
  return { sukses: true };
}

export async function hapusKelompok(formData: FormData) {
  const sesi = await sesiUntukAksi();
  const id = Number(formData.get("id"));
  if (!Number.isInteger(id)) return;

  const [row] = await db.select().from(kelompokTani).where(eq(kelompokTani.id, id)).limit(1);
  await db.delete(kelompokTani).where(eq(kelompokTani.id, id));
  await catatAudit(sesi, "hapus", "kelompok_tani", id, `Hapus kelompok "${row?.nama ?? id}"`);
  revalidatePath("/master/kelompok-tani");
}
