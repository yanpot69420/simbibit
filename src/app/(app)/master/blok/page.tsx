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
import { FormAksi } from "@/components/form-aksi";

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
            {/*
              Kolom dipangkas dari enam ke empat.
               - "Urutan" dibuang: nilainya 0 di kedelapan blok, jadi 136 px
                 yang tidak membawa informasi apa pun. Ia tetap bisa diubah di
                 form ubah blok, tempat ia memang berguna.
               - "Nama" digabung ke bawah Kode: isinya "Blok A".."Blok H",
                 harfiah kata "Blok" ditambah kode di sebelahnya. Ditampilkan
                 hanya bila operator sungguh menamainya lain.
               - Tombol Nonaktifkan pindah dari kolom Status ke kolom Aksi;
                 mencampur tampilan dengan tindakan dalam satu sel adalah pola
                 yang sudah ditinggalkan di layar lain.
            */}
            <thead>
              <tr>
                <Th>Blok</Th>
                <Th className="text-right">Bedeng</Th>
                <Th>Status</Th>
                {/* w-px + nowrap: kolom aksi selebar isinya, bukan menyerap
                    seluruh sisa lebar tabel. */}
                <Th className="w-px whitespace-nowrap text-right">Aksi</Th>
              </tr>
            </thead>
            <tbody>
              {daftar.map((b) => {
                const namaKhusus =
                  b.nama && b.nama.trim() !== `Blok ${b.kode}` ? b.nama : null;
                return (
                  <Tr key={b.id} className={b.aktif ? "" : "text-samar"}>
                    <Td label="Blok" className="font-medium">
                      <Link
                        href={`/master/blok/${b.id}`}
                        className="hover:text-utama hover:underline"
                      >
                        {b.kode}
                      </Link>
                      {namaKhusus && (
                        <div className="text-xs text-redup">{namaKhusus}</div>
                      )}
                    </Td>
                    <Td label="Bedeng" className="tabular text-right">
                      {b.jumlahBedeng > 0 ? (
                        <span title="Kode blok terkunci selama masih ada bedeng">
                          {angka(b.jumlahBedeng)}
                        </span>
                      ) : (
                        <span className="text-samar">0</span>
                      )}
                    </Td>
                    <Td label="Status">
                      <Lencana nada={b.aktif ? "baik" : "netral"}>
                        {b.aktif ? "aktif" : "nonaktif"}
                      </Lencana>
                    </Td>
                    <Td label="Aksi" className="w-px whitespace-nowrap">
                      <div className="flex items-center justify-end gap-1.5">
                        <TautanTombol
                          href={`/master/blok/${b.id}`}
                          varian="biasa"
                          className="text-xs"
                        >
                          Kelola
                        </TautanTombol>
                        <FormAksi action={ubahAktifBlok}>
                          <input type="hidden" name="id" value={b.id} />
                          <input type="hidden" name="aktif" value={String(!b.aktif)} />
                          <Tombol varian="halus" type="submit" className="text-xs">
                            {b.aktif ? "Nonaktifkan" : "Aktifkan"}
                          </Tombol>
                        </FormAksi>
                      </div>
                    </Td>
                  </Tr>
                );
              })}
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
