import { wajibBisaTulis } from "@/lib/guard";
import { db } from "@/db";
import { armada } from "@/db/schema";
import { asc } from "drizzle-orm";
import { Kartu, Isian, Tabel, Td, Th, Tombol, TautanTombol } from "@/components/ui";
import { angka } from "@/lib/utils";
import { simpanNopol } from "./actions";

export const metadata = { title: "Armada — SIMBIBIT" };

export default async function HalamanArmada() {
  await wajibBisaTulis();
  const daftar = await db.select().from(armada).orderBy(asc(armada.kode));

  return (
    <div className="space-y-4">
      <div>
        <TautanTombol href="/master" varian="halus" className="mb-1 text-xs">
          ← Master data
        </TautanTombol>
        <h1 className="text-base font-semibold">Armada</h1>
        <p className="text-xs text-redup">
          5 truk Mitsubishi Fuso, kapasitas ±8.000 bibit per trip.
        </p>
      </div>

      <Kartu judul={`Daftar (${daftar.length})`}>
        <Tabel>
          <thead>
            <tr>
              <Th>Kode</Th>
              <Th className="text-right">Kapasitas</Th>
              <Th>Nomor polisi</Th>
            </tr>
          </thead>
          <tbody>
            {daftar.map((a) => (
              <tr key={a.id}>
                <Td className="font-medium">{a.kode}</Td>
                <Td className="tabular text-right">{angka(a.kapasitas)}</Td>
                <Td>
                  <form action={simpanNopol} className="flex items-center gap-2">
                    <input type="hidden" name="id" value={a.id} />
                    <Isian
                      name="nomorPolisi"
                      defaultValue={a.nomorPolisi ?? ""}
                      placeholder="DT 1234 XX"
                      className="font-sans max-w-[180px]"
                    />
                    <Tombol varian="halus" type="submit" className="text-xs">
                      Simpan
                    </Tombol>
                  </form>
                </Td>
              </tr>
            ))}
          </tbody>
        </Tabel>
      </Kartu>
    </div>
  );
}
