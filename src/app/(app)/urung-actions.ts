"use server";

/**
 * Satu-satunya pintu "urungkan".
 *
 * Semua aksi memakai aksi ini, bukan pembatal masing-masing: yang diurungkan
 * adalah rupa-sebelum yang sudah direkam mesin di `lib/urung.ts`, jadi tidak
 * ada logika per-aksi yang bisa tertinggal saat aksinya berubah.
 *
 * Yang dikirim peramban hanya NOMOR entri audit. Isi barisnya tetap di server;
 * pratinjau yang dikirim ke klien selalu bisa disunting sebelum kembali, dan
 * undo yang mempercayainya berarti siapa pun bisa menulis apa saja ke tabel
 * mana saja.
 */

import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { auditLog } from "@/db/schema";
import { eq, sql } from "drizzle-orm";
import { sesiUntukAksi } from "@/lib/guard";
import { catatAudit } from "@/lib/audit";
import { pulihkan, TabrakanUrung, type Perubahan } from "@/lib/urung";
import type { HasilAksi } from "@/lib/hasil-aksi";

/**
 * Batas usia entri yang boleh diurungkan.
 *
 * Tombolnya sendiri hanya hidup selama snackbar tampil (sekitar sepuluh
 * detik), jadi batas ini bukan pengatur pengalaman melainkan pagar: ia
 * menutup kemungkinan token lama dikirim ulang berjam-jam kemudian, saat
 * keadaan database sudah jauh berbeda. Dilonggarkan ke lima belas menit
 * supaya jaringan lambat atau tab yang sempat ditinggal tidak ikut tertolak.
 */
const BATAS_MENIT = 15;

type EntriAudit = {
  id: number;
  tabel: string | null;
  record_id: number | null;
  ringkasan: string | null;
  user_id: number | null;
  detail: { perubahan?: Perubahan; diurungkanOleh?: number } | null;
  umur_menit: number;
};

export async function urungkan(
  _prev: HasilAksi,
  formData: FormData,
): Promise<HasilAksi> {
  let sesi;
  try {
    sesi = await sesiUntukAksi();
  } catch (e) {
    return { galat: (e as Error).message };
  }

  const auditId = Number(formData.get("auditId"));
  if (!Number.isInteger(auditId) || auditId <= 0) {
    return { galat: "Tanda urungkan tidak sah." };
  }

  const [entri] = (await db.execute(sql`
    select id, tabel, record_id, ringkasan, user_id, detail,
           extract(epoch from (now() - created_at)) / 60 umur_menit
    from audit_log where id = ${auditId}
  `)) as unknown as EntriAudit[];

  if (!entri) return { galat: "Entri yang mau diurungkan tidak ditemukan." };

  /*
   * Hanya pelakunya sendiri. Undo adalah "saya keliru barusan", bukan alat
   * membatalkan pekerjaan orang lain — yang itu punya jalurnya sendiri
   * (Koreksi angka, Batalkan BAST) dan menuntut alasan tertulis.
   */
  if (entri.user_id !== sesi.userId) {
    return { galat: "Hanya yang melakukan perubahan yang bisa mengurungkannya." };
  }
  if (entri.detail?.diurungkanOleh) {
    return { galat: "Perubahan ini sudah diurungkan sebelumnya." };
  }
  if (Number(entri.umur_menit) > BATAS_MENIT) {
    return {
      galat: `Perubahan ini sudah lewat ${BATAS_MENIT} menit sehingga tidak bisa diurungkan lagi. Betulkan lewat form.`,
    };
  }

  const perubahan = entri.detail?.perubahan;
  if (!perubahan) {
    return { galat: "Perubahan ini tidak merekam rupa-sebelumnya, jadi tidak bisa diurungkan." };
  }

  try {
    await pulihkan(perubahan);
  } catch (e) {
    if (e instanceof TabrakanUrung) return { galat: e.message };
    return {
      galat: `Gagal mengurungkan: ${e instanceof Error ? e.message : "galat tidak dikenal"}.`,
    };
  }

  const idBaru = await catatAudit(
    sesi,
    "koreksi",
    entri.tabel ?? "audit_log",
    entri.record_id,
    `Urungkan: ${entri.ringkasan ?? perubahan.label}`,
    { mengurungkan: entri.id },
  );

  /*
   * Entri asli DITANDAI, bukan dihapus. Riwayat tetap memuat keduanya:
   * perubahannya pernah terjadi, lalu ditarik kembali (PRD §14).
   */
  await db
    .update(auditLog)
    .set({
      detail: sql`jsonb_set(coalesce(${auditLog.detail}, '{}'::jsonb), '{diurungkanOleh}', ${sql.raw(String(idBaru))}::text::jsonb)`,
    })
    .where(eq(auditLog.id, entri.id));

  for (const j of perubahan.jalur) segarkan(j);

  return { sukses: `Diurungkan: ${perubahan.label}.` };
}

/**
 * Menyegarkan satu path.
 *
 * Rute dinamis disimpan apa adanya dengan kurung siku (`/bedeng/[id]`) dan
 * disegarkan sebagai tipe "page"; tanpa itu Next hanya menyegarkan path
 * harfiah yang tidak pernah cocok dengan halaman mana pun.
 */
function segarkan(jalur: string): void {
  if (jalur.includes("[")) revalidatePath(jalur, "page");
  else revalidatePath(jalur);
}
