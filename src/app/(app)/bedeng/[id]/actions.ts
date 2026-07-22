"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import { batch, bedeng, catatanTahap, masterPersonel } from "@/db/schema";
import { and, eq } from "drizzle-orm";
import { sesiUntukAksi } from "@/lib/guard";
import { catatAudit } from "@/lib/audit";
import { unggahFotoDariForm } from "@/lib/foto";
import {
  hitungKeluar, hitungRekonsiliasi, STATUS_SETELAH,
} from "@/lib/milestone";
import type { Tahap } from "@/db/schema";

const skema = z.object({
  bedengId: z.coerce.number().int().positive(),
  tahap: z.enum(["semai", "kesiapan_batang_bawah", "sambung", "monitoring", "seleksi"]),
  tanggalAktivitas: z.string().min(1, "Tanggal aktivitas wajib diisi"),
  nomorForm: z.string().trim().optional(),
  catatan: z.string().trim().optional(),

  // Kolom spesifik tahap (semua opsional; divalidasi per tahap di bawah).
  jumlahMasuk: z.coerce.number().int().min(0).optional(),
  mediaTanam: z.string().trim().optional(),
  tinggiRataRata: z.coerce.number().optional(),
  diameterRataRata: z.coerce.number().optional(),
  jumlahSiap: z.coerce.number().int().min(0).optional(),
  jumlahBelumSiap: z.coerce.number().int().min(0).optional(),
  tanggalMulaiSambung: z.string().optional(),
  klonEntresId: z.coerce.number().int().optional(),
  asalEntres: z.string().trim().optional(),
  nomorSertifikatEntres: z.string().trim().optional(),
  jumlahDisambung: z.coerce.number().int().min(0).optional(),
  sisaTidakDisambung: z.coerce.number().int().min(0).optional(),
  alasanSisa: z.string().trim().optional(),
  metode: z.string().trim().optional(),
  petugasId: z.coerce.number().int().optional(),
  jumlahBerhasil: z.coerce.number().int().min(0).optional(),
  jumlahGagal: z.coerce.number().int().min(0).optional(),
  penyebabKegagalan: z.string().trim().optional(),
  jumlahLayak: z.coerce.number().int().min(0).optional(),
  jumlahPerluPerawatan: z.coerce.number().int().min(0).optional(),
  jumlahReject: z.coerce.number().int().min(0).optional(),
  alasanReject: z.string().trim().optional(),
  bpsbTanggal: z.string().optional(),
  bpsbPetugas: z.string().trim().optional(),
  bpsbNomorLabel: z.string().trim().optional(),
  bpsbJumlahLolos: z.coerce.number().int().min(0).optional(),
});

export type HasilMilestone = { galat?: string; sukses?: string; peringatan?: string };

/** Ambil semua nilai number opsional dari FormData menjadi objek mentah. */
function ambil(formData: FormData) {
  const g = (k: string) => {
    const v = formData.get(k);
    return v === null || v === "" ? undefined : v;
  };
  return {
    bedengId: g("bedengId"),
    tahap: g("tahap"),
    tanggalAktivitas: g("tanggalAktivitas"),
    nomorForm: g("nomorForm"),
    catatan: g("catatan"),
    jumlahMasuk: g("jumlahMasuk"),
    mediaTanam: g("mediaTanam"),
    tinggiRataRata: g("tinggiRataRata"),
    diameterRataRata: g("diameterRataRata"),
    jumlahSiap: g("jumlahSiap"),
    jumlahBelumSiap: g("jumlahBelumSiap"),
    tanggalMulaiSambung: g("tanggalMulaiSambung"),
    klonEntresId: g("klonEntresId"),
    asalEntres: g("asalEntres"),
    nomorSertifikatEntres: g("nomorSertifikatEntres"),
    jumlahDisambung: g("jumlahDisambung"),
    sisaTidakDisambung: g("sisaTidakDisambung"),
    alasanSisa: g("alasanSisa"),
    metode: g("metode"),
    petugasId: g("petugasId"),
    jumlahBerhasil: g("jumlahBerhasil"),
    jumlahGagal: g("jumlahGagal"),
    penyebabKegagalan: g("penyebabKegagalan"),
    jumlahLayak: g("jumlahLayak"),
    jumlahPerluPerawatan: g("jumlahPerluPerawatan"),
    jumlahReject: g("jumlahReject"),
    alasanReject: g("alasanReject"),
    bpsbTanggal: g("bpsbTanggal"),
    bpsbPetugas: g("bpsbPetugas"),
    bpsbNomorLabel: g("bpsbNomorLabel"),
    bpsbJumlahLolos: g("bpsbJumlahLolos"),
  };
}

export async function simpanMilestone(
  _prev: HasilMilestone,
  formData: FormData,
): Promise<HasilMilestone> {
  let sesi;
  try {
    sesi = await sesiUntukAksi();
  } catch (e) {
    return { galat: (e as Error).message };
  }

  const parsed = skema.safeParse(ambil(formData));
  if (!parsed.success) {
    return { galat: parsed.error.issues[0]?.message ?? "Isian tidak sah" };
  }
  const d = parsed.data;
  const tahap = d.tahap as Tahap;

  const [bd] = await db.select().from(bedeng).where(eq(bedeng.id, d.bedengId)).limit(1);
  if (!bd) return { galat: "Bedeng tidak ditemukan." };

  // Unggah foto dokumentasi (opsional) SEBELUM menulis apa pun ke database,
  // supaya gagal unggah tidak meninggalkan catatan setengah jadi.
  let fotoUrls: string[] = [];
  try {
    fotoUrls = await unggahFotoDariForm(formData, `catatan/${d.bedengId}`);
  } catch (e) {
    return { galat: (e as Error).message };
  }

  // Tentukan jumlahMasuk sesuai tahap (untuk rekonsiliasi & snapshot).
  const jumlahMasuk =
    tahap === "semai" ? d.jumlahMasuk ?? null
      : tahap === "kesiapan_batang_bawah" ? d.jumlahSiap ?? d.jumlahMasuk ?? null
        : tahap === "sambung" ? d.jumlahMasuk ?? d.jumlahDisambung ?? null
          : tahap === "monitoring" ? d.jumlahMasuk ?? d.jumlahDisambung ?? null
            : d.jumlahMasuk ?? d.jumlahBerhasil ?? null;

  // Aturan sambung: siap = disambung + sisa (PRD §8.1). Peringatan lunak bila tak cocok.
  let peringatanSambung: string | undefined;
  if (tahap === "sambung" && d.jumlahMasuk != null && d.jumlahDisambung != null) {
    const sisa = d.sisaTidakDisambung ?? 0;
    if (d.jumlahDisambung + sisa !== d.jumlahMasuk) {
      peringatanSambung = `Siap sambung (${d.jumlahMasuk}) ≠ disambung (${d.jumlahDisambung}) + sisa (${sisa}).`;
    }
  }

  const rekon = await hitungRekonsiliasi(d.bedengId, tahap, jumlahMasuk, d.tanggalAktivitas);
  const selisih = !rekon.seimbang || Boolean(peringatanSambung);

  const jumlahKeluar = hitungKeluar(tahap, {
    jumlahMasuk,
    jumlahDisambung: d.jumlahDisambung,
    jumlahBerhasil: d.jumlahBerhasil,
    jumlahLayak: d.jumlahLayak,
  });

  // Pastikan ada batch untuk bedeng ini (buat bila belum ada).
  let [bt] = await db
    .select()
    .from(batch)
    .where(and(eq(batch.bedengAwalId, d.bedengId)))
    .limit(1);
  if (!bt) {
    [bt] = await db
      .insert(batch)
      .values({
        kode: `B-${bd.id}-${Date.now().toString().slice(-6)}`,
        bedengAwalId: d.bedengId,
        tanggalSemai: tahap === "semai" ? d.tanggalAktivitas : null,
        jumlahAwal: tahap === "semai" ? jumlahMasuk : null,
        sumberData: "form",
      })
      .returning();
  }

  // Supervisor otomatis dari blok bedeng.
  const [sup] = await db
    .select({ id: masterPersonel.id })
    .from(masterPersonel)
    .where(and(eq(masterPersonel.blokId, bd.blokId), eq(masterPersonel.jabatan, "supervisor")))
    .limit(1);

  const [rec] = await db
    .insert(catatanTahap)
    .values({
      bedengId: d.bedengId,
      batchId: bt.id,
      tahap,
      tanggalAktivitas: d.tanggalAktivitas,
      jumlahMasuk,
      jumlahKeluar,
      selisihBelumDijelaskan: selisih,
      mediaTanam: d.mediaTanam,
      tinggiRataRata: d.tinggiRataRata != null ? String(d.tinggiRataRata) : undefined,
      diameterRataRata: d.diameterRataRata != null ? String(d.diameterRataRata) : undefined,
      jumlahSiap: d.jumlahSiap,
      jumlahBelumSiap: d.jumlahBelumSiap,
      tanggalMulaiSambung: d.tanggalMulaiSambung || null,
      klonEntresId: d.klonEntresId ?? bd.klonEntresId ?? null,
      asalEntres: d.asalEntres,
      nomorSertifikatEntres: d.nomorSertifikatEntres,
      jumlahDisambung: d.jumlahDisambung,
      sisaTidakDisambung: d.sisaTidakDisambung,
      alasanSisa: d.alasanSisa,
      metode: d.metode,
      petugasId: d.petugasId ?? null,
      jumlahBerhasil: d.jumlahBerhasil,
      jumlahGagal: d.jumlahGagal,
      penyebabKegagalan: d.penyebabKegagalan,
      jumlahLayak: d.jumlahLayak,
      jumlahPerluPerawatan: d.jumlahPerluPerawatan,
      jumlahReject: d.jumlahReject,
      alasanReject: d.alasanReject,
      bpsbTanggal: d.bpsbTanggal || null,
      bpsbPetugas: d.bpsbPetugas,
      bpsbNomorLabel: d.bpsbNomorLabel,
      bpsbJumlahLolos: d.bpsbJumlahLolos,
      supervisorId: sup?.id ?? null,
      nomorForm: d.nomorForm,
      sumberData: "form",
      fotoUrls: fotoUrls.length > 0 ? fotoUrls : null,
      createdBy: sesi.userId,
    })
    .returning({ id: catatanTahap.id });

  // Perbarui status & identitas bedeng (klon & tanggal sambung dari milestone sambung).
  const patch: Partial<typeof bedeng.$inferInsert> = {
    status: STATUS_SETELAH[tahap] as typeof bedeng.$inferInsert.status,
  };
  if (tahap === "sambung") {
    patch.tanggalSambungSelesai = d.tanggalAktivitas;
    if (d.klonEntresId) patch.klonEntresId = d.klonEntresId;
  }
  await db.update(bedeng).set(patch).where(eq(bedeng.id, d.bedengId));

  await catatAudit(
    sesi,
    "buat",
    "catatan_tahap",
    rec.id,
    `Catat ${tahap} bedeng #${d.bedengId}` +
      (fotoUrls.length > 0 ? ` (${fotoUrls.length} foto)` : ""),
  );
  revalidatePath(`/bedeng/${d.bedengId}`);

  const catatanRekon =
    !rekon.seimbang && rekon.diharapkan !== null
      ? `Selisih: jumlah masuk ${jumlahMasuk} ≠ perkiraan ${rekon.diharapkan} ` +
        `(keluar sebelumnya ${rekon.keluarSebelumnya} − kematian ${rekon.kematianAntara}` +
        (rekon.pindahBersihAntara !== 0
          ? ` − pindah bersih ${rekon.pindahBersihAntara}`
          : "") +
        `).`
      : undefined;

  const peringatan = [peringatanSambung, catatanRekon].filter(Boolean).join(" ");
  return {
    sukses: `Milestone ${tahap} tersimpan.`,
    peringatan: peringatan || undefined,
  };
}
