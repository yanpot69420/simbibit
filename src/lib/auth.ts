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

/** Mengembalikan sesi aktif, atau null bila tidak ada / tanda tangan tidak sah / kedaluwarsa. */
export async function bacaSesi(): Promise<Sesi | null> {
  const jar = await cookies();
  const token = jar.get(NAMA_COOKIE)?.value;
  if (!token) return null;

  try {
    const { payload } = await jwtVerify(token, kunci());
    return {
      userId: payload.userId as number,
      username: payload.username as string,
      nama: payload.nama as string,
      peran: payload.peran as Peran,
      instansi: (payload.instansi as string | null) ?? null,
    };
  } catch {
    return null;
  }
}

export const NAMA_COOKIE_SESI = NAMA_COOKIE;
