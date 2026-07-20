import { wajibBisaTulis } from "@/lib/guard";
import { db } from "@/db";
import { kelompokTani, masterPersonel, masterVarietas, penerimaanBenih, armada } from "@/db/schema";
import { count } from "drizzle-orm";
import { Kartu, TautanTombol } from "@/components/ui";
import { angka } from "@/lib/utils";

export const metadata = { title: "Master data — SIMBIBIT" };

const KARTU = [
  { href: "/master/kelompok-tani", judul: "Kelompok Tani", ket: "Penerima bibit; target alokasi per kelompok." },
  { href: "/master/personel", judul: "Personel", ket: "Manager, supervisor, petugas sambung." },
  { href: "/master/penerimaan-benih", judul: "Penerimaan Benih (DO)", ket: "Hulu rantai audit; per Delivery Order." },
  { href: "/master/varietas", judul: "Varietas", ket: "Batang bawah & klon entres." },
  { href: "/master/armada", judul: "Armada", ket: "Truk pengangkut bibit." },
] as const;

export default async function MasterData() {
  await wajibBisaTulis();

  const [[kt], [ps], [pb], [vr], [ar]] = await Promise.all([
    db.select({ n: count() }).from(kelompokTani),
    db.select({ n: count() }).from(masterPersonel),
    db.select({ n: count() }).from(penerimaanBenih),
    db.select({ n: count() }).from(masterVarietas),
    db.select({ n: count() }).from(armada),
  ]);
  const jumlah: Record<string, number> = {
    "/master/kelompok-tani": kt.n,
    "/master/personel": ps.n,
    "/master/penerimaan-benih": pb.n,
    "/master/varietas": vr.n,
    "/master/armada": ar.n,
  };

  return (
    <div className="space-y-4">
      <h1 className="text-base font-semibold">Master data</h1>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {KARTU.map((k) => (
          <Kartu key={k.href} judul={k.judul}>
            <p className="mb-3 text-xs text-redup">{k.ket}</p>
            <div className="flex items-center justify-between">
              <span className="tabular text-sm text-redup">
                {angka(jumlah[k.href] ?? 0)} data
              </span>
              <TautanTombol href={k.href} varian="biasa">
                Kelola
              </TautanTombol>
            </div>
          </Kartu>
        ))}
      </div>
    </div>
  );
}
