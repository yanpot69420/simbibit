"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/db";
import { auditLog } from "@/db/schema";
import { buatSesi, hapusSesi, verifikasiKredensial, bacaSesi } from "@/lib/auth";

const skema = z.object({
  username: z.string().trim().min(1, "Nama pengguna wajib diisi"),
  password: z.string().min(1, "Kata sandi wajib diisi"),
  lanjut: z.string().optional(),
});

export type HasilMasuk = { galat?: string };

export async function masuk(
  _sebelumnya: HasilMasuk,
  formData: FormData,
): Promise<HasilMasuk> {
  const parsed = skema.safeParse({
    username: formData.get("username"),
    password: formData.get("password"),
    lanjut: formData.get("lanjut") ?? undefined,
  });

  if (!parsed.success) {
    return { galat: parsed.error.issues[0]?.message ?? "Isian tidak sah" };
  }

  const sesi = await verifikasiKredensial(
    parsed.data.username,
    parsed.data.password,
  );

  if (!sesi) {
    // Pesan sengaja tidak membedakan "pengguna tidak ada" dari "sandi salah".
    return { galat: "Nama pengguna atau kata sandi salah." };
  }

  await buatSesi(sesi);
  await db.insert(auditLog).values({
    aksi: "login",
    userId: sesi.userId,
    ringkasan: `${sesi.username} masuk`,
  });

  const tujuan = parsed.data.lanjut?.startsWith("/") ? parsed.data.lanjut : "/";
  redirect(tujuan);
}

export async function keluar() {
  const sesi = await bacaSesi();
  if (sesi) {
    await db.insert(auditLog).values({
      aksi: "logout",
      userId: sesi.userId,
      ringkasan: `${sesi.username} keluar`,
    });
  }
  await hapusSesi();
  redirect("/login");
}
