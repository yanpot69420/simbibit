import { wajibBisaTulis } from "@/lib/guard";
import { db } from "@/db";
import { armada } from "@/db/schema";
import { asc } from "drizzle-orm";
import {
  Kartu,
  Isian,
  Lencana,
  Tabel,
  Td,
  Th,
  Tr,
  Tombol,
  JudulHalaman,
} from "@/components/ui";
import { angka } from "@/lib/utils";
import { simpanNopol, ubahAktifArmada } from "./actions";
import { FormAksi } from "@/components/form-aksi";
import { TambahArmadaForm } from "./form";

export const metadata = { title: "Armada — SIMBIBIT" };

export default async function HalamanArmada() {
  await wajibBisaTulis();
  const daftar = await db.select().from(armada).orderBy(asc(armada.kode));
  const aktif = daftar.filter((a) => a.aktif).length;

  return (
    <div className="padat space-y-4">
      <JudulHalaman
        kembali={{ href: "/master", label: "Master data" }}
        judul="Armada"
        ket="Truk pengangkut bibit. Armada nonaktif tidak lagi muncul saat membuat trip, tetapi surat jalan lama tetap bisa ditelusuri."
      />

      <TambahArmadaForm />

      <Kartu judul={`Daftar (${daftar.length} · ${aktif} aktif)`} padat>
        <Tabel responsif>
          <thead>
            <tr>
              <Th>Kode</Th>
              <Th className="text-right">Kapasitas</Th>
              <Th>Nomor polisi</Th>
              <Th>Status</Th>
            </tr>
          </thead>
          <tbody>
            {daftar.map((a) => (
              <Tr key={a.id} className={a.aktif ? "" : "text-samar"}>
                <Td label="Kode" className="font-medium">
                  {a.kode}
                </Td>
                <Td label="Kapasitas" className="tabular text-right">
                  {angka(a.kapasitas)}
                </Td>
                <Td label="Nomor polisi">
                  <FormAksi action={simpanNopol} className="flex items-center gap-2">
                    {(sedang) => (
                      <>
                        <input type="hidden" name="id" value={a.id} />
                        <Isian
                          name="nomorPolisi"
                          defaultValue={a.nomorPolisi ?? ""}
                          placeholder="DT 1234 XX"
                          className="max-w-[180px] font-sans"
                        />
                        <Tombol
                          varian="halus"
                          type="submit"
                          disabled={sedang}
                          className="text-xs"
                        >
                          Simpan
                        </Tombol>
                      </>
                    )}
                  </FormAksi>
                </Td>
                <Td label="Status">
                  <div className="flex items-center gap-2">
                    <Lencana nada={a.aktif ? "baik" : "netral"}>
                      {a.aktif ? "aktif" : "nonaktif"}
                    </Lencana>
                    <FormAksi action={ubahAktifArmada}>
                      {(sedang) => (
                        <>
                          <input type="hidden" name="id" value={a.id} />
                          <input type="hidden" name="aktif" value={String(!a.aktif)} />
                          <Tombol
                            varian="halus"
                            type="submit"
                            disabled={sedang}
                            className="text-xs"
                          >
                            {a.aktif ? "Nonaktifkan" : "Aktifkan"}
                          </Tombol>
                        </>
                      )}
                    </FormAksi>
                  </div>
                </Td>
              </Tr>
            ))}
          </tbody>
        </Tabel>
      </Kartu>
    </div>
  );
}
