import "server-only";
import { db } from "@/db";
import { createHash } from "node:crypto";
import { bedeng, blok, kematianBibit, logPemeliharaan, auditLog, users } from "@/db/schema";
import type { Sesi } from "@/lib/auth";
import { kunciTulisPemeliharaan } from "@/lib/pemeliharaan-kunci";
import { and, eq, inArray } from "drizzle-orm";
import { parsePemeliharaan, type KegiatanPemeliharaan, type KematianPemeliharaan } from "@/lib/excel/pemeliharaan";

export type KoneksiPemeliharaan = Pick<typeof db, "transaction">;
export type TransaksiPemeliharaan = Parameters<Parameters<KoneksiPemeliharaan["transaction"]>[0]>[0];
type Pembaca = Pick<typeof db, "select">;
export type SumberPemeliharaan = "baseline" | "form";
export type BarisPratinjauPemeliharaan = {
  sheet: string; baris: number; blok: string; nomor?: string; tanggal: string;
  status: "baru" | "dilewati" | "ditolak"; pesan: string;
};
export type PratinjauPemeliharaan = {
  baris: BarisPratinjauPemeliharaan[];
  ringkas: { baru: number; dilewati: number; ditolak: number; total: number };
  dampak: { totalKematianBaru: number; perBedengTanggal: { blok: string; nomor: string; tanggal: string; jumlah: number }[] };
  peringatan: string[];
};

function sumberSah(sumber: unknown): SumberPemeliharaan {
  if (sumber !== "baseline" && sumber !== "form") throw new Error("Pilih sumber data secara eksplisit: baseline atau form.");
  return sumber;
}
const kunci = (...s: (string | number)[]) => JSON.stringify(s);
const teks = (s: string | null) => s?.trim() || null;
const samaKegiatan = (ada: typeof logPemeliharaan.$inferSelect, r: KegiatanPemeliharaan, sumber: SumberPemeliharaan) =>
  ["siram", "pupuk", "penyiangan", "hama", "pemangkasan"].every(k => ada[k as "siram"] === r[k as "siram"]) &&
  teks(ada.nomorForm) === r.nomorForm && teks(ada.catatan) === r.catatan && ada.sumberData === sumber;
const samaKematian = (ada: typeof kematianBibit.$inferSelect, r: KematianPemeliharaan, sumber: SumberPemeliharaan) =>
  ada.jumlah === r.jumlah && teks(ada.penyebab) === r.penyebab && ada.sumberData === sumber;

async function periksa(buffer: Buffer, sumber: SumberPemeliharaan, koneksi: Pembaca) {
  if (!Buffer.isBuffer(buffer)) throw new Error("Berkas harus byte workbook .xlsx, bukan array/ID/flag pratinjau.");
  const parsed = await parsePemeliharaan(buffer);
  const baris: BarisPratinjauPemeliharaan[] = parsed.galat.map(g => ({ ...g, blok: "", tanggal: "", status: "ditolak" }));
  const kodeBlok = [...new Set([...parsed.kegiatan, ...parsed.kematian].map(r => r.blok))];
  const bs = kodeBlok.length ? await koneksi.select().from(blok).where(inArray(blok.kode, kodeBlok)) : [];
  const ids = bs.map(b => b.id);
  const beds = ids.length ? await koneksi.select().from(bedeng).where(inArray(bedeng.blokId, ids)) : [];
  const logs = ids.length ? await koneksi.select().from(logPemeliharaan).where(inArray(logPemeliharaan.blokId, ids)) : [];
  const mati = beds.length ? await koneksi.select().from(kematianBibit).where(inArray(kematianBibit.bedengId, beds.map(b => b.id))) : [];
  const petaBlok = new Map(bs.map(b => [b.kode, b]));
  const petaBedeng = new Map(beds.map(b => [kunci(b.blokId, b.nomor), b]));
  const kegiatanBaru: { r: KegiatanPemeliharaan; blokId: number }[] = [];
  const kematianBaru: { r: KematianPemeliharaan; bedengId: number; blokId: number }[] = [];
  for (const r of parsed.kegiatan) {
    const b = petaBlok.get(r.blok);
    const ada = logs.filter(l => l.blokId === b?.id && l.tanggalAktivitas === r.tanggal);
    let status: BarisPratinjauPemeliharaan["status"] = "baru";
    let pesan = "Kegiatan baru; tidak mengurangi stok.";
    if (!b?.aktif) { status = "ditolak"; pesan = "Blok tidak dikenal atau nonaktif; master tidak dibuat otomatis."; }
    else if (ada.length) {
      status = ada.length === 1 && samaKegiatan(ada[0], r, sumber) ? "dilewati" : "ditolak";
      pesan = status === "dilewati" ? "Identik dengan data tersimpan; dilewati." : "Konflik kegiatan/sumber dengan data tersimpan (termasuk manual); tidak ditimpa.";
    }
    if (status === "baru") kegiatanBaru.push({ r, blokId: b!.id });
    baris.push({ sheet: "Kegiatan", baris: r.baris, blok: r.blok, tanggal: r.tanggal, status, pesan });
  }
  for (const r of parsed.kematian) {
    const b = petaBlok.get(r.blok);
    const bd = b && petaBedeng.get(kunci(b.id, r.nomor));
    const ada = mati.filter(m => m.bedengId === bd?.id && m.tanggalAktivitas === r.tanggal);
    let status: BarisPratinjauPemeliharaan["status"] = "baru";
    let pesan = "Kematian baru; dihitung sekali pada tanggal aktivitas.";
    if (!b?.aktif || !bd?.aktif) { status = "ditolak"; pesan = "Blok/bedeng tidak dikenal atau nonaktif; master tidak dibuat otomatis."; }
    else if (ada.length) {
      status = ada.length === 1 && samaKematian(ada[0], r, sumber) ? "dilewati" : "ditolak";
      pesan = status === "dilewati" ? "Identik dengan data tersimpan; dilewati." : "Konflik jumlah/penyebab/sumber atau duplikasi data lama; tidak ditimpa.";
    }
    if (status === "baru") kematianBaru.push({ r, bedengId: bd!.id, blokId: b!.id });
    baris.push({ sheet: "Kematian", baris: r.baris, blok: r.blok, nomor: r.nomor, tanggal: r.tanggal, status, pesan });
  }
  const perBedengTanggal = kematianBaru.map(({ r }) => ({ blok: r.blok, nomor: r.nomor, tanggal: r.tanggal, jumlah: r.jumlah }));
  const pratinjau: PratinjauPemeliharaan = {
    baris,
    ringkas: { baru: baris.filter(b => b.status === "baru").length, dilewati: baris.filter(b => b.status === "dilewati").length, ditolak: baris.filter(b => b.status === "ditolak").length, total: baris.length },
    dampak: { totalKematianBaru: perBedengTanggal.reduce((n, r) => n + r.jumlah, 0), perBedengTanggal },
    peringatan: [
      "Kematian bertanggal memengaruhi stok, survival rate, dan perhitungan sejak tanggal aktivitasnya; kegiatan sendiri tidak mengurangi stok.",
      "Rekonsiliasi downstream memerlukan review terarah terpisah. Impor tidak menghitung ulang massal flag selisih atau menutup selisih sumber 356.",
      "Snapshot laporan resmi terkunci tetap utuh. Tidak tersedia Urungkan impor; koreksi mengikuti workflow terpisah.",
    ],
  };
  return { pratinjau, kegiatanBaru, kematianBaru };
}

export async function pratinjauImporPemeliharaan(buffer: Buffer, sumber: unknown, koneksi: Pembaca = db): Promise<PratinjauPemeliharaan> {
  return (await periksa(buffer, sumberSah(sumber), koneksi)).pratinjau;
}

export class GalatImporPemeliharaan extends Error {
  constructor(readonly pratinjau: PratinjauPemeliharaan) {
    super("Impor diblokir: ada baris ditolak atau konflik. Tidak ada data disimpan; perbaiki workbook lalu pratinjau ulang.");
  }
}

export async function commitImporPemeliharaan(
  buffer: Buffer, sumber: unknown, sesi: Sesi, meta: { namaBerkas: string }, koneksi: KoneksiPemeliharaan = db,
): Promise<PratinjauPemeliharaan & { auditId: number }> {
  const asal = sumberSah(sumber);
  if (!sesi || !Number.isInteger(sesi.userId) || sesi.userId <= 0 || !["admin", "operator"].includes(sesi.peran)) throw new Error("Sesi/peran Anda tidak boleh mengubah data.");
  if (typeof meta?.namaBerkas !== "string" || !meta.namaBerkas.trim() || meta.namaBerkas.length > 255) throw new Error("Nama berkas tidak sah.");
  return koneksi.transaction(async tx => {
    await kunciTulisPemeliharaan(tx);
    const [aktor] = await tx.select().from(users).where(eq(users.id, sesi.userId));
    if (!aktor?.aktif || !["admin", "operator"].includes(aktor.peran)) throw new Error("Akses pengguna tidak berlaku lagi.");
    // Ulangi parser, master, sumber, konflik, dan dampak; bukan ID/flag dari klien.
    const { pratinjau, kegiatanBaru, kematianBaru } = await periksa(buffer, asal, tx);
    if (pratinjau.ringkas.ditolak) throw new GalatImporPemeliharaan(pratinjau);
    const logIds: number[] = []; const kematianIds: number[] = [];
    for (const { r, blokId } of kegiatanBaru) {
      const [l] = await tx.insert(logPemeliharaan).values({
        blokId, tanggalAktivitas: r.tanggal, siram: r.siram, pupuk: r.pupuk, penyiangan: r.penyiangan,
        hama: r.hama, pemangkasan: r.pemangkasan, catatan: r.catatan, nomorForm: r.nomorForm,
        sumberData: asal, createdBy: sesi.userId,
      }).returning({ id: logPemeliharaan.id });
      logIds.push(l.id);
    }
    for (const { r, bedengId, blokId } of kematianBaru) {
      const [l] = await tx.select({ id: logPemeliharaan.id }).from(logPemeliharaan).where(and(eq(logPemeliharaan.blokId, blokId), eq(logPemeliharaan.tanggalAktivitas, r.tanggal)));
      const [m] = await tx.insert(kematianBibit).values({
        bedengId, tanggalAktivitas: r.tanggal, jumlah: r.jumlah, penyebab: r.penyebab,
        logPemeliharaanId: l?.id ?? null, sumberData: asal, createdBy: sesi.userId,
      }).returning({ id: kematianBibit.id });
      kematianIds.push(m.id);
    }
    const [audit] = await tx.insert(auditLog).values({
      aksi: "impor", tabel: "log_pemeliharaan", userId: sesi.userId,
      ringkasan: `Impor riwayat pemeliharaan: ${pratinjau.ringkas.baru} baru, ${pratinjau.ringkas.dilewati} dilewati, 0 ditolak`,
      detail: { versi: 1, namaBerkas: meta.namaBerkas, sha256: createHash("sha256").update(buffer).digest("hex"),
        ukuran: buffer.length, sumber: asal, ringkas: pratinjau.ringkas, logIds, kematianIds, dampak: pratinjau.dampak, peringatan: pratinjau.peringatan },
    }).returning({ id: auditLog.id });
    return { ...pratinjau, auditId: audit.id };
  });
}
