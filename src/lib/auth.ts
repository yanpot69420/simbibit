/**
 * Autentikasi sesi minimal: bcrypt untuk kata sandi, JWT bertanda tangan
 * (jose) di cookie httpOnly untuk sesi.
 *
 * Sengaja tanpa pustaka auth pihak ketiga. Sistem ini hanya punya tiga peran
 * dan satu pengguna harian; kode ~100 baris yang bisa dibaca utuh lebih mudah
 * dirawat PIC setelah serah terima daripada kerangka kerja yang harus dipelajari
 * lebih dulu — dan itu justru alasan utama pemilihan arsitektur di PRD §13.
 */

import "server-only";
import { cache } from "react";
import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import bcrypt from "bcryptjs";
import { db } from "@/db";
import { users, type Peran } from "@/db/schema";
import { eq } from "drizzle-orm";

const NAMA_COOKIE = "simbibit_sesi";
const UMUR_SESI_DETIK = 60 * 60 * 12; // 12 jam — satu hari kerja operator

function kunci(): Uint8Array {
  const secret = process.env.AUTH_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error(
      "AUTH_SECRET belum diisi atau kurang dari 32 karakter. Bangkitkan dengan: openssl rand -base64 32",
    );
  }
  return new TextEncoder().encode(secret);
}

export type Sesi = {
  userId: number;
  username: string;
  nama: string;
  peran: Peran;
  instansi: string | null;
};

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 12);
}

/**
 * Memverifikasi kredensial. Mengembalikan null untuk SEMUA kegagalan
 * (pengguna tidak ada, nonaktif, sandi salah) supaya pesan galat tidak
 * membocorkan username mana yang terdaftar.
 */
export async function verifikasiKredensial(
  username: string,
  password: string,
): Promise<Sesi | null> {
  const [user] = await db
    .select()
    .from(users)
    .where(eq(users.username, username.trim().toLowerCase()))
    .limit(1);

  if (!user || !user.aktif) return null;
  if (!(await bcrypt.compare(password, user.passwordHash))) return null;

  return {
    userId: user.id,
    username: user.username,
    nama: user.nama,
    peran: user.peran,
    instansi: user.instansi ?? null,
  };
}

export async function buatSesi(sesi: Sesi): Promise<void> {
  const token = await new SignJWT({ ...sesi })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${UMUR_SESI_DETIK}s`)
    .sign(kunci());

  // cookies() asinkron sejak Next 16.
  const jar = await cookies();
  jar.set(NAMA_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: UMUR_SESI_DETIK,
  });
}

export async function hapusSesi(): Promise<void> {
  const jar = await cookies();
  jar.delete(NAMA_COOKIE);
}

/**
 * Mengembalikan sesi aktif, atau null bila tidak ada / tanda tangan tidak sah /
 * kedaluwarsa / akunnya sudah dinonaktifkan.
 *
 * Token yang sah BUKAN akhir pemeriksaan. Isi token dibekukan saat login dan
 * berlaku 12 jam, sehingga tanpa menengok database, akun pemeriksa yang
 * dinonaktifkan tetap bisa membuka data setengah hari penuh, dan peran yang
 * diturunkan baru berlaku esok hari. Karena itu peran, nama, dan status aktif
 * dibaca ULANG dari `users` di tiap permintaan; token hanya dipakai untuk
 * mengetahui SIAPA yang mengklaim, bukan APA haknya.
 *
 * Dibungkus `cache()` dari React — pola Data Access Layer yang dianjurkan
 * dokumentasi Next.js versi ini. Memoisasinya berlaku satu permintaan saja,
 * jadi halaman yang memanggil `wajibSesi()` lalu `wajibBisaTulis()` tetap
 * hanya sekali menyentuh database, sementara permintaan berikutnya tetap
 * melihat perubahan yang baru saja disimpan admin.
 */
export const bacaSesi = cache(async (): Promise<Sesi | null> => {
  const jar = await cookies();
  const token = jar.get(NAMA_COOKIE)?.value;
  if (!token) return null;

  let userId: number;
  try {
    const { payload } = await jwtVerify(token, kunci());
    userId = payload.userId as number;
  } catch {
    return null;
  }
  if (!Number.isInteger(userId)) return null;

  const [user] = await db
    .select()
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);

  // Akun hilang atau dinonaktifkan -> sesi tidak berlaku lagi, seketika.
  if (!user || !user.aktif) return null;

  return {
    userId: user.id,
    username: user.username,
    nama: user.nama,
    peran: user.peran,
    instansi: user.instansi ?? null,
  };
});

export const NAMA_COOKIE_SESI = NAMA_COOKIE;
