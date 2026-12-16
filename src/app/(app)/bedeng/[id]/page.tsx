import { notFound, permanentRedirect } from "next/navigation";
import { db } from "@/db";
import { bedeng } from "@/db/schema";
import { eq } from "drizzle-orm";
import { idSah } from "@/lib/validasi";

/**
 * Alamat lama detail bedeng, kini bersarang di bawah bloknya.
 *
 * Nomor kartu fisik di lapangan tidak memuat alamat, tetapi tautan yang
 * terlanjur disalin ke pesan atau catatan memuatnya. Karena jalur barunya
 * butuh id blok, alamat lama dicarikan bloknya lebih dulu lalu dialihkan —
 * bukan ditolak.
 */
export default async function BedengLamaDetail({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const bedengId = idSah(id);
  if (bedengId === null) notFound();

  const [row] = await db
    .select({ blokId: bedeng.blokId })
    .from(bedeng)
    .where(eq(bedeng.id, bedengId))
    .limit(1);
  if (!row) notFound();

  permanentRedirect(`/blok/${row.blokId}/${bedengId}`);
}
