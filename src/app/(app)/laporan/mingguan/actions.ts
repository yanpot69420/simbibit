"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { wajibPeran } from "@/lib/guard";
import { catatAudit } from "@/lib/audit";
import { bukaKunciSnapshot, POLA_ISO } from "@/lib/laporan-mingguan";

export type HasilBukaKunci = { galat?: string; sukses?: string };

const skema = z.object({
  selesai: z.string().regex(POLA_ISO, "Periode tidak sah"),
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

  const lama = await bukaKunciSnapshot(parsed.data.selesai);
  if (!lama) return { galat: "Periode ini memang belum terkunci." };

  await catatAudit(
    sesi,
    "ubah",
    "laporan_snapshot",
    null,
    `Buka kunci laporan ${lama.nomor} (${lama.periodeMulai}..${lama.periodeSelesai}): ${parsed.data.alasan}`,
  );

  revalidatePath("/laporan/mingguan");
  revalidatePath("/laporan");
  return {
    sukses:
      `Kunci ${lama.nomor} dibuka. Angkanya kini live lagi dan akan dibekukan ` +
      `ulang saat dicetak berikutnya — hasilnya bisa berbeda dari cetakan ` +
      `sebelumnya. Pembukaan ini tercatat permanen di audit log.`,
  };
}
