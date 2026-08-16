"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/db";
import { trip, tripMuatan } from "@/db/schema";
import { eq } from "drizzle-orm";
import { sesiUntukAksi } from "@/lib/guard";
import { catatAudit } from "@/lib/audit";
import { galatIndeksUnik } from "@/lib/galat-db";
import { nomorTripBerikutnya } from "@/lib/dokumen/nomor";

const muatanSkema = z.object({
  klonEntresId: z.coerce.number().int().optional(),
  jumlah: z.coerce.number().int().positive("Jumlah harus lebih dari 0"),
  keterangan: z.string().trim().optional(),
});

const buatSkema = z.object({
  tanggalMuat: z.string().min(1, "Tanggal muat wajib diisi"),
  tanggalFeri: z.string().optional(),
  kelompokTaniId: z.coerce.number().int().positive("Kelompok tani wajib dipilih"),
  koridor: z.enum(["amolengu_labuan", "kabaena"]),
  armadaId: z.coerce.number().int().optional(),
  sopir: z.string().trim().optional(),
  muatan: z.array(muatanSkema).min(1, "Minimal satu baris muatan"),
});

export type HasilTrip = { galat?: string };

export async function buatTrip(
  _prev: HasilTrip,
  formData: FormData,
): Promise<HasilTrip> {
  let sesi;
  try {
    sesi = await sesiUntukAksi();
  } catch (e) {
    return { galat: (e as Error).message };
  }

  let muatanRaw: unknown;
  try {
    muatanRaw = JSON.parse(String(formData.get("muatan") ?? "[]"));
  } catch {
    return { galat: "Rincian muatan tidak terbaca." };
  }

  const parsed = buatSkema.safeParse({
    tanggalMuat: formData.get("tanggalMuat"),
    tanggalFeri: formData.get("tanggalFeri") || undefined,
    kelompokTaniId: formData.get("kelompokTaniId"),
    koridor: formData.get("koridor"),
    armadaId: formData.get("armadaId") || undefined,
    sopir: formData.get("sopir") || undefined,
    muatan: muatanRaw,
  });
  if (!parsed.success) {
    return { galat: parsed.error.issues[0]?.message ?? "Isian tidak sah" };
  }

  const d = parsed.data;
  const total = d.muatan.reduce((s, m) => s + m.jumlah, 0);

  let idBaru: number | null = null;
  for (let coba = 0; coba < 5 && idBaru === null; coba++) {
    const nomor = await nomorTripBerikutnya(d.tanggalMuat);
    try {
      const [baru] = await db
        .insert(trip)
        .values({
          nomorTrip: nomor,
          tanggalMuat: d.tanggalMuat,
          tanggalFeri: d.tanggalFeri,
          kelompokTaniId: d.kelompokTaniId,
          koridor: d.koridor,
          armadaId: d.armadaId ?? null,
          sopir: d.sopir,
          totalMuatan: total,
          status: "rencana",
          createdBy: sesi.userId,
        })
        .returning({ id: trip.id });
      idBaru = baru.id;
    } catch (e) {
      if (galatIndeksUnik(e, "trip_nomor_idx")) continue;
      throw e;
    }
  }
  if (idBaru === null) return { galat: "Gagal membuat nomor trip unik. Coba lagi." };

  await db.insert(tripMuatan).values(
    d.muatan.map((m) => ({
      tripId: idBaru!,
      klonEntresId: m.klonEntresId ?? null,
      jumlah: m.jumlah,
      keterangan: m.keterangan,
    })),
  );

  await catatAudit(sesi, "buat", "trip", idBaru, `Buat trip ke kelompok #${d.kelompokTaniId}`);
  revalidatePath("/penyaluran/trip");
  redirect(`/penyaluran/trip/${idBaru}`);
}

type StatusTrip = "rencana" | "berangkat" | "selesai" | "batal";
const STATUS_VALID: StatusTrip[] = ["rencana", "berangkat", "selesai", "batal"];

/**
 * Transisi yang diizinkan dari tiap status.
 *
 * Sebelumnya hanya NILAI status yang divalidasi, bukan perpindahannya: layar
 * memang cuma menawarkan langkah maju, tetapi permintaan yang disusun sendiri
 * bisa memundurkan trip "selesai" kembali ke "rencana" atau menghidupkan trip
 * yang sudah dibatalkan. Mesin status yang hanya ditegakkan di layar bukan
 * mesin status — dan trip menempel pada BAST serta surat jalan yang sudah
 * dicetak, jadi riwayatnya harus maju satu arah.
 *
 * `selesai` dan `batal` adalah keadaan akhir: tidak ada jalan keluar darinya.
 */
const TRANSISI: Record<StatusTrip, StatusTrip[]> = {
  rencana: ["berangkat", "batal"],
  berangkat: ["selesai", "batal"],
  selesai: [],
  batal: [],
};

const LABEL_STATUS: Record<StatusTrip, string> = {
  rencana: "rencana",
  berangkat: "berangkat",
  selesai: "selesai",
  batal: "batal",
};

export async function ubahStatusTrip(formData: FormData) {
  const sesi = await sesiUntukAksi();
  const id = Number(formData.get("id"));
  const status = String(formData.get("status")) as StatusTrip;
  if (!Number.isInteger(id)) return;
  if (!STATUS_VALID.includes(status)) return;

  const [t] = await db.select().from(trip).where(eq(trip.id, id)).limit(1);
  if (!t) return;

  const sekarang = t.status as StatusTrip;
  if (status === sekarang) return; // tidak ada perubahan, jangan menulis audit palsu
  if (!TRANSISI[sekarang].includes(status)) {
    // Ditolak diam-diam, seperti penjagaan lain di berkas ini: layar tidak
    // pernah menawarkan langkah ini, jadi yang sampai ke sini bukan operator
    // yang sedang bekerja. Percobaannya tetap dicatat.
    await catatAudit(
      sesi,
      "ubah",
      "trip",
      id,
      `DITOLAK: transisi status trip ${t.nomorTrip} dari ` +
        `${LABEL_STATUS[sekarang]} ke ${LABEL_STATUS[status]} tidak diizinkan`,
    );
    return;
  }

  await db.update(trip).set({ status }).where(eq(trip.id, id));
  await catatAudit(sesi, "ubah", "trip", id, `Status trip ${t.nomorTrip} → ${status}`);
  revalidatePath(`/penyaluran/trip/${id}`);
  revalidatePath("/penyaluran/trip");
}
