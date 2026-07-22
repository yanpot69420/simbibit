"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import { bedeng, blok, kematianBibit, logPemeliharaan, masterPersonel } from "@/db/schema";
import { and, eq, inArray } from "drizzle-orm";
import { sesiUntukAksi } from "@/lib/guard";
import { catatAudit } from "@/lib/audit";
import { populasiTerkini } from "@/lib/milestone";
import { MAKS_JUMLAH, PESAN_MAKS, zTanggalLampau } from "@/lib/validasi";

/* ---------- Bagian A: log kegiatan harian per blok ---------- */

const logSkema = z.object({
  blokId: z.coerce.number().int().positive(),
  tanggalAktivitas: zTanggalLampau("Tanggal"),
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

  const [bl] = await db
    .select({ id: blok.id })
    .from(blok)
    .where(eq(blok.id, d.blokId))
    .limit(1);
  if (!bl) return { galat: "Blok tidak ditemukan. Muat ulang halaman." };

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
  tanggalAktivitas: zTanggalLampau("Tanggal"),
  baris: z.array(
    z.object({
      bedengId: z.coerce.number().int().positive(),
      jumlah: z.coerce.number().int().positive().max(MAKS_JUMLAH, PESAN_MAKS),
      penyebab: z.string().trim().optional(),
    }),
  ),
});

export type HasilKematian = { galat?: string; sukses?: string; peringatan?: string };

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

  // Payload baris datang sebagai JSON dari klien — verifikasi setiap bedeng
  // benar-benar ada, aktif, dan anggota blok yang dipilih, supaya kematian
  // tidak menempel ke bedeng lain karena halaman basi.
  const ids = d.baris.map((b) => b.bedengId);
  const bedengRows = await db
    .select({ id: bedeng.id, nomor: bedeng.nomor, blokId: bedeng.blokId, aktif: bedeng.aktif, kodeBlok: blok.kode })
    .from(bedeng)
    .innerJoin(blok, eq(blok.id, bedeng.blokId))
    .where(inArray(bedeng.id, ids));
  const peta = new Map(bedengRows.map((b) => [b.id, b]));

  for (const b of d.baris) {
    const info = peta.get(b.bedengId);
    if (!info) return { galat: `Bedeng #${b.bedengId} tidak ditemukan. Muat ulang halaman.` };
    const label = `${info.kodeBlok}-${info.nomor}`;
    if (info.blokId !== d.blokId) {
      return { galat: `Bedeng ${label} bukan anggota blok yang dipilih. Muat ulang halaman.` };
    }
    if (!info.aktif) {
      return { galat: `Bedeng ${label} nonaktif. Aktifkan kembali dahulu bila memang masih dipakai.` };
    }
  }

  // Kiriman ganda (dobel-klik, gagal jaringan lalu diulang) adalah penyebab
  // paling umum kematian tercatat dua kali — log harian (Bagian A) idempoten,
  // maka entri kematian pada bedeng+tanggal yang sama ditolak dengan jelas.
  const sudahAda = await db
    .select({ bedengId: kematianBibit.bedengId })
    .from(kematianBibit)
    .where(and(inArray(kematianBibit.bedengId, ids), eq(kematianBibit.tanggalAktivitas, d.tanggalAktivitas)));
  if (sudahAda.length > 0) {
    const label = sudahAda
      .map((r) => {
        const info = peta.get(r.bedengId);
        return info ? `${info.kodeBlok}-${info.nomor}` : `#${r.bedengId}`;
      })
      .join(", ");
    return {
      galat:
        `Kematian tanggal ${d.tanggalAktivitas} untuk bedeng ${label} sudah pernah dicatat — ` +
        `kiriman ini tampak ganda dan TIDAK disimpan. Periksa riwayatnya di halaman detail bedeng.`,
    };
  }

  // Banding populasi: melebihi populasi terkini tetap DISIMPAN (peringatan
  // lunak, PRD §7.2) — tetapi typo 10.000 vs 100 tidak boleh lolos senyap.
  const janggal: string[] = [];
  for (const b of d.baris) {
    const populasi = await populasiTerkini(b.bedengId);
    if (populasi !== null && b.jumlah > populasi) {
      const info = peta.get(b.bedengId)!;
      janggal.push(`${info.kodeBlok}-${info.nomor}: ${b.jumlah} > populasi ${populasi}`);
    }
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
  return {
    sukses: `${total} kematian tercatat di ${d.baris.length} bedeng. Otomatis diperhitungkan saat rekonsiliasi tahap berikutnya.`,
    peringatan:
      janggal.length > 0
        ? `Jumlah melebihi populasi terkini pada ${janggal.join("; ")}. Data tetap disimpan; periksa kembali angkanya.`
        : undefined,
  };
}
