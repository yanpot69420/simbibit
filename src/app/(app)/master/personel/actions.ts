"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import { masterPersonel } from "@/db/schema";
import { eq } from "drizzle-orm";
import { sesiUntukAksi } from "@/lib/guard";
import { rekamAksi } from "@/lib/urung";
import type { HasilAksi, TokenUrung } from "@/lib/hasil-aksi";
import { idSah } from "@/lib/validasi";

const skema = z.object({
  nama: z.string().trim().min(1, "Nama wajib diisi"),
  jabatan: z.enum(["manager", "supervisor", "petugas_sambung"]),
  blokId: z.coerce.number().int().optional(),
});

export type HasilForm = { galat?: string; sukses?: string; urung?: TokenUrung };

const JALUR = ["/master/personel"];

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

  // Id kosong = tambah baru. Id yang ada tetapi tidak sah DITOLAK: dulu "abc"
  // menjadi NaN yang dianggap kosong, sehingga form ubah diam-diam MENAMBAH baris.
  const idMentah = formData.get("id");
  const id = idMentah ? idSah(idMentah) : null;
  if (idMentah && id === null) return { galat: "Personel tidak sah." };
  const label = `${id ? "Ubah" : "Tambah"} personel "${nilai.nama}"`;

  /*
   * Lingkup potretnya SELURUH tabel, bukan `id = ...` (itu bawaan
   * `rekamAksi`). Untuk baris baru idnya belum ada saat potret pertama
   * diambil, sehingga predikat ber-id tidak akan pernah menangkapnya. Tabel
   * personel hanya berisi puluhan baris, jadi memotretnya utuh jauh lebih
   * murah daripada mesin yang harus menebak.
   */
  const { urung } = await rekamAksi(
    sesi,
    { aksi: id ? "ubah" : "buat", tabel: "master_personel", label, jalur: JALUR },
    async () => {
      if (id) {
        await db.update(masterPersonel).set(nilai).where(eq(masterPersonel.id, id));
        return id;
      }
      const [baru] = await db.insert(masterPersonel).values(nilai).returning();
      return baru.id;
    },
  );

  revalidatePath("/master/personel");
  return { sukses: `${label} tersimpan.`, urung };
}

export async function hapusPersonel(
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
  if (!Number.isInteger(id)) return { galat: "Personel tidak sah." };

  const [row] = await db
    .select()
    .from(masterPersonel)
    .where(eq(masterPersonel.id, id))
    .limit(1);
  if (!row) return { galat: "Personel tidak ditemukan." };

  const { urung } = await rekamAksi(
    sesi,
    { aksi: "hapus", tabel: "master_personel", label: `Hapus personel "${row.nama}"`, jalur: JALUR },
    async () => {
      await db.delete(masterPersonel).where(eq(masterPersonel.id, id));
      return id;
    },
  );

  revalidatePath("/master/personel");
  return { sukses: `Personel "${row.nama}" dihapus.`, urung };
}
