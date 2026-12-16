"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { sesiUntukAksi } from "@/lib/guard";
import { db } from "@/db";
import { armada } from "@/db/schema";
import { eq } from "drizzle-orm";
import { rekamAksi } from "@/lib/urung";
import type { HasilAksi, TokenUrung } from "@/lib/hasil-aksi";
import { idSah } from "@/lib/validasi";
import { galatIndeksUnik } from "@/lib/galat-db";

/**
 * Tambah armada. PRD S1 menyebut 5 truk, tetapi jumlah armada bisa berubah
 * (sewa tambahan saat puncak salur), jadi tidak dikunci di seed.
 */
const skemaTambah = z.object({
  kode: z.string().trim().min(1, "Kode armada wajib diisi").max(16),
  nomorPolisi: z.string().trim().max(16).optional(),
  kapasitas: z.coerce.number().int().positive("Kapasitas harus lebih dari nol"),
});

export type HasilArmada = { galat?: string; sukses?: string; urung?: TokenUrung };

const JALUR = ["/master/armada"];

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

  let urung: TokenUrung | undefined;
  try {
    ({ urung } = await rekamAksi(
      sesi,
      { aksi: "buat", tabel: "armada", label: `Tambah armada ${d.kode}`, jalur: JALUR },
      async () => {
        const [rec] = await db
          .insert(armada)
          .values({
            kode: d.kode,
            nomorPolisi: d.nomorPolisi || null,
            kapasitas: d.kapasitas,
          })
          .returning({ id: armada.id });
        return rec.id;
      },
    ));
  } catch (e) {
    // Kiriman bersamaan lolos pemeriksaan di atas lalu menabrak indeks unik.
    if (galatIndeksUnik(e, "armada_kode_idx")) {
      return { galat: `Armada dengan kode "${d.kode}" sudah ada.` };
    }
    throw e;
  }

  revalidatePath("/master/armada");
  return { sukses: `Armada ${d.kode} ditambahkan.`, urung };
}

/**
 * Nonaktifkan / aktifkan armada. Bukan penghapusan: trip merujuk `armadaId`,
 * dan surat jalan yang sudah tercetak harus tetap bisa ditelusuri.
 */
export async function ubahAktifArmada(
  _prev: HasilAksi,
  formData: FormData,
): Promise<HasilArmada> {
  let sesi;
  try {
    sesi = await sesiUntukAksi();
  } catch (e) {
    return { galat: (e as Error).message };
  }

  const id = idSah(formData.get("id")) ?? NaN;
  const jadikanAktif = String(formData.get("aktif")) === "true";
  if (!Number.isInteger(id)) return { galat: "Armada tidak sah." };

  const [row] = await db.select().from(armada).where(eq(armada.id, id)).limit(1);
  if (!row) return { galat: "Armada tidak ditemukan." };

  const kerja = jadikanAktif ? "Aktifkan" : "Nonaktifkan";
  const { urung } = await rekamAksi(
    sesi,
    { aksi: "ubah", tabel: "armada", label: `${kerja} armada ${row.kode}`, jalur: JALUR },
    async () => {
      await db.update(armada).set({ aktif: jadikanAktif }).where(eq(armada.id, id));
      return id;
    },
  );

  revalidatePath("/master/armada");
  return { sukses: `Armada ${row.kode} di${kerja.toLowerCase()}.`, urung };
}

export async function simpanNopol(
  _prev: HasilAksi,
  formData: FormData,
): Promise<HasilArmada> {
  let sesi;
  try {
    sesi = await sesiUntukAksi();
  } catch (e) {
    return { galat: (e as Error).message };
  }

  const id = idSah(formData.get("id")) ?? NaN;
  const nomorPolisi = String(formData.get("nomorPolisi") ?? "").trim();
  if (!Number.isInteger(id)) return { galat: "Armada tidak sah." };

  const [row] = await db.select().from(armada).where(eq(armada.id, id)).limit(1);
  if (!row) return { galat: "Armada tidak ditemukan." };
  if ((row.nomorPolisi ?? "") === nomorPolisi) {
    return { sukses: `Nomor polisi ${row.kode} tidak berubah.` };
  }

  const { urung } = await rekamAksi(
    sesi,
    { aksi: "ubah", tabel: "armada", label: `Ubah nomor polisi armada ${row.kode}`, jalur: JALUR },
    async () => {
      await db
        .update(armada)
        .set({ nomorPolisi: nomorPolisi || null })
        .where(eq(armada.id, id));
      return id;
    },
  );

  revalidatePath("/master/armada");
  return { sukses: `Nomor polisi ${row.kode} disimpan.`, urung };
}
