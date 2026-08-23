"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import { bedeng, blok, perpindahanBibit, masterPersonel } from "@/db/schema";
import { and, eq, sql } from "drizzle-orm";
import { sesiUntukAksi } from "@/lib/guard";
import { catatDenganUrung, perekam } from "@/lib/urung";
import type { TokenUrung } from "@/lib/hasil-aksi";
import { populasiTerkini } from "@/lib/milestone";
import { MAKS_JUMLAH, PESAN_MAKS, zTanggalLampau } from "@/lib/validasi";

/**
 * Mutasi / perpindahan bibit antar bedeng (PRD §6, §7.1).
 *
 * Dua aturan yang ditegakkan di sini:
 *  - **Invariant keras:** 1 bedeng = 1 klon entres (PRD §7.1, keputusan A4).
 *    Bedeng tujuan TIDAK harus kosong, tetapi klonnya wajib sama. Bila tujuan
 *    belum berklon, ia mewarisi klon bedeng asal.
 *  - **Peringatan lunak:** jumlah melebihi populasi terkini tetap DISIMPAN,
 *    hanya diberi peringatan. Blokir keras hanya berlaku di BAST (PRD §7.2),
 *    karena operator tunggal tanpa jalur eskalasi akan mengarang angka bila
 *    pekerjaannya diblokir.
 */
const skema = z
  .object({
    bedengAsalId: z.coerce.number().int().positive(),
    bedengTujuanId: z.coerce.number().int().positive(),
    tanggal: zTanggalLampau("Tanggal"),
    jumlah: z.coerce
      .number()
      .int()
      .positive("Jumlah harus lebih dari nol")
      .max(MAKS_JUMLAH, PESAN_MAKS),
    alasan: z.string().trim().optional(),
    nomorForm: z.string().trim().optional(),
  })
  .refine((d) => d.bedengAsalId !== d.bedengTujuanId, {
    message: "Bedeng tujuan tidak boleh sama dengan bedeng asal",
    path: ["bedengTujuanId"],
  });

export type HasilMutasi = {
  galat?: string;
  sukses?: string;
  peringatan?: string;
  urung?: TokenUrung;
};

export async function simpanMutasi(
  _prev: HasilMutasi,
  formData: FormData,
): Promise<HasilMutasi> {
  let sesi;
  try {
    sesi = await sesiUntukAksi();
  } catch (e) {
    return { galat: (e as Error).message };
  }

  const parsed = skema.safeParse({
    bedengAsalId: formData.get("bedengAsalId"),
    bedengTujuanId: formData.get("bedengTujuanId"),
    tanggal: formData.get("tanggal"),
    jumlah: formData.get("jumlah"),
    alasan: formData.get("alasan") || undefined,
    nomorForm: formData.get("nomorForm") || undefined,
  });
  if (!parsed.success) {
    return { galat: parsed.error.issues[0]?.message ?? "Isian tidak sah" };
  }
  const d = parsed.data;

  const [asal] = await db.select().from(bedeng).where(eq(bedeng.id, d.bedengAsalId)).limit(1);
  const [tujuan] = await db.select().from(bedeng).where(eq(bedeng.id, d.bedengTujuanId)).limit(1);
  if (!asal) return { galat: "Bedeng asal tidak ditemukan." };
  if (!tujuan) return { galat: "Bedeng tujuan tidak ditemukan." };
  // Bedeng nonaktif tersembunyi dari daftar — bibit yang dipindah ke/darinya
  // ikut lenyap dari pandangan. Aktifkan kembali dahulu bila memang dipakai.
  if (!asal.aktif) return { galat: "Bedeng asal nonaktif. Aktifkan kembali dahulu bila memang masih dipakai." };
  if (!tujuan.aktif) return { galat: "Bedeng tujuan nonaktif. Aktifkan kembali dahulu bila memang masih dipakai." };

  // --- invariant keras: satu bedeng satu klon entres ---
  if (
    asal.klonEntresId !== null &&
    tujuan.klonEntresId !== null &&
    asal.klonEntresId !== tujuan.klonEntresId
  ) {
    return {
      galat:
        "Ditolak: bedeng tujuan berisi klon entres berbeda. Satu bedeng hanya boleh " +
        "berisi satu klon entres (PRD §7.1). Pilih bedeng tujuan berklon sama atau yang belum berklon.",
    };
  }

  // --- peringatan lunak: melebihi populasi terkini ---
  const populasi = await populasiTerkini(d.bedengAsalId);
  const peringatan =
    populasi !== null && d.jumlah > populasi
      ? `Jumlah dipindah (${d.jumlah}) melebihi populasi terkini bedeng asal (${populasi}). ` +
        `Data tetap disimpan; periksa kembali angkanya.`
      : undefined;

  // Supervisor otomatis dari blok bedeng asal.
  const [sup] = await db
    .select({ id: masterPersonel.id })
    .from(masterPersonel)
    .where(and(eq(masterPersonel.blokId, asal.blokId), eq(masterPersonel.jabatan, "supervisor")))
    .limit(1);

  /*
   * Mutasi menyentuh DUA bedeng: barisnya sendiri, plus identitas bedeng
   * tujuan yang mungkin mewarisi klon dan status dari bedeng asal. Keduanya
   * masuk lingkup, kalau tidak undo akan menghapus perpindahannya sambil
   * meninggalkan bedeng tujuan berklon warisan yang tidak lagi punya asal.
   */
  const rekam = perekam(`Mutasi ${d.jumlah} bibit`, [
    "/blok",
    "/blok/[id]",
    "/blok/[id]/[bedengId]",
  ])
    .lingkup("perpindahan_bibit", sql`bedeng_asal_id = ${d.bedengAsalId}`)
    .lingkup("bedeng", sql`id in (${d.bedengAsalId}, ${d.bedengTujuanId})`);
  await rekam.awal();

  const [rec] = await db
    .insert(perpindahanBibit)
    .values({
      tanggal: d.tanggal,
      bedengAsalId: d.bedengAsalId,
      bedengTujuanId: d.bedengTujuanId,
      jumlah: d.jumlah,
      alasan: d.alasan,
      nomorForm: d.nomorForm,
      supervisorId: sup?.id ?? null,
      sumberData: "form",
      createdBy: sesi.userId,
    })
    .returning({ id: perpindahanBibit.id });

  // Bedeng tujuan mewarisi identitas bila sebelumnya belum punya: klon entres,
  // dan status bila masih kosong (bedeng berisi bibit tidak boleh tetap "kosong").
  const patch: Partial<typeof bedeng.$inferInsert> = {};
  if (tujuan.klonEntresId === null && asal.klonEntresId !== null) {
    patch.klonEntresId = asal.klonEntresId;
  }
  if (tujuan.status === "kosong") patch.status = asal.status;
  if (Object.keys(patch).length > 0) {
    await db.update(bedeng).set(patch).where(eq(bedeng.id, d.bedengTujuanId));
  }

  const [labelAsal] = await db
    .select({ kode: blok.kode, nomor: bedeng.nomor })
    .from(bedeng).innerJoin(blok, eq(blok.id, bedeng.blokId))
    .where(eq(bedeng.id, d.bedengAsalId)).limit(1);
  const [labelTujuan] = await db
    .select({ kode: blok.kode, nomor: bedeng.nomor })
    .from(bedeng).innerJoin(blok, eq(blok.id, bedeng.blokId))
    .where(eq(bedeng.id, d.bedengTujuanId)).limit(1);

  await rekam.akhir();
  const urung = await catatDenganUrung(
    sesi, "buat", "perpindahan_bibit", rec.id,
    `Mutasi ${d.jumlah} bibit ${labelAsal?.kode}-${labelAsal?.nomor} → ${labelTujuan?.kode}-${labelTujuan?.nomor}`,
    rekam,
  );

  // Kedua bedeng berubah; pola rute menyegarkan keduanya sekaligus.
  revalidatePath("/blok/[id]/[bedengId]", "page");
  revalidatePath("/blok/[id]", "page");

  return {
    urung,
    sukses: `Mutasi tersimpan: ${d.jumlah} bibit ke ${labelTujuan?.kode}-${labelTujuan?.nomor}.`,
    peringatan,
  };
}
