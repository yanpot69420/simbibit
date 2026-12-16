"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/db";
import { armada, kelompokTani, masterVarietas, trip, tripMuatan } from "@/db/schema";
import { and, eq, inArray, sql } from "drizzle-orm";
import { sesiUntukAksi } from "@/lib/guard";
import { catatAudit } from "@/lib/audit";
import { rekamAksi, type TabelUrung } from "@/lib/urung";
import type { HasilAksi, TokenUrung } from "@/lib/hasil-aksi";
import { galatIndeksUnik } from "@/lib/galat-db";
import { nomorTripBerikutnya } from "@/lib/dokumen/nomor";
import { MAKS_ID, MAKS_JUMLAH, PESAN_MAKS, idSah, zTanggal } from "@/lib/validasi";

const muatanSkema = z.object({
  klonEntresId: z.coerce.number().int().positive().max(MAKS_ID).optional(),
  jumlah: z.coerce
    .number()
    .int()
    .positive("Jumlah harus lebih dari 0")
    .max(MAKS_JUMLAH, PESAN_MAKS),
  keterangan: z.string().trim().optional(),
});

const buatSkema = z.object({
  // Boleh di masa depan: trip berstatus "rencana" memang dijadwalkan ke depan.
  tanggalMuat: z.string().min(1, "Tanggal muat wajib diisi").pipe(zTanggal("Tanggal muat")),
  tanggalFeri: zTanggal("Tanggal feri").optional(),
  kelompokTaniId: z.coerce
    .number()
    .int()
    .positive("Kelompok tani wajib dipilih")
    .max(MAKS_ID, "Kelompok tani tidak sah"),
  koridor: z.enum(["amolengu_labuan", "kabaena"]),
  armadaId: z.coerce.number().int().positive().max(MAKS_ID).optional(),
  sopir: z.string().trim().optional(),
  muatan: z.array(muatanSkema).min(1, "Minimal satu baris muatan"),
});

export type HasilTrip = { galat?: string; sukses?: string; urung?: TokenUrung };

/** Trip berganti status di sela pembacaan dan penulisan (kiriman ganda/dua tab). */
class StatusTripBerubah extends Error {}

const JALUR = ["/penyaluran/trip", "/penyaluran/trip/[id]"];

/** Satu trip beserta muatannya — keduanya hidup dan mati bersama. */
const lingkupTrip = (id: number) =>
  [
    ["trip", sql`id = ${id}`],
    ["trip_muatan", sql`trip_id = ${id}`],
  ] as [TabelUrung, ReturnType<typeof sql>][];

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

  // Rujukan diperiksa sebelum header ditulis — alasannya sama dengan buatBast.
  const [kt] = await db
    .select({ id: kelompokTani.id })
    .from(kelompokTani)
    .where(eq(kelompokTani.id, d.kelompokTaniId))
    .limit(1);
  if (!kt) return { galat: "Kelompok tani tidak dikenal. Muat ulang halaman lalu pilih lagi." };
  if (d.armadaId) {
    const [ar] = await db
      .select({ id: armada.id })
      .from(armada)
      .where(eq(armada.id, d.armadaId))
      .limit(1);
    if (!ar) return { galat: "Armada tidak dikenal. Muat ulang halaman lalu pilih lagi." };
  }
  const idKlon = [
    ...new Set(d.muatan.map((m) => m.klonEntresId).filter((x): x is number => x != null)),
  ];
  if (idKlon.length > 0) {
    const adaKlon = await db
      .select({ id: masterVarietas.id })
      .from(masterVarietas)
      .where(inArray(masterVarietas.id, idKlon));
    if (adaKlon.length !== idKlon.length) {
      return { galat: "Klon pada muatan tidak dikenal. Muat ulang halaman lalu pilih lagi." };
    }
  }

  let idBaru: number | null = null;
  let nomorBaru: string | null = null;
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
      nomorBaru = nomor;
    } catch (e) {
      if (galatIndeksUnik(e, "trip_nomor_idx")) continue;
      throw e;
    }
  }
  if (idBaru === null) return { galat: "Gagal membuat nomor trip unik. Coba lagi." };

  /*
   * Sama seperti BAST: nomornya dibangkitkan lewat percobaan berulang, jadi
   * potret awal baru bisa diambil setelah baris tripnya ada. Yang direkam
   * karenanya penambahan muatannya, dan mengurungkannya menyisakan trip tanpa
   * muatan — cukup untuk rencana yang salah dibuat.
   */
  let urung: TokenUrung | undefined;
  try {
    ({ urung } = await rekamAksi(
      sesi,
      {
        aksi: "buat",
        tabel: "trip",
        label: `Buat trip ${nomorBaru ?? `#${idBaru}`}`,
        jalur: JALUR,
        lingkup: [["trip_muatan", sql`trip_id = ${idBaru}`]],
      },
      async () => {
        await db.insert(tripMuatan).values(
          d.muatan.map((m) => ({
            tripId: idBaru!,
            klonEntresId: m.klonEntresId ?? null,
            jumlah: m.jumlah,
            keterangan: m.keterangan,
          })),
        );
        return idBaru;
      },
    ));
  } catch (e) {
    // Muatan gagal ditulis: buang header-nya supaya tidak ada trip bertotal
    // tanpa rincian muatan.
    await db.delete(trip).where(eq(trip.id, idBaru));
    console.error("Muatan trip gagal ditulis", e);
    return { galat: "Rincian muatan gagal disimpan, jadi trip tidak dibuat. Coba lagi." };
  }

  revalidatePath("/penyaluran/trip");
  // Tombol Urungkan dititipkan lewat `?urung=` — lihat `PembacaUrungUrl`.
  redirect(
    urung ? `/penyaluran/trip/${idBaru}?urung=${urung.auditId}` : `/penyaluran/trip/${idBaru}`,
  );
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

export async function ubahStatusTrip(
  _prev: HasilAksi,
  formData: FormData,
): Promise<HasilTrip> {
  let sesi;
  try {
    sesi = await sesiUntukAksi();
  } catch (e) {
    return { galat: (e as Error).message };
  }

  const id = idSah(formData.get("id")) ?? NaN;
  const status = String(formData.get("status")) as StatusTrip;
  if (!Number.isInteger(id)) return { galat: "Trip tidak sah." };
  if (!STATUS_VALID.includes(status)) return { galat: "Status trip tidak dikenal." };

  const [t] = await db.select().from(trip).where(eq(trip.id, id)).limit(1);
  if (!t) return { galat: "Trip tidak ditemukan." };

  const sekarang = t.status as StatusTrip;
  // Tidak ada perubahan; jangan menulis audit palsu.
  if (status === sekarang) return { sukses: `Trip ${t.nomorTrip} sudah ${LABEL_STATUS[status]}.` };

  if (!TRANSISI[sekarang].includes(status)) {
    /*
     * Percobaannya tetap dicatat. Dulu ditolak diam-diam dengan alasan layar
     * tidak pernah menawarkan langkah ini; sekarang alasannya ikut disebut,
     * sebab sejak ada snackbar, aksi yang berhenti tanpa kabar apa pun justru
     * terlihat seperti aplikasi yang macet.
     */
    await catatAudit(
      sesi,
      "ubah",
      "trip",
      id,
      `DITOLAK: transisi status trip ${t.nomorTrip} dari ` +
        `${LABEL_STATUS[sekarang]} ke ${LABEL_STATUS[status]} tidak diizinkan`,
    );
    return {
      galat:
        `Trip ${t.nomorTrip} berstatus ${LABEL_STATUS[sekarang]} dan tidak bisa ` +
        `diubah menjadi ${LABEL_STATUS[status]}. Status trip hanya bergerak maju; ` +
        `"selesai" dan "batal" adalah keadaan akhir.`,
    };
  }

  let urung: TokenUrung | undefined;
  try {
    ({ urung } = await rekamAksi(
      sesi,
      {
        aksi: "ubah",
        tabel: "trip",
        label: `Status trip ${t.nomorTrip} → ${status}`,
        jalur: JALUR,
        lingkup: lingkupTrip(id),
      },
      async () => {
        // Bersyarat status yang terbaca: dua tab yang mengubah trip yang sama
        // tidak boleh melompati aturan transisi di atas.
        const berubah = await db
          .update(trip)
          .set({ status })
          .where(and(eq(trip.id, id), eq(trip.status, sekarang)))
          .returning({ id: trip.id });
        if (berubah.length === 0) throw new StatusTripBerubah();
        return id;
      },
    ));
  } catch (e) {
    if (e instanceof StatusTripBerubah) {
      return {
        galat: `Trip ${t.nomorTrip} baru saja diubah dari tempat lain. Muat ulang halaman lalu periksa statusnya.`,
      };
    }
    throw e;
  }

  revalidatePath(`/penyaluran/trip/${id}`);
  revalidatePath("/penyaluran/trip");
  return { sukses: `Trip ${t.nomorTrip} kini ${LABEL_STATUS[status]}.`, urung };
}
