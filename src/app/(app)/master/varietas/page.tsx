import { wajibBisaTulis } from "@/lib/guard";
import { db } from "@/db";
import { masterVarietas } from "@/db/schema";
import { asc } from "drizzle-orm";
import {
  Kartu,
  Lencana,
  Tabel,
  Td,
  Th,
  Tr,
  Tombol,
  JudulHalaman,
} from "@/components/ui";
import { FormVarietas } from "./form";
import { BarisVarietasKontrol } from "./baris-ui";
import { ubahAktifVarietas } from "./actions";
import { FormAksi } from "@/components/form-aksi";

export const metadata = { title: "Varietas — SIMBIBIT" };

export default async function HalamanVarietas() {
  await wajibBisaTulis();
  const daftar = await db
    .select()
    .from(masterVarietas)
    .orderBy(asc(masterVarietas.tipe), asc(masterVarietas.nama));

  return (
    <div className="padat space-y-4">
      <JudulHalaman
        kembali={{ href: "/master", label: "Master data" }}
        judul="Varietas"
        ket="Batang bawah (F1 Hybrida) dan klon entres (MCC 02, Sulawesi 2). Satu bedeng seragam pada satu klon entres."
      />

      <Kartu>
        <FormVarietas />
      </Kartu>

      <Kartu judul={`Daftar (${daftar.length})`} padat>
        <Tabel responsif>
          <thead>
            <tr>
              <Th>Nama</Th>
              <Th>Tipe</Th>
              <Th>Keterangan</Th>
              <Th>Status</Th>
              <Th>Aksi</Th>
            </tr>
          </thead>
          <tbody>
            {daftar.map((v) => (
              <Tr key={v.id} className={v.aktif ? "" : "text-samar"}>
                <Td label="Nama" className="font-medium">
                  {v.nama}
                </Td>
                <Td label="Tipe">
                  <Lencana nada={v.tipe === "batang_bawah" ? "netral" : "utama"}>
                    {v.tipe === "batang_bawah" ? "Batang bawah" : "Klon entres"}
                  </Lencana>
                </Td>
                <Td label="Keterangan" className="text-redup">
                  {v.keterangan ?? "—"}
                </Td>
                <Td label="Status">
                  <div className="flex items-center gap-2">
                    <Lencana nada={v.aktif ? "baik" : "netral"}>
                      {v.aktif ? "aktif" : "nonaktif"}
                    </Lencana>
                    <FormAksi action={ubahAktifVarietas}>
                      {(sedang) => (
                        <>
                          <input type="hidden" name="id" value={v.id} />
                          <input type="hidden" name="aktif" value={String(!v.aktif)} />
                          <Tombol
                            varian="halus"
                            type="submit"
                            disabled={sedang}
                            className="text-xs"
                          >
                            {v.aktif ? "Nonaktifkan" : "Aktifkan"}
                          </Tombol>
                        </>
                      )}
                    </FormAksi>
                  </div>
                </Td>
                <Td label="Aksi" className="min-w-[220px]">
                  <BarisVarietasKontrol
                    id={v.id}
                    nama={v.nama}
                    keterangan={v.keterangan}
                  />
                </Td>
              </Tr>
            ))}
          </tbody>
        </Tabel>
      </Kartu>
    </div>
  );
}
