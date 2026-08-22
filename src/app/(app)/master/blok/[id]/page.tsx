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
import { LABEL_STATUS, NADA_STATUS } from "@/lib/status-bedeng";
import { ringkasSemuaBedeng } from "@/lib/ringkas-bedeng";
import { BarKomposisi } from "@/components/komposisi";
import { ubahAktifBlok } from "../actions";
import { FormAksi } from "@/components/form-aksi";
import { FormUbahBlok } from "./ubah-form";
import { ZonaHapusBlok } from "./hapus-blok";
import { Panel } from "./panel";
import {
  FormTambahBedeng,
  FormHapusBedengMassal,
  AksiBedeng,
} from "./bedeng-ui";
import { rincianPakaiBedeng, totalPakai } from "@/lib/bedeng-terpakai";

export const metadata = { title: "Detail blok — SIMBIBIT" };

type BarisBedeng = {
  id: number;
  nomor: string;
  nomor_kartu: string | null;
  status: string;
  aktif: boolean;
  klon: string | null;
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

  const baris = (await db.execute(sql`
    select
      b.id, b.nomor, b.nomor_kartu, b.status, b.aktif,
      v.nama as klon
    from bedeng b
    left join master_varietas v on v.id = b.klon_entres_id
    where b.blok_id = ${blokId}
    order by b.nomor
  `)) as unknown as BarisBedeng[];

  /*
   * Rujukan dihitung di sini, bukan saat tombol ditekan, supaya tombol Hapus
   * hanya muncul untuk bedeng yang memang boleh dihapus.
   *
   * Memakai `rincianPakaiBedeng` — sumber yang SAMA dengan yang dipakai server
   * saat menolak penghapusan. Sebelumnya layar ini punya salinan kueri sendiri;
   * dua definisi "terpakai" yang bisa berbeda berarti tombol bisa muncul untuk
   * bedeng yang pasti ditolak, atau sebaliknya disembunyikan tanpa alasan.
   */
  // Keadaan tiap bedeng: populasi terkini + penanda tindakan, sumber yang
  // sama dengan daftar di layar Produksi supaya angkanya tidak pernah beda.
  const ringkas = await ringkasSemuaBedeng();

  const pakai = await rincianPakaiBedeng(baris.map((b) => b.id));
  const terpakaiBedeng = (id: number) => totalPakai(pakai.get(id) ?? {
    batch: 0, tahap: 0, kematian: 0, mutasi: 0, muatan: 0, alokasi: 0,
  });
  const nomorBolehHapus = baris
    .filter((b) => terpakaiBedeng(b.id) === 0)
    .map((b) => b.nomor);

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
          <FormAksi action={ubahAktifBlok}>
            <input type="hidden" name="id" value={bl.id} />
            <input type="hidden" name="aktif" value={String(!bl.aktif)} />
            <Tombol varian="biasa" type="submit">
              {bl.aktif ? "Nonaktifkan blok" : "Aktifkan blok"}
            </Tombol>
          </FormAksi>
        }
      />

      {/*
        Urutan halaman dibalik: tabel bedeng NAIK ke atas, form turun jadi
        panel tertutup. Sebelumnya 450 px form berdiri lebih dulu, padahal yang
        dikerjakan hampir setiap kali halaman ini dibuka adalah melihat bedeng —
        bukan mengganti nama blok.
      */}
      <Panel
        judul="Tambah bedeng"
        ket="Satuan atau per rentang nomor."
        labelBuka="+ Tambah"
      >
        <FormTambahBedeng blokId={bl.id} kodeBlok={bl.kode} />
      </Panel>

      <Kartu judul={`Bedeng di blok ini (${angka(jumlahBedeng)})`} padat>
        {jumlahBedeng === 0 ? (
          <div className="p-[var(--kartu-p)]">
            <Kosong>Belum ada bedeng. Tambahkan lewat form di atas.</Kosong>
          </div>
        ) : (
          <Tabel responsif>
            <thead>
              <tr>
                {/* Header lengket & warna status disamakan dengan tabel di
                    layar Produksi. Sebelumnya layar ini menampilkan data yang
                    sama tanpa keduanya — salinan yang lebih buruk dari tabel
                    yang sudah ada, dan itu yang membuatnya terasa polos. */}
                <Th className="sticky top-0 z-10 bg-kertas">Bedeng</Th>
                <Th className="sticky top-0 z-10 bg-kertas">Klon entres</Th>
                <Th className="sticky top-0 z-10 bg-kertas">Tahap terjauh</Th>
                <Th className="sticky top-0 z-10 bg-kertas">Komposisi</Th>
                <Th className="sticky top-0 z-10 bg-kertas text-right">Populasi</Th>
                <Th className="sticky top-0 z-10 w-px bg-kertas text-right">Aksi</Th>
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
                    {b.nomor_kartu && (
                      <div className="text-xs text-samar">{b.nomor_kartu}</div>
                    )}
                  </Td>
                  <Td label="Klon entres">{b.klon ?? "—"}</Td>
                  <Td label="Tahap terjauh">
                    <Lencana nada={NADA_STATUS[b.status] ?? "netral"}>
                      {LABEL_STATUS[b.status] ?? b.status}
                    </Lencana>
                    {(ringkas.get(b.id)?.adaSelisih ||
                      ringkas.get(b.id)?.jatuhTempoMonitoring) && (
                      <div className="mt-0.5 flex flex-wrap gap-1">
                        {ringkas.get(b.id)?.jatuhTempoMonitoring && (
                          <Lencana nada={ringkas.get(b.id)?.lewatJendela ? "bahaya" : "ingat"}>
                            {ringkas.get(b.id)?.lewatJendela ? "lewat H+21" : "monitoring"}
                          </Lencana>
                        )}
                        {ringkas.get(b.id)?.adaSelisih && (
                          <Lencana nada="ingat">selisih</Lencana>
                        )}
                      </div>
                    )}
                  </Td>
                  {/* Bar yang sama dengan layar Produksi: satu bedeng bisa
                      berisi beberapa keadaan sekaligus, dan lencana tahap di
                      sebelah kiri hanya menyebut yang terjauh. */}
                  <Td label="Komposisi" className="min-w-[160px]">
                    <BarKomposisi keadaan={ringkas.get(b.id)?.keadaan ?? null} />
                  </Td>
                  <Td label="Populasi" className="tabular text-right">
                    {ringkas.get(b.id)?.populasi == null ? (
                      <span className="text-samar">—</span>
                    ) : (
                      angka(ringkas.get(b.id)!.populasi!)
                    )}
                  </Td>
                  {/* Tanpa min-width: menunya sudah seukuran ikon, dan lebar
                      paksa 220 px hanya menyisakan ruang sempit untuk data. */}
                  <Td label="Aksi" className="w-px whitespace-nowrap text-right">
                    <AksiBedeng
                      id={b.id}
                      label={`${bl.kode}-${b.nomor}`}
                      aktif={b.aktif}
                      terpakai={terpakaiBedeng(b.id)}
                    />
                  </Td>
                </Tr>
              ))}
            </tbody>
          </Tabel>
        )}
      </Kartu>

      <Panel
        judul="Identitas blok"
        ket="Nama bebas diubah kapan saja. Kode terkunci begitu blok punya bedeng, karena ia ikut tercetak di nomor kartu F-A di lapangan."
        labelBuka="Ubah"
      >
        <FormUbahBlok
          id={bl.id}
          kode={bl.kode}
          nama={bl.nama}
          urutan={bl.urutan}
          jumlahBedeng={jumlahBedeng}
        />
      </Panel>

      {/*
        Dua tindakan merusak DISATUKAN dalam satu zona bertanda merah di dasar
        halaman, bukan tersebar sebagai dua kartu biasa yang tampak sama
        pentingnya dengan yang lain. Keduanya juga tertutup: sebelumnya "Hapus
        bedeng massal" dan "Hapus blok" duduk di 2.468 px dan 2.604 px — cukup
        jauh untuk tidak sengaja ditemukan saat menggulir mencari hal lain.
      */}
      <Panel
        judul="Zona hapus"
        ket="Tindakan di sini permanen. Yang sudah punya riwayat produksi tidak bisa dihapus — gunakan Nonaktifkan."
        labelBuka="Buka zona hapus"
        nada="bahaya"
      >
        <div className="space-y-4">
          {jumlahBedeng > 0 && (
            <div>
              <h3 className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-redup">
                Hapus bedeng massal
              </h3>
              <FormHapusBedengMassal
                blokId={bl.id}
                kodeBlok={bl.kode}
                nomorBolehHapus={nomorBolehHapus}
              />
            </div>
          )}
          <div className={jumlahBedeng > 0 ? "border-t border-bahaya/20 pt-4" : ""}>
            <ZonaHapusBlok id={bl.id} kode={bl.kode} penahan={penahan} />
          </div>
        </div>
      </Panel>
    </div>
  );
}
