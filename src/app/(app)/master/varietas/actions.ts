"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import { masterVarietas } from "@/db/schema";
import { sesiUntukAksi } from "@/lib/guard";
import { catatAudit } from "@/lib/audit";

const skema = z.object({
  nama: z.string().trim().min(1, "Nama varietas wajib diisi"),
  tipe: z.enum(["batang_bawah", "entres"]),
  keterangan: z.string().trim().optional(),
});

export type HasilForm = { galat?: string; sukses?: boolean };

export async function tambahVarietas(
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
    tipe: formData.get("tipe"),
    keterangan: formData.get("keterangan") || undefined,
  });
  if (!parsed.success) {
    return { galat: parsed.error.issues[0]?.message ?? "Isian tidak sah" };
  }

  try {
    const [baru] = await db.insert(masterVarietas).values(parsed.data).returning();
    await catatAudit(sesi, "buat", "master_varietas", baru.id, `Tambah varietas "${parsed.data.nama}"`);
  } catch (e) {
    if (String(e).includes("varietas_nama_idx")) {
      return { galat: `Varietas "${parsed.data.nama}" sudah ada.` };
    }
    throw e;
  }

  revalidatePath("/master/varietas");
  return { sukses: true };
}
