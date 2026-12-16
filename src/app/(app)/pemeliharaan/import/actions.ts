"use server";

import { revalidatePath } from "next/cache";
import { sesiUntukAksi } from "@/lib/guard";
import { MAKS_BERKAS_PEMELIHARAAN } from "@/lib/excel/pemeliharaan";
import { pratinjauImporPemeliharaan, commitImporPemeliharaan, GalatImporPemeliharaan, type PratinjauPemeliharaan } from "@/lib/impor-pemeliharaan";

export type HasilImporPemeliharaan = { galat?: string; sukses?: string; pratinjau?: PratinjauPemeliharaan; auditId?: number };
class GalatIsian extends Error {}

async function bacaBerkas(fd: FormData) {
  if (!(fd instanceof FormData)) throw new GalatIsian("Isian unggah tidak sah.");
  if (fd.getAll("berkas").length !== 1 || fd.getAll("sumberData").length !== 1) throw new GalatIsian("Pilih satu berkas dan satu sumber data.");
  const sumber = fd.get("sumberData");
  if (sumber !== "baseline" && sumber !== "form") throw new GalatIsian("Pilih sumber data secara eksplisit: baseline atau form.");
  const file = fd.get("berkas");
  if (!(file instanceof File) || file.size === 0) throw new GalatIsian("Pilih berkas Excel terlebih dahulu.");
  if (!file.name.toLowerCase().endsWith(".xlsx")) throw new GalatIsian("Gunakan berkas .xlsx sesuai template pemeliharaan.");
  if (file.size > MAKS_BERKAS_PEMELIHARAAN) throw new GalatIsian("Berkas melebihi 5 MB.");
  if (file.name.length > 255) throw new GalatIsian("Nama berkas terlalu panjang.");
  return { buffer: Buffer.from(await file.arrayBuffer()), sumber, namaBerkas: file.name };
}

export async function pratinjauPemeliharaan(_prev: HasilImporPemeliharaan, formData: FormData): Promise<HasilImporPemeliharaan> {
  try { await sesiUntukAksi(); } catch (e) { return { galat: (e as Error).message }; }
  try {
    const { buffer, sumber } = await bacaBerkas(formData);
    const pratinjau = await pratinjauImporPemeliharaan(buffer, sumber);
    return { pratinjau };
  } catch (e) {
    return { galat: e instanceof GalatIsian ? e.message : "Pratinjau gagal. Pastikan workbook sesuai template, lalu coba lagi." };
  }
}

export async function commitPemeliharaan(_prev: HasilImporPemeliharaan, formData: FormData): Promise<HasilImporPemeliharaan> {
  let sesi;
  try { sesi = await sesiUntukAksi(); } catch (e) { return { galat: (e as Error).message }; }
  try {
    const { buffer, sumber, namaBerkas } = await bacaBerkas(formData);
    if (formData.getAll("konfirmasiDampak").length !== 1 || formData.get("konfirmasiDampak") !== "on") throw new GalatIsian("Konfirmasi dampak kematian dan sumber data sebelum menyimpan.");
    // Kirim berkas utuh. Jangan menerima array hasil pratinjau, cocok/skip flag,
    // bedengId, blokId atau sumber yang dipilih diam-diam dari klien.
    const hasil = await commitImporPemeliharaan(buffer, sumber, sesi, { namaBerkas });
    revalidatePath("/pemeliharaan");
    revalidatePath("/blok", "layout");
    revalidatePath("/laporan");
    revalidatePath("/");
    return { pratinjau: hasil, auditId: hasil.auditId, sukses: `Impor tersimpan: ${hasil.ringkas.baru} baris baru, ${hasil.ringkas.dilewati} identik dilewati. Tidak ada data lama ditimpa.` };
  } catch (e) {
    if (e instanceof GalatImporPemeliharaan) return { galat: e.message, pratinjau: e.pratinjau };
    return { galat: e instanceof GalatIsian ? e.message : "Impor gagal dan dibatalkan seluruhnya. Pratinjau ulang sebelum mencoba lagi." };
  }
}
