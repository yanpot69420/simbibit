"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import { batch, bedeng, blok, catatanTahap, masterVarietas } from "@/db/schema";
import { and, asc, eq, inArray } from "drizzle-orm";
import { sesiUntukAksi } from "@/lib/guard";
import { catatAudit } from "@/lib/audit";
import { MAKS_JUMLAH } from "@/lib/validasi";
import {
  bolehMajuTanggalSambung,
  hitungKeluar,
  STATUS_SETELAH,
  TAHAP_TERCAPAI,
  TAHAP_URUT,
} from "@/lib/milestone";
import {
  parseMilestone,
  TAHAP_MASSAL,
  type BarisMilestone,
  type TahapMassal,
} from "@/lib/excel/milestone-massal";

export type BarisPratinjauMs = BarisMilestone & {
  cocok: boolean;
  bedengId?: number;
  klonId?: number | null;
  /** Sudah ada catatan bedeng+tahap+tanggal yang sama -> akan diperbarui. */
  menimpa?: boolean;
  peringatan?: string;
};

export type HasilPratinjauMs = {
  galat?: string;
  baris?: BarisPratinjauMs[];
  ringkas?: { total: number; baru: number; menimpa: number; ditolak: number };
};

/** Tahap 1: baca berkas, cocokkan ke database, TANPA menulis apa pun. */
export async function pratinjauMilestone(
  _prev: HasilPratinjauMs,
  formData: FormData,
): Promise<HasilPratinjauMs> {
  try {
    await sesiUntukAksi();
  } catch (e) {
    return { galat: (e as Error).message };
  }

  const file = formData.get("berkas");
  if (!(file instanceof File) || file.size === 0) {
    return { galat: "Pilih berkas Excel terlebih dahulu." };
  }
  if (file.size > 5_000_000) return { galat: "Berkas terlalu besar (maks 5 MB)." };

  let parsed;
  try {
    parsed = await parseMilestone(Buffer.from(await file.arrayBuffer()));
  } catch {
    return { galat: "Berkas tidak bisa dibaca. Pastikan .xlsx dan sesuai template." };
  }

  const [varietasRows, bedengRows, adaRows] = await Promise.all([
    db.select().from(masterVarietas).where(eq(masterVarietas.tipe, "entres")),
    db
      .select({ id: bedeng.id, nomor: bedeng.nomor, kodeBlok: blok.kode, aktif: bedeng.aktif })
      .from(bedeng)
      .innerJoin(blok, eq(blok.id, bedeng.blokId)),
    db
      .select({
        bedengId: catatanTahap.bedengId,
        tahap: catatanTahap.tahap,
        tanggal: catatanTahap.tanggalAktivitas,
      })
      .from(catatanTahap),
  ]);

  const petaBedeng = new Map(bedengRows.map((b) => [`${b.kodeBlok}-${b.nomor}`, b]));
  const petaKlon = new Map(varietasRows.map((v) => [v.nama.toLowerCase(), v.id]));
  const sudahAda = new Set(adaRows.map((r) => `${r.bedengId}|${r.tahap}|${r.tanggal}`));

  const baris: BarisPratinjauMs[] = parsed.valid.map((r) => {
    const bd = petaBedeng.get(`${r.blok}-${r.nomor}`);
    const klonId = r.klon ? petaKlon.get(r.klon.toLowerCase()) ?? null : null;

    /*
     * Bedeng TIDAK dibuat otomatis di sini, berbeda dari import baseline.
     * Berkas ini mengisi riwayat bedeng yang sudah dikenal; melahirkan bedeng
     * baru dari satu salah ketik nomor pada berkas riwayat jauh lebih sulit
     * disadari daripada pada berkas struktur.
     */
    if (!bd) {
      return {
        ...r,
        cocok: false,
        klonId,
        peringatan: `Bedeng ${r.blok}-${r.nomor} tidak ada — baris dilewati.`,
      };
    }
    if (!bd.aktif) {
      return {
        ...r,
        cocok: false,
        bedengId: bd.id,
        klonId,
        peringatan: "Bedeng nonaktif — riwayatnya dibekukan.",
      };
    }

    const menimpa = sudahAda.has(`${bd.id}|${r.tahap}|${r.tanggal}`);
    const peringatan = menimpa
      ? "Sudah ada catatan tahap & tanggal ini — akan DIPERBARUI."
      : r.tahap === "sambung" && r.klon && klonId === null
        ? `Klon "${r.klon}" tidak dikenal — akan dikosongkan.`
        : undefined;

    return { ...r, cocok: true, bedengId: bd.id, klonId, menimpa, peringatan };
  });

  for (const g of parsed.galat) {
    baris.push({
      baris: g.baris,
      blok: "",
      nomor: "",
      tahap: "semai",
      tanggal: "",
      jumlah: null,
      jumlah2: null,
      klon: null,
      nomorForm: null,
      catatan: null,
      cocok: false,
      peringatan: g.pesan,
    });
  }
  baris.sort((a, b) => a.baris - b.baris);

  const cocok = baris.filter((b) => b.cocok);
  return {
    baris,
    ringkas: {
      total: baris.length,
      baru: cocok.filter((b) => !b.menimpa).length,
      menimpa: cocok.filter((b) => b.menimpa).length,
      ditolak: baris.length - cocok.length,
    },
  };
}

export type HasilCommitMs = { galat?: string; sukses?: string };

const barisCommit = z.object({
  blok: z.string().trim().regex(/^[A-Z0-9]{1,8}$/),
  nomor: z.string().trim().regex(/^\d{1,4}$/),
  tahap: z.enum(TAHAP_MASSAL),
  tanggal: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  jumlah: z.number().int().min(0).max(MAKS_JUMLAH),
  jumlah2: z.number().int().min(0).max(MAKS_JUMLAH).nullable(),
  klon: z.string().nullable(),
  nomorForm: z.string().nullable(),
  catatan: z.string().nullable(),
  bedengId: z.number().int().positive(),
  klonId: z.number().int().positive().nullable().optional(),
});

/** Kolom jumlah yang diisi tiap tahap — cerminan `hitungKeluar` di lib/milestone. */
function kolomJumlah(tahap: TahapMassal, j1: number, j2: number | null) {
  switch (tahap) {
    case "semai":
      return { jumlahMasuk: j1 };
    case "kesiapan_batang_bawah":
      return { jumlahMasuk: j1, jumlahSiap: j1, jumlahBelumSiap: j2 ?? undefined };
    case "sambung":
      return { jumlahDisambung: j1, sisaTidakDisambung: j2 ?? undefined };
    case "monitoring":
      return { jumlahBerhasil: j1, jumlahGagal: j2 ?? undefined };
    case "seleksi":
      return { jumlahLayak: j1, jumlahReject: j2 ?? undefined };
  }
}

/**
 * Tahap 2: tulis riwayat. MENAMBAH, tidak menghapus apa pun.
 *
 * Baris yang bedeng+tahap+tanggalnya sudah ada DIPERBARUI, bukan disisipkan
 * lagi — sehingga berkas yang sama boleh diunggah dua kali tanpa menggandakan
 * riwayat. Status bedeng hanya dinaikkan, tidak pernah diturunkan: berkas
 * riwayat berisi tahap-tahap lama, dan mengurutkannya terbalik tidak boleh
 * membuat bedeng yang sudah siap salur kembali jadi semai.
 */
export async function commitMilestone(
  _prev: HasilCommitMs,
  formData: FormData,
): Promise<HasilCommitMs> {
  let sesi;
  try {
    sesi = await sesiUntukAksi();
  } catch (e) {
    return { galat: (e as Error).message };
  }

  let mentah: BarisPratinjauMs[];
  try {
    mentah = JSON.parse(String(formData.get("baris") ?? "[]"));
  } catch {
    return { galat: "Data pratinjau tidak terbaca. Ulangi unggah." };
  }
  if (!Array.isArray(mentah)) return { galat: "Data pratinjau tidak terbaca." };

  const divalidasi = z.array(barisCommit).safeParse(mentah.filter((b) => b?.cocok));
  if (!divalidasi.success) {
    return { galat: "Data pratinjau rusak atau kadaluarsa. Ulangi dari langkah unggah." };
  }
  const rows = divalidasi.data;
  if (rows.length === 0) return { galat: "Tidak ada baris yang bisa disimpan." };

  // Cocokkan ulang rujukan ke database — id dari klien bisa basi.
  const [adaBedeng, adaKlon] = await Promise.all([
    db
      .select({ id: bedeng.id })
      .from(bedeng)
      .where(inArray(bedeng.id, [...new Set(rows.map((r) => r.bedengId))])),
    db
      .select({ id: masterVarietas.id })
      .from(masterVarietas)
      .where(eq(masterVarietas.tipe, "entres")),
  ]);
  const setBedeng = new Set(adaBedeng.map((r) => r.id));
  const setKlon = new Set(adaKlon.map((r) => r.id));
  if (rows.some((r) => !setBedeng.has(r.bedengId) || (r.klonId && !setKlon.has(r.klonId)))) {
    return { galat: "Pratinjau tidak lagi cocok dengan database. Ulangi dari langkah unggah." };
  }

  /*
   * Diurutkan menurut tahap lalu tanggal supaya status bedeng berakhir pada
   * tahap TERTINGGI di berkas, berapa pun urutan barisnya di Excel.
   */
  const urut = [...rows].sort(
    (a, b) =>
      TAHAP_URUT.indexOf(a.tahap) - TAHAP_URUT.indexOf(b.tahap) ||
      a.tanggal.localeCompare(b.tanggal),
  );

  let ditulis = 0;
  let diperbarui = 0;
  const statusAkhir = new Map<number, string>();
  const sambungAkhir = new Map<number, string>();

  for (const r of urut) {
    // Batch penampung; dibuat sekali per bedeng bila belum ada.
    let [bt] = await db
      .select()
      .from(batch)
      .where(eq(batch.bedengAwalId, r.bedengId))
      .orderBy(asc(batch.id))
      .limit(1);
    if (!bt) {
      [bt] = await db
        .insert(batch)
        .values({
          kode: `BL-${r.blok}${r.nomor}`,
          bedengAwalId: r.bedengId,
          jumlahAwal: r.tahap === "semai" ? r.jumlah : null,
          tanggalSemai: r.tahap === "semai" ? r.tanggal : null,
          sumberData: "baseline",
        })
        .returning();
    } else if (r.tahap === "semai" && bt.jumlahAwal === null) {
      await db
        .update(batch)
        .set({ jumlahAwal: r.jumlah, tanggalSemai: r.tanggal })
        .where(eq(batch.id, bt.id));
    }

    const angka = kolomJumlah(r.tahap, r.jumlah, r.jumlah2);
    const isi = {
      ...angka,
      jumlahKeluar: hitungKeluar(r.tahap, {
        jumlahMasuk: "jumlahMasuk" in angka ? angka.jumlahMasuk : null,
        jumlahDisambung: "jumlahDisambung" in angka ? angka.jumlahDisambung : null,
        jumlahBerhasil: "jumlahBerhasil" in angka ? angka.jumlahBerhasil : null,
        jumlahLayak: "jumlahLayak" in angka ? angka.jumlahLayak : null,
      }),
      klonEntresId: r.tahap === "sambung" ? r.klonId ?? null : undefined,
      nomorForm: r.nomorForm ?? undefined,
      catatan: r.catatan ?? undefined,
    };

    const [ada] = await db
      .select({ id: catatanTahap.id })
      .from(catatanTahap)
      .where(
        and(
          eq(catatanTahap.bedengId, r.bedengId),
          eq(catatanTahap.tahap, r.tahap),
          eq(catatanTahap.tanggalAktivitas, r.tanggal),
        ),
      )
      .limit(1);

    if (ada) {
      await db.update(catatanTahap).set(isi).where(eq(catatanTahap.id, ada.id));
      diperbarui++;
    } else {
      await db.insert(catatanTahap).values({
        bedengId: r.bedengId,
        batchId: bt.id,
        tahap: r.tahap,
        tanggalAktivitas: r.tanggal,
        sumberData: "baseline",
        createdBy: sesi.userId,
        ...isi,
      });
      ditulis++;
    }

    statusAkhir.set(r.bedengId, STATUS_SETELAH[r.tahap]);
    if (r.tahap === "sambung") {
      // Klon boleh langsung ditulis; tanggalnya ditahan dulu (lihat di bawah).
      if (r.klonId) {
        await db
          .update(bedeng)
          .set({ klonEntresId: r.klonId })
          .where(eq(bedeng.id, r.bedengId));
      }
      const kini = sambungAkhir.get(r.bedengId);
      if (!kini || r.tanggal > kini) sambungAkhir.set(r.bedengId, r.tanggal);
    }
  }

  /*
   * Status DAN tanggal sambung hanya boleh MAJU.
   *
   * Berkas riwayat berisi tahap-tahap lama, jadi keduanya rawan mundur.
   * Untuk status, mengurutkan berkas terbalik tidak boleh membuat bedeng yang
   * sudah siap salur kembali jadi semai. Untuk tanggal, mengimpor catatan
   * sambung yang lebih tua tidak boleh menggeser `tanggalSambungSelesai` ke
   * belakang — jendela monitoring H+14..H+21 dihitung dari kolom itu, sehingga
   * tanggal yang mundur memunculkan tunggakan palsu untuk bedeng yang sudah
   * selesai dimonitor.
   */
  const idBedeng = [...new Set([...statusAkhir.keys(), ...sambungAkhir.keys()])];
  const posisi = await db
    .select({
      id: bedeng.id,
      status: bedeng.status,
      tanggalSambungSelesai: bedeng.tanggalSambungSelesai,
    })
    .from(bedeng)
    .where(inArray(bedeng.id, idBedeng));

  for (const b of posisi) {
    const patch: Partial<typeof bedeng.$inferInsert> = {};

    const statusBaru = statusAkhir.get(b.id);
    if (
      statusBaru &&
      (TAHAP_TERCAPAI[statusBaru] ?? -1) > (TAHAP_TERCAPAI[b.status] ?? -1)
    ) {
      patch.status = statusBaru as typeof bedeng.$inferInsert.status;
    }

    const sambungBaru = sambungAkhir.get(b.id);
    if (sambungBaru && bolehMajuTanggalSambung(b.tanggalSambungSelesai, sambungBaru)) {
      patch.tanggalSambungSelesai = sambungBaru;
    }

    if (Object.keys(patch).length > 0) {
      await db.update(bedeng).set(patch).where(eq(bedeng.id, b.id));
    }
  }

  await catatAudit(
    sesi,
    "impor",
    "catatan_tahap",
    null,
    `Import riwayat milestone: ${ditulis} catatan baru, ${diperbarui} diperbarui, ` +
      `${idBedeng.length} bedeng terpengaruh`,
  );
  revalidatePath("/bedeng");

  return {
    sukses:
      `${ditulis} catatan baru ditulis` +
      (diperbarui > 0 ? `, ${diperbarui} catatan diperbarui` : "") +
      `, menyentuh ${idBedeng.length} bedeng.`,
  };
}
