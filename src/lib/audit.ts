import "server-only";
import { db } from "@/db";
import { auditLog } from "@/db/schema";
import type { Sesi } from "./auth";

type AksiAudit =
  | "buat"
  | "ubah"
  | "hapus"
  | "koreksi"
  | "cetak"
  | "ekspor"
  | "impor";

/** Catat satu peristiwa perubahan data ke audit log (PRD §14). */
export async function catatAudit(
  sesi: Sesi,
  aksi: AksiAudit,
  tabel: string,
  recordId: number | null,
  ringkasan: string,
  detail?: unknown,
): Promise<void> {
  await db.insert(auditLog).values({
    aksi,
    tabel,
    recordId: recordId ?? undefined,
    ringkasan,
    detail: detail ?? undefined,
    userId: sesi.userId,
  });
}
