import { notFound } from "next/navigation";
import { wajibSesi, bisaTulis } from "@/lib/guard";
import { db } from "@/db";
import { alokasiBast, bast, kelompokTani, masterVarietas } from "@/db/schema";
import { eq } from "drizzle-orm";
import { Kartu, Lencana, Pesan, Tabel, Td, Th, TautanTombol } from "@/components/ui";
import { angka, tanggalPanjang } from "@/lib/utils";
import { stokSiapSalur } from "@/lib/stok";
import { AksiDraft, AksiTerbit } from "./aksi";
import { idSah } from "@/lib/validasi";

const NADA: Record<string, "netral" | "utama" | "bahaya" | "ingat"> = {
  draft: "ingat", terbit: "utama", batal: "bahaya",
};
const LABEL: Record<string, string> = { draft: "Draft", terbit: "Terbit", batal: "Batal" };
const KAB: Record<string, string> = {
  buton_utara: "Buton Utara", buton: "Buton", kabaena: "Kabaena",
};

export default async function DetailBast({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const sesi = await wajibSesi();
  const { id } = await params;
  const bastId = idSah(id);
  if (bastId === null) notFound();

  const [b] = await db
    .select({ bast: bast, kelompok: kelompokTani })
    .from(bast)
    .innerJoin(kelompokTani, eq(kelompokTani.id, bast.kelompokTaniId))
    .where(eq(bast.id, bastId))
    .limit(1);
  if (!b) notFound();

  const rincian = await db
    .select({
      jumlah: alokasiBast.jumlah,
      keterangan: alokasiBast.keterangan,
      klon: masterVarietas.nama,
    })
    .from(alokasiBast)
    .leftJoin(masterVarietas, eq(masterVarietas.id, alokasiBast.klonEntresId))
    .where(eq(alokasiBast.bastId, bastId));

  const bolehTulis = bisaTulis(sesi);
  const bst = b.bast;

  /*
   * Stok dihitung di sini supaya angkanya TERBACA SEBELUM tombol Terbitkan
   * ditekan. Sebelumnya blokir keras stok hanya muncul setelah penerbitan
   * ditolak, dan operator tidak punya cara tahu berapa yang tersedia.
   *
   * `stokSiapSalur(bastId)` mengecualikan alokasi BAST ini sendiri — alokasinya
   * sudah tercatat sejak berstatus draft, jadi tanpa pengecualian jumlahnya
   * terhitung dua kali. Sama persis dengan yang dipakai `terbitkanBast`.
   */
  const stok = bst.status === "draft" ? await stokSiapSalur(bastId) : null;

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <TautanTombol href="/penyaluran/bast" varian="halus" className="mb-1 text-xs">
            ← Daftar BAST
          </TautanTombol>
          <h1 className="flex items-center gap-2 text-base font-semibold">
            {bst.nomor}
            <Lencana nada={NADA[bst.status]}>{LABEL[bst.status]}</Lencana>
          </h1>
        </div>
        <TautanTombol href={`/penyaluran/bast/${bastId}/cetak`} varian="biasa" target="_blank">
          Cetak PDF
        </TautanTombol>
      </div>

      {bst.status === "batal" && (
        <Pesan nada="bahaya">
          <b>Dibatalkan.</b> Alasan: {bst.alasanBatal}. Nomor tidak didaur ulang.
        </Pesan>
      )}

      <Kartu judul="Rincian">
        <dl className="grid grid-cols-[140px_1fr] gap-y-1.5 text-sm">
          <dt className="text-redup">Tanggal</dt>
          <dd>{tanggalPanjang(bst.tanggal)}</dd>
          <dt className="text-redup">Kelompok tani</dt>
          <dd>{b.kelompok.nama}</dd>
          <dt className="text-redup">Ketua penerima</dt>
          <dd>{bst.ketuaPenerima ?? b.kelompok.ketua}</dd>
          <dt className="text-redup">Wilayah</dt>
          <dd>
            {b.kelompok.desa ? `${b.kelompok.desa}, ` : ""}
            {b.kelompok.kecamatan ? `${b.kelompok.kecamatan}, ` : ""}
            {KAB[b.kelompok.kabupaten]}
          </dd>
          <dt className="text-redup">Saksi</dt>
          <dd>{bst.saksiNama ?? "—"} ({bst.saksiJabatan})</dd>
        </dl>

        <div className="mt-4">
          <Tabel>
            <thead>
              <tr>
                <Th>Batang bawah</Th>
                <Th>Klon entres</Th>
                <Th className="text-right">Jumlah</Th>
                <Th>Keterangan</Th>
              </tr>
            </thead>
            <tbody>
              {rincian.map((r, i) => (
                <tr key={i}>
                  <Td>F1 Hybrida</Td>
                  <Td>{r.klon ?? "—"}</Td>
                  <Td className="tabular text-right">{angka(r.jumlah)}</Td>
                  <Td className="text-redup">{r.keterangan ?? ""}</Td>
                </tr>
              ))}
              <tr>
                <Td colSpan={2} className="text-right font-medium">Jumlah</Td>
                <Td className="tabular text-right font-semibold">{angka(bst.totalJumlah)}</Td>
                <Td></Td>
              </tr>
            </tbody>
          </Tabel>
        </div>
      </Kartu>

      {bolehTulis && bst.status === "draft" && stok && (
        <Kartu
          judul="Tindakan"
          ket={
            stok.tersedia === null
              ? "Stok siap salur belum bisa dihitung — belum ada catatan Seleksi."
              : `Stok siap salur di luar BAST ini: ${angka(stok.tersedia)} bibit.`
          }
        >
          <AksiDraft
            id={bastId}
            info={{
              nomor: bst.nomor,
              kelompok: b.kelompok.nama,
              total: bst.totalJumlah,
              tersedia: stok.tersedia,
            }}
          />
        </Kartu>
      )}
      {bolehTulis && bst.status === "terbit" && (
        <Kartu judul="Tindakan"><AksiTerbit id={bastId} /></Kartu>
      )}
    </div>
  );
}
