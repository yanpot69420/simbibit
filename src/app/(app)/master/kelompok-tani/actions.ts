"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import { kelompokTani } from "@/db/schema";
import { eq } from "drizzle-orm";
import { sesiUntukAksi } from "@/lib/guard";
import { rekamAksi } from "@/lib/urung";
import type { HasilAksi, TokenUrung } from "@/lib/hasil-aksi";
import { idSah } from "@/lib/validasi";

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

export type HasilForm = { galat?: string; sukses?: string; urung?: TokenUrung };

const JALUR = ["/master/kelompok-tani"];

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

  const label = `${id ? "Ubah" : "Tambah"} kelompok "${nilai.nama}"`;
  const { urung } = await rekamAksi(
    sesi,
    { aksi: id ? "ubah" : "buat", tabel: "kelompok_tani", label, jalur: JALUR },
    async () => {
      if (id) {
        await db.update(kelompokTani).set(nilai).where(eq(kelompokTani.id, id));
        return id;
      }
      const [baru] = await db.insert(kelompokTani).values(nilai).returning();
      return baru.id;
    },
  );

  revalidatePath("/master/kelompok-tani");
  return { sukses: `${label} tersimpan.`, urung };
}

export async function hapusKelompok(
  _prev: HasilAksi,
  formData: FormData,
): Promise<HasilForm> {
  let sesi;
  try {
    sesi = await sesiUntukAksi();
  } catch (e) {
    return { galat: (e as Error).message };
  }

  const id = idSah(formData.get("id")) ?? NaN;
  if (!Number.isInteger(id)) return { galat: "Kelompok tidak sah." };

  const [row] = await db.select().from(kelompokTani).where(eq(kelompokTani.id, id)).limit(1);
  if (!row) return { galat: "Kelompok tidak ditemukan." };

  const { urung } = await rekamAksi(
    sesi,
    { aksi: "hapus", tabel: "kelompok_tani", label: `Hapus kelompok "${row.nama}"`, jalur: JALUR },
    async () => {
      await db.delete(kelompokTani).where(eq(kelompokTani.id, id));
      return id;
    },
  );

  revalidatePath("/master/kelompok-tani");
  return { sukses: `Kelompok "${row.nama}" dihapus.`, urung };
}
