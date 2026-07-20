"use server";

import { revalidatePath } from "next/cache";
import { sesiUntukAksi } from "@/lib/guard";
import { db } from "@/db";
import { armada } from "@/db/schema";
import { eq } from "drizzle-orm";
import { catatAudit } from "@/lib/audit";

export async function simpanNopol(formData: FormData) {
  const sesi = await sesiUntukAksi();
  const id = Number(formData.get("id"));
  const nomorPolisi = String(formData.get("nomorPolisi") ?? "").trim();
  if (!Number.isInteger(id)) return;
  await db.update(armada).set({ nomorPolisi: nomorPolisi || null }).where(eq(armada.id, id));
  await catatAudit(sesi, "ubah", "armada", id, `Ubah nomor polisi armada #${id}`);
  revalidatePath("/master/armada");
}
