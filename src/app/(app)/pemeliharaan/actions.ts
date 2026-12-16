"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import { bedeng, blok } from "@/db/schema";
import { eq, inArray } from "drizzle-orm";
import { sesiUntukAksi } from "@/lib/guard";
import type { TokenUrung } from "@/lib/hasil-aksi";
import { populasiTerkini } from "@/lib/milestone";
import { MAKS_JUMLAH, PESAN_MAKS, zTanggalLampau } from "@/lib/validasi";
import { simpanLogManualPemeliharaan, simpanKematianManualPemeliharaan } from "@/lib/pemeliharaan-manual";

export type HasilLog = { galat?: string; sukses?: string; urung?: TokenUrung };
export type HasilKematian = HasilLog & { peringatan?: string };
const umum = { blokId: z.coerce.number().int().positive(), tanggalAktivitas: zTanggalLampau("Tanggal") };
const logSkema = z.object({ ...umum, siram: z.boolean(), pupuk: z.boolean(), penyiangan: z.boolean(), hama: z.boolean(), pemangkasan: z.boolean(), catatan: z.string().trim().optional(), nomorForm: z.string().trim().max(32).optional() });
const kematianSkema = z.object({ ...umum, baris: z.array(z.object({ bedengId: z.coerce.number().int().positive(), jumlah: z.coerce.number().int().positive().max(MAKS_JUMLAH, PESAN_MAKS), penyebab: z.string().trim().optional() })).min(1, "Tidak ada baris kematian untuk disimpan.") });

export async function simpanLog(_prev: HasilLog, formData: FormData): Promise<HasilLog> {
  let sesi;
  try { sesi = await sesiUntukAksi(); } catch (e) { return { galat: (e as Error).message }; }
  const parsed = logSkema.safeParse({
    blokId: formData.get("blokId"), tanggalAktivitas: formData.get("tanggalAktivitas"),
    siram: formData.get("siram") === "on", pupuk: formData.get("pupuk") === "on",
    penyiangan: formData.get("penyiangan") === "on", hama: formData.get("hama") === "on", pemangkasan: formData.get("pemangkasan") === "on",
    catatan: formData.get("catatan") || undefined, nomorForm: formData.get("nomorForm") || undefined,
  });
  if (!parsed.success) return { galat: parsed.error.issues[0]?.message ?? "Isian tidak sah" };
  try {
    // Writer melakukan check ulang master/konflik + audit di dalam transaksi
    // dengan advisory lock yang sama dengan importer, bukan UPSERT tanpa pagar.
    const { urung } = await simpanLogManualPemeliharaan(parsed.data, sesi);
    revalidatePath("/pemeliharaan");
    return { sukses: "Log kegiatan tersimpan.", urung };
  } catch (e) { return { galat: (e as Error).message }; }
}

export async function simpanKematian(_prev: HasilKematian, formData: FormData): Promise<HasilKematian> {
  let sesi;
  try { sesi = await sesiUntukAksi(); } catch (e) { return { galat: (e as Error).message }; }
  let barisRaw: unknown;
  try { barisRaw = JSON.parse(String(formData.get("baris") ?? "[]")); }
  catch { return { galat: "Data kematian tidak terbaca." }; }
  const parsed = kematianSkema.safeParse({ blokId: formData.get("blokId"), tanggalAktivitas: formData.get("tanggalAktivitas"), baris: barisRaw });
  if (!parsed.success) return { galat: parsed.error.issues[0]?.message ?? "Isian tidak sah" };
  const d = parsed.data;
  try {
    // Hanya peringatan populasi di luar transaksi; seluruh keputusan tulis
    // (termasuk cek ganda dan keanggotaan bedeng) diulang writer setelah lock.
    const bedengRows = await db.select({ id: bedeng.id, nomor: bedeng.nomor, kode: blok.kode }).from(bedeng).innerJoin(blok, eq(blok.id, bedeng.blokId)).where(inArray(bedeng.id, d.baris.map(b => b.bedengId)));
    const janggal: string[] = [];
    for (const b of d.baris) {
      const populasi = await populasiTerkini(b.bedengId);
      const info = bedengRows.find(r => r.id === b.bedengId);
      if (populasi !== null && b.jumlah > populasi) janggal.push(`${info ? `${info.kode}-${info.nomor}` : `#${b.bedengId}`}: ${b.jumlah} > populasi ${populasi}`);
    }
    const { urung } = await simpanKematianManualPemeliharaan(d, sesi);
    revalidatePath("/pemeliharaan");
    const total = d.baris.reduce((s, b) => s + b.jumlah, 0);
    return {
      urung, sukses: `${total} kematian tercatat di ${d.baris.length} bedeng. Otomatis diperhitungkan saat rekonsiliasi tahap berikutnya.`,
      peringatan: janggal.length ? `Jumlah melebihi populasi terkini pada ${janggal.join("; ")}. Data tetap disimpan; periksa kembali angkanya.` : undefined,
    };
  } catch (e) { return { galat: (e as Error).message }; }
}
