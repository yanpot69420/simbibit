"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import { masterPersonel } from "@/db/schema";
import { eq } from "drizzle-orm";
import { sesiUntukAksi } from "@/lib/guard";
import { catatAudit } from "@/lib/audit";

const skema = z.object({
  nama: z.string().trim().min(1, "Nama wajib diisi"),
  jabatan: z.enum(["manager", "supervisor", "petugas_sambung"]),
  blokId: z.coerce.number().int().optional(),
});

export type HasilForm = { galat?: string; sukses?: boolean };

export async function simpanPersonel(
  _prev: HasilForm,
  formData: FormData,
): Promise<HasilForm> {
  let sesi;
  try {
    sesi = await sesiUntukAksi();
  } catch (e) {
    return { galat: (e as Error).message };
  }

  const parsed = skema.safeParse({
    nama: formData.get("nama"),
    jabatan: formData.get("jabatan"),
    blokId: formData.get("blokId") || undefined,
  });
  if (!parsed.success) {
    return { galat: parsed.error.issues[0]?.message ?? "Isian tidak sah" };
  }

  // Blok tanggung jawab hanya relevan untuk supervisor.
  const nilai = {
    nama: parsed.data.nama,
    jabatan: parsed.data.jabatan,
    blokId: parsed.data.jabatan === "supervisor" ? parsed.data.blokId ?? null : null,
  };

  const id = formData.get("id") ? Number(formData.get("id")) : null;
  if (id) {
    await db.update(masterPersonel).set(nilai).where(eq(masterPersonel.id, id));
    await catatAudit(sesi, "ubah", "master_personel", id, `Ubah personel "${nilai.nama}"`);
  } else {
    const [baru] = await db.insert(masterPersonel).values(nilai).returning();
    await catatAudit(sesi, "buat", "master_personel", baru.id, `Tambah personel "${nilai.nama}"`);
  }

  revalidatePath("/master/personel");
  return { sukses: true };
}

export async function hapusPersonel(formData: FormData) {
  const sesi = await sesiUntukAksi();
  const id = Number(formData.get("id"));
  if (!Number.isInteger(id)) return;
  const [row] = await db.select().from(masterPersonel).where(eq(masterPersonel.id, id)).limit(1);
  await db.delete(masterPersonel).where(eq(masterPersonel.id, id));
  await catatAudit(sesi, "hapus", "master_personel", id, `Hapus personel "${row?.nama ?? id}"`);
  revalidatePath("/master/personel");
}
