"use server";

import { z } from "zod";
import { db } from "@/db";
import { users } from "@/db/schema";
import { eq } from "drizzle-orm";
import {
  bacaSesi,
  hashPassword,
  verifikasiKredensial,
} from "@/lib/auth";
import { catatAudit } from "@/lib/audit";
import { catatGagal, periksaBatas, resetBatas } from "@/lib/batas-percobaan";

/**
 * Ganti sandi sendiri — berlaku untuk SEMUA peran, termasuk pemeriksa.
 *
 * Sebelum ini satu-satunya jalur mengganti sandi adalah layar Akun yang hanya
 * bisa dibuka admin, dan yang dilakukannya adalah mereset sandi ORANG LAIN.
 * Akibatnya operator dan pemeriksa PPK/BPSB tidak punya cara mengamankan
 * akunnya sendiri: mereka harus minta admin, yang lalu ikut mengetahui
 * sandinya. Padahal seed memberi keempat akun sandi awal yang sama.
 *
 * Sengaja TIDAK memakai `sesiUntukAksi()`: penjaga itu menolak peran viewer
 * karena viewer tidak boleh mengubah data produksi. Mengganti sandi sendiri
 * bukan mengubah data produksi, dan justru pemeriksa yang paling butuh.
 */
const skema = z
  .object({
    sandiLama: z.string().min(1, "Sandi lama wajib diisi"),
    sandiBaru: z
      .string()
      .min(8, "Sandi baru minimal 8 karakter")
      .max(200, "Sandi baru terlalu panjang"),
    konfirmasi: z.string().min(1, "Konfirmasi sandi wajib diisi"),
  })
  .refine((d) => d.sandiBaru === d.konfirmasi, {
    message: "Konfirmasi tidak sama dengan sandi baru",
    path: ["konfirmasi"],
  })
  .refine((d) => d.sandiBaru !== d.sandiLama, {
    message: "Sandi baru harus berbeda dari sandi lama",
    path: ["sandiBaru"],
  });

export type HasilGantiSandi = { galat?: string; sukses?: string };

export async function gantiSandiSendiri(
  _prev: HasilGantiSandi,
  formData: FormData,
): Promise<HasilGantiSandi> {
  const sesi = await bacaSesi();
  if (!sesi) return { galat: "Sesi berakhir. Silakan masuk kembali." };

  const parsed = skema.safeParse({
    sandiLama: formData.get("sandiLama"),
    sandiBaru: formData.get("sandiBaru"),
    konfirmasi: formData.get("konfirmasi"),
  });
  if (!parsed.success) {
    return { galat: parsed.error.issues[0]?.message ?? "Isian tidak sah" };
  }

  /*
   * Dibatasi seperti halaman masuk. Tanpa ini, seseorang yang menemukan
   * peramban operator dalam keadaan terbuka bisa menebak sandi lama
   * sebanyak-banyaknya — dan sandi lama adalah satu-satunya yang menghalangi
   * dia mengunci pemilik akun dari akunnya sendiri.
   */
  const kunci = `ganti-sandi:${sesi.userId}`;
  const batas = periksaBatas(kunci);
  if (!batas.boleh) {
    return {
      galat: `Terlalu banyak percobaan gagal. Coba lagi dalam ${Math.ceil(batas.detikLagi / 60)} menit.`,
    };
  }

  // Verifikasi sandi lama lewat jalur yang sama dengan halaman masuk.
  const sah = await verifikasiKredensial(sesi.username, parsed.data.sandiLama);
  if (!sah) {
    const setelah = catatGagal(kunci);
    return {
      galat: setelah.boleh
        ? "Sandi lama salah."
        : `Sandi lama salah. Percobaan dikunci ${Math.ceil(setelah.detikLagi / 60)} menit.`,
    };
  }

  await db
    .update(users)
    .set({ passwordHash: await hashPassword(parsed.data.sandiBaru) })
    .where(eq(users.id, sesi.userId));

  resetBatas(kunci);

  // Isi sandi TIDAK pernah masuk audit log — hanya peristiwanya.
  await catatAudit(
    sesi,
    "ubah",
    "users",
    sesi.userId,
    `${sesi.username} mengganti sandinya sendiri`,
  );

  return {
    sukses:
      "Sandi berhasil diganti. Pakai sandi baru saat masuk berikutnya.",
  };
}
