/**
 * Daftar bedeng. Halaman ini hanya mengambil data; penyaringan (cari, blok,
 * status) dilakukan di klien oleh ./tabel.tsx.
 *
 * Alasannya: 302 baris itu kecil untuk dikirim sekali, sedangkan operator yang
 * memegang kartu fisik butuh hasil SEKETIKA saat mengetik. Menyaring di server
 * berarti satu perjalanan jaringan per ketikan — pekerjaan harian yang diulang
 * puluhan kali jadi terasa berat tanpa imbalan.
 */

import { wajibSesi, bisaTulis } from "@/lib/guard";
import { db } from "@/db";
import { bedeng, blok, masterVarietas } from "@/db/schema";
import { asc, eq } from "drizzle-orm";
import { Kartu, TautanTombol, JudulHalaman } from "@/components/ui";
import { TabelBedeng, type BarisBedeng } from "./tabel";
import { TambahBedengForm } from "./tambah-form";

export const metadata = { title: "Bedeng — SIMBIBIT" };

export default async function DaftarBedeng({
  searchParams,
}: {
  searchParams: Promise<{ blok?: string }>;
}) {
  const sesi = await wajibSesi();
  const { blok: filterBlok } = await searchParams;

  const [daftar, blokList] = await Promise.all([
    db
      .select({
        id: bedeng.id,
        nomor: bedeng.nomor,
        nomorKartu: bedeng.nomorKartu,
        status: bedeng.status,
        kodeBlok: blok.kode,
        klon: masterVarietas.nama,
        tanggalSambung: bedeng.tanggalSambungSelesai,
        aktif: bedeng.aktif,
      })
      .from(bedeng)
      .innerJoin(blok, eq(blok.id, bedeng.blokId))
      .leftJoin(masterVarietas, eq(masterVarietas.id, bedeng.klonEntresId))
      .orderBy(asc(blok.urutan), asc(blok.kode), asc(bedeng.nomor)),
    // Hanya blok aktif yang ditawarkan sebagai tujuan bedeng baru; blok
    // nonaktif tetap tampil di daftar bedeng karena datanya tetap sah.
    db
      .select({ id: blok.id, kode: blok.kode, nama: blok.nama })
      .from(blok)
      .where(eq(blok.aktif, true))
      .orderBy(asc(blok.urutan), asc(blok.kode)),
  ]);

  const baris: BarisBedeng[] = daftar.map((b) => ({
    id: b.id,
    label: `${b.kodeBlok}-${b.nomor}`,
    nomorKartu: b.nomorKartu,
    klon: b.klon,
    status: b.status,
    kodeBlok: b.kodeBlok,
    tanggalSambung: b.tanggalSambung,
    aktif: b.aktif,
  }));

  // Tanpa .sort(): kueri di atas sudah terurut mengikuti `blok.urutan` master,
  // dan Set mempertahankan urutan kemunculan. Mengurutkan ulang sebagai teks
  // justru merusaknya begitu ada blok bernomor — "10" akan mendahului "2".
  const blokTersedia = [...new Set(baris.map((b) => b.kodeBlok))];
  // Tautan lama `?blok=A` tetap berfungsi sebagai nilai awal filter.
  const blokAwal =
    filterBlok && blokTersedia.includes(filterBlok) ? filterBlok : null;

  return (
    <div className="padat space-y-4">
      <JudulHalaman
        judul={`Bedeng (${baris.length})`}
        ket="Ketik nomor bedeng atau nomor kartu untuk melompat langsung. Klik baris mana pun untuk membukanya."
        aksi={
          bisaTulis(sesi) ? (
            <TautanTombol href="/bedeng/import" varian="utama">
              Import data baseline
            </TautanTombol>
          ) : undefined
        }
      />

      {bisaTulis(sesi) && <TambahBedengForm blokList={blokList} />}

      <Kartu>
        <TabelBedeng baris={baris} blokTersedia={blokTersedia} blokAwal={blokAwal} />
      </Kartu>
    </div>
  );
}
