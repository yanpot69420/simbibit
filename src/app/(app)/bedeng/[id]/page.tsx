import { notFound } from "next/navigation";
import { wajibSesi } from "@/lib/guard";
import { db } from "@/db";
import { bedeng, blok, catatanTahap, masterVarietas } from "@/db/schema";
import { asc, eq } from "drizzle-orm";
import { Kartu, Kosong, Lencana, Tabel, Td, Th, TautanTombol } from "@/components/ui";
import { angka, tanggalPanjang } from "@/lib/utils";

const LABEL_STATUS: Record<string, string> = {
  kosong: "Kosong", semai: "Semai", pemeliharaan_awal: "Pemeliharaan awal",
  siap_sambung: "Siap sambung", tersambung: "Tersambung",
  pemeliharaan_pasca: "Pemeliharaan pasca", seleksi: "Seleksi",
  siap_salur: "Siap salur", tersalur: "Tersalur",
};
const LABEL_TAHAP: Record<string, string> = {
  semai: "Semai", kesiapan_batang_bawah: "Kesiapan batang bawah", sambung: "Sambung",
  monitoring: "Monitoring", seleksi: "Seleksi", distribusi: "Distribusi",
};

export default async function DetailBedeng({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await wajibSesi();
  const { id } = await params;
  const bedengId = Number(id);
  if (!Number.isInteger(bedengId)) notFound();

  const [row] = await db
    .select({ bedeng, kodeBlok: blok.kode, klon: masterVarietas.nama })
    .from(bedeng)
    .innerJoin(blok, eq(blok.id, bedeng.blokId))
    .leftJoin(masterVarietas, eq(masterVarietas.id, bedeng.klonEntresId))
    .where(eq(bedeng.id, bedengId))
    .limit(1);
  if (!row) notFound();

  const riwayat = await db
    .select()
    .from(catatanTahap)
    .where(eq(catatanTahap.bedengId, bedengId))
    .orderBy(asc(catatanTahap.tanggalAktivitas), asc(catatanTahap.id));

  const b = row.bedeng;

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div>
        <TautanTombol href="/bedeng" varian="halus" className="mb-1 text-xs">
          ← Bedeng
        </TautanTombol>
        <h1 className="flex items-center gap-2 text-base font-semibold">
          Bedeng {row.kodeBlok}-{b.nomor}
          <Lencana nada="netral">{b.nomorKartu}</Lencana>
          <Lencana nada={b.status === "siap_salur" ? "utama" : "netral"}>
            {LABEL_STATUS[b.status]}
          </Lencana>
        </h1>
      </div>

      <Kartu judul="Identitas">
        <dl className="grid grid-cols-[140px_1fr] gap-y-1.5 text-sm">
          <dt className="text-redup">Klon entres</dt>
          <dd>{row.klon ?? "—"}</dd>
          <dt className="text-redup">Tanggal sambung</dt>
          <dd>{b.tanggalSambungSelesai ? tanggalPanjang(b.tanggalSambungSelesai) : "—"}</dd>
        </dl>
      </Kartu>

      <Kartu judul={`Riwayat tahap (${riwayat.length})`}>
        {riwayat.length === 0 ? (
          <Kosong>Belum ada catatan tahap untuk bedeng ini.</Kosong>
        ) : (
          <Tabel>
            <thead>
              <tr>
                <Th>Tanggal</Th>
                <Th>Tahap</Th>
                <Th className="text-right">Masuk</Th>
                <Th className="text-right">Berhasil/Layak</Th>
                <Th>Sumber</Th>
              </tr>
            </thead>
            <tbody>
              {riwayat.map((r) => (
                <tr key={r.id}>
                  <Td className="text-redup">{tanggalPanjang(r.tanggalAktivitas)}</Td>
                  <Td>{LABEL_TAHAP[r.tahap]}</Td>
                  <Td className="tabular text-right">{r.jumlahMasuk !== null ? angka(r.jumlahMasuk) : "—"}</Td>
                  <Td className="tabular text-right">
                    {angka(r.jumlahBerhasil ?? r.jumlahLayak ?? null)}
                  </Td>
                  <Td>
                    <Lencana nada={r.sumberData === "baseline" ? "ingat" : "netral"}>
                      {r.sumberData}
                    </Lencana>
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
