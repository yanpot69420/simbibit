"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import { masterVarietas } from "@/db/schema";
import { eq, sql } from "drizzle-orm";
import { sesiUntukAksi } from "@/lib/guard";
import { rekamAksi } from "@/lib/urung";
import type { HasilAksi, TokenUrung } from "@/lib/hasil-aksi";
import { galatIndeksUnik } from "@/lib/galat-db";
import { idSah } from "@/lib/validasi";

const skema = z.object({
  nama: z.string().trim().min(1, "Nama varietas wajib diisi"),
  tipe: z.enum(["batang_bawah", "entres"]),
  keterangan: z.string().trim().optional(),
});

export type HasilForm = { galat?: string; sukses?: string; urung?: TokenUrung };

const JALUR = ["/master/varietas"];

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

  const label = `Tambah varietas "${parsed.data.nama}"`;
  let urung;
  try {
    ({ urung } = await rekamAksi(
      sesi,
      { aksi: "buat", tabel: "master_varietas", label, jalur: JALUR },
      async () => {
        const [baru] = await db.insert(masterVarietas).values(parsed.data).returning();
        return baru.id;
      },
    ));
  } catch (e) {
    if (galatIndeksUnik(e, "varietas_nama_idx")) {
      return { galat: `Varietas "${parsed.data.nama}" sudah ada.` };
    }
    throw e;
  }

  revalidatePath("/master/varietas");
  return { sukses: `${label} tersimpan.`, urung };
}

/* ------------------------------------------------------------------ */
/* Ubah, nonaktifkan, hapus                                            */
/* ------------------------------------------------------------------ */

export type HasilUbah = { galat?: string; sukses?: string; urung?: TokenUrung };

const skemaUbah = z.object({
  id: z.coerce.number().int().positive(),
  nama: z.string().trim().min(1, "Nama varietas wajib diisi").max(64),
  keterangan: z.string().trim().optional(),
});

/**
 * Ubah nama/keterangan varietas.
 *
 * Nama varietas ikut tercetak di BAST dan laporan mutu BPSB, jadi salah ketik
 * yang tidak bisa diperbaiki akan terbawa ke dokumen resmi. Tipe (batang bawah
 * vs entres) TIDAK boleh diubah: ia menentukan di mana varietas itu boleh
 * dipakai, dan mengubahnya pada varietas yang sudah terpakai akan mengacaukan
 * data yang terlanjur merujuknya.
 */
export async function ubahVarietas(
  _prev: HasilUbah,
  formData: FormData,
): Promise<HasilUbah> {
  let sesi;
  try {
    sesi = await sesiUntukAksi();
  } catch (e) {
    return { galat: (e as Error).message };
  }

  const parsed = skemaUbah.safeParse({
    id: formData.get("id"),
    nama: formData.get("nama"),
    keterangan: formData.get("keterangan") || undefined,
  });
  if (!parsed.success) {
    return { galat: parsed.error.issues[0]?.message ?? "Isian tidak sah" };
  }
  const d = parsed.data;

  const [lama] = await db
    .select()
    .from(masterVarietas)
    .where(eq(masterVarietas.id, d.id))
    .limit(1);
  if (!lama) return { galat: "Varietas tidak ditemukan." };

  let urung;
  try {
    ({ urung } = await rekamAksi(
      sesi,
      {
        aksi: "ubah",
        tabel: "master_varietas",
        label: `Ubah varietas "${lama.nama}" → "${d.nama}"`,
        jalur: JALUR,
      },
      async () => {
        await db
          .update(masterVarietas)
          .set({ nama: d.nama, keterangan: d.keterangan ?? null })
          .where(eq(masterVarietas.id, d.id));
        return d.id;
      },
    ));
  } catch (e) {
    if (galatIndeksUnik(e, "varietas_nama_idx")) {
      return { galat: `Varietas "${d.nama}" sudah ada.` };
    }
    throw e;
  }

  revalidatePath("/master/varietas");
  return { sukses: `Varietas "${d.nama}" diperbarui.`, urung };
}

export async function ubahAktifVarietas(
  _prev: HasilAksi,
  formData: FormData,
): Promise<HasilUbah> {
  let sesi;
  try {
    sesi = await sesiUntukAksi();
  } catch (e) {
    return { galat: (e as Error).message };
  }

  const id = idSah(formData.get("id")) ?? NaN;
  const jadikanAktif = String(formData.get("aktif")) === "true";
  if (!Number.isInteger(id)) return { galat: "Varietas tidak sah." };

  const [v] = await db
    .select({ nama: masterVarietas.nama })
    .from(masterVarietas)
    .where(eq(masterVarietas.id, id))
    .limit(1);
  if (!v) return { galat: "Varietas tidak ditemukan." };

  const kerja = jadikanAktif ? "Aktifkan" : "Nonaktifkan";
  const { urung } = await rekamAksi(
    sesi,
    { aksi: "ubah", tabel: "master_varietas", label: `${kerja} varietas "${v.nama}"`, jalur: JALUR },
    async () => {
      await db
        .update(masterVarietas)
        .set({ aktif: jadikanAktif })
        .where(eq(masterVarietas.id, id));
      return id;
    },
  );

  revalidatePath("/master/varietas");
  return { sukses: `Varietas "${v.nama}" di${kerja.toLowerCase()}.`, urung };
}

/**
 * Hapus varietas — HANYA bila belum dirujuk data mana pun.
 *
 * Varietas dirujuk bedeng (klon entres), catatan tahap, penerimaan benih,
 * muatan trip, dan alokasi BAST. Menghapusnya saat sudah terpakai akan
 * memutus ketertelusuran hulu yang justru menjadi inti laporan mutu BPSB —
 * jadi yang sudah terpakai hanya boleh dinonaktifkan.
 */
export async function hapusVarietas(
  _prev: HasilUbah,
  formData: FormData,
): Promise<HasilUbah> {
  let sesi;
  try {
    sesi = await sesiUntukAksi();
  } catch (e) {
    return { galat: (e as Error).message };
  }

  const id = idSah(formData.get("id")) ?? NaN;
  if (!Number.isInteger(id)) return { galat: "Varietas tidak sah." };

  const [v] = await db
    .select()
    .from(masterVarietas)
    .where(eq(masterVarietas.id, id))
    .limit(1);
  if (!v) return { galat: "Varietas tidak ditemukan." };

  const [pakai] = await db.execute(sql`
    select
      (select count(*) from bedeng            where klon_entres_id = ${id})::int
    + (select count(*) from catatan_tahap     where klon_entres_id = ${id})::int
    + (select count(*) from penerimaan_benih  where varietas_id    = ${id})::int
    + (select count(*) from trip_muatan       where klon_entres_id = ${id})::int
    + (select count(*) from alokasi_bast      where klon_entres_id = ${id})::int
    as n
  `);
  const dipakai = Number((pakai as { n: number } | undefined)?.n ?? 0);

  if (dipakai > 0) {
    return {
      galat:
        `Varietas "${v.nama}" sudah dipakai ${dipakai} data (bedeng, catatan tahap, ` +
        `penerimaan benih, muatan, atau alokasi BAST) sehingga tidak bisa dihapus — ` +
        `menghapusnya akan memutus ketertelusuran. Gunakan Nonaktifkan agar ia tidak ` +
        `lagi muncul sebagai pilihan, sementara data lama tetap terbaca.`,
    };
  }

  const { urung } = await rekamAksi(
    sesi,
    {
      aksi: "hapus",
      tabel: "master_varietas",
      label: `Hapus varietas "${v.nama}" (belum terpakai)`,
      jalur: JALUR,
    },
    async () => {
      await db.delete(masterVarietas).where(eq(masterVarietas.id, id));
      return id;
    },
  );

  revalidatePath("/master/varietas");
  return { sukses: `Varietas "${v.nama}" dihapus.`, urung };
}
