"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import { bedeng, blok } from "@/db/schema";
import { and, eq, inArray } from "drizzle-orm";
import { sesiUntukAksi } from "@/lib/guard";
import { catatAudit } from "@/lib/audit";
import {
  rincianPakaiBedeng,
  teksPakai,
  totalPakai,
} from "@/lib/bedeng-terpakai";

/**
 * Halaman yang menampilkan bedeng. Detail blok ikut disegarkan karena sejak
 * layar Blok punya halaman detail, di sanalah bedeng ditambah dan dihapus.
 */
function segarkanBedeng(bedengId?: number): void {
  revalidatePath("/bedeng");
  revalidatePath("/master/blok");
  revalidatePath("/master/blok/[id]", "page");
  if (bedengId) revalidatePath(`/bedeng/${bedengId}`);
}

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
  segarkanBedeng();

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
  segarkanBedeng(id);
}

/* ------------------------------------------------------------------ */
/* Hapus bedeng                                                        */
/* ------------------------------------------------------------------ */

export type HasilHapusBedeng = { galat?: string; sukses?: string };

/**
 * Hapus bedeng — HANYA bila belum menyentuh data apa pun.
 *
 * Yang dilayani: bedeng yang salah masuk, mis. operator menambah rentang
 * 01–40 padahal blok itu hanya berisi 38 papan. Tanpa jalur ini, salah ketik
 * menumpuk selamanya sebagai baris nonaktif dan tidak ada cara
 * membersihkannya dari aplikasi.
 *
 * Yang TIDAK dilayani: bedeng yang sudah punya riwayat. Ia dirujuk batch,
 * catatan tahap, kematian, mutasi, muatan trip, dan alokasi BAST — seluruh
 * jejak yang menjadi dasar laporan ke BPSB. Untuk itu ada Nonaktifkan, yang
 * menyembunyikannya dari pilihan input tetapi mempertahankan angkanya di KPI:
 * produksinya sungguh terjadi, dan menghapusnya akan memalsukan laporan.
 */
export async function hapusBedeng(
  _prev: HasilHapusBedeng,
  formData: FormData,
): Promise<HasilHapusBedeng> {
  let sesi;
  try {
    sesi = await sesiUntukAksi();
  } catch (e) {
    return { galat: (e as Error).message };
  }

  const id = Number(formData.get("id"));
  if (!Number.isInteger(id)) return { galat: "Bedeng tidak sah." };

  const [bd] = await db
    .select({ id: bedeng.id, nomor: bedeng.nomor, kodeBlok: blok.kode })
    .from(bedeng)
    .innerJoin(blok, eq(blok.id, bedeng.blokId))
    .where(eq(bedeng.id, id))
    .limit(1);
  if (!bd) return { galat: "Bedeng tidak ditemukan." };

  const label = `${bd.kodeBlok}-${bd.nomor}`;

  const pakai = (await rincianPakaiBedeng([id])).get(id)!;
  if (totalPakai(pakai) > 0) {
    return {
      galat:
        `Bedeng ${label} tidak bisa dihapus karena sudah punya ` +
        `${teksPakai(pakai)}. ` +
        `Menghapusnya akan memutus riwayat produksi yang jadi dasar laporan. ` +
        `Gunakan Nonaktifkan — bedeng hilang dari pilihan input, tetapi angkanya tetap terhitung.`,
    };
  }

  await db.delete(bedeng).where(eq(bedeng.id, id));
  await catatAudit(sesi, "hapus", "bedeng", id, `Hapus bedeng ${label} (belum terpakai)`);
  segarkanBedeng();
  return { sukses: `Bedeng ${label} dihapus.` };
}

/* ------------------------------------------------------------------ */
/* Hapus bedeng massal (per rentang nomor)                             */
/* ------------------------------------------------------------------ */

export type HasilHapusMassal = {
  galat?: string;
  sukses?: string;
  peringatan?: string;
};

const skemaMassal = z
  .object({
    blokId: z.coerce.number().int().positive("Blok wajib dipilih"),
    dari: z.coerce.number().int().min(1, "Nomor awal minimal 1").max(999),
    sampai: z.coerce.number().int().min(1).max(999),
  })
  .refine((d) => d.sampai >= d.dari, {
    message: "Nomor akhir tidak boleh lebih kecil dari nomor awal",
    path: ["sampai"],
  })
  .refine((d) => d.sampai - d.dari + 1 <= 100, {
    message: "Maksimal 100 bedeng sekali hapus",
    path: ["sampai"],
  });

/**
 * Hapus sekumpulan bedeng dalam satu rentang nomor.
 *
 * Yang dilayani: membersihkan bedeng yang tidak pernah ada papannya di
 * lapangan. Seed memakai pembagian SEMENTARA 6x38 + 2x37 (PRD §18.3), dan
 * setelah import baseline menyesuaikan jumlah sungguhan, puluhan bedeng
 * placeholder tertinggal di beberapa blok sekaligus. Menghapusnya satu per
 * satu berarti puluhan kali klik untuk satu pekerjaan yang sama.
 *
 * Aturannya IDENTIK dengan hapus satuan — bedeng yang sudah menyentuh data
 * tidak ikut terhapus, memakai definisi yang sama di `lib/bedeng-terpakai`.
 * Yang tertahan tidak menggagalkan seluruh rentang, melainkan dilaporkan
 * satu per satu: perilakunya sengaja sejajar dengan `tambahBedeng`, yang juga
 * melewati nomor bermasalah alih-alih membatalkan semuanya.
 */
export async function hapusBedengMassal(
  _prev: HasilHapusMassal,
  formData: FormData,
): Promise<HasilHapusMassal> {
  let sesi;
  try {
    sesi = await sesiUntukAksi();
  } catch (e) {
    return { galat: (e as Error).message };
  }

  const parsed = skemaMassal.safeParse({
    blokId: formData.get("blokId"),
    dari: formData.get("dari"),
    sampai: formData.get("sampai"),
  });
  if (!parsed.success) {
    return { galat: parsed.error.issues[0]?.message ?? "Isian tidak sah" };
  }
  const { blokId, dari, sampai } = parsed.data;

  const [bl] = await db.select().from(blok).where(eq(blok.id, blokId)).limit(1);
  if (!bl) return { galat: "Blok tidak ditemukan." };

  const nomorDiminta = Array.from({ length: sampai - dari + 1 }, (_, i) =>
    padNomor(dari + i),
  );

  const kandidat = await db
    .select({ id: bedeng.id, nomor: bedeng.nomor })
    .from(bedeng)
    .where(and(eq(bedeng.blokId, blokId), inArray(bedeng.nomor, nomorDiminta)));

  if (kandidat.length === 0) {
    return {
      galat: `Tidak ada bedeng bernomor ${dari}–${sampai} di blok ${bl.kode}.`,
    };
  }

  const pakai = await rincianPakaiBedeng(kandidat.map((b) => b.id));
  const bolehHapus: typeof kandidat = [];
  const tertahan: { nomor: string; sebab: string }[] = [];

  // Diurutkan menurut nomor. Urutan bawaan dari database sewenang-wenang, dan
  // baris audit "Hapus 5 bedeng: 34, 35, 33, 36, 37" lebih sulit dicocokkan
  // dengan papan lapangan daripada "33, 34, 35, 36, 37".
  for (const b of [...kandidat].sort((a, c) => a.nomor.localeCompare(c.nomor))) {
    const r = pakai.get(b.id)!;
    if (totalPakai(r) === 0) bolehHapus.push(b);
    else tertahan.push({ nomor: b.nomor, sebab: teksPakai(r) });
  }

  if (bolehHapus.length === 0) {
    return {
      galat:
        `Tidak ada yang dihapus. Seluruh ${kandidat.length} bedeng pada rentang ` +
        `${dari}–${sampai} sudah punya data: ` +
        `${tertahan.map((t) => `${bl.kode}-${t.nomor} (${t.sebab})`).join("; ")}. ` +
        `Gunakan Nonaktifkan bila bedeng itu tidak dipakai lagi.`,
    };
  }

  await db.delete(bedeng).where(
    inArray(
      bedeng.id,
      bolehHapus.map((b) => b.id),
    ),
  );

  const daftarNomor = bolehHapus.map((b) => b.nomor).join(", ");
  await catatAudit(
    sesi,
    "hapus",
    "bedeng",
    null,
    `Hapus ${bolehHapus.length} bedeng di blok ${bl.kode}: ${daftarNomor}` +
      (tertahan.length > 0 ? ` (${tertahan.length} ditahan karena sudah terpakai)` : ""),
  );
  segarkanBedeng();

  return {
    sukses: `${bolehHapus.length} bedeng dihapus dari blok ${bl.kode}: ${daftarNomor}.`,
    peringatan:
      tertahan.length > 0
        ? `${tertahan.length} bedeng TIDAK dihapus karena sudah punya data: ` +
          `${tertahan.map((t) => `${bl.kode}-${t.nomor} (${t.sebab})`).join("; ")}.`
        : undefined,
  };
}
