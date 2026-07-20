import { wajibBisaTulis } from "@/lib/guard";
import { db } from "@/db";
import { kelompokTani } from "@/db/schema";
import { asc } from "drizzle-orm";
import { Kartu, Kosong, Lencana, Tabel, Td, Th, TautanTombol } from "@/components/ui";
import { angka } from "@/lib/utils";
import { HapusForm } from "@/components/hapus-form";
import { FormKelompok } from "./form";
import { hapusKelompok } from "./actions";

export const metadata = { title: "Kelompok Tani — SIMBIBIT" };

const LABEL_KAB: Record<string, string> = {
  buton_utara: "Buton Utara",
  buton: "Buton",
  kabaena: "Kabaena",
};

export default async function HalamanKelompok() {
  await wajibBisaTulis();
  const daftar = await db
    .select()
    .from(kelompokTani)
    .orderBy(asc(kelompokTani.kabupaten), asc(kelompokTani.nama));

  const totalTarget = daftar.reduce((s, k) => s + k.targetAlokasi, 0);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <TautanTombol href="/master" varian="halus" className="mb-1 text-xs">
            ← Master data
          </TautanTombol>
          <h1 className="text-base font-semibold">Kelompok Tani</h1>
        </div>
      </div>

      <Kartu>
        <FormKelompok />
      </Kartu>

      <Kartu
        judul={`Daftar (${daftar.length})`}
        aksi={
          <span className="tabular text-xs text-redup">
            Total target: {angka(totalTarget)} batang
          </span>
        }
      >
        {daftar.length === 0 ? (
          <Kosong>Belum ada kelompok tani. Tambahkan di atas.</Kosong>
        ) : (
          <Tabel>
            <thead>
              <tr>
                <Th>Kelompok</Th>
                <Th>Ketua</Th>
                <Th>Wilayah</Th>
                <Th className="text-right">Target</Th>
                <Th></Th>
                <Th></Th>
              </tr>
            </thead>
            <tbody>
              {daftar.map((k) => (
                <tr key={k.id}>
                  <Td className="font-medium">
                    {k.nama}
                    {k.terkunci && (
                      <Lencana nada="netral" className="ml-2">terkunci</Lencana>
                    )}
                  </Td>
                  <Td>{k.ketua}</Td>
                  <Td className="text-redup">
                    {k.desa ? `${k.desa}, ` : ""}
                    {LABEL_KAB[k.kabupaten]}
                  </Td>
                  <Td className="tabular text-right">{angka(k.targetAlokasi)}</Td>
                  <Td>
                    <TautanTombol
                      href={`/master/kelompok-tani/${k.id}`}
                      varian="halus"
                      className="text-xs"
                    >
                      Ubah
                    </TautanTombol>
                  </Td>
                  <Td>
                    <HapusForm action={hapusKelompok} id={k.id} nama={k.nama} />
                  </Td>
                </tr>
              ))}
            </tbody>
          </Tabel>
        )}
      </Kartu>
    </div>
  );
}
