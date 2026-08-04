import { wajibBisaTulis } from "@/lib/guard";
import { db } from "@/db";
import { blok, masterPersonel } from "@/db/schema";
import { asc, eq } from "drizzle-orm";
import { Kartu, Kosong, Lencana, Tabel, Td, Th, TautanTombol } from "@/components/ui";
import { HapusForm } from "@/components/hapus-form";
import { labelBlok } from "@/lib/utils";
import { FormPersonel } from "./form";
import { hapusPersonel } from "./actions";

export const metadata = { title: "Personel — SIMBIBIT" };

const LABEL_JABATAN: Record<string, string> = {
  manager: "Manager",
  supervisor: "Supervisor",
  petugas_sambung: "Petugas sambung",
};

export default async function HalamanPersonel() {
  await wajibBisaTulis();

  const [daftar, blokList] = await Promise.all([
    db
      .select({
        id: masterPersonel.id,
        nama: masterPersonel.nama,
        jabatan: masterPersonel.jabatan,
        kodeBlok: blok.kode,
        namaBlok: blok.nama,
      })
      .from(masterPersonel)
      .leftJoin(blok, eq(blok.id, masterPersonel.blokId))
      .orderBy(asc(masterPersonel.jabatan), asc(masterPersonel.nama)),
    db
      .select({ id: blok.id, kode: blok.kode, nama: blok.nama })
      .from(blok)
      .where(eq(blok.aktif, true))
      .orderBy(asc(blok.urutan), asc(blok.kode)),
  ]);

  return (
    <div className="space-y-4">
      <div>
        <TautanTombol href="/master" varian="halus" className="mb-1 text-xs">
          ← Master data
        </TautanTombol>
        <h1 className="text-base font-semibold">Personel</h1>
        <p className="text-xs text-redup">
          Muncul di laporan sebagai &ldquo;Dicatat oleh&rdquo; (supervisor) dan
          &ldquo;Mengetahui&rdquo; (manager). Bukan akun login.
        </p>
      </div>

      <Kartu><FormPersonel blokList={blokList} /></Kartu>

      <Kartu judul={`Daftar (${daftar.length})`}>
        {daftar.length === 0 ? (
          <Kosong>Belum ada personel.</Kosong>
        ) : (
          <Tabel>
            <thead>
              <tr>
                <Th>Nama</Th>
                <Th>Jabatan</Th>
                <Th>Blok</Th>
                <Th></Th>
              </tr>
            </thead>
            <tbody>
              {daftar.map((p) => (
                <tr key={p.id}>
                  <Td className="font-medium">{p.nama}</Td>
                  <Td><Lencana>{LABEL_JABATAN[p.jabatan]}</Lencana></Td>
                  <Td className="text-redup">
                    {p.kodeBlok ? labelBlok(p.kodeBlok, p.namaBlok) : "—"}
                  </Td>
                  <Td><HapusForm action={hapusPersonel} id={p.id} nama={p.nama} /></Td>
                </tr>
              ))}
            </tbody>
          </Tabel>
        )}
      </Kartu>
    </div>
  );
}
