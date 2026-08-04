"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/db";
import { alokasiBast, bast } from "@/db/schema";
import { eq } from "drizzle-orm";
import { sesiUntukAksi } from "@/lib/guard";
import { catatAudit } from "@/lib/audit";
import { galatIndeksUnik } from "@/lib/galat-db";
import { nomorBastBerikutnya } from "@/lib/dokumen/nomor";
import { stokSiapSalur } from "@/lib/stok";
import { terbilang } from "@/lib/utils";

const alokasiSkema = z.object({
  klonEntresId: z.coerce.number().int().optional(),
  jumlah: z.coerce.number().int().positive("Jumlah harus lebih dari 0"),
  keterangan: z.string().trim().optional(),
});

const buatSkema = z.object({
  kelompokTaniId: z.coerce.number().int().positive("Kelompok tani wajib dipilih"),
  tanggal: z.string().min(1, "Tanggal wajib diisi"),
  pihakPertamaNama: z.string().trim().min(1, "Nama pihak pertama wajib diisi"),
  pihakPertamaJabatan: z.string().trim().optional(),
  ketuaPenerima: z.string().trim().optional(),
  saksiNama: z.string().trim().optional(),
  saksiJabatan: z.string().trim().optional(),
  alokasi: z.array(alokasiSkema).min(1, "Minimal satu baris rincian"),
});

export type HasilBast = { galat?: string };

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

  // Nomor dibuat saat penyimpanan; keunikan dijamin indeks unik di database.
  // Bila terjadi tabrakan (mustahil pada operator tunggal, tapi dijaga),
  // coba beberapa kali dengan nomor berikutnya.
  let idBaru: number | null = null;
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
    } catch (e) {
      if (galatIndeksUnik(e, "bast_nomor_idx")) continue; // tabrakan nomor, coba lagi
      throw e;
    }
  }

  if (idBaru === null) {
    return { galat: "Gagal membuat nomor BAST unik. Coba lagi." };
  }

  await db.insert(alokasiBast).values(
    d.alokasi.map((a) => ({
      bastId: idBaru!,
      klonEntresId: a.klonEntresId ?? null,
      jumlah: a.jumlah,
      keterangan: a.keterangan,
    })),
  );

  await catatAudit(sesi, "buat", "bast", idBaru, `Buat draft BAST untuk kelompok #${d.kelompokTaniId}`);
  revalidatePath("/penyaluran/bast");
  redirect(`/penyaluran/bast/${idBaru}`);
}

export async function terbitkanBast(formData: FormData) {
  const sesi = await sesiUntukAksi();
  const id = Number(formData.get("id"));
  if (!Number.isInteger(id)) return;

  const [b] = await db.select().from(bast).where(eq(bast.id, id)).limit(1);
  if (!b || b.status !== "draft") return;

  // Blokir keras: BAST tidak boleh melebihi stok siap salur (PRD §7.2).
  // Ditegakkan hanya bila stok sudah diketahui (data seleksi ada).
  //
  // BAST ini dikecualikan dari perhitungan stok: alokasinya sendiri sudah
  // tercatat sejak berstatus draft, jadi tanpa pengecualian jumlahnya
  // dikurangkan dua kali dan penerbitan yang sah ikut tertolak.
  const stok = await stokSiapSalur(id);
  if (stok.tersedia !== null && b.totalJumlah > stok.tersedia) {
    throw new Error(
      `Tidak bisa diterbitkan: jumlah ${b.totalJumlah} melebihi stok siap salur ${stok.tersedia}.`,
    );
  }

  await db.update(bast).set({ status: "terbit" }).where(eq(bast.id, id));
  await catatAudit(sesi, "ubah", "bast", id, `Terbitkan BAST ${b.nomor}`);
  revalidatePath(`/penyaluran/bast/${id}`);
  revalidatePath("/penyaluran/bast");
}

export async function batalkanBast(formData: FormData) {
  const sesi = await sesiUntukAksi();
  const id = Number(formData.get("id"));
  const alasan = String(formData.get("alasan") ?? "").trim();
  if (!Number.isInteger(id)) return;
  if (!alasan) throw new Error("Alasan pembatalan wajib diisi.");

  const [b] = await db.select().from(bast).where(eq(bast.id, id)).limit(1);
  if (!b || b.status === "batal") return;

  // Status batal, BUKAN penghapusan — nomor tidak didaur ulang (PRD B8).
  await db.update(bast).set({ status: "batal", alasanBatal: alasan }).where(eq(bast.id, id));
  await catatAudit(sesi, "ubah", "bast", id, `Batalkan BAST ${b.nomor}: ${alasan}`);
  revalidatePath(`/penyaluran/bast/${id}`);
  revalidatePath("/penyaluran/bast");
}

/** Hanya draft yang belum pernah terbit boleh dihapus (koreksi salah input). */
export async function hapusDraftBast(formData: FormData) {
  const sesi = await sesiUntukAksi();
  const id = Number(formData.get("id"));
  if (!Number.isInteger(id)) return;

  const [b] = await db.select().from(bast).where(eq(bast.id, id)).limit(1);
  if (!b || b.status !== "draft") {
    throw new Error("Hanya draft yang bisa dihapus. BAST terbit/batal tetap diarsipkan.");
  }
  await db.delete(bast).where(eq(bast.id, id));
  await catatAudit(sesi, "hapus", "bast", id, `Hapus draft BAST ${b.nomor}`);
  revalidatePath("/penyaluran/bast");
  redirect("/penyaluran/bast");
}
