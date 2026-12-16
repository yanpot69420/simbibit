/**
 * Beranda adaptif — isinya mengikuti peran, agar setiap pengguna mendarat
 * langsung di layar yang memang ia butuhkan:
 *
 *   Operator : "HARI INI" — tenggat kontrak, ANTRIAN KERJA, lalu kelengkapan
 *              data yang akan dilihat pemeriksa. KPI lengkap dilipat di bawah.
 *   Admin    : tenggat + kelengkapan data, lalu dashboard KPI penuh (admin
 *              bukan pengguna harian, PRD §5.1).
 *   Pemeriksa: isi dashboard pemeriksa, urutan bagian mengikuti instansi.
 *
 * Kenapa tunggakan tetap paling atas untuk operator: PRD §1.1 butir 3
 * MENGHAPUS notifikasi sistem dari MVP dengan alasan "operator login tiap
 * hari dan sudah punya daftar tunggakan", dan §10.2 menempatkannya "di
 * beranda operator". Daftar itu satu-satunya jaring pengaman agar monitoring
 * jatuh tempo, selisih, dan trip tertunda tidak terlupakan — jadi ia tidak
 * boleh tergeser oleh KPI, yang sifatnya meninjau, bukan mengerjakan.
 *
 * Antrian kerja kini juga memuat jadwal pemeliharaan yang terlambat, catatan
 * harian yang macet, dan penyaluran yang belum dijadwalkan: sebelumnya daftar
 * ini bisa berkata "bersih" sementara sembilan blok terlambat dirawat.
 */

import { Suspense } from "react";
import Link from "next/link";
import { wajibSesi } from "@/lib/guard";
import { Kartu, Lencana, TautanTombol, JudulHalaman } from "@/components/ui";
import { corong, realisasi, survivalRate } from "@/lib/kpi";
import { antrianKerja, kelengkapanData, tenggatKontrak } from "@/lib/beranda";
import { targetSurvival } from "@/lib/survival-bedeng";
import { hariIni } from "@/lib/utils";
import {
  AntrianKerja,
  BarisTenggat,
  DaftarKelengkapan,
  kalimatTenggat,
  ringkasAntrian,
} from "@/components/beranda";
import { RingkasanKpi, RincianKpi, KerangkaRincian } from "./dashboard/isi";
import { IsiPemeriksa } from "./pemeriksa/isi";

export default async function Beranda() {
  const sesi = await wajibSesi();

  /* --- Pemeriksa: langsung ke tujuannya --- */
  if (sesi.peran === "viewer") {
    return (
      <div className="lapang space-y-5">
        <JudulHalaman
          judul={`Selamat datang, ${sesi.nama}`}
          ket={
            <>
              Rekap resmi persemaian. Dua bagian: <b>Realisasi &amp; Kontrak</b> untuk
              PPK/Kementerian dan <b>Mutu &amp; Ketertelusuran</b> untuk BPSB.
              {sesi.instansi && (
                <> Bagian untuk instansi Anda ({sesi.instansi.toUpperCase()}) tampil lebih dulu.</>
              )}
            </>
          }
          aksi={<Lencana nada="ingat">akses baca-saja</Lencana>}
        />

        <IsiPemeriksa instansi={sesi.instansi} />
      </div>
    );
  }

  /* --- Angka bersama admin & operator --- */
  const hari = hariIni();
  const [c, real, sv, target] = await Promise.all([
    corong(),
    realisasi(),
    survivalRate(),
    targetSurvival(),
  ]);
  const tenggat = await tenggatKontrak(hari, { target: real.target, tersalur: c.tersalur });
  const [antrian, kelengkapan] = await Promise.all([
    sesi.peran === "admin"
      ? Promise.resolve([])
      : antrianKerja(hari, {
          stokSiapSalur: c.siapSalur,
          sisaTarget: tenggat.sisa,
          kontrakLewat: tenggat.lewat,
        }),
    kelengkapanData(hari, real.target),
  ]);
  const kosong = kelengkapan.filter((k) => !k.ok).length;

  const kartuKelengkapan = (
    <Kartu
      judul="Kelengkapan data untuk pemeriksa"
      ket="Mata rantai yang kosong tampil sebagai “tidak tersedia” di dashboard PPK dan BPSB."
      aksi={
        kosong === 0 ? (
          <Lencana nada="baik">lengkap</Lencana>
        ) : (
          <Lencana nada="bahaya">{kosong} belum lengkap</Lencana>
        )
      }
    >
      <DaftarKelengkapan butir={kelengkapan} />
      <p className="mt-2 text-xs">
        <Link href="/pemeriksa" className="font-medium text-utama hover:underline">
          Lihat dashboard pemeriksa →
        </Link>
      </p>
    </Kartu>
  );

  const baris = (
    <BarisTenggat t={tenggat} stokSiapSalur={c.siapSalur} survival={sv.persen} target={target} />
  );

  /* --- Admin: peninjau, bukan pengguna harian --- */
  if (sesi.peran === "admin") {
    return (
      <div className="padat space-y-4">
        <JudulHalaman
          judul={`Selamat datang, ${sesi.nama}`}
          ket={`${kalimatTenggat(tenggat)}. Kelola akun dan konfigurasi lewat Master data.`}
          aksi={
            <TautanTombol href="/master" varian="biasa">
              Master data
            </TautanTombol>
          }
        />
        {baris}
        {kartuKelengkapan}
        <h2 className="pt-1 text-sm font-semibold tracking-tight">Ringkasan KPI</h2>
        <RingkasanKpi />
        <Suspense fallback={<KerangkaRincian />}>
          <RincianKpi />
        </Suspense>
      </div>
    );
  }

  /* --- Operator: yang harus dikerjakan hari ini, baru angkanya --- */
  const ringkas = ringkasAntrian(antrian);

  return (
    <div className="padat space-y-4">
      <JudulHalaman
        judul={`Selamat datang, ${sesi.nama}`}
        ket={kalimatTenggat(tenggat)}
        aksi={
          <>
            <TautanTombol href="/blok" varian="utama">
              Input bedeng
            </TautanTombol>
            <TautanTombol href="/pemeliharaan" varian="biasa">
              Log pemeliharaan
            </TautanTombol>
          </>
        }
      />

      {baris}

      <div className="grid items-start gap-4 xl:grid-cols-5">
        {/* Antrian kerja = pengganti notifikasi (PRD §1.1 butir 3). Tetap di puncak. */}
        <Kartu
          className="xl:col-span-3"
          judul="Antrian kerja"
          ket="Semua yang menunggu tindakan: input tertunda, jadwal pemeliharaan, pencatatan, dan penyaluran."
          aksi={
            ringkas.jumlah === 0 ? (
              <Lencana nada="baik">bersih</Lencana>
            ) : (
              <Lencana nada={ringkas.mendesak ? "bahaya" : ringkas.terlambat > 0 ? "ingat" : "netral"}>
                {ringkas.jumlah} butir
                {ringkas.terlambat > 0 && ` · ${ringkas.terlambat} terlambat`}
              </Lencana>
            )
          }
        >
          <AntrianKerja butir={antrian} />
        </Kartu>
        <div className="xl:col-span-2">{kartuKelengkapan}</div>
      </div>

      {/*
        KPI lengkap dilipat, bukan dihapus: operator tetap bisa memeriksa
        corong dan tabel rincian tanpa berpindah halaman, tetapi beranda
        dibuka dengan pekerjaan, bukan dengan tabel. Isinya dialirkan
        (Suspense) supaya bagian atas tidak menunggu agregat yang berat.
      */}
      <details className="group rounded-lg border border-garis bg-kertas">
        <summary className="cursor-pointer select-none px-[var(--kartu-p)] py-2.5 text-sm font-semibold tracking-tight">
          <span className="inline-block transition-transform group-open:rotate-90" aria-hidden>
            ▸
          </span>{" "}
          Ringkasan KPI dan rincian
          <span className="ml-2 text-xs font-normal text-redup">
            corong produksi, klon entres, komposisi per blok, realisasi per kabupaten
          </span>
        </summary>
        <div className="space-y-4 border-t border-garis p-[var(--kartu-p)]">
          <Suspense fallback={<KerangkaRincian />}>
            <RingkasanKpi />
            <RincianKpi />
          </Suspense>
        </div>
      </details>
    </div>
  );
}
