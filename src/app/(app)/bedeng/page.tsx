import { wajibSesi, bisaTulis } from "@/lib/guard";
import { db } from "@/db";
import { bedeng, blok, masterVarietas } from "@/db/schema";
import { asc, eq } from "drizzle-orm";
import { Kartu, Lencana, Tabel, Td, Th, TautanTombol } from "@/components/ui";

export const metadata = { title: "Bedeng — SIMBIBIT" };

const LABEL_STATUS: Record<string, string> = {
  kosong: "Kosong",
  semai: "Semai",
  pemeliharaan_awal: "Pemeliharaan awal",
  siap_sambung: "Siap sambung",
  tersambung: "Tersambung",
  pemeliharaan_pasca: "Pemeliharaan pasca",
  seleksi: "Seleksi",
  siap_salur: "Siap salur",
  tersalur: "Tersalur",
};
const NADA_STATUS: Record<string, "netral" | "utama" | "ingat"> = {
  kosong: "netral",
  siap_salur: "utama",
  tersalur: "utama",
  tersambung: "ingat",
};

export default async function DaftarBedeng({
  searchParams,
}: {
  searchParams: Promise<{ blok?: string }>;
}) {
  const sesi = await wajibSesi();
  const { blok: filterBlok } = await searchParams;

  const blokList = await db.select().from(blok).orderBy(asc(blok.kode));
  const blokTerpilih = blokList.find((b) => b.kode === filterBlok) ?? null;

  const daftar = await db
    .select({
      id: bedeng.id,
      nomor: bedeng.nomor,
      nomorKartu: bedeng.nomorKartu,
      status: bedeng.status,
      kodeBlok: blok.kode,
      klon: masterVarietas.nama,
      tanggalSambung: bedeng.tanggalSambungSelesai,
    })
    .from(bedeng)
    .innerJoin(blok, eq(blok.id, bedeng.blokId))
    .leftJoin(masterVarietas, eq(masterVarietas.id, bedeng.klonEntresId))
    .where(blokTerpilih ? eq(bedeng.blokId, blokTerpilih.id) : undefined)
    .orderBy(asc(blok.kode), asc(bedeng.nomor));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-base font-semibold">Bedeng ({daftar.length})</h1>
        {bisaTulis(sesi) && (
          <TautanTombol href="/bedeng/import" varian="utama">
            Import data baseline
          </TautanTombol>
        )}
      </div>

      <div className="flex flex-wrap gap-1">
        <FilterBlok kode={null} aktif={!blokTerpilih} />
        {blokList.map((b) => (
          <FilterBlok key={b.id} kode={b.kode} aktif={blokTerpilih?.kode === b.kode} />
        ))}
      </div>

      <Kartu>
        <Tabel>
          <thead>
            <tr>
              <Th>Bedeng</Th>
              <Th>Kartu</Th>
              <Th>Klon entres</Th>
              <Th>Status</Th>
              <Th>Tgl sambung</Th>
              <Th></Th>
            </tr>
          </thead>
          <tbody>
            {daftar.map((b) => (
              <tr key={b.id}>
                <Td className="font-medium">{b.kodeBlok}-{b.nomor}</Td>
                <Td className="text-redup">{b.nomorKartu}</Td>
                <Td>{b.klon ?? <span className="text-redup">—</span>}</Td>
                <Td>
                  <Lencana nada={NADA_STATUS[b.status] ?? "netral"}>
                    {LABEL_STATUS[b.status]}
                  </Lencana>
                </Td>
                <Td className="text-redup">{b.tanggalSambung ?? "—"}</Td>
                <Td>
                  <TautanTombol href={`/bedeng/${b.id}`} varian="halus" className="text-xs">
                    Buka
                  </TautanTombol>
                </Td>
              </tr>
            ))}
          </tbody>
        </Tabel>
      </Kartu>
    </div>
  );
}

function FilterBlok({ kode, aktif }: { kode: string | null; aktif: boolean }) {
  const href = kode ? `/bedeng?blok=${kode}` : "/bedeng";
  return (
    <TautanTombol href={href} varian={aktif ? "utama" : "biasa"} className="px-2.5 py-1 text-xs">
      {kode ? `Blok ${kode}` : "Semua"}
    </TautanTombol>
  );
}
