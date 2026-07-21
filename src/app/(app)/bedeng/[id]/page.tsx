import { notFound } from "next/navigation";
import { wajibSesi, bisaTulis } from "@/lib/guard";
import { db } from "@/db";
import { bedeng, blok, catatanTahap, masterPersonel, masterVarietas, perpindahanBibit } from "@/db/schema";
import { and, asc, desc, eq, isNull, ne, or } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { Kartu, Kosong, Lencana, Tabel, Td, Th, TautanTombol } from "@/components/ui";
import { angka, tanggalPanjang } from "@/lib/utils";
import { populasiTerkini } from "@/lib/milestone";
import { MilestoneForm } from "./milestone-form";
import { KoreksiKontrol } from "./koreksi-ui";
import { MutasiForm } from "./mutasi-ui";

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

  /* --- mutasi bibit: riwayat masuk/keluar + calon bedeng tujuan --- */
  const bAsal = alias(bedeng, "b_asal");
  const blokAsal = alias(blok, "blok_asal");
  const bTujuan = alias(bedeng, "b_tujuan");
  const blokTujuan = alias(blok, "blok_tujuan");

  const mutasi = await db
    .select({
      id: perpindahanBibit.id,
      tanggal: perpindahanBibit.tanggal,
      jumlah: perpindahanBibit.jumlah,
      alasan: perpindahanBibit.alasan,
      nomorForm: perpindahanBibit.nomorForm,
      asalId: perpindahanBibit.bedengAsalId,
      asalKode: blokAsal.kode,
      asalNomor: bAsal.nomor,
      tujuanId: perpindahanBibit.bedengTujuanId,
      tujuanKode: blokTujuan.kode,
      tujuanNomor: bTujuan.nomor,
    })
    .from(perpindahanBibit)
    .innerJoin(bAsal, eq(bAsal.id, perpindahanBibit.bedengAsalId))
    .innerJoin(blokAsal, eq(blokAsal.id, bAsal.blokId))
    .innerJoin(bTujuan, eq(bTujuan.id, perpindahanBibit.bedengTujuanId))
    .innerJoin(blokTujuan, eq(blokTujuan.id, bTujuan.blokId))
    .where(
      or(
        eq(perpindahanBibit.bedengAsalId, bedengId),
        eq(perpindahanBibit.bedengTujuanId, bedengId),
      ),
    )
    .orderBy(desc(perpindahanBibit.tanggal), desc(perpindahanBibit.id));

  // Calon tujuan disaring agar invariant "1 bedeng = 1 klon entres" tidak bisa
  // dilanggar hanya karena salah pilih dari daftar.
  const tujuanList = bolehTulis
    ? (
        await db
          .select({
            id: bedeng.id,
            nomor: bedeng.nomor,
            kode: blok.kode,
            klon: masterVarietas.nama,
          })
          .from(bedeng)
          .innerJoin(blok, eq(blok.id, bedeng.blokId))
          .leftJoin(masterVarietas, eq(masterVarietas.id, bedeng.klonEntresId))
          .where(
            and(
              ne(bedeng.id, bedengId),
              eq(bedeng.aktif, true),
              b.klonEntresId === null
                ? undefined
                : or(isNull(bedeng.klonEntresId), eq(bedeng.klonEntresId, b.klonEntresId)),
            ),
          )
          .orderBy(asc(blok.kode), asc(bedeng.nomor))
      ).map((t) => ({ id: t.id, label: `${t.kode}-${t.nomor}`, klon: t.klon }))
    : [];

  const populasi = bolehTulis ? await populasiTerkini(bedengId) : null;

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

      {bolehTulis && (
        <Kartu judul="Mutasi bibit (sortir / pindah bedeng)">
          <MutasiForm
            bedengAsalId={bedengId}
            tujuanList={tujuanList}
            populasi={populasi}
          />
        </Kartu>
      )}

      <Kartu judul={`Riwayat mutasi (${mutasi.length})`}>
        {mutasi.length === 0 ? (
          <Kosong>Belum ada perpindahan bibit yang menyangkut bedeng ini.</Kosong>
        ) : (
          <Tabel>
            <thead>
              <tr>
                <Th>Tanggal</Th>
                <Th>Arah</Th>
                <Th>Bedeng lawan</Th>
                <Th className="text-right">Jumlah</Th>
                <Th>Alasan</Th>
                <Th>Form</Th>
              </tr>
            </thead>
            <tbody>
              {mutasi.map((m) => {
                const keluar = m.asalId === bedengId;
                const lawanId = keluar ? m.tujuanId : m.asalId;
                const lawan = keluar
                  ? `${m.tujuanKode}-${m.tujuanNomor}`
                  : `${m.asalKode}-${m.asalNomor}`;
                return (
                  <tr key={m.id}>
                    <Td className="text-redup">{tanggalPanjang(m.tanggal)}</Td>
                    <Td>
                      <Lencana nada={keluar ? "bahaya" : "utama"}>
                        {keluar ? "keluar" : "masuk"}
                      </Lencana>
                    </Td>
                    <Td>
                      <TautanTombol
                        href={`/bedeng/${lawanId}`}
                        varian="halus"
                        className="p-0 text-xs underline"
                      >
                        {lawan}
                      </TautanTombol>
                    </Td>
                    <Td className="tabular text-right font-medium">
                      {keluar ? "−" : "+"}
                      {angka(m.jumlah)}
                    </Td>
                    <Td className="text-redup">{m.alasan ?? "—"}</Td>
                    <Td className="text-redup">{m.nomorForm ?? "—"}</Td>
                  </tr>
                );
              })}
            </tbody>
          </Tabel>
        )}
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
