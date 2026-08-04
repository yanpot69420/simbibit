/**
 * Detail satu blok — tempat mengubah, menonaktifkan, menghapus blok, dan
 * mengelola bedeng di dalamnya.
 *
 * Dipisah dari daftar karena versi sebelumnya menjejalkan form ubah ke dalam
 * sel tabel: barisnya membengkak, tabelnya melompat, dan pesan penolakan yang
 * panjang harus muat di kolom selebar dua tombol. Pola halaman detail ini
 * mengikuti Master data → Kelompok Tani yang sudah ada.
 */

import { notFound } from "next/navigation";
import { wajibBisaTulis } from "@/lib/guard";
import { db } from "@/db";
import { blok } from "@/db/schema";
import { eq, sql } from "drizzle-orm";
import {
  Kartu,
  Kosong,
  Lencana,
  Tabel,
  Td,
  Th,
  Tr,
  Tombol,
  JudulHalaman,
} from "@/components/ui";
import { angka, labelBlok } from "@/lib/utils";
import { LABEL_STATUS } from "../../../bedeng/tabel";
import { ubahAktifBlok } from "../actions";
import { FormUbahBlok } from "./ubah-form";
import { ZonaHapusBlok } from "./hapus-blok";
import { FormTambahBedeng, AksiBedeng } from "./bedeng-ui";

export const metadata = { title: "Detail blok — SIMBIBIT" };

type BarisBedeng = {
  id: number;
  nomor: string;
  nomor_kartu: string | null;
  status: string;
  aktif: boolean;
  klon: string | null;
  terpakai: number;
};

export default async function DetailBlok({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await wajibBisaTulis();
  const { id } = await params;
  const blokId = Number(id);
  if (!Number.isInteger(blokId) || blokId <= 0) notFound();

  const [bl] = await db.select().from(blok).where(eq(blok.id, blokId)).limit(1);
  if (!bl) notFound();

  /*
   * `terpakai` dihitung di sini, bukan saat tombol ditekan, supaya tombol
   * Hapus hanya muncul untuk bedeng yang memang boleh dihapus.
   */
  const baris = (await db.execute(sql`
    select
      b.id, b.nomor, b.nomor_kartu, b.status, b.aktif,
      v.nama as klon,
      ( (select count(*) from batch             where bedeng_awal_id = b.id)
      + (select count(*) from catatan_tahap     where bedeng_id      = b.id)
      + (select count(*) from kematian_bibit    where bedeng_id      = b.id)
      + (select count(*) from perpindahan_bibit
           where bedeng_asal_id = b.id or bedeng_tujuan_id = b.id)
      + (select count(*) from trip_muatan       where bedeng_id      = b.id)
      + (select count(*) from alokasi_bast      where bedeng_id      = b.id)
      )::int as terpakai
    from bedeng b
    left join master_varietas v on v.id = b.klon_entres_id
    where b.blok_id = ${blokId}
    order by b.nomor
  `)) as unknown as BarisBedeng[];

  // Yang menahan penghapusan BLOK — dirinci agar alasannya bisa dibaca.
  const [pakaiBlok] = await db.execute(sql`
    select
      (select count(*) from bedeng           where blok_id = ${blokId})::int bedeng,
      (select count(*) from master_personel  where blok_id = ${blokId})::int personel,
      (select count(*) from log_pemeliharaan where blok_id = ${blokId})::int log
  `);
  const pb = (pakaiBlok ?? {}) as Record<string, number>;
  const penahan = [
    { label: "bedeng", jumlah: Number(pb.bedeng ?? 0) },
    { label: "personel", jumlah: Number(pb.personel ?? 0) },
    { label: "log pemeliharaan", jumlah: Number(pb.log ?? 0) },
  ].filter((x) => x.jumlah > 0);

  const jumlahBedeng = baris.length;
  const jumlahNonaktif = baris.filter((b) => !b.aktif).length;

  return (
    <div className="padat space-y-4">
      <JudulHalaman
        kembali={{ href: "/master/blok", label: "Blok" }}
        judul={
          <>
            {labelBlok(bl.kode, bl.nama)}
            <Lencana nada={bl.aktif ? "baik" : "netral"}>
              {bl.aktif ? "aktif" : "nonaktif"}
            </Lencana>
          </>
        }
        ket={`Kode ${bl.kode} · ${angka(jumlahBedeng)} bedeng${jumlahNonaktif > 0 ? ` (${jumlahNonaktif} nonaktif)` : ""}`}
        aksi={
          <form action={ubahAktifBlok}>
            <input type="hidden" name="id" value={bl.id} />
            <input type="hidden" name="aktif" value={String(!bl.aktif)} />
            <Tombol varian="biasa" type="submit">
              {bl.aktif ? "Nonaktifkan blok" : "Aktifkan blok"}
            </Tombol>
          </form>
        }
      />

      <Kartu
        judul="Identitas blok"
        ket="Nama bebas diubah kapan saja. Kode terkunci begitu blok punya bedeng, karena ia ikut tercetak di nomor kartu F-A di lapangan."
      >
        <FormUbahBlok
          id={bl.id}
          kode={bl.kode}
          nama={bl.nama}
          urutan={bl.urutan}
          jumlahBedeng={jumlahBedeng}
        />
      </Kartu>

      <Kartu judul="Tambah bedeng">
        <FormTambahBedeng blokId={bl.id} kodeBlok={bl.kode} />
      </Kartu>

      <Kartu judul={`Bedeng di blok ini (${angka(jumlahBedeng)})`} padat>
        {jumlahBedeng === 0 ? (
          <div className="p-[var(--kartu-p)]">
            <Kosong>Belum ada bedeng. Tambahkan lewat form di atas.</Kosong>
          </div>
        ) : (
          <Tabel responsif>
            <thead>
              <tr>
                <Th>Bedeng</Th>
                <Th>Kartu</Th>
                <Th>Klon entres</Th>
                <Th>Status</Th>
                <Th>Aksi</Th>
              </tr>
            </thead>
            <tbody>
              {baris.map((b) => (
                <Tr key={b.id} className={b.aktif ? "" : "text-samar"}>
                  <Td label="Bedeng" className="font-medium">
                    <a
                      href={`/bedeng/${b.id}`}
                      className="hover:text-utama hover:underline"
                    >
                      {bl.kode}-{b.nomor}
                    </a>
                    {!b.aktif && (
                      <Lencana nada="netral" className="ml-1.5">
                        nonaktif
                      </Lencana>
                    )}
                  </Td>
                  <Td label="Kartu" className="text-redup">
                    {b.nomor_kartu ?? "—"}
                  </Td>
                  <Td label="Klon entres">{b.klon ?? "—"}</Td>
                  <Td label="Status">
                    <Lencana nada="netral">
                      {LABEL_STATUS[b.status] ?? b.status}
                    </Lencana>
                  </Td>
                  <Td label="Aksi" className="min-w-[220px]">
                    <AksiBedeng
                      id={b.id}
                      label={`${bl.kode}-${b.nomor}`}
                      aktif={b.aktif}
                      terpakai={Number(b.terpakai)}
                    />
                  </Td>
                </Tr>
              ))}
            </tbody>
          </Tabel>
        )}
      </Kartu>

      <ZonaHapusBlok id={bl.id} kode={bl.kode} penahan={penahan} />
    </div>
  );
}
