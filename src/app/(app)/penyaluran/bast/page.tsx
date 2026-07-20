import { wajibSesi } from "@/lib/guard";
import { bisaTulis } from "@/lib/guard";
import { db } from "@/db";
import { bast, kelompokTani } from "@/db/schema";
import { desc, eq } from "drizzle-orm";
import { Kartu, Kosong, Lencana, Tabel, Td, Th, TautanTombol } from "@/components/ui";
import { angka, tanggalPanjang } from "@/lib/utils";

export const metadata = { title: "BAST — SIMBIBIT" };

const NADA: Record<string, "netral" | "utama" | "bahaya" | "ingat"> = {
  draft: "ingat",
  terbit: "utama",
  batal: "bahaya",
};
const LABEL: Record<string, string> = { draft: "Draft", terbit: "Terbit", batal: "Batal" };

export default async function DaftarBast() {
  const sesi = await wajibSesi();
  const bolehTulis = bisaTulis(sesi);

  const daftar = await db
    .select({
      id: bast.id,
      nomor: bast.nomor,
      tanggal: bast.tanggal,
      status: bast.status,
      total: bast.totalJumlah,
      kelompok: kelompokTani.nama,
    })
    .from(bast)
    .innerJoin(kelompokTani, eq(kelompokTani.id, bast.kelompokTaniId))
    .orderBy(desc(bast.tanggal), desc(bast.id));

  const tersalur = daftar
    .filter((d) => d.status === "terbit")
    .reduce((s, d) => s + d.total, 0);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <TautanTombol href="/penyaluran" varian="halus" className="mb-1 text-xs">
            ← Penyaluran
          </TautanTombol>
          <h1 className="text-base font-semibold">Berita Acara Serah Terima</h1>
        </div>
        {bolehTulis && (
          <TautanTombol href="/penyaluran/bast/baru" varian="utama">
            + BAST baru
          </TautanTombol>
        )}
      </div>

      <Kartu
        judul={`Daftar (${daftar.length})`}
        aksi={
          <span className="tabular text-xs text-redup">
            Tersalur (terbit): {angka(tersalur)} batang
          </span>
        }
      >
        {daftar.length === 0 ? (
          <Kosong>Belum ada BAST. Buat yang pertama.</Kosong>
        ) : (
          <Tabel>
            <thead>
              <tr>
                <Th>Nomor</Th>
                <Th>Tanggal</Th>
                <Th>Kelompok tani</Th>
                <Th className="text-right">Jumlah</Th>
                <Th>Status</Th>
                <Th></Th>
              </tr>
            </thead>
            <tbody>
              {daftar.map((d) => (
                <tr key={d.id}>
                  <Td className="font-medium">{d.nomor}</Td>
                  <Td className="text-redup">{tanggalPanjang(d.tanggal)}</Td>
                  <Td>{d.kelompok}</Td>
                  <Td className="tabular text-right">{angka(d.total)}</Td>
                  <Td><Lencana nada={NADA[d.status]}>{LABEL[d.status]}</Lencana></Td>
                  <Td>
                    <TautanTombol href={`/penyaluran/bast/${d.id}`} varian="halus" className="text-xs">
                      Buka
                    </TautanTombol>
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
