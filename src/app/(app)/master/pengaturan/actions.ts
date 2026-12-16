"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { pengaturan } from "@/db/schema";
import { sesiUntukAksi } from "@/lib/guard";
import { rekamAksi } from "@/lib/urung";
import type { TokenUrung } from "@/lib/hasil-aksi";

import { KUNCI_DIIZINKAN } from "./kunci";

export type HasilPengaturan = {
  galat?: string;
  sukses?: string;
  urung?: TokenUrung;
};

const JALUR = ["/master/pengaturan", "/dashboard", "/"];

function sah(kunci: string, nilai: string): string | null {
  const def = KUNCI_DIIZINKAN[kunci];
  if (!def) return `Kunci "${kunci}" tidak dikenal.`;
  const v = nilai.trim();
  if (v === "") return `${def.label} tidak boleh kosong.`;

  if (def.jenis === "angka") {
    if (!/^\d+$/.test(v)) return `${def.label} harus bilangan bulat positif.`;
    if (Number(v) <= 0) return `${def.label} harus lebih dari nol.`;
  }
  if (def.jenis === "desimal") {
    const n = Number(v);
    if (!Number.isFinite(n) || n <= 0 || n > 1) {
      return `${def.label} harus angka antara 0 dan 1 (mis. 0.85).`;
    }
  }
  if (def.jenis === "persen") {
    const n = Number(v.replace(",", "."));
    if (!/^\d+([.,]\d+)?$/.test(v) || n <= 0 || n > 100) {
      return `${def.label} harus persen antara 0 dan 100 (mis. 3 atau 2,5).`;
    }
  }
  if (def.jenis === "teks" && kunci === "kata_kunci_penyakit" && !v.split(",").some(x => x.trim().length >= 3)) {
    return `${def.label} minimal satu kata kunci (3 huruf atau lebih).`;
  }
  if (def.jenis === "tanggal" && !/^\d{4}-\d{2}-\d{2}$/.test(v)) {
    return `${def.label} harus format YYYY-MM-DD.`;
  }
  return null;
}

/**
 * Simpan hanya nilai yang BERUBAH, dan catat tiap perubahan di audit log.
 * Angka-angka ini menggerakkan KPI dan proyeksi corong — mengubahnya berarti
 * mengubah angka yang dilaporkan ke PPK, jadi jejaknya harus ada.
 */
export async function simpanPengaturan(
  _prev: HasilPengaturan,
  formData: FormData,
): Promise<HasilPengaturan> {
  let sesi;
  try {
    sesi = await sesiUntukAksi();
  } catch (e) {
    return { galat: (e as Error).message };
  }

  const lama = Object.fromEntries(
    (await db.select().from(pengaturan)).map((p) => [p.kunci, p.nilai]),
  );

  const perubahan: { kunci: string; dari: string | undefined; ke: string }[] = [];
  for (const kunci of Object.keys(KUNCI_DIIZINKAN)) {
    const raw = formData.get(kunci);
    if (raw === null) continue;
    const baru = String(raw).trim();
    const galat = sah(kunci, baru);
    if (galat) return { galat };
    // Kunci yang belum punya baris (migrasi bawaannya belum dijalankan) dulu
    // dilewati diam-diam sehingga Simpan menjawab "Tidak ada perubahan".
    // Sekarang barisnya dibuat.
    if (lama[kunci] !== baru) {
      perubahan.push({ kunci, dari: lama[kunci], ke: baru });
    }
  }

  if (perubahan.length === 0) return { sukses: "Tidak ada perubahan." };

  /*
   * Seluruh perubahan masuk SATU rekaman, bukan satu per kunci. Operator
   * menekan Simpan sekali dan menganggapnya satu tindakan; Undo yang hanya
   * mengembalikan kunci terakhir akan meninggalkan setengah perubahan berdiri.
   */
  const daftar = perubahan
    .map((p) => `${KUNCI_DIIZINKAN[p.kunci].label}: ${p.dari ?? "(kosong)"} → ${p.ke}`)
    .join(", ");

  const { urung } = await rekamAksi(
    sesi,
    { aksi: "ubah", tabel: "pengaturan", label: `Ubah pengaturan (${daftar})`, jalur: JALUR },
    async () => {
      for (const p of perubahan) {
        await db
          .insert(pengaturan)
          .values({ kunci: p.kunci, nilai: p.ke })
          .onConflictDoUpdate({
            target: pengaturan.kunci,
            set: { nilai: p.ke, updatedAt: new Date() },
          });
      }
      return null;
    },
  );

  revalidatePath("/master/pengaturan");
  revalidatePath("/dashboard");
  revalidatePath("/");
  return {
    sukses: `${perubahan.length} pengaturan diperbarui: ${perubahan
      .map((p) => KUNCI_DIIZINKAN[p.kunci].label)
      .join(", ")}.`,
    urung,
  };
}
