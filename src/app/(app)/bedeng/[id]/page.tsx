import { notFound } from "next/navigation";
import { wajibSesi, bisaTulis } from "@/lib/guard";
import { db } from "@/db";
import { bedeng, blok, catatanTahap, masterPersonel, masterVarietas } from "@/db/schema";
import { asc, eq } from "drizzle-orm";
import { Kartu, Kosong, Lencana, Tabel, Td, Th, TautanTombol } from "@/components/ui";
import { angka, tanggalPanjang } from "@/lib/utils";
import { MilestoneForm } from "./milestone-form";
import { KoreksiKontrol } from "./koreksi-ui";

const TAHAP_BERIKUT: Record<string, "semai" | "kesiapan_batang_bawah" | "sambung" | "monitoring" | "seleksi"> = {
  kosong: "semai",
  semai: "kesiapan_batang_bawah",
  pemeliharaan_awal: "kesiapan_batang_bawah",
  siap_sambung: "sambung",
  tersambung: "monitoring",
  pemeliharaan_pasca: "monitoring",
  seleksi: "seleksi",
  siap_salur: "seleksi",
  tersalur: "seleksi",
};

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
  const sesi = await wajibSesi();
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
  const bolehTulis = bisaTulis(sesi);

  const [entresList, petugasList] = bolehTulis
    ? await Promise.all([
        db
          .select({ id: masterVarietas.id, nama: masterVarietas.nama })
          .from(masterVarietas)
          .where(eq(masterVarietas.tipe, "entres"))
          .orderBy(asc(masterVarietas.nama)),
        db
          .select({ id: masterPersonel.id, nama: masterPersonel.nama })
          .from(masterPersonel)
          .where(eq(masterPersonel.jabatan, "petugas_sambung"))
          .orderBy(asc(masterPersonel.nama)),
      ])
    : [[], []];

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

      {bolehTulis && (
        <Kartu judul="Catat milestone">
          <MilestoneForm
            bedengId={bedengId}
            entresList={entresList}
            petugasList={petugasList}
            tahapDefault={TAHAP_BERIKUT[b.status] ?? "semai"}
          />
        </Kartu>
      )}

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
                {bolehTulis && <Th>Koreksi</Th>}
              </tr>
            </thead>
            <tbody>
              {riwayat.map((r) => (
                <tr key={r.id} className={r.selisihBelumDijelaskan ? "bg-ingat-terang/40" : ""}>
                  <Td className="text-redup">{tanggalPanjang(r.tanggalAktivitas)}</Td>
                  <Td>
                    {LABEL_TAHAP[r.tahap]}
                    {r.selisihBelumDijelaskan && (
                      <Lencana nada="bahaya" className="ml-1.5">selisih</Lencana>
                    )}
                  </Td>
                  <Td className="tabular text-right">{r.jumlahMasuk !== null ? angka(r.jumlahMasuk) : "—"}</Td>
                  <Td className="tabular text-right">
                    {angka(r.jumlahBerhasil ?? r.jumlahLayak ?? null)}
                  </Td>
                  <Td>
                    <Lencana nada={r.sumberData === "baseline" ? "ingat" : "netral"}>
                      {r.sumberData}
                    </Lencana>
                  </Td>
                  {bolehTulis && (
                    <Td className="min-w-[220px]">
                      <KoreksiKontrol catatanId={r.id} adaSelisih={r.selisihBelumDijelaskan} />
                    </Td>
                  )}
                </tr>
              ))}
            </tbody>
          </Tabel>
        )}
      </Kartu>
    </div>
  );
}
