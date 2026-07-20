import { wajibBisaTulis } from "@/lib/guard";
import { db } from "@/db";
import { masterVarietas, penerimaanBenih } from "@/db/schema";
import { asc, desc, eq } from "drizzle-orm";
import { Kartu, Kosong, Tabel, Td, Th, TautanTombol } from "@/components/ui";
import { angka, tanggalPanjang } from "@/lib/utils";
import { HapusForm } from "@/components/hapus-form";
import { FormPenerimaan } from "./form";
import { hapusPenerimaan } from "./actions";

export const metadata = { title: "Penerimaan Benih — SIMBIBIT" };

export default async function HalamanPenerimaan() {
  await wajibBisaTulis();

  const [daftar, varietasList] = await Promise.all([
    db
      .select({
        id: penerimaanBenih.id,
        nomorDO: penerimaanBenih.nomorDO,
        tanggalTerima: penerimaanBenih.tanggalTerima,
        jumlahPesan: penerimaanBenih.jumlahPesan,
        refraksi: penerimaanBenih.refraksi,
        jumlahDiterima: penerimaanBenih.jumlahDiterima,
        varietas: masterVarietas.nama,
      })
      .from(penerimaanBenih)
      .leftJoin(masterVarietas, eq(masterVarietas.id, penerimaanBenih.varietasId))
      .orderBy(desc(penerimaanBenih.tanggalTerima)),
    db
      .select({ id: masterVarietas.id, nama: masterVarietas.nama })
      .from(masterVarietas)
      .where(eq(masterVarietas.tipe, "batang_bawah"))
      .orderBy(asc(masterVarietas.nama)),
  ]);

  const totalDiterima = daftar.reduce((s, d) => s + d.jumlahDiterima, 0);

  return (
    <div className="space-y-4">
      <div>
        <TautanTombol href="/master" varian="halus" className="mb-1 text-xs">
          ← Master data
        </TautanTombol>
        <h1 className="text-base font-semibold">Penerimaan Benih (Delivery Order)</h1>
        <p className="text-xs text-redup">
          Hulu rantai audit. Jumlah disemai dihitung dari butir diterima
          (termasuk refraksi), bukan dari jumlah pesanan.
        </p>
      </div>

      <Kartu><FormPenerimaan varietasList={varietasList} /></Kartu>

      <Kartu
        judul={`Daftar DO (${daftar.length})`}
        aksi={
          <span className="tabular text-xs text-redup">
            Total diterima: {angka(totalDiterima)} butir
          </span>
        }
      >
        {daftar.length === 0 ? (
          <Kosong>Belum ada penerimaan benih.</Kosong>
        ) : (
          <Tabel>
            <thead>
              <tr>
                <Th>Nomor DO</Th>
                <Th>Tanggal</Th>
                <Th>Varietas</Th>
                <Th className="text-right">Pesan</Th>
                <Th className="text-right">Refraksi</Th>
                <Th className="text-right">Diterima</Th>
                <Th></Th>
              </tr>
            </thead>
            <tbody>
              {daftar.map((d) => (
                <tr key={d.id}>
                  <Td className="font-medium">{d.nomorDO}</Td>
                  <Td className="text-redup">{tanggalPanjang(d.tanggalTerima)}</Td>
                  <Td>{d.varietas ?? "—"}</Td>
                  <Td className="tabular text-right">{angka(d.jumlahPesan)}</Td>
                  <Td className="tabular text-right">{angka(d.refraksi)}</Td>
                  <Td className="tabular text-right font-medium">{angka(d.jumlahDiterima)}</Td>
                  <Td><HapusForm action={hapusPenerimaan} id={d.id} nama={`DO ${d.nomorDO}`} /></Td>
                </tr>
              ))}
            </tbody>
          </Tabel>
        )}
      </Kartu>
    </div>
  );
}
