"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { wajibPeran } from "@/lib/guard";
import { rekamAksi } from "@/lib/urung";
import { sql } from "drizzle-orm";
import type { TokenUrung } from "@/lib/hasil-aksi";
import {
  bukaKunciSnapshot,
  nomorLaporanMingguan,
  snapshotPeriode,
} from "@/lib/laporan-mingguan";
import { tanggalSah } from "@/lib/validasi";

export type HasilBukaKunci = {
  galat?: string;
  sukses?: string;
  peringatan?: string;
  urung?: TokenUrung;
};

const skema = z.object({
  selesai: z.string().refine((s) => tanggalSah(s), "Periode tidak sah"),
  alasan: z
    .string()
    .trim()
    .min(10, "Alasan wajib diisi, minimal 10 karakter — ia tercatat permanen."),
});

/**
 * Buka kunci laporan mingguan yang terlanjur dibekukan.
 *
 * ADMIN SAJA, bukan operator. Penguncian snapshot adalah janji kepada PPK
 * bahwa angka yang sudah diserahkan tidak berubah diam-diam (PRD §9.2);
 * membukanya kembali harus terasa lebih berat daripada mencetak, dan tidak
 * boleh jadi langkah yang dilakukan operator sendiri saat angkanya terasa
 * kurang enak dilihat. Alasan wajib dan tercatat permanen di audit log —
 * kontrolnya visibilitas, sama seperti mekanisme koreksi (PRD A1).
 */
export async function bukaKunciLaporan(
  _prev: HasilBukaKunci,
  formData: FormData,
): Promise<HasilBukaKunci> {
  let sesi;
  try {
    sesi = await wajibPeran("admin");
  } catch {
    return { galat: "Hanya admin teknis yang boleh membuka kunci laporan." };
  }

  const parsed = skema.safeParse({
    selesai: formData.get("selesai"),
    alasan: formData.get("alasan"),
  });
  if (!parsed.success) {
    return { galat: parsed.error.issues[0]?.message ?? "Isian tidak sah" };
  }

  /*
   * Snapshot yang dibuka kunci DIHAPUS barisnya, jadi undo di sini berarti
   * mengembalikan angka beku yang sudah pernah diserahkan ke PPK — persis
   * yang dibutuhkan bila kuncinya terbuka karena salah pilih periode.
   */
  const nomor = nomorLaporanMingguan(parsed.data.selesai);

  // Keberadaannya diperiksa LEBIH DULU. Dulu diketahui dari nilai kembalian
  // `bukaKunciSnapshot`, tetapi kini pemanggilannya berada di dalam callback
  // perekam — dan periode yang memang belum terkunci tidak perlu direkam
  // sebagai perubahan sama sekali.
  const beku = await snapshotPeriode(nomor);
  if (!beku) return { galat: "Periode ini memang belum terkunci." };

  const { urung } = await rekamAksi(
    sesi,
    {
      aksi: "ubah",
      tabel: "laporan_snapshot",
      label: `Buka kunci laporan ${nomor}`,
      jalur: ["/laporan/mingguan", "/laporan", "/"],
      lingkup: [["laporan_snapshot", sql`nomor_laporan = ${nomor}`]],
    },
    async () => {
      await bukaKunciSnapshot(parsed.data.selesai);
      return null;
    },
  );

  revalidatePath("/laporan/mingguan");
  revalidatePath("/laporan");
  /*
   * Kalimatnya dipecah: yang pendek untuk snackbar, akibatnya untuk layar.
   * Konsekuensi "angka bisa berbeda dari cetakan sebelumnya" terlalu penting
   * untuk kotak yang menghilang sendiri setelah beberapa detik.
   */
  return {
    urung,
    sukses: `Kunci ${beku.nomor} dibuka.`,
    peringatan:
      `Angkanya kini live lagi dan akan dibekukan ulang saat dicetak ` +
      `berikutnya — hasilnya bisa berbeda dari cetakan sebelumnya. ` +
      `Pembukaan ini tercatat permanen di audit log.`,
  };
}
