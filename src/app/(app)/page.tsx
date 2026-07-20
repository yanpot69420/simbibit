import { wajibSesi } from "@/lib/guard";
import { db } from "@/db";
import { bedeng, catatanTahap, bast } from "@/db/schema";
import { count, sql } from "drizzle-orm";
import { Kartu, Lencana, TautanTombol } from "@/components/ui";
import { angka } from "@/lib/utils";
import { ambilTunggakan } from "@/lib/tunggakan";
import { DaftarTunggakan } from "./tunggakan";

export default async function Beranda() {
  const sesi = await wajibSesi();

  const [statBedeng] = await db
    .select({
      total: count(),
      kosong: sql<number>`count(*) filter (where ${bedeng.status} = 'kosong')::int`,
      tersambung: sql<number>`count(*) filter (where ${bedeng.status} = 'tersambung')::int`,
      siapSalur: sql<number>`count(*) filter (where ${bedeng.status} = 'siap_salur')::int`,
    })
    .from(bedeng);

  const [statBast] = await db
    .select({
      terbit: sql<number>`count(*) filter (where ${bast.status} = 'terbit')::int`,
      tersalur: sql<number>`coalesce(sum(${bast.totalJumlah}) filter (where ${bast.status} = 'terbit'), 0)::int`,
    })
    .from(bast);

  const [statCatatan] = await db
    .select({
      total: count(),
      selisih: sql<number>`count(*) filter (where ${catatanTahap.selisihBelumDijelaskan}) ::int`,
    })
    .from(catatanTahap);

  const tunggakan = await ambilTunggakan();

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-base font-semibold">Beranda</h1>
          <p className="text-xs text-redup">
            Selamat datang, {sesi.nama}.
          </p>
        </div>
        {sesi.peran !== "viewer" && (
          <TautanTombol href="/bedeng" varian="utama">
            Buka daftar bedeng
          </TautanTombol>
        )}
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Angka judul="Bedeng terdaftar" nilai={statBedeng?.total ?? 0} />
        <Angka
          judul="Sudah tersambung"
          nilai={statBedeng?.tersambung ?? 0}
          catatan={`${statBedeng?.kosong ?? 0} masih kosong`}
        />
        <Angka
          judul="Bibit tersalur"
          nilai={statBast?.tersalur ?? 0}
          catatan={`${statBast?.terbit ?? 0} BAST terbit`}
        />
        <Angka
          judul="Catatan tahap"
          nilai={statCatatan?.total ?? 0}
          catatan={
            statCatatan?.selisih
              ? `${statCatatan.selisih} selisih belum dijelaskan`
              : "semua balance"
          }
          peringatan={Boolean(statCatatan?.selisih)}
        />
      </div>

      <Kartu
        judul="Daftar tunggakan"
        aksi={
          tunggakan.length > 0 ? (
            <Lencana nada="ingat">{tunggakan.length} butir</Lencana>
          ) : (
            <Lencana nada="utama">Bersih</Lencana>
          )
        }
      >
        <p className="mb-3 text-xs text-redup">
          Menggantikan notifikasi otomatis: semua yang menunggu tindakan
          dikumpulkan di sini, karena operator membuka aplikasi ini setiap hari.
        </p>
        <DaftarTunggakan butir={tunggakan} />
      </Kartu>
    </div>
  );
}

function Angka({
  judul,
  nilai,
  catatan,
  peringatan,
}: {
  judul: string;
  nilai: number;
  catatan?: string;
  peringatan?: boolean;
}) {
  return (
    <div className="rounded-lg border border-garis bg-kertas px-4 py-3">
      <div className="text-xs text-redup">{judul}</div>
      <div className="tabular mt-0.5 text-xl font-semibold">{angka(nilai)}</div>
      {catatan && (
        <div
          className={`mt-0.5 text-xs ${peringatan ? "text-ingat" : "text-redup"}`}
        >
          {catatan}
        </div>
      )}
    </div>
  );
}
