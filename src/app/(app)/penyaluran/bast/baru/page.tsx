import { wajibBisaTulis } from "@/lib/guard";
import { db } from "@/db";
import { kelompokTani, masterVarietas, pengaturan } from "@/db/schema";
import { asc, desc, eq } from "drizzle-orm";
import Link from "next/link";
import { Kartu, Pesan, TautanTombol } from "@/components/ui";
import { stokSiapSalur } from "@/lib/stok";
import { FormBast } from "./form";

export const metadata = { title: "BAST baru — SIMBIBIT" };

export default async function BastBaru() {
  await wajibBisaTulis();

  const [kelompokList, entresList, setelan, stok] = await Promise.all([
    db
      .select({ id: kelompokTani.id, nama: kelompokTani.nama, ketua: kelompokTani.ketua })
      .from(kelompokTani)
      .orderBy(asc(kelompokTani.nama)),
    db
      .select({ id: masterVarietas.id, nama: masterVarietas.nama })
      .from(masterVarietas)
      // Entres lebih dulu; batang bawah ikut untuk bibit seedling (mis. F1 Hybrida blok A).
      .orderBy(desc(masterVarietas.tipe), asc(masterVarietas.nama)),
    db.select().from(pengaturan).where(eq(pengaturan.kunci, "nama_kontraktor")),
    // Tanpa `kecualiBastId`: BAST-nya belum ada, jadi ini sisa stok apa adanya.
    stokSiapSalur(),
  ]);

  const namaKontraktor = setelan[0]?.nilai ?? "CV Bangun Nusa Sejahtera";

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div>
        <TautanTombol href="/penyaluran/bast" varian="halus" className="mb-1 text-xs">
          ← Daftar BAST
        </TautanTombol>
        <h1 className="text-base font-semibold">BAST baru</h1>
      </div>

      {kelompokList.length === 0 ? (
        <Pesan nada="ingat">
          Belum ada kelompok tani. Tambahkan dulu di{" "}
          <Link className="underline" href="/master/kelompok-tani">Master data → Kelompok Tani</Link>.
        </Pesan>
      ) : (
        <Kartu>
          <FormBast
            kelompokList={kelompokList}
            entresList={entresList}
            namaKontraktor={namaKontraktor}
            stokTersedia={stok.tersedia}
          />
        </Kartu>
      )}
    </div>
  );
}
