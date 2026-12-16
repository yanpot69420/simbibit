import Link from "next/link";
import { wajibBisaTulis } from "@/lib/guard";
import { db } from "@/db";
import { armada, kelompokTani, masterVarietas } from "@/db/schema";
import { asc, desc, eq } from "drizzle-orm";
import { Kartu, Pesan, TautanTombol } from "@/components/ui";
import { FormTrip } from "./form";

export const metadata = { title: "Trip baru — SIMBIBIT" };

export default async function TripBaru() {
  await wajibBisaTulis();

  const [kelompokList, armadaList, entresList] = await Promise.all([
    db
      .select({ id: kelompokTani.id, nama: kelompokTani.nama, kabupaten: kelompokTani.kabupaten })
      .from(kelompokTani)
      .orderBy(asc(kelompokTani.nama)),
    db
      .select({ id: armada.id, kode: armada.kode })
      .from(armada)
      .where(eq(armada.aktif, true))
      .orderBy(asc(armada.kode)),
    db
      .select({ id: masterVarietas.id, nama: masterVarietas.nama })
      .from(masterVarietas)
      // Entres lebih dulu; batang bawah ikut untuk bibit seedling (mis. F1 Hybrida blok A).
      .orderBy(desc(masterVarietas.tipe), asc(masterVarietas.nama)),
  ]);

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div>
        <TautanTombol href="/penyaluran/trip" varian="halus" className="mb-1 text-xs">
          ← Daftar trip
        </TautanTombol>
        <h1 className="text-base font-semibold">Trip baru</h1>
      </div>

      {kelompokList.length === 0 ? (
        <Pesan nada="ingat">
          Belum ada kelompok tani. Tambahkan dulu di{" "}
          <Link className="underline" href="/master/kelompok-tani">Master data → Kelompok Tani</Link>.
        </Pesan>
      ) : (
        <Kartu>
          <FormTrip kelompokList={kelompokList} armadaList={armadaList} entresList={entresList} />
        </Kartu>
      )}
    </div>
  );
}
