"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import { batch, bedeng, catatanTahap, masterPersonel, masterVarietas } from "@/db/schema";
import { and, asc, eq } from "drizzle-orm";
import { sesiUntukAksi } from "@/lib/guard";
import { catatAudit } from "@/lib/audit";
import { unggahFotoDariForm } from "@/lib/foto";
import {
  hitungKeluar, hitungRekonsiliasi, STATUS_SETELAH, TAHAP_TERCAPAI, TAHAP_URUT,
} from "@/lib/milestone";
import { MAKS_JUMLAH, PESAN_MAKS, zTanggalLampau } from "@/lib/validasi";
import type { Tahap } from "@/db/schema";

/** Jumlah bibit: bulat, 0..batas wajar — enam digit hampir pasti salah ketik. */
const jumlah = () => z.coerce.number().int().min(0).max(MAKS_JUMLAH, PESAN_MAKS);

const skema = z
  .object({
    bedengId: z.coerce.number().int().positive(),
    tahap: z.enum(["semai", "kesiapan_batang_bawah", "sambung", "monitoring", "seleksi"]),
    tanggalAktivitas: zTanggalLampau("Tanggal aktivitas"),
    nomorForm: z.string().trim().optional(),
    catatan: z.string().trim().optional(),

    // Kolom spesifik tahap (semua opsional; divalidasi per tahap di bawah).
    jumlahMasuk: jumlah().optional(),
    mediaTanam: z.string().trim().optional(),
    tinggiRataRata: z.coerce.number().optional(),
    diameterRataRata: z.coerce.number().optional(),
    jumlahSiap: jumlah().optional(),
    jumlahBelumSiap: jumlah().optional(),
    tanggalMulaiSambung: zTanggalLampau("Tanggal mulai sambung").optional(),
    klonEntresId: z.coerce.number().int().optional(),
    asalEntres: z.string().trim().optional(),
    nomorSertifikatEntres: z.string().trim().optional(),
    jumlahDisambung: jumlah().optional(),
    sisaTidakDisambung: jumlah().optional(),
    alasanSisa: z.string().trim().optional(),
    metode: z.string().trim().optional(),
    petugasId: z.coerce.number().int().optional(),
    jumlahBerhasil: jumlah().optional(),
    jumlahGagal: jumlah().optional(),
    penyebabKegagalan: z.string().trim().optional(),
    jumlahLayak: jumlah().optional(),
    jumlahPerluPerawatan: jumlah().optional(),
    jumlahReject: jumlah().optional(),
    alasanReject: z.string().trim().optional(),
    bpsbTanggal: zTanggalLampau("Tanggal BPSB").optional(),
    bpsbPetugas: z.string().trim().optional(),
    bpsbNomorLabel: z.string().trim().optional(),
    bpsbJumlahLolos: jumlah().optional(),
  })
  .refine(
    (d) => !d.tanggalMulaiSambung || d.tanggalMulaiSambung <= d.tanggalAktivitas,
    { message: "Tanggal mulai sambung tidak boleh setelah tanggal aktivitas", path: ["tanggalMulaiSambung"] },
  );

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
  if (!bd.aktif) {
    return {
      galat:
        "Bedeng ini nonaktif — riwayatnya dibekukan. Aktifkan kembali dahulu " +
        "(tombol di kanan atas halaman) bila bedeng ini memang dipakai lagi.",
    };
  }

  // Rujukan dropdown diverifikasi ada, supaya data basi/karangan mendapat pesan
  // yang jelas alih-alih galat foreign key mentah.
  if (d.klonEntresId) {
    const [k] = await db
      .select({ id: masterVarietas.id })
      .from(masterVarietas)
      .where(and(eq(masterVarietas.id, d.klonEntresId), eq(masterVarietas.tipe, "entres")))
      .limit(1);
    if (!k) return { galat: "Klon entres tidak dikenal. Muat ulang halaman lalu pilih lagi." };
  }
  if (d.petugasId) {
    const [p] = await db
      .select({ id: masterPersonel.id })
      .from(masterPersonel)
      .where(eq(masterPersonel.id, d.petugasId))
      .limit(1);
    if (!p) return { galat: "Petugas tidak dikenal. Muat ulang halaman lalu pilih lagi." };
  }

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

  // Konsistensi antar kolom pada tahap lain — peringatan lunak, ikut flag selisih.
  let peringatanKonsistensi: string | undefined;
  if (tahap === "monitoring" && d.jumlahMasuk != null && d.jumlahBerhasil != null) {
    const gagal = d.jumlahGagal ?? 0;
    if (d.jumlahBerhasil + gagal !== d.jumlahMasuk) {
      peringatanKonsistensi = `Berhasil (${d.jumlahBerhasil}) + gagal (${gagal}) ≠ populasi acuan (${d.jumlahMasuk}).`;
    }
  }
  if (
    tahap === "seleksi" &&
    d.bpsbJumlahLolos != null && d.jumlahLayak != null &&
    d.bpsbJumlahLolos > d.jumlahLayak
  ) {
    peringatanKonsistensi = `Lolos BPSB (${d.bpsbJumlahLolos}) melebihi jumlah layak salur (${d.jumlahLayak}).`;
  }

  // Tahap lebih awal dari posisi bedeng = data susulan: sah untuk dicatat
  // (operator melengkapi riwayat dari kartu), tetapi status bedeng tidak boleh
  // ikut TURUN — mis. semai susulan tidak membuat bedeng siap_salur jadi semai.
  const mundur = TAHAP_URUT.indexOf(tahap) < (TAHAP_TERCAPAI[bd.status] ?? -1);
  const peringatanMundur = mundur
    ? "Tahap ini lebih awal dari posisi bedeng saat ini — dicatat sebagai data susulan; status bedeng tidak diubah."
    : undefined;

  const rekon = await hitungRekonsiliasi(d.bedengId, tahap, jumlahMasuk, d.tanggalAktivitas);
  const selisih =
    !rekon.seimbang || Boolean(peringatanSambung) || Boolean(peringatanKonsistensi);

  const jumlahKeluar = hitungKeluar(tahap, {
    jumlahMasuk,
    jumlahDisambung: d.jumlahDisambung,
    jumlahBerhasil: d.jumlahBerhasil,
    jumlahLayak: d.jumlahLayak,
  });

  /*
   * Pastikan ada batch untuk bedeng ini.
   *
   * Diurutkan `asc(id)` — bukan dibiarkan tanpa urutan. Sebuah bedeng bisa
   * punya lebih dari satu batch (mis. batch baseline `BL-A01` dari import plus
   * batch form), dan tanpa ORDER BY, batch mana yang dirujuk milestone
   * ditentukan Postgres, bukan oleh kita. Batch terlama dipilih karena ia yang
   * mewakili asal-usul bedeng itu.
   */
  let [bt] = await db
    .select()
    .from(batch)
    .where(eq(batch.bedengAwalId, d.bedengId))
    .orderBy(asc(batch.id))
    .limit(1);

  let jumlahAwalDiisi = false;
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
  } else if (tahap === "semai" && bt.jumlahAwal === null && jumlahMasuk !== null) {
    /*
     * Isi susulan jumlah awal semai.
     *
     * Batch dibuat pada milestone PERTAMA apa pun, dan hanya milestone semai
     * yang tahu jumlah awalnya. Bila urutan input tidak dimulai dari semai —
     * bedeng baseline hasil import, atau operator mencatat kesiapan batang
     * bawah lebih dulu — batch terlanjur lahir dengan `jumlahAwal` null, dan
     * pencatatan semai berikutnya tidak pernah mengisinya. Akibatnya Survival
     * Rate bedeng itu "tidak tersedia" selamanya walau angkanya sudah masuk,
     * dan KPI jadi bergantung pada urutan pengetikan operator.
     *
     * Hanya mengisi yang MASIH KOSONG. Mengubah jumlah awal yang sudah ada
     * adalah koreksi, dan koreksi punya jalurnya sendiri yang ber-alasan dan
     * tercatat permanen (PRD A1).
     */
    await db
      .update(batch)
      .set({
        jumlahAwal: jumlahMasuk,
        tanggalSemai: bt.tanggalSemai ?? d.tanggalAktivitas,
      })
      .where(eq(batch.id, bt.id));
    jumlahAwalDiisi = true;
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

  // Perbarui status & identitas bedeng (klon & tanggal sambung dari milestone
  // sambung). Data susulan (mundur) tidak menyentuh status — hanya maju.
  if (!mundur) {
    const patch: Partial<typeof bedeng.$inferInsert> = {
      status: STATUS_SETELAH[tahap] as typeof bedeng.$inferInsert.status,
    };
    if (tahap === "sambung") {
      patch.tanggalSambungSelesai = d.tanggalAktivitas;
      if (d.klonEntresId) patch.klonEntresId = d.klonEntresId;
    }
    await db.update(bedeng).set(patch).where(eq(bedeng.id, d.bedengId));
  }

  await catatAudit(
    sesi,
    "buat",
    "catatan_tahap",
    rec.id,
    `Catat ${tahap} bedeng #${d.bedengId}` +
      (fotoUrls.length > 0 ? ` (${fotoUrls.length} foto)` : "") +
      // Pengisian susulan jumlah awal mengubah batch, bukan hanya menambah
      // catatan — dan ia menghidupkan Survival Rate bedeng ini. Disebut di
      // audit supaya perubahan angka itu punya jejak.
      (jumlahAwalDiisi
        ? `; jumlah awal batch ${bt.kode} diisi ${jumlahMasuk} dari catatan semai ini`
        : ""),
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

  const peringatan = [peringatanSambung, peringatanKonsistensi, catatanRekon]
    .filter(Boolean)
    .join(" ");
  return {
    sukses:
      `Milestone ${tahap} tersimpan.` +
      (peringatanMundur ? ` ${peringatanMundur}` : ""),
    peringatan: peringatan || undefined,
  };
}
