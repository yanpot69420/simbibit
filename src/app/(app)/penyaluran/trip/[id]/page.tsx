import { notFound } from "next/navigation";
import { wajibSesi, bisaTulis } from "@/lib/guard";
import { db } from "@/db";
import { armada, kelompokTani, masterVarietas, trip, tripMuatan } from "@/db/schema";
import { eq } from "drizzle-orm";
import { Kartu, Lencana, Tabel, Td, Th, TautanTombol } from "@/components/ui";
import { angka, tanggalPanjang } from "@/lib/utils";
import { AksiStatus } from "./status";
import { idSah } from "@/lib/validasi";

const NADA: Record<string, "netral" | "utama" | "bahaya" | "ingat"> = {
  rencana: "ingat", berangkat: "netral", selesai: "utama", batal: "bahaya",
};
const LABEL: Record<string, string> = {
  rencana: "Rencana", berangkat: "Berangkat", selesai: "Selesai", batal: "Batal",
};
const KORIDOR: Record<string, string> = {
  amolengu_labuan: "Amolengu–Labuan (Buton / Buton Utara)", kabaena: "Kabaena",
};
const KAB: Record<string, string> = {
  buton_utara: "Buton Utara", buton: "Buton", kabaena: "Kabaena",
};

export default async function DetailTrip({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const sesi = await wajibSesi();
  const { id } = await params;
  const tripId = idSah(id);
  if (tripId === null) notFound();

  const [row] = await db
    .select({ trip, kelompok: kelompokTani, armada })
    .from(trip)
    .innerJoin(kelompokTani, eq(kelompokTani.id, trip.kelompokTaniId))
    .leftJoin(armada, eq(armada.id, trip.armadaId))
    .where(eq(trip.id, tripId))
    .limit(1);
  if (!row) notFound();

  const muatan = await db
    .select({ jumlah: tripMuatan.jumlah, keterangan: tripMuatan.keterangan, klon: masterVarietas.nama })
    .from(tripMuatan)
    .leftJoin(masterVarietas, eq(masterVarietas.id, tripMuatan.klonEntresId))
    .where(eq(tripMuatan.tripId, tripId));

  const t = row.trip;

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <TautanTombol href="/penyaluran/trip" varian="halus" className="mb-1 text-xs">
            ← Daftar trip
          </TautanTombol>
          <h1 className="flex items-center gap-2 text-base font-semibold">
            {t.nomorTrip}
            <Lencana nada={NADA[t.status]}>{LABEL[t.status]}</Lencana>
          </h1>
        </div>
        <TautanTombol href={`/penyaluran/trip/${tripId}/cetak`} varian="biasa" target="_blank">
          Cetak surat jalan
        </TautanTombol>
      </div>

      <Kartu judul="Rincian">
        <dl className="grid grid-cols-[140px_1fr] gap-y-1.5 text-sm">
          <dt className="text-redup">Kelompok tani</dt>
          <dd>{row.kelompok.nama} — {KAB[row.kelompok.kabupaten]}</dd>
          <dt className="text-redup">Tanggal muat</dt>
          <dd>{tanggalPanjang(t.tanggalMuat)}</dd>
          <dt className="text-redup">Tanggal feri</dt>
          <dd>{t.tanggalFeri ? tanggalPanjang(t.tanggalFeri) : "—"}</dd>
          <dt className="text-redup">Koridor</dt>
          <dd>{KORIDOR[t.koridor]}</dd>
          <dt className="text-redup">Armada / sopir</dt>
          <dd>{row.armada?.kode ?? "—"}{t.sopir ? ` · ${t.sopir}` : ""}</dd>
        </dl>

        <div className="mt-4">
          <Tabel>
            <thead>
              <tr>
                <Th>Jenis bibit</Th>
                <Th className="text-right">Jumlah</Th>
                <Th>Keterangan</Th>
              </tr>
            </thead>
            <tbody>
              {muatan.map((m, i) => (
                <tr key={i}>
                  <Td>F1 Hybrida{m.klon ? ` × ${m.klon}` : ""}</Td>
                  <Td className="tabular text-right">{angka(m.jumlah)}</Td>
                  <Td className="text-redup">{m.keterangan ?? ""}</Td>
                </tr>
              ))}
              <tr>
                <Td className="text-right font-medium">Total muatan</Td>
                <Td className="tabular text-right font-semibold">{angka(t.totalMuatan)}</Td>
                <Td></Td>
              </tr>
            </tbody>
          </Tabel>
        </div>
      </Kartu>

      {bisaTulis(sesi) && t.status !== "batal" && (
        <Kartu judul="Status"><AksiStatus id={tripId} status={t.status} /></Kartu>
      )}
    </div>
  );
}
