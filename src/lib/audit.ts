import "server-only";
import { db } from "@/db";
import { auditLog } from "@/db/schema";
import type { Sesi } from "./auth";

export type AksiAudit =
  | "buat"
  | "ubah"
  | "hapus"
  | "koreksi"
  | "cetak"
  | "ekspor"
  | "impor";

/**
 * Catat satu peristiwa perubahan data ke audit log (PRD §14).
 *
 * Mengembalikan id entrinya. Itu bukan hiasan: mesin "urungkan" menyimpan
 * rupa-sebelum di kolom `detail` entri ini, lalu memakai idnya sebagai satu-
 * satunya tanda pengenal yang dikirim ke peramban. Dengan begitu tombol Undo
 * di snackbar tidak pernah membawa isi baris — hanya nomor entri audit yang
 * harus dicocokkan ulang di server.
 */
export async function catatAudit(
  sesi: Sesi,
  aksi: AksiAudit,
  tabel: string,
  recordId: number | null,
  ringkasan: string,
  detail?: unknown,
): Promise<number> {
  const [baris] = await db
    .insert(auditLog)
    .values({
      aksi,
      tabel,
      recordId: recordId ?? undefined,
      ringkasan,
      detail: detail ?? undefined,
      userId: sesi.userId,
    })
    .returning({ id: auditLog.id });
  return baris.id;
}
