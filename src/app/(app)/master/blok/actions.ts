"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/db";
import { bedeng, blok } from "@/db/schema";
import { count, desc, eq, sql } from "drizzle-orm";
import { sesiUntukAksi } from "@/lib/guard";
import { rekamAksi } from "@/lib/urung";
import type { HasilAksi, TokenUrung } from "@/lib/hasil-aksi";
import { galatIndeksUnik } from "@/lib/galat-db";
import { idSah } from "@/lib/validasi";

/**
 * Kode blok sengaja dibatasi huruf dan angka tanpa spasi, dan disimpan huruf
 * besar. Tiga alasan, semuanya sudah ada di kode lain:
 *
 *  1. Kode ikut membentuk `bedeng.nomorKartu` (`KB-A-07`) yang tercetak di
 *     kartu F-A fisik — tanda hubung di dalam kode membuat pola itu ambigu.
 *  2. Kode dipakai sebagai parameter URL (`/pemeliharaan?blok=A`).
 *  3. Import baseline meng-uppercase kolom blok sebelum mencocokkan
 *     (`lib/excel/baseline.ts`), sehingga kode huruf kecil tidak akan pernah
 *     ketemu saat import.
 */
const POLA_KODE = /^[A-Z0-9]+$/;

const zKode = z
  .string()
  .min(1, "Kode blok wajib diisi")
  .max(8, "Kode blok maksimal 8 karakter")
  .refine(
    (s) => POLA_KODE.test(s),
    "Kode blok hanya boleh huruf dan angka, tanpa spasi atau tanda baca.",
  );

const zNama = z.string().trim().max(64, "Nama blok maksimal 64 karakter");

/**
 * Batas urutan. Dipakai validasi DAN penomoran otomatis — keduanya harus
 * memakai angka yang sama, karena nilai otomatis di luar batas ini membuat
 * form ubah blok itu ditolak browser sejak dibuka, pada kolom yang tidak
 * pernah disentuh operator.
 */
const MAKS_URUTAN = 999;

const zUrutan = z.coerce
  .number()
  .int()
  .min(0, "Urutan minimal 0")
  .max(MAKS_URUTAN, `Urutan maksimal ${MAKS_URUTAN}`);

/**
 * Baca kode dari form, sudah dirapikan dan dihurufbesarkan.
 *
 * Normalisasi dilakukan SEBELUM validasi supaya operator yang mengetik "tmr"
 * tetap diterima dan tersimpan sebagai "TMR" — bukan ditolak karena polanya.
 * Mengembalikan `undefined` bila isian tidak ikut terkirim sama sekali
 * (isian kode dinonaktifkan saat kode terkunci), dan string kosong bila
 * terkirim tetapi kosong, supaya pesan "wajib diisi" yang muncul.
 */
function bacaKode(formData: FormData): string | undefined {
  const v = formData.get("kode");
  if (typeof v !== "string") return undefined;
  return v.trim().toUpperCase();
}

/** Halaman yang menampilkan daftar atau pilihan blok. */
/**
 * Jalur yang sama dengan `segarkan()`, dalam bentuk daftar.
 *
 * Disimpan bersama rekaman perubahan supaya "urungkan" menyegarkan persis
 * halaman yang tadi disegarkan aksinya — undo yang benar di database tetapi
 * meninggalkan layar lama sama membingungkannya dengan undo yang gagal.
 * Rute dinamis ditulis dengan kurung siku dan dikenali `urung-actions.ts`.
 */
const JALUR = [
  "/master/blok",
  "/master/blok/[id]",
  "/blok",
  "/blok/[id]",
  "/pemeliharaan",
  "/master/personel",
];

function segarkan(): void {
  revalidatePath("/master/blok");
  // Seluruh halaman detail blok sekaligus — nama dan urutan tampil di sana.
  revalidatePath("/master/blok/[id]", "page");
  revalidatePath("/blok");
  revalidatePath("/blok/[id]", "page");
  revalidatePath("/pemeliharaan");
  revalidatePath("/master/personel");
}

async function hitungBedeng(blokId: number): Promise<number> {
  const [r] = await db
    .select({ n: count() })
    .from(bedeng)
    .where(eq(bedeng.blokId, blokId));
  return Number(r?.n ?? 0);
}

/* ------------------------------------------------------------------ */
/* Tambah                                                              */
/* ------------------------------------------------------------------ */

export type HasilForm = { galat?: string; sukses?: string; urung?: TokenUrung };

const skemaTambah = z.object({
  kode: zKode,
  nama: zNama.optional(),
  urutan: zUrutan.optional(),
});

export async function tambahBlok(
  _prev: HasilForm,
  formData: FormData,
): Promise<HasilForm> {
  let sesi;
  try {
    sesi = await sesiUntukAksi();
  } catch (e) {
    return { galat: (e as Error).message };
  }

  const parsed = skemaTambah.safeParse({
    kode: bacaKode(formData) ?? "",
    nama: formData.get("nama") || undefined,
    urutan: formData.get("urutan") || undefined,
  });
  if (!parsed.success) {
    return { galat: parsed.error.issues[0]?.message ?? "Isian tidak sah" };
  }
  const d = parsed.data;

  // Bila operator tidak menentukan urutan, blok baru diletakkan paling
  // belakang — menaruhnya di 0 akan menggeser A–H yang sudah tertata.
  //
  // Hasilnya DIJEPIT ke MAKS_URUTAN: tanpa itu, satu blok bernilai 999 membuat
  // blok berikutnya bernilai 1000 dan form ubahnya ditolak browser sejak
  // dibuka, sehingga blok itu tidak bisa diganti nama selamanya. Bila jepitan
  // ini membuat urutannya seri, kode yang menentukan susunan — dan operator
  // tetap bisa mengaturnya sendiri.
  let urutan = d.urutan;
  if (urutan === undefined) {
    const [terakhir] = await db
      .select({ urutan: blok.urutan })
      .from(blok)
      .orderBy(desc(blok.urutan))
      .limit(1);
    urutan = Math.min(MAKS_URUTAN, (terakhir?.urutan ?? 0) + 1);
  }

  const label = `Tambah blok "${d.kode}"${d.nama ? ` (${d.nama})` : ""}`;
  let urung;
  try {
    ({ urung } = await rekamAksi(
      sesi,
      { aksi: "buat", tabel: "blok", label, jalur: JALUR },
      async () => {
        const [baru] = await db
          .insert(blok)
          .values({ kode: d.kode, nama: d.nama || null, urutan })
          .returning();
        return baru.id;
      },
    ));
  } catch (e) {
    if (galatIndeksUnik(e, "blok_kode_idx")) {
      return { galat: `Blok dengan kode "${d.kode}" sudah ada.` };
    }
    throw e;
  }

  segarkan();
  return { sukses: `${label} tersimpan.`, urung };
}

/* ------------------------------------------------------------------ */
/* Ubah                                                                */
/* ------------------------------------------------------------------ */

export type HasilUbah = { galat?: string; sukses?: string; urung?: TokenUrung };

const skemaUbah = z.object({
  id: z.coerce.number().int().positive(),
  kode: zKode.optional(),
  nama: zNama.optional(),
  urutan: zUrutan.optional(),
});

/**
 * Ubah nama, urutan, dan — hanya dalam satu keadaan — kode blok.
 *
 * Nama dan urutan bebas diubah kapan saja: tidak ada data lain yang
 * bergantung padanya. Kode berbeda sifatnya. Ia ikut tercetak di
 * `bedeng.nomorKartu` (`KB-A-07`) pada kartu F-A fisik yang sudah dipegang
 * supervisor di lapangan, jadi mengubah kode blok yang sudah punya bedeng
 * membuat layar dan kertas menyebut bedeng yang berbeda — persis tautan audit
 * kertas↔digital yang jadi inti PRD §10.1. Karena itu kode terkunci begitu
 * blok punya bedeng; sebelum itu (blok yang baru dibuat, salah ketik) masih
 * bisa diperbaiki sendiri tanpa bantuan pengembang.
 */
export async function ubahBlok(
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
    // undefined bila isian kode tidak ikut terkirim (kode terkunci) — bukan
    // string kosong, supaya "tidak diubah" tidak tertukar dengan "dikosongkan".
    kode: bacaKode(formData),
    nama: formData.get("nama") || undefined,
    urutan: formData.get("urutan") || undefined,
  });
  if (!parsed.success) {
    return { galat: parsed.error.issues[0]?.message ?? "Isian tidak sah" };
  }
  const d = parsed.data;

  const [lama] = await db.select().from(blok).where(eq(blok.id, d.id)).limit(1);
  if (!lama) return { galat: "Blok tidak ditemukan." };

  const namaBaru = d.nama || null;
  const urutanBaru = d.urutan ?? lama.urutan;
  const gantiKode = d.kode !== undefined && d.kode !== lama.kode;

  if (gantiKode) {
    const jumlahBedeng = await hitungBedeng(d.id);
    if (jumlahBedeng > 0) {
      return {
        galat:
          `Kode blok "${lama.kode}" tidak bisa diubah karena sudah punya ` +
          `${jumlahBedeng} bedeng. Kode ikut tercetak pada nomor kartu ` +
          `(KB-${lama.kode}-01) di kartu F-A fisik lapangan — mengubahnya ` +
          `membuat layar dan kertas menyebut bedeng yang berbeda. ` +
          `Nama blok tetap bisa diubah.`,
      };
    }
  }

  const perubahan: string[] = [];
  if (gantiKode) perubahan.push(`kode "${lama.kode}" → "${d.kode}"`);
  if ((lama.nama ?? "") !== (namaBaru ?? "")) {
    perubahan.push(`nama "${lama.nama ?? "—"}" → "${namaBaru ?? "—"}"`);
  }
  if (urutanBaru !== lama.urutan) {
    perubahan.push(`urutan ${lama.urutan} → ${urutanBaru}`);
  }
  // Tidak ada yang berubah: jangan menulis baris audit palsu.
  if (perubahan.length === 0) return { sukses: "Tidak ada perubahan." };

  const ubahan: { kode?: string; nama: string | null; urutan: number } = {
    nama: namaBaru,
    urutan: urutanBaru,
  };
  if (gantiKode && d.kode) ubahan.kode = d.kode;

  let urung;
  try {
    ({ urung } = await rekamAksi(
      sesi,
      {
        aksi: "ubah",
        tabel: "blok",
        label: `Ubah blok ${lama.kode}: ${perubahan.join(", ")}`,
        jalur: JALUR,
      },
      async () => {
        await db.update(blok).set(ubahan).where(eq(blok.id, d.id));
        return d.id;
      },
    ));
  } catch (e) {
    if (galatIndeksUnik(e, "blok_kode_idx")) {
      return { galat: `Blok dengan kode "${d.kode}" sudah ada.` };
    }
    throw e;
  }

  segarkan();
  return { sukses: `Blok ${gantiKode ? d.kode : lama.kode} diperbarui.`, urung };
}

/* ------------------------------------------------------------------ */
/* Nonaktifkan / aktifkan                                              */
/* ------------------------------------------------------------------ */

/**
 * Blok nonaktif hilang dari pilihan input (tambah bedeng, personel, tab
 * pemeliharaan) tetapi seluruh data yang terlanjur tercatat di bawahnya TETAP
 * terbaca dan tetap dihitung di KPI — produksinya sungguh terjadi. Alasan yang
 * sama dengan bedeng nonaktif di `bedeng/actions.ts`.
 */
export async function ubahAktifBlok(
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
  if (!Number.isInteger(id)) return { galat: "Blok tidak sah." };

  const [b] = await db
    .select({ kode: blok.kode })
    .from(blok)
    .where(eq(blok.id, id))
    .limit(1);
  if (!b) return { galat: "Blok tidak ditemukan." }; // jangan mencatat audit atas blok fiktif

  const kerja = jadikanAktif ? "Aktifkan" : "Nonaktifkan";
  const { urung } = await rekamAksi(
    sesi,
    { aksi: "ubah", tabel: "blok", label: `${kerja} blok "${b.kode}"`, jalur: JALUR },
    async () => {
      await db.update(blok).set({ aktif: jadikanAktif }).where(eq(blok.id, id));
      return id;
    },
  );

  segarkan();
  return { sukses: `Blok ${b.kode} di${kerja.toLowerCase()}.`, urung };
}

/* ------------------------------------------------------------------ */
/* Hapus                                                               */
/* ------------------------------------------------------------------ */

/**
 * Hapus blok — HANYA bila belum dirujuk data mana pun.
 *
 * Blok dirujuk bedeng, personel (blok tanggung jawab), dan log pemeliharaan.
 * Menghapusnya saat sudah terpakai akan memutus riwayat produksi yang harus
 * bisa diaudit, jadi yang sudah terpakai hanya boleh dinonaktifkan.
 */
export async function hapusBlok(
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
  if (!Number.isInteger(id)) return { galat: "Blok tidak sah." };

  const [b] = await db.select().from(blok).where(eq(blok.id, id)).limit(1);
  if (!b) return { galat: "Blok tidak ditemukan." };

  const [pakai] = await db.execute(sql`
    select
      (select count(*) from bedeng           where blok_id = ${id})::int
    + (select count(*) from master_personel  where blok_id = ${id})::int
    + (select count(*) from log_pemeliharaan where blok_id = ${id})::int
    as n
  `);
  const dipakai = Number((pakai as { n: number } | undefined)?.n ?? 0);

  if (dipakai > 0) {
    return {
      galat:
        `Blok "${b.kode}" sudah dipakai ${dipakai} data (bedeng, personel, atau ` +
        `log pemeliharaan) sehingga tidak bisa dihapus — menghapusnya akan ` +
        `memutus riwayat produksi. Gunakan Nonaktifkan agar ia tidak lagi ` +
        `muncul sebagai pilihan, sementara data lama tetap terbaca.`,
    };
  }

  const { urung } = await rekamAksi(
    sesi,
    { aksi: "hapus", tabel: "blok", label: `Hapus blok "${b.kode}" (belum terpakai)`, jalur: JALUR },
    async () => {
      await db.delete(blok).where(eq(blok.id, id));
      return id;
    },
  );
  segarkan();

  /*
   * Dialihkan dari SERVER, dan nomor entri auditnya dititipkan di URL.
   *
   * Halaman ini sudah tidak punya blok untuk ditampilkan; menyegarkannya
   * berarti 404. Pengalihan dari klien pernah dicoba supaya hasilnya sempat
   * dibaca dan snackbar muncul, tetapi selalu kalah cepat: setiap aksi yang
   * menyegarkan apa pun membuat Next merender ulang halaman berjalan lebih
   * dulu, dan komponennya dilepas sebelum sempat berpindah.
   *
   * `redirect()` melempar sehingga tidak ada hasil yang bisa dibaca, jadi
   * tombol Urungkan-nya dibawa lewat `?urung=` dan dipungut `PembacaUrungUrl`
   * di tujuan.
   */
  redirect(urung ? `/master/blok?urung=${urung.auditId}` : "/master/blok");
}
