"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import { penerimaanBenih } from "@/db/schema";
import { eq } from "drizzle-orm";
import { sesiUntukAksi } from "@/lib/guard";
import { rekamAksi } from "@/lib/urung";
import type { HasilAksi, TokenUrung } from "@/lib/hasil-aksi";
import { galatIndeksUnik } from "@/lib/galat-db";

const skema = z.object({
  nomorDO: z.string().trim().min(1, "Nomor DO wajib diisi"),
  tanggalTerima: z.string().min(1, "Tanggal terima wajib diisi"),
  pemasok: z.string().trim().optional(),
  varietasId: z.coerce.number().int().optional(),
  jumlahPesan: z.coerce.number().int().min(0),
  refraksi: z.coerce.number().int().min(0),
  jumlahDiterima: z.coerce.number().int().min(1, "Jumlah diterima wajib > 0"),
  nomorForm: z.string().trim().optional(),
  catatan: z.string().trim().optional(),
});

export type HasilForm = { galat?: string; sukses?: string; urung?: TokenUrung };

const JALUR = ["/master/penerimaan-benih"];

export async function simpanPenerimaan(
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
    nomorDO: formData.get("nomorDO"),
    tanggalTerima: formData.get("tanggalTerima"),
    pemasok: formData.get("pemasok") || undefined,
    varietasId: formData.get("varietasId") || undefined,
    jumlahPesan: formData.get("jumlahPesan") || 0,
    refraksi: formData.get("refraksi") || 0,
    jumlahDiterima: formData.get("jumlahDiterima"),
    nomorForm: formData.get("nomorForm") || undefined,
    catatan: formData.get("catatan") || undefined,
  });
  if (!parsed.success) {
    return { galat: parsed.error.issues[0]?.message ?? "Isian tidak sah" };
  }

  const nilai = { ...parsed.data, varietasId: parsed.data.varietasId ?? null };
  const id = formData.get("id") ? Number(formData.get("id")) : null;

  const label = `${id ? "Ubah" : "Tambah"} DO ${nilai.nomorDO}`;
  let urung;
  try {
    ({ urung } = await rekamAksi(
      sesi,
      { aksi: id ? "ubah" : "buat", tabel: "penerimaan_benih", label, jalur: JALUR },
      async () => {
        if (id) {
          await db.update(penerimaanBenih).set(nilai).where(eq(penerimaanBenih.id, id));
          return id;
        }
        const [baru] = await db.insert(penerimaanBenih).values(nilai).returning();
        return baru.id;
      },
    ));
  } catch (e) {
    // Nomor DO unik — tangkap pelanggaran agar pesannya jelas.
    if (galatIndeksUnik(e, "penerimaan_do_idx")) {
      return { galat: `Nomor DO "${nilai.nomorDO}" sudah terdaftar.` };
    }
    throw e;
  }

  revalidatePath("/master/penerimaan-benih");
  return { sukses: `${label} tersimpan.`, urung };
}

export async function hapusPenerimaan(
  _prev: HasilAksi,
  formData: FormData,
): Promise<HasilForm> {
  let sesi;
  try {
    sesi = await sesiUntukAksi();
  } catch (e) {
    return { galat: (e as Error).message };
  }

  const id = Number(formData.get("id"));
  if (!Number.isInteger(id)) return { galat: "Penerimaan tidak sah." };

  const [row] = await db
    .select()
    .from(penerimaanBenih)
    .where(eq(penerimaanBenih.id, id))
    .limit(1);
  if (!row) return { galat: "Penerimaan tidak ditemukan." };

  const { urung } = await rekamAksi(
    sesi,
    { aksi: "hapus", tabel: "penerimaan_benih", label: `Hapus DO ${row.nomorDO}`, jalur: JALUR },
    async () => {
      await db.delete(penerimaanBenih).where(eq(penerimaanBenih.id, id));
      return id;
    },
  );

  revalidatePath("/master/penerimaan-benih");
  return { sukses: `DO ${row.nomorDO} dihapus.`, urung };
}
