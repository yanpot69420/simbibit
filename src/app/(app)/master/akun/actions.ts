"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import { users } from "@/db/schema";
import { eq } from "drizzle-orm";
import { wajibPeran } from "@/lib/guard";
import { hashPassword } from "@/lib/auth";
import { catatAudit } from "@/lib/audit";

/**
 * Pengelolaan akun — hanya admin (PRD §5.1: "Admin teknis: kelola akun").
 *
 * Tidak ada penghapusan akun. `audit_log.user_id` merujuk baris ini, dan
 * jejak siapa mencetak laporan atau mengoreksi angka harus tetap bisa dibaca
 * bertahun-tahun kemudian. Akun yang tidak dipakai dinonaktifkan.
 */
async function wajibAdmin() {
  return wajibPeran("admin");
}

const skemaTambah = z.object({
  username: z
    .string()
    .trim()
    .toLowerCase()
    .min(3, "Nama pengguna minimal 3 karakter")
    .max(64)
    .regex(/^[a-z0-9._-]+$/, "Nama pengguna hanya boleh huruf kecil, angka, titik, strip."),
  nama: z.string().trim().min(2, "Nama lengkap wajib diisi").max(128),
  peran: z.enum(["admin", "operator", "viewer"]),
  instansi: z.enum(["ppk", "bpsb"]).optional(),
  sandi: z.string().min(8, "Kata sandi minimal 8 karakter").max(200),
});

export type HasilAkun = { galat?: string; sukses?: string };

export async function tambahAkun(
  _prev: HasilAkun,
  formData: FormData,
): Promise<HasilAkun> {
  let sesi;
  try {
    sesi = await wajibAdmin();
  } catch {
    return { galat: "Hanya admin yang boleh mengelola akun." };
  }

  const parsed = skemaTambah.safeParse({
    username: formData.get("username"),
    nama: formData.get("nama"),
    peran: formData.get("peran"),
    instansi: formData.get("instansi") || undefined,
    sandi: formData.get("sandi"),
  });
  if (!parsed.success) {
    return { galat: parsed.error.issues[0]?.message ?? "Isian tidak sah" };
  }
  const d = parsed.data;

  if (d.peran === "viewer" && !d.instansi) {
    return { galat: "Akun pemeriksa wajib menyebut instansi (PPK atau BPSB)." };
  }

  const [ada] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.username, d.username))
    .limit(1);
  if (ada) return { galat: `Nama pengguna "${d.username}" sudah dipakai.` };

  const [rec] = await db
    .insert(users)
    .values({
      username: d.username,
      passwordHash: await hashPassword(d.sandi),
      nama: d.nama,
      peran: d.peran,
      instansi: d.peran === "viewer" ? d.instansi : null,
    })
    .returning({ id: users.id });

  await catatAudit(
    sesi,
    "buat",
    "users",
    rec.id,
    `Tambah akun ${d.username} (${d.peran}${d.instansi ? `/${d.instansi}` : ""})`,
  );
  revalidatePath("/master/akun");
  return { sukses: `Akun "${d.username}" dibuat. Sampaikan sandinya lewat kanal aman.` };
}

/** Reset kata sandi. Sandi lama tidak pernah bisa dibaca — hanya diganti. */
const skemaSandi = z.object({
  id: z.coerce.number().int().positive(),
  sandi: z.string().min(8, "Kata sandi minimal 8 karakter").max(200),
});

export async function resetSandi(
  _prev: HasilAkun,
  formData: FormData,
): Promise<HasilAkun> {
  let sesi;
  try {
    sesi = await wajibAdmin();
  } catch {
    return { galat: "Hanya admin yang boleh mengelola akun." };
  }

  const parsed = skemaSandi.safeParse({
    id: formData.get("id"),
    sandi: formData.get("sandi"),
  });
  if (!parsed.success) {
    return { galat: parsed.error.issues[0]?.message ?? "Isian tidak sah" };
  }

  const [u] = await db
    .select({ username: users.username })
    .from(users)
    .where(eq(users.id, parsed.data.id))
    .limit(1);
  if (!u) return { galat: "Akun tidak ditemukan." };

  await db
    .update(users)
    .set({ passwordHash: await hashPassword(parsed.data.sandi) })
    .where(eq(users.id, parsed.data.id));

  await catatAudit(sesi, "ubah", "users", parsed.data.id, `Reset sandi akun ${u.username}`);
  revalidatePath("/master/akun");
  return {
    sukses: `Sandi "${u.username}" diganti. Sesi yang sedang berjalan BELUM terputus — lihat catatan di halaman ini.`,
  };
}

/**
 * Nonaktifkan / aktifkan akun.
 *
 * Admin dicegah menonaktifkan dirinya sendiri: tidak ada jalur pemulihan lewat
 * aplikasi, sehingga satu klik keliru bisa mengunci seluruh pengelolaan akun
 * dan hanya bisa dibuka lewat SQL langsung ke database.
 */
export async function ubahAktifAkun(formData: FormData): Promise<void> {
  const sesi = await wajibAdmin();
  const id = Number(formData.get("id"));
  const jadikanAktif = String(formData.get("aktif")) === "true";
  if (!Number.isInteger(id)) return;
  if (id === sesi.userId && !jadikanAktif) return;

  const [u] = await db
    .select({ username: users.username })
    .from(users)
    .where(eq(users.id, id))
    .limit(1);
  if (!u) return;

  await db.update(users).set({ aktif: jadikanAktif }).where(eq(users.id, id));
  await catatAudit(
    sesi,
    "ubah",
    "users",
    id,
    `${jadikanAktif ? "Aktifkan" : "Nonaktifkan"} akun ${u.username}`,
  );
  revalidatePath("/master/akun");
}
