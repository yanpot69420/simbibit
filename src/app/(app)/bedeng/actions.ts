"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import { bedeng, blok } from "@/db/schema";
import { and, eq, inArray } from "drizzle-orm";
import { sesiUntukAksi } from "@/lib/guard";
import { catatAudit } from "@/lib/audit";

/**
 * Tambah bedeng, satuan atau per rentang.
 *
 * Jumlah bedeng sungguhan di lapangan belum pasti: seed hanya memakai
 * pembagian SEMENTARA 6x38 + 2x37 (PRD §18.3). Karena itu operator harus bisa
 * menyesuaikannya sendiri tanpa SQL — dan biasanya yang dibutuhkan bukan
 * "tambah satu" melainkan "blok A ternyata 42, tambahkan 39-42".
 *
 * Nomor disimpan ber-padding dua digit ("07") mengikuti pola seed, dan
 * `nomorKartu` dibangkitkan sebagai KB-{blok}-{nomor} agar tautan ke kartu
 * fisik F-A tetap konsisten.
 */
const skema = z
  .object({
    blokId: z.coerce.number().int().positive("Blok wajib dipilih"),
    dari: z.coerce.number().int().min(1, "Nomor awal minimal 1").max(999),
    sampai: z.coerce.number().int().min(1).max(999).optional(),
  })
  .refine((d) => (d.sampai ?? d.dari) >= d.dari, {
    message: "Nomor akhir tidak boleh lebih kecil dari nomor awal",
    path: ["sampai"],
  })
  .refine((d) => (d.sampai ?? d.dari) - d.dari + 1 <= 100, {
    message: "Maksimal 100 bedeng sekali tambah",
    path: ["sampai"],
  });

export type HasilTambahBedeng = {
  galat?: string;
  sukses?: string;
  peringatan?: string;
};

const padNomor = (n: number) => String(n).padStart(2, "0");

export async function tambahBedeng(
  _prev: HasilTambahBedeng,
  formData: FormData,
): Promise<HasilTambahBedeng> {
  let sesi;
  try {
    sesi = await sesiUntukAksi();
  } catch (e) {
    return { galat: (e as Error).message };
  }

  const parsed = skema.safeParse({
    blokId: formData.get("blokId"),
    dari: formData.get("dari"),
    sampai: formData.get("sampai") || undefined,
  });
  if (!parsed.success) {
    return { galat: parsed.error.issues[0]?.message ?? "Isian tidak sah" };
  }
  const { blokId, dari } = parsed.data;
  const sampai = parsed.data.sampai ?? dari;

  const [bl] = await db.select().from(blok).where(eq(blok.id, blokId)).limit(1);
  if (!bl) return { galat: "Blok tidak ditemukan." };

  const nomorDiminta = Array.from({ length: sampai - dari + 1 }, (_, i) =>
    padNomor(dari + i),
  );

  // Nomor yang sudah ada dilewati, bukan menggagalkan seluruh rentang —
  // operator yang menambah 39-42 padahal 39 sudah ada tetap mendapat 40-42.
  const sudahAda = await db
    .select({ nomor: bedeng.nomor })
    .from(bedeng)
    .where(and(eq(bedeng.blokId, blokId), inArray(bedeng.nomor, nomorDiminta)));
  const setAda = new Set(sudahAda.map((r) => r.nomor));

  const baru = nomorDiminta.filter((n) => !setAda.has(n));
  if (baru.length === 0) {
    return {
      galat: `Semua nomor ${dari}–${sampai} sudah ada di blok ${bl.kode}. Tidak ada yang ditambahkan.`,
    };
  }

  await db.insert(bedeng).values(
    baru.map((nomor) => ({
      blokId,
      nomor,
      nomorKartu: `KB-${bl.kode}-${nomor}`,
      status: "kosong" as const,
    })),
  );

  await catatAudit(
    sesi,
    "buat",
    "bedeng",
    null,
    `Tambah ${baru.length} bedeng di blok ${bl.kode}: ${baru.join(", ")}`,
  );
  revalidatePath("/bedeng");

  return {
    sukses: `${baru.length} bedeng ditambahkan di blok ${bl.kode} (${baru[0]}${baru.length > 1 ? `–${baru[baru.length - 1]}` : ""}).`,
    peringatan:
      setAda.size > 0
        ? `${setAda.size} nomor dilewati karena sudah ada: ${[...setAda].join(", ")}.`
        : undefined,
  };
}

/**
 * Nonaktifkan / aktifkan kembali sebuah bedeng.
 *
 * Sengaja BUKAN penghapusan: bedeng yang sudah punya catatan tahap, batch,
 * atau kematian dirujuk foreign key, dan riwayat produksinya tetap harus bisa
 * diaudit. Bedeng nonaktif hilang dari daftar & pilihan input, tetapi
 * milestone yang terlanjur tercatat TETAP dihitung di KPI — produksinya
 * sungguh terjadi, dan menghapusnya dari angka akan memalsukan laporan.
 */
export async function ubahAktifBedeng(formData: FormData): Promise<void> {
  const sesi = await sesiUntukAksi();
  const id = Number(formData.get("id"));
  const jadikanAktif = String(formData.get("aktif")) === "true";
  if (!Number.isInteger(id)) return;

  const [ada] = await db
    .select({ id: bedeng.id })
    .from(bedeng)
    .where(eq(bedeng.id, id))
    .limit(1);
  if (!ada) return; // jangan mencatat audit atas bedeng fiktif

  await db.update(bedeng).set({ aktif: jadikanAktif }).where(eq(bedeng.id, id));
  await catatAudit(
    sesi,
    "ubah",
    "bedeng",
    id,
    `${jadikanAktif ? "Aktifkan" : "Nonaktifkan"} bedeng #${id}`,
  );
  revalidatePath(`/bedeng/${id}`);
  revalidatePath("/bedeng");
}
