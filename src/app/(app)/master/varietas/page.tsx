import { wajibBisaTulis } from "@/lib/guard";
import { db } from "@/db";
import { masterVarietas } from "@/db/schema";
import { asc } from "drizzle-orm";
import { Kartu, Lencana, Tabel, Td, Th, TautanTombol } from "@/components/ui";
import { FormVarietas } from "./form";

export const metadata = { title: "Varietas — SIMBIBIT" };

export default async function HalamanVarietas() {
  await wajibBisaTulis();
  const daftar = await db
    .select()
    .from(masterVarietas)
    .orderBy(asc(masterVarietas.tipe), asc(masterVarietas.nama));

  return (
    <div className="space-y-4">
      <div>
        <TautanTombol href="/master" varian="halus" className="mb-1 text-xs">
          ← Master data
        </TautanTombol>
        <h1 className="text-base font-semibold">Varietas</h1>
        <p className="text-xs text-redup">
          Batang bawah (F1 Hybrida) dan klon entres (MCC 02, Sulawesi 2). Satu
          bedeng seragam pada satu klon entres.
        </p>
      </div>

      <Kartu><FormVarietas /></Kartu>

      <Kartu judul={`Daftar (${daftar.length})`}>
        <Tabel>
          <thead>
            <tr>
              <Th>Nama</Th>
              <Th>Tipe</Th>
              <Th>Keterangan</Th>
            </tr>
          </thead>
          <tbody>
            {daftar.map((v) => (
              <tr key={v.id}>
                <Td className="font-medium">{v.nama}</Td>
                <Td>
                  <Lencana nada={v.tipe === "batang_bawah" ? "netral" : "utama"}>
                    {v.tipe === "batang_bawah" ? "Batang bawah" : "Klon entres"}
                  </Lencana>
                </Td>
                <Td className="text-redup">{v.keterangan ?? "—"}</Td>
              </tr>
            ))}
          </tbody>
        </Tabel>
      </Kartu>
    </div>
  );
}
