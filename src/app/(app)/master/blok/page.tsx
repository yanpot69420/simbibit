import { wajibBisaTulis } from "@/lib/guard";
import { db } from "@/db";
import { bedeng, blok } from "@/db/schema";
import { asc, count, eq } from "drizzle-orm";
import Link from "next/link";
import {
  Kartu,
  Kosong,
  Lencana,
  Tabel,
  Td,
  Th,
  Tr,
  Tombol,
  TautanTombol,
  JudulHalaman,
} from "@/components/ui";
import { angka } from "@/lib/utils";
import { FormBlok } from "./form";
import { ubahAktifBlok } from "./actions";

export const metadata = { title: "Blok — SIMBIBIT" };

export default async function HalamanBlok() {
  await wajibBisaTulis();

  // leftJoin + count: blok yang belum punya bedeng tetap muncul dengan 0,
  // dan jumlah bedeng inilah yang menentukan kode blok terkunci atau tidak.
  const daftar = await db
    .select({
      id: blok.id,
      kode: blok.kode,
      nama: blok.nama,
      urutan: blok.urutan,
      aktif: blok.aktif,
      jumlahBedeng: count(bedeng.id),
    })
    .from(blok)
    .leftJoin(bedeng, eq(bedeng.blokId, blok.id))
    .groupBy(blok.id)
    .orderBy(asc(blok.urutan), asc(blok.kode));

  return (
    <div className="padat space-y-4">
      <JudulHalaman
        kembali={{ href: "/master", label: "Master data" }}
        judul="Blok"
        ket="Blok tanam di lapangan. Kode dipakai pada label bedeng (A-07) dan nomor kartu (KB-A-07); nama bebas dan hanya tampil sebagai keterangan."
      />

      <Kartu>
        <FormBlok />
      </Kartu>

      <Kartu judul={`Daftar (${daftar.length})`} padat>
        {daftar.length === 0 ? (
          <div className="p-[var(--kartu-p)]">
            <Kosong>Belum ada blok. Tambahkan lewat form di atas.</Kosong>
          </div>
        ) : (
          <Tabel responsif>
            <thead>
              <tr>
                <Th>Kode</Th>
                <Th>Nama</Th>
                <Th>Urutan</Th>
                <Th>Bedeng</Th>
                <Th>Status</Th>
                <Th>Aksi</Th>
              </tr>
            </thead>
            <tbody>
              {daftar.map((b) => (
                <Tr key={b.id} className={b.aktif ? "" : "text-samar"}>
                  <Td label="Kode" className="font-medium">
                    <Link
                      href={`/master/blok/${b.id}`}
                      className="hover:text-utama hover:underline"
                    >
                      {b.kode}
                    </Link>
                  </Td>
                  <Td label="Nama" className="text-redup">
                    {b.nama ?? "—"}
                  </Td>
                  <Td label="Urutan" className="tabular text-redup">
                    {b.urutan}
                  </Td>
                  <Td label="Bedeng" className="tabular">
                    {b.jumlahBedeng > 0 ? (
                      <span title="Kode blok terkunci selama masih ada bedeng">
                        {angka(b.jumlahBedeng)}
                      </span>
                    ) : (
                      <span className="text-samar">0</span>
                    )}
                  </Td>
                  <Td label="Status">
                    <div className="flex items-center gap-2">
                      <Lencana nada={b.aktif ? "baik" : "netral"}>
                        {b.aktif ? "aktif" : "nonaktif"}
                      </Lencana>
                      <form action={ubahAktifBlok}>
                        <input type="hidden" name="id" value={b.id} />
                        <input type="hidden" name="aktif" value={String(!b.aktif)} />
                        <Tombol varian="halus" type="submit" className="text-xs">
                          {b.aktif ? "Nonaktifkan" : "Aktifkan"}
                        </Tombol>
                      </form>
                    </div>
                  </Td>
                  <Td label="Aksi">
                    <TautanTombol
                      href={`/master/blok/${b.id}`}
                      varian="biasa"
                      className="text-xs"
                    >
                      Kelola
                    </TautanTombol>
                  </Td>
                </Tr>
              ))}
            </tbody>
          </Tabel>
        )}
      </Kartu>

      <p className="text-xs text-samar">
        Klik <b>Kelola</b> untuk mengubah nama, mengatur urutan, serta menambah
        atau menghapus bedeng di blok itu. Blok <b>nonaktif</b> tidak lagi muncul
        sebagai pilihan saat menambah bedeng, mengisi personel, atau membuka layar
        pemeliharaan — tetapi seluruh data yang terlanjur tercatat di bawahnya
        tetap terbaca dan tetap dihitung di laporan.
      </p>
    </div>
  );
}
