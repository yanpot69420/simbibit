"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/db";
import { alokasiBast, bast, kelompokTani, masterVarietas } from "@/db/schema";
import { and, eq, inArray, sql } from "drizzle-orm";
import { sesiUntukAksi } from "@/lib/guard";
import { rekamAksi, type TabelUrung } from "@/lib/urung";
import type { TokenUrung } from "@/lib/hasil-aksi";
import { galatIndeksUnik } from "@/lib/galat-db";
import { nomorBastBerikutnya } from "@/lib/dokumen/nomor";
import { stokSiapSalur } from "@/lib/stok";
import { angka as angkaId, terbilang } from "@/lib/utils";
import { MAKS_ID, MAKS_JUMLAH, PESAN_MAKS, idSah, zTanggal } from "@/lib/validasi";

const alokasiSkema = z.object({
  klonEntresId: z.coerce.number().int().positive().max(MAKS_ID).optional(),
  /**
   * Dibatasi seperti isian jumlah di milestone. Sebelumnya hanya `positive()`,
   * sehingga salah ketik 9.000.000 masuk ke draft tanpa keluhan dan baru
   * ketahuan saat penerbitan ditolak stok — jauh dari tempat kesalahannya
   * dibuat, dan setelah nomor BAST terlanjur dipakai.
   */
  jumlah: z.coerce
    .number()
    .int()
    .positive("Jumlah harus lebih dari 0")
    .max(MAKS_JUMLAH, PESAN_MAKS),
  keterangan: z.string().trim().optional(),
});

const buatSkema = z.object({
  kelompokTaniId: z.coerce
    .number()
    .int()
    .positive("Kelompok tani wajib dipilih")
    .max(MAKS_ID, "Kelompok tani tidak sah"),
  // Boleh di masa depan: draft BAST kerap disiapkan sebelum hari serah terima.
  tanggal: z.string().min(1, "Tanggal wajib diisi").pipe(zTanggal("Tanggal BAST")),
  pihakPertamaNama: z.string().trim().min(1, "Nama pihak pertama wajib diisi"),
  pihakPertamaJabatan: z.string().trim().optional(),
  ketuaPenerima: z.string().trim().optional(),
  saksiNama: z.string().trim().optional(),
  saksiJabatan: z.string().trim().optional(),
  alokasi: z.array(alokasiSkema).min(1, "Minimal satu baris rincian"),
});

export type HasilBast = { galat?: string; sukses?: string; urung?: TokenUrung };

/** Panjang maksimum alasan pembatalan — ia ikut tercetak di label audit. */
const MAKS_ALASAN = 500;

/**
 * BAST berganti status di sela pembacaan dan penulisan: kiriman ganda (tombol
 * ditekan dua kali) atau dua operator pada BAST yang sama. Penulisannya
 * memakai status yang terbaca sebagai syarat, jadi yang kalah tidak menimpa.
 */
class StatusBastBerubah extends Error {}
const pesanBerubah = (nomor: string) =>
  `BAST ${nomor} baru saja diubah dari tempat lain. Muat ulang halaman lalu periksa statusnya.`;

const JALUR = ["/penyaluran/bast", "/penyaluran/bast/[id]", "/dashboard"];

/** Satu BAST beserta rincian alokasinya — keduanya hidup dan mati bersama. */
const lingkupBast = (id: number) =>
  [
    ["bast", sql`id = ${id}`],
    ["alokasi_bast", sql`bast_id = ${id}`],
  ] as [TabelUrung, ReturnType<typeof sql>][];

export async function buatBast(
  _prev: HasilBast,
  formData: FormData,
): Promise<HasilBast> {
  let sesi;
  try {
    sesi = await sesiUntukAksi();
  } catch (e) {
    return { galat: (e as Error).message };
  }

  let alokasiRaw: unknown;
  try {
    alokasiRaw = JSON.parse(String(formData.get("alokasi") ?? "[]"));
  } catch {
    return { galat: "Rincian alokasi tidak terbaca." };
  }

  const parsed = buatSkema.safeParse({
    kelompokTaniId: formData.get("kelompokTaniId"),
    tanggal: formData.get("tanggal"),
    pihakPertamaNama: formData.get("pihakPertamaNama"),
    pihakPertamaJabatan: formData.get("pihakPertamaJabatan") || undefined,
    ketuaPenerima: formData.get("ketuaPenerima") || undefined,
    saksiNama: formData.get("saksiNama") || undefined,
    saksiJabatan: formData.get("saksiJabatan") || undefined,
    alokasi: alokasiRaw,
  });
  if (!parsed.success) {
    return { galat: parsed.error.issues[0]?.message ?? "Isian tidak sah" };
  }

  const d = parsed.data;
  const total = d.alokasi.reduce((s, a) => s + a.jumlah, 0);

  /*
   * Rujukan diperiksa SEBELUM header ditulis. Dulu kelompok tani atau klon
   * yang sudah terhapus (form lama yang masih terbuka) baru ditolak kunci asing
   * di tengah penulisan: halamannya berganti galat 500, atau — bila yang gagal
   * rinciannya — header draft tertinggal tanpa satu baris alokasi pun.
   */
  const [kt] = await db
    .select({ id: kelompokTani.id })
    .from(kelompokTani)
    .where(eq(kelompokTani.id, d.kelompokTaniId))
    .limit(1);
  if (!kt) return { galat: "Kelompok tani tidak dikenal. Muat ulang halaman lalu pilih lagi." };
  const idKlon = [
    ...new Set(d.alokasi.map((a) => a.klonEntresId).filter((x): x is number => x != null)),
  ];
  if (idKlon.length > 0) {
    const adaKlon = await db
      .select({ id: masterVarietas.id })
      .from(masterVarietas)
      .where(inArray(masterVarietas.id, idKlon));
    if (adaKlon.length !== idKlon.length) {
      return { galat: "Klon pada rincian tidak dikenal. Muat ulang halaman lalu pilih lagi." };
    }
  }

  // Nomor dibuat saat penyimpanan; keunikan dijamin indeks unik di database.
  // Bila terjadi tabrakan (mustahil pada operator tunggal, tapi dijaga),
  // coba beberapa kali dengan nomor berikutnya.
  let idBaru: number | null = null;
  let nomorBaru: string | null = null;
  for (let coba = 0; coba < 5 && idBaru === null; coba++) {
    const nomor = await nomorBastBerikutnya(d.tanggal);
    try {
      const [baru] = await db
        .insert(bast)
        .values({
          nomor,
          tanggal: d.tanggal,
          kelompokTaniId: d.kelompokTaniId,
          pihakPertamaNama: d.pihakPertamaNama,
          pihakPertamaJabatan: d.pihakPertamaJabatan,
          ketuaPenerima: d.ketuaPenerima,
          saksiNama: d.saksiNama,
          saksiJabatan: d.saksiJabatan ?? "Perangkat Desa",
          totalJumlah: total,
          terbilang: terbilang(total),
          status: "draft",
          createdBy: sesi.userId,
        })
        .returning({ id: bast.id });
      idBaru = baru.id;
      nomorBaru = nomor;
    } catch (e) {
      if (galatIndeksUnik(e, "bast_nomor_idx")) continue; // tabrakan nomor, coba lagi
      throw e;
    }
  }

  if (idBaru === null) {
    return { galat: "Gagal membuat nomor BAST unik. Coba lagi." };
  }

  /*
   * Rekaman dimulai SETELAH baris bast ada, jadi lingkupnya bisa memakai
   * idnya. Nomor BAST dibangkitkan lewat percobaan berulang di atas — potret
   * awal tidak mungkin diambil sebelum nomornya diketahui. Potret awalnya
   * karena itu memuat baris bast yang sudah lahir tetapi belum beralokasi;
   * "urungkan" mengembalikan tepat ke keadaan itu, lalu membuang barisnya
   * karena tidak ada alokasi yang tersisa — cukup untuk draft kosong.
   */
  let urung: TokenUrung | undefined;
  try {
    ({ urung } = await rekamAksi(
      sesi,
      {
        aksi: "buat",
        tabel: "bast",
        label: `Buat draft BAST ${nomorBaru ?? `#${idBaru}`}`,
        jalur: JALUR,
        lingkup: [["alokasi_bast", sql`bast_id = ${idBaru}`]],
      },
      async () => {
        await db.insert(alokasiBast).values(
          d.alokasi.map((a) => ({
            bastId: idBaru!,
            klonEntresId: a.klonEntresId ?? null,
            jumlah: a.jumlah,
            keterangan: a.keterangan,
          })),
        );
        return idBaru;
      },
    ));
  } catch (e) {
    // Rincian gagal ditulis (sisipan banyak baris bersifat atomik, jadi tidak
    // ada yang setengah masuk): header-nya dibuang supaya tidak tertinggal
    // draft bertotal tanpa rincian.
    await db.delete(bast).where(eq(bast.id, idBaru));
    console.error("Rincian BAST gagal ditulis", e);
    return { galat: "Rincian BAST gagal disimpan, jadi draft tidak dibuat. Coba lagi." };
  }

  revalidatePath("/penyaluran/bast");
  // Tombol Urungkan dititipkan lewat `?urung=` — lihat `PembacaUrungUrl`.
  redirect(
    urung
      ? `/penyaluran/bast/${idBaru}?urung=${urung.auditId}`
      : `/penyaluran/bast/${idBaru}`,
  );
}

/**
 * Hasil aksi BAST.
 *
 * Ketiga aksi di bawah dulu memakai `throw` untuk menolak. Server action yang
 * melempar tidak punya jalur kembali ke layar: yang dilihat operator adalah
 * halaman rusak berbunyi "A server error occurred" beserta nomor galat acak —
 * berbahasa Inggris, di aplikasi yang seluruhnya berbahasa Indonesia, dan
 * seluruh halaman ikut hilang. Penolakan yang PALING PENTING di sistem ini,
 * blokir keras stok BAST (PRD §7.2), justru yang paling buruk cara
 * menyampaikannya. Sekarang penolakan dikembalikan sebagai nilai.
 */
export type HasilAksiBast = { galat?: string; sukses?: string; urung?: TokenUrung };

export async function terbitkanBast(
  _prev: HasilAksiBast,
  formData: FormData,
): Promise<HasilAksiBast> {
  let sesi;
  try {
    sesi = await sesiUntukAksi();
  } catch (e) {
    return { galat: (e as Error).message };
  }

  const id = idSah(formData.get("id")) ?? NaN;
  if (!Number.isInteger(id)) return { galat: "BAST tidak sah." };

  const [b] = await db.select().from(bast).where(eq(bast.id, id)).limit(1);
  if (!b) return { galat: "BAST tidak ditemukan." };
  if (b.status !== "draft") {
    return {
      galat: `BAST ${b.nomor} berstatus "${b.status}", bukan draft — hanya draft yang bisa diterbitkan.`,
    };
  }

  // Blokir keras: BAST tidak boleh melebihi stok siap salur (PRD §7.2).
  // Ditegakkan hanya bila stok sudah diketahui (data seleksi ada).
  //
  // BAST ini dikecualikan dari perhitungan stok: alokasinya sendiri sudah
  // tercatat sejak berstatus draft, jadi tanpa pengecualian jumlahnya
  // dikurangkan dua kali dan penerbitan yang sah ikut tertolak.
  const stok = await stokSiapSalur(id);
  if (stok.tersedia !== null && b.totalJumlah > stok.tersedia) {
    const kurang = b.totalJumlah - stok.tersedia;
    return {
      galat:
        `Tidak bisa diterbitkan: BAST ini ${angkaId(b.totalJumlah)} bibit, ` +
        `sedangkan stok siap salur yang tersedia ${angkaId(stok.tersedia)} — ` +
        `kurang ${angkaId(kurang)}. Bibit yang tidak ada tidak boleh ` +
        `diserahterimakan. Kurangi rincian BAST, atau catat dulu milestone ` +
        `Seleksi pada bedeng yang sudah layak salur agar stoknya bertambah.`,
    };
  }

  let urung: TokenUrung | undefined;
  try {
    ({ urung } = await rekamAksi(
      sesi,
      { aksi: "ubah", tabel: "bast", label: `Terbitkan BAST ${b.nomor}`, jalur: JALUR, lingkup: lingkupBast(id) },
      async () => {
        const berubah = await db
          .update(bast)
          .set({ status: "terbit" })
          .where(and(eq(bast.id, id), eq(bast.status, "draft")))
          .returning({ id: bast.id });
        if (berubah.length === 0) throw new StatusBastBerubah();
        return id;
      },
    ));
  } catch (e) {
    if (e instanceof StatusBastBerubah) return { galat: pesanBerubah(b.nomor) };
    throw e;
  }

  revalidatePath(`/penyaluran/bast/${id}`);
  revalidatePath("/penyaluran/bast");
  return { sukses: `BAST ${b.nomor} diterbitkan.`, urung };
}

export async function batalkanBast(
  _prev: HasilAksiBast,
  formData: FormData,
): Promise<HasilAksiBast> {
  let sesi;
  try {
    sesi = await sesiUntukAksi();
  } catch (e) {
    return { galat: (e as Error).message };
  }

  const id = idSah(formData.get("id")) ?? NaN;
  const alasan = String(formData.get("alasan") ?? "").trim();
  if (!Number.isInteger(id)) return { galat: "BAST tidak sah." };
  if (!alasan) return { galat: "Alasan pembatalan wajib diisi." };
  if (alasan.length > MAKS_ALASAN) {
    return { galat: `Alasan pembatalan maksimal ${MAKS_ALASAN} karakter.` };
  }

  const [b] = await db.select().from(bast).where(eq(bast.id, id)).limit(1);
  if (!b) return { galat: "BAST tidak ditemukan." };
  if (b.status === "batal") return { galat: `BAST ${b.nomor} sudah dibatalkan.` };

  let urung: TokenUrung | undefined;
  try {
    ({ urung } = await rekamAksi(
      sesi,
      {
        aksi: "ubah",
        tabel: "bast",
        label: `Batalkan BAST ${b.nomor}: ${alasan}`,
        jalur: JALUR,
        lingkup: lingkupBast(id),
      },
      async () => {
        // Status batal, BUKAN penghapusan — nomor tidak didaur ulang (PRD B8).
        const berubah = await db
          .update(bast)
          .set({ status: "batal", alasanBatal: alasan })
          .where(and(eq(bast.id, id), eq(bast.status, b.status)))
          .returning({ id: bast.id });
        if (berubah.length === 0) throw new StatusBastBerubah();
        return id;
      },
    ));
  } catch (e) {
    if (e instanceof StatusBastBerubah) return { galat: pesanBerubah(b.nomor) };
    throw e;
  }

  revalidatePath(`/penyaluran/bast/${id}`);
  revalidatePath("/penyaluran/bast");
  return { sukses: `BAST ${b.nomor} dibatalkan. Nomornya tidak dipakai ulang.`, urung };
}

/** Hanya draft yang belum pernah terbit boleh dihapus (koreksi salah input). */
export async function hapusDraftBast(
  _prev: HasilAksiBast,
  formData: FormData,
): Promise<HasilAksiBast> {
  let sesi;
  try {
    sesi = await sesiUntukAksi();
  } catch (e) {
    return { galat: (e as Error).message };
  }

  const id = idSah(formData.get("id")) ?? NaN;
  if (!Number.isInteger(id)) return { galat: "BAST tidak sah." };

  const [b] = await db.select().from(bast).where(eq(bast.id, id)).limit(1);
  if (!b) return { galat: "BAST tidak ditemukan." };
  if (b.status !== "draft") {
    return { galat: "Hanya draft yang bisa dihapus. BAST terbit/batal tetap diarsipkan." };
  }

  let urung: TokenUrung | undefined;
  try {
    ({ urung } = await rekamAksi(
      sesi,
      {
        aksi: "hapus",
        tabel: "bast",
        label: `Hapus draft BAST ${b.nomor}`,
        jalur: JALUR,
        lingkup: lingkupBast(id),
      },
      async () => {
        // Bersyarat masih draft: draft yang keburu diterbitkan di tab lain
        // tidak boleh ikut terhapus.
        const terhapus = await db
          .delete(bast)
          .where(and(eq(bast.id, id), eq(bast.status, "draft")))
          .returning({ id: bast.id });
        if (terhapus.length === 0) throw new StatusBastBerubah();
        return id;
      },
    ));
  } catch (e) {
    if (e instanceof StatusBastBerubah) return { galat: pesanBerubah(b.nomor) };
    throw e;
  }

  revalidatePath("/penyaluran/bast");
  // Halamannya sudah tidak punya BAST untuk ditampilkan. Dialihkan dari
  // server; tombol Urungkan dititipkan lewat `?urung=`.
  redirect(urung ? `/penyaluran/bast?urung=${urung.auditId}` : "/penyaluran/bast");
}
