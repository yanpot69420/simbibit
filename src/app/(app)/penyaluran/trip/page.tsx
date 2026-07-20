import { wajibSesi, bisaTulis } from "@/lib/guard";
import { db } from "@/db";
import { armada, kelompokTani, trip } from "@/db/schema";
import { desc, eq } from "drizzle-orm";
import { Kartu, Kosong, Lencana, Tabel, Td, Th, TautanTombol } from "@/components/ui";
import { angka, tanggalPanjang } from "@/lib/utils";

export const metadata = { title: "Trip — SIMBIBIT" };

const NADA: Record<string, "netral" | "utama" | "bahaya" | "ingat"> = {
  rencana: "ingat", berangkat: "netral", selesai: "utama", batal: "bahaya",
};
const LABEL: Record<string, string> = {
  rencana: "Rencana", berangkat: "Berangkat", selesai: "Selesai", batal: "Batal",
};
const KORIDOR: Record<string, string> = {
  amolengu_labuan: "Amolengu–Labuan", kabaena: "Kabaena",
};

export default async function DaftarTrip() {
  const sesi = await wajibSesi();

  const daftar = await db
    .select({
      id: trip.id,
      nomor: trip.nomorTrip,
      tanggalMuat: trip.tanggalMuat,
      koridor: trip.koridor,
      total: trip.totalMuatan,
      status: trip.status,
      kelompok: kelompokTani.nama,
      armada: armada.kode,
    })
    .from(trip)
    .innerJoin(kelompokTani, eq(kelompokTani.id, trip.kelompokTaniId))
    .leftJoin(armada, eq(armada.id, trip.armadaId))
    .orderBy(desc(trip.tanggalMuat), desc(trip.id));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <TautanTombol href="/penyaluran" varian="halus" className="mb-1 text-xs">
            ← Penyaluran
          </TautanTombol>
          <h1 className="text-base font-semibold">Trip Pengiriman</h1>
        </div>
        {bisaTulis(sesi) && (
          <TautanTombol href="/penyaluran/trip/baru" varian="utama">+ Trip baru</TautanTombol>
        )}
      </div>

      <Kartu judul={`Daftar (${daftar.length})`}>
        {daftar.length === 0 ? (
          <Kosong>Belum ada trip.</Kosong>
        ) : (
          <Tabel>
            <thead>
              <tr>
                <Th>Nomor</Th>
                <Th>Tanggal muat</Th>
                <Th>Kelompok tani</Th>
                <Th>Koridor</Th>
                <Th className="text-right">Muatan</Th>
                <Th>Status</Th>
                <Th></Th>
              </tr>
            </thead>
            <tbody>
              {daftar.map((t) => (
                <tr key={t.id}>
                  <Td className="font-medium">{t.nomor}</Td>
                  <Td className="text-redup">{tanggalPanjang(t.tanggalMuat)}</Td>
                  <Td>{t.kelompok}</Td>
                  <Td className="text-redup">{KORIDOR[t.koridor]}</Td>
                  <Td className="tabular text-right">{angka(t.total)}</Td>
                  <Td><Lencana nada={NADA[t.status]}>{LABEL[t.status]}</Lencana></Td>
                  <Td>
                    <TautanTombol href={`/penyaluran/trip/${t.id}`} varian="halus" className="text-xs">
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
