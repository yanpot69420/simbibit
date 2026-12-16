import "server-only";
import { z } from "zod";
import { db } from "@/db";
import { and, eq, inArray, sql } from "drizzle-orm";
import { auditLog, bedeng, blok, kematianBibit, logPemeliharaan, masterPersonel, users } from "@/db/schema";
import type { Sesi } from "@/lib/auth";
import { perekam, type Perekam } from "@/lib/urung";
import { MAKS_JUMLAH, zTanggalLampau } from "@/lib/validasi";
import { kunciTulisPemeliharaan } from "@/lib/pemeliharaan-kunci";
import type { KoneksiPemeliharaan, TransaksiPemeliharaan } from "@/lib/impor-pemeliharaan";

const id = z.number().int().positive();
const umum = { blokId: id, tanggalAktivitas: zTanggalLampau("Tanggal") };
const skemaLog = z.object({ ...umum, siram: z.boolean(), pupuk: z.boolean(), penyiangan: z.boolean(), hama: z.boolean(), pemangkasan: z.boolean(), catatan: z.string().trim().optional(), nomorForm: z.string().trim().max(32).optional() }).strict();
const skemaMati = z.object({ ...umum, baris: z.array(z.object({ bedengId: id, jumlah: z.number().int().positive().max(MAKS_JUMLAH), penyebab: z.string().trim().optional() }).strict()).min(1).max(5000) }).strict();
const JALUR = ["/pemeliharaan", "/blok", "/blok/[id]", "/blok/[id]/[bedengId]"];

async function periksaAktor(tx: TransaksiPemeliharaan, sesi: Sesi, blokId: number) {
  if (!sesi || !Number.isInteger(sesi.userId) || !["admin", "operator"].includes(sesi.peran)) throw new Error("Sesi/peran tidak boleh mengubah data.");
  const [u] = await tx.select().from(users).where(eq(users.id, sesi.userId));
  if (!u?.aktif || !["admin", "operator"].includes(u.peran)) throw new Error("Akses pengguna tidak berlaku lagi.");
  const [b] = await tx.select().from(blok).where(eq(blok.id, blokId));
  if (!b?.aktif) throw new Error("Blok tidak ditemukan atau nonaktif.");
}

async function auditManual(tx: TransaksiPemeliharaan, sesi: Sesi, tabel: string, rekam: Perekam) {
  await rekam.akhir(tx);
  const perubahan = rekam.perubahan();
  const [a] = await tx.insert(auditLog).values({ aksi: "buat", tabel, userId: sesi.userId, ringkasan: rekam.label, detail: { perubahan: perubahan ?? undefined } }).returning({ id: auditLog.id });
  return perubahan ? { auditId: a.id, label: perubahan.label } : undefined;
}

/** Form manual dan importer memakai transaksi/kunci identik; tidak ada check-then-write di luar transaksi. */
export async function simpanLogManualPemeliharaan(raw: unknown, sesi: Sesi, koneksi: KoneksiPemeliharaan = db) {
  const p = skemaLog.safeParse(raw);
  if (!p.success) throw new Error(p.error.issues[0]?.message ?? "Isian log tidak sah.");
  const d = p.data;
  return koneksi.transaction(async tx => {
    await kunciTulisPemeliharaan(tx);
    await periksaAktor(tx, sesi, d.blokId);
    const lingkup = and(eq(logPemeliharaan.blokId, d.blokId), eq(logPemeliharaan.tanggalAktivitas, d.tanggalAktivitas));
    const [lama] = await tx.select().from(logPemeliharaan).where(lingkup);
    if (lama) {
      const [asalImpor] = await tx.select({ id: auditLog.id }).from(auditLog).where(and(eq(auditLog.aksi, "impor"), sql`${auditLog.detail}->'logIds' @> ${JSON.stringify([lama.id])}::jsonb`)).limit(1);
      if (lama.sumberData === "baseline" || asalImpor) throw new Error("Konflik dengan riwayat impor/baseline. Gunakan alur koreksi, bukan menimpa melalui form harian.");
    }
    const [sup] = await tx.select().from(masterPersonel).where(and(eq(masterPersonel.blokId, d.blokId), eq(masterPersonel.jabatan, "supervisor"), eq(masterPersonel.aktif, true))).limit(1);
    const rekam = perekam(`Log kegiatan blok #${d.blokId} ${d.tanggalAktivitas}`, JALUR);
    rekam.lingkup("log_pemeliharaan", sql`blok_id = ${d.blokId} and tanggal_aktivitas = ${d.tanggalAktivitas}`);
    await rekam.awal(tx);
    const nilai = { ...d, sumberData: "form" as const, supervisorId: sup?.id ?? null, createdBy: sesi.userId };
    if (lama) await tx.update(logPemeliharaan).set(nilai).where(eq(logPemeliharaan.id, lama.id));
    else await tx.insert(logPemeliharaan).values(nilai);
    return { urung: await auditManual(tx, sesi, "log_pemeliharaan", rekam) };
  });
}

export async function simpanKematianManualPemeliharaan(raw: unknown, sesi: Sesi, koneksi: KoneksiPemeliharaan = db) {
  const p = skemaMati.safeParse(raw);
  if (!p.success) throw new Error(p.error.issues[0]?.message ?? "Isian kematian tidak sah.");
  const d = p.data; const ids = d.baris.map(b => b.bedengId);
  if (new Set(ids).size !== ids.length) throw new Error("Duplikat bedeng dalam kiriman kematian.");
  return koneksi.transaction(async tx => {
    await kunciTulisPemeliharaan(tx);
    await periksaAktor(tx, sesi, d.blokId);
    const beds = await tx.select().from(bedeng).where(inArray(bedeng.id, ids));
    for (const b of ids) {
      const info = beds.find(r => r.id === b);
      if (!info?.aktif || info.blokId !== d.blokId) throw new Error("Bedeng tidak dikenal, nonaktif, atau bukan anggota blok yang dipilih.");
    }
    const ada = await tx.select().from(kematianBibit).where(and(inArray(kematianBibit.bedengId, ids), eq(kematianBibit.tanggalAktivitas, d.tanggalAktivitas)));
    if (ada.length) throw new Error(`Kematian tanggal ${d.tanggalAktivitas} sudah pernah dicatat; kiriman ganda TIDAK disimpan.`);
    const [log] = await tx.select().from(logPemeliharaan).where(and(eq(logPemeliharaan.blokId, d.blokId), eq(logPemeliharaan.tanggalAktivitas, d.tanggalAktivitas)));
    const total = d.baris.reduce((n, r) => n + r.jumlah, 0);
    const rekam = perekam(`Catat kematian ${total} bibit di ${d.baris.length} bedeng`, JALUR);
    rekam.lingkup("kematian_bibit", sql`bedeng_id in (${sql.join(ids.map(i => sql`${i}`), sql`, `)}) and tanggal_aktivitas = ${d.tanggalAktivitas}`);
    await rekam.awal(tx);
    await tx.insert(kematianBibit).values(d.baris.map(b => ({ ...b, tanggalAktivitas: d.tanggalAktivitas, logPemeliharaanId: log?.id ?? null, sumberData: "form" as const, createdBy: sesi.userId })));
    return { urung: await auditManual(tx, sesi, "kematian_bibit", rekam) };
  });
}
