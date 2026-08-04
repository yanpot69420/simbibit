"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/db";
import { auditLog } from "@/db/schema";
import { buatSesi, hapusSesi, verifikasiKredensial, bacaSesi } from "@/lib/auth";
import { periksaBatas, catatGagal, resetBatas } from "@/lib/batas-percobaan";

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

  // Pembatasan dikunci pada nama pengguna, bukan IP: di balik proxy Coolify
  // seluruh permintaan bisa tampak berasal dari satu IP, sehingga pembatasan
  // per-IP berisiko mengunci operator yang sah bersamaan dengan penyerang.
  const kunci = parsed.data.username.trim().toLowerCase();
  const batas = periksaBatas(kunci);
  if (!batas.boleh) {
    const menit = Math.ceil(batas.detikLagi / 60);
    return {
      galat: `Terlalu banyak percobaan gagal. Coba lagi dalam ${menit} menit.`,
    };
  }

  const sesi = await verifikasiKredensial(
    parsed.data.username,
    parsed.data.password,
  );

  if (!sesi) {
    const setelah = catatGagal(kunci);
    // Pesan sengaja tidak membedakan "pengguna tidak ada" dari "sandi salah".
    if (!setelah.boleh) {
      const menit = Math.ceil(setelah.detikLagi / 60);
      return {
        galat: `Nama pengguna atau kata sandi salah. Percobaan dikunci ${menit} menit.`,
      };
    }
    return { galat: "Nama pengguna atau kata sandi salah." };
  }

  resetBatas(kunci);
  await buatSesi(sesi);
  await db.insert(auditLog).values({
    aksi: "login",
    userId: sesi.userId,
    ringkasan: `${sesi.username} masuk`,
  });

  // Hanya jalur internal. Memeriksa `startsWith("/")` saja tidak cukup:
  // "//evil.com" adalah URL protokol-relatif, sehingga pengguna yang baru
  // berhasil masuk justru dilempar ke domain lain — umpan phishing yang
  // tautan awalnya tampak sah karena memang domain SIMBIBIT. Sebagian browser
  // memperlakukan "/\evil.com" dengan cara yang sama, jadi ikut ditolak.
  const lanjut = parsed.data.lanjut ?? "";
  const tujuan = /^\/(?![/\\])/.test(lanjut) ? lanjut : "/";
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
