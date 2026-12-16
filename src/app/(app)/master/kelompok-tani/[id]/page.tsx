import { notFound } from "next/navigation";
import { wajibBisaTulis } from "@/lib/guard";
import { db } from "@/db";
import { kelompokTani } from "@/db/schema";
import { eq } from "drizzle-orm";
import { Kartu, TautanTombol } from "@/components/ui";
import { FormKelompok } from "../form";
import { idSah } from "@/lib/validasi";

export default async function UbahKelompok({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await wajibBisaTulis();
  const { id } = await params;
  const kelompokId = idSah(id);
  if (kelompokId === null) notFound();

  const [data] = await db
    .select()
    .from(kelompokTani)
    .where(eq(kelompokTani.id, kelompokId))
    .limit(1);

  if (!data) notFound();

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div>
        <TautanTombol href="/master/kelompok-tani" varian="halus" className="mb-1 text-xs">
          ← Kelompok Tani
        </TautanTombol>
        <h1 className="text-base font-semibold">Ubah: {data.nama}</h1>
      </div>
      <Kartu>
        <FormKelompok data={data} />
      </Kartu>
    </div>
  );
}
