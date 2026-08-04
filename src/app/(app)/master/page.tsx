import { wajibSesi, wajibBisaTulis } from "@/lib/guard";
import { db } from "@/db";
import {
  blok,
  kelompokTani,
  masterPersonel,
  masterVarietas,
  penerimaanBenih,
  armada,
  users,
  pengaturan,
} from "@/db/schema";
import { count } from "drizzle-orm";
import { Kartu, TautanTombol, JudulHalaman, Lencana } from "@/components/ui";
import { angka } from "@/lib/utils";

export const metadata = { title: "Master data — SIMBIBIT" };

const KARTU = [
  { href: "/master/blok", judul: "Blok", ket: "Blok tanam di lapangan. Kode dipakai pada label bedeng & nomor kartu." },
  { href: "/master/kelompok-tani", judul: "Kelompok Tani", ket: "Penerima bibit; target alokasi per kelompok." },
  { href: "/master/personel", judul: "Personel", ket: "Manager, supervisor, petugas sambung." },
  { href: "/master/penerimaan-benih", judul: "Penerimaan Benih (DO)", ket: "Hulu rantai audit; per Delivery Order." },
  { href: "/master/varietas", judul: "Varietas", ket: "Batang bawah & klon entres." },
  { href: "/master/armada", judul: "Armada", ket: "Truk pengangkut bibit." },
  {
    href: "/master/pengaturan",
    judul: "Pengaturan",
    ket: "Target kontrak, laju sambung, yield — angka acuan seluruh KPI.",
  },
  {
    href: "/master/akun",
    judul: "Akun pengguna",
    ket: "Operator dan pemeriksa PPK/BPSB.",
    adminSaja: true,
  },
] as const;

export default async function MasterData() {
  const sesi = await wajibSesi();
  await wajibBisaTulis();

  const [[bl], [kt], [ps], [pb], [vr], [ar], [us], [pg]] = await Promise.all([
    db.select({ n: count() }).from(blok),
    db.select({ n: count() }).from(kelompokTani),
    db.select({ n: count() }).from(masterPersonel),
    db.select({ n: count() }).from(penerimaanBenih),
    db.select({ n: count() }).from(masterVarietas),
    db.select({ n: count() }).from(armada),
    db.select({ n: count() }).from(users),
    db.select({ n: count() }).from(pengaturan),
  ]);
  const jumlah: Record<string, number> = {
    "/master/blok": bl.n,
    "/master/kelompok-tani": kt.n,
    "/master/personel": ps.n,
    "/master/penerimaan-benih": pb.n,
    "/master/varietas": vr.n,
    "/master/armada": ar.n,
    "/master/pengaturan": pg.n,
    "/master/akun": us.n,
  };

  // Kartu Akun hanya untuk admin — halamannya sendiri juga menolak peran lain,
  // jadi menampilkannya ke operator hanya menjanjikan pintu yang terkunci.
  const tampil = KARTU.filter(
    (k) => !("adminSaja" in k && k.adminSaja) || sesi.peran === "admin",
  );

  return (
    <div className="padat space-y-4">
      <JudulHalaman
        judul="Master data"
        ket="Data acuan yang dipakai seluruh modul. Diisi di awal, lalu jarang disentuh."
      />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {tampil.map((k) => (
          <Kartu key={k.href} judul={k.judul}>
            <p className="mb-3 min-h-[2.5rem] text-xs text-redup">{k.ket}</p>
            <div className="flex items-center justify-between gap-2">
              <span className="tabular text-sm text-redup">
                {angka(jumlah[k.href] ?? 0)} data
              </span>
              <div className="flex items-center gap-1.5">
                {"adminSaja" in k && k.adminSaja && (
                  <Lencana nada="ingat">admin</Lencana>
                )}
                <TautanTombol href={k.href} varian="biasa">
                  Kelola
                </TautanTombol>
              </div>
            </div>
          </Kartu>
        ))}
      </div>
    </div>
  );
}
