"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import { kematianBibit, logPemeliharaan, masterPersonel } from "@/db/schema";
import { and, eq } from "drizzle-orm";
import { sesiUntukAksi } from "@/lib/guard";
import { catatAudit } from "@/lib/audit";

/* ---------- Bagian A: log kegiatan harian per blok ---------- */

const logSkema = z.object({
  blokId: z.coerce.number().int().positive(),
  tanggalAktivitas: z.string().min(1, "Tanggal wajib diisi"),
  siram: z.coerce.boolean().optional(),
  pupuk: z.coerce.boolean().optional(),
  penyiangan: z.coerce.boolean().optional(),
  hama: z.coerce.boolean().optional(),
  pemangkasan: z.coerce.boolean().optional(),
  catatan: z.string().trim().optional(),
  nomorForm: z.string().trim().optional(),
});

export type HasilLog = { galat?: string; sukses?: string };

export async function simpanLog(
  _prev: HasilLog,
  formData: FormData,
): Promise<HasilLog> {
  let sesi;
  try {
    sesi = await sesiUntukAksi();
  } catch (e) {
    return { galat: (e as Error).message };
  }

  const parsed = logSkema.safeParse({
    blokId: formData.get("blokId"),
    tanggalAktivitas: formData.get("tanggalAktivitas"),
    siram: formData.get("siram") === "on",
    pupuk: formData.get("pupuk") === "on",
    penyiangan: formData.get("penyiangan") === "on",
    hama: formData.get("hama") === "on",
    pemangkasan: formData.get("pemangkasan") === "on",
    catatan: formData.get("catatan") || undefined,
    nomorForm: formData.get("nomorForm") || undefined,
  });
  if (!parsed.success) {
    return { galat: parsed.error.issues[0]?.message ?? "Isian tidak sah" };
  }
  const d = parsed.data;

  const [sup] = await db
    .select({ id: masterPersonel.id })
    .from(masterPersonel)
    .where(and(eq(masterPersonel.blokId, d.blokId), eq(masterPersonel.jabatan, "supervisor")))
    .limit(1);

  const nilai = {
    blokId: d.blokId,
    tanggalAktivitas: d.tanggalAktivitas,
    siram: d.siram ?? false,
    pupuk: d.pupuk ?? false,
    penyiangan: d.penyiangan ?? false,
    hama: d.hama ?? false,
    pemangkasan: d.pemangkasan ?? false,
    catatan: d.catatan,
    nomorForm: d.nomorForm,
    supervisorId: sup?.id ?? null,
    createdBy: sesi.userId,
  };

  // Satu log per blok per hari — perbarui bila sudah ada (idempoten harian).
  await db
    .insert(logPemeliharaan)
    .values(nilai)
    .onConflictDoUpdate({
      target: [logPemeliharaan.blokId, logPemeliharaan.tanggalAktivitas],
      set: nilai,
    });

  await catatAudit(sesi, "buat", "log_pemeliharaan", null, `Log kegiatan blok #${d.blokId} ${d.tanggalAktivitas}`);
  revalidatePath("/pemeliharaan");
  return { sukses: "Log kegiatan tersimpan." };
}

/* ---------- Bagian B: kematian per bedeng (grid) ---------- */

const kematianSkema = z.object({
  blokId: z.coerce.number().int().positive(),
  tanggalAktivitas: z.string().min(1, "Tanggal wajib diisi"),
  baris: z.array(
    z.object({
      bedengId: z.coerce.number().int().positive(),
      jumlah: z.coerce.number().int().positive(),
      penyebab: z.string().trim().optional(),
    }),
  ),
});

export type HasilKematian = { galat?: string; sukses?: string };

export async function simpanKematian(
  _prev: HasilKematian,
  formData: FormData,
): Promise<HasilKematian> {
  let sesi;
  try {
    sesi = await sesiUntukAksi();
  } catch (e) {
    return { galat: (e as Error).message };
  }

  let barisRaw: unknown;
  try {
    barisRaw = JSON.parse(String(formData.get("baris") ?? "[]"));
  } catch {
    return { galat: "Data kematian tidak terbaca." };
  }

  const parsed = kematianSkema.safeParse({
    blokId: formData.get("blokId"),
    tanggalAktivitas: formData.get("tanggalAktivitas"),
    baris: barisRaw,
  });
  if (!parsed.success) {
    return { galat: parsed.error.issues[0]?.message ?? "Isian tidak sah" };
  }
  const d = parsed.data;
  if (d.baris.length === 0) {
    return { galat: "Tidak ada baris kematian untuk disimpan. Isi jumlah pada bedeng yang ada kematian." };
  }

  await db.insert(kematianBibit).values(
    d.baris.map((b) => ({
      bedengId: b.bedengId,
      tanggalAktivitas: d.tanggalAktivitas,
      jumlah: b.jumlah,
      penyebab: b.penyebab,
      createdBy: sesi.userId,
    })),
  );

  const total = d.baris.reduce((s, b) => s + b.jumlah, 0);
  await catatAudit(
    sesi, "buat", "kematian_bibit", null,
    `Catat kematian ${total} bibit di ${d.baris.length} bedeng (blok #${d.blokId}) ${d.tanggalAktivitas}`,
  );
  revalidatePath("/pemeliharaan");
  return { sukses: `${total} kematian tercatat di ${d.baris.length} bedeng. Otomatis diperhitungkan saat rekonsiliasi tahap berikutnya.` };
}
