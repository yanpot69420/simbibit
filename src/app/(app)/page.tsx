/**
 * Beranda adaptif — isinya mengikuti peran, agar setiap pengguna mendarat
 * langsung di layar yang memang ia butuhkan:
 *
 *   Operator : DAFTAR TUNGGAKAN di paling atas, lalu ringkasan KPI.
 *   Admin    : Dashboard KPI penuh (admin bukan pengguna harian, PRD §5.1).
 *   Pemeriksa: isi dashboard pemeriksa, urutan bagian mengikuti instansi.
 *
 * Kenapa tunggakan tetap paling atas untuk operator: PRD §1.1 butir 3
 * MENGHAPUS notifikasi sistem dari MVP dengan alasan "operator login tiap
 * hari dan sudah punya daftar tunggakan", dan §10.2 menempatkannya "di
 * beranda operator". Daftar itu satu-satunya jaring pengaman agar monitoring
 * jatuh tempo, selisih, dan trip tertunda tidak terlupakan — jadi ia tidak
 * boleh tergeser oleh KPI, yang sifatnya meninjau, bukan mengerjakan.
 */

import { Suspense } from "react";
import { wajibSesi } from "@/lib/guard";
import { Kartu, Lencana, TautanTombol, JudulHalaman } from "@/components/ui";
import { ambilTunggakan } from "@/lib/tunggakan";
import { DaftarTunggakan } from "./tunggakan";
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

  /* --- Admin: peninjau, bukan pengguna harian --- */
  if (sesi.peran === "admin") {
    return (
      <div className="padat space-y-4">
        <JudulHalaman
          judul={`Selamat datang, ${sesi.nama}`}
          ket="Ringkasan KPI persemaian. Kelola akun dan konfigurasi lewat Master data."
          aksi={
            <TautanTombol href="/master" varian="biasa">
              Master data
            </TautanTombol>
          }
        />
        <RingkasanKpi />
        <Suspense fallback={<KerangkaRincian />}>
          <RincianKpi />
        </Suspense>
      </div>
    );
  }

  /* --- Operator: yang harus dikerjakan hari ini, baru angkanya --- */
  const tunggakan = await ambilTunggakan();
  const mendesak = tunggakan.filter((t) => t.mendesak).length;

  return (
    <div className="padat space-y-4">
      <JudulHalaman
        judul={`Selamat datang, ${sesi.nama}`}
        ket="Yang menunggu tindakan tampil lebih dulu; ringkasan KPI menyusul di bawahnya."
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

      {/* Tunggakan = pengganti notifikasi (PRD §1.1 butir 3). Tetap di puncak. */}
      <Kartu
        judul="Daftar tunggakan"
        ket="Menggantikan notifikasi otomatis: semua yang menunggu tindakan dikumpulkan di sini."
        aksi={
          tunggakan.length === 0 ? (
            <Lencana nada="baik">bersih</Lencana>
          ) : mendesak > 0 ? (
            <Lencana nada="bahaya">
              {tunggakan.length} butir · {mendesak} mendesak
            </Lencana>
          ) : (
            <Lencana nada="ingat">{tunggakan.length} butir</Lencana>
          )
        }
      >
        <DaftarTunggakan butir={tunggakan} />
      </Kartu>

      <h2 className="pt-1 text-sm font-semibold tracking-tight">Ringkasan KPI</h2>
      <RingkasanKpi />

      {/*
        Rincian yang lebih berat DIALIRKAN, bukan ditahan.
        Beranda dan Dashboard KPI dulu dua halaman dengan isi bertindih hampir
        seluruhnya — yang khas beranda hanyalah daftar tunggakan di atas ini.
        Setelah disatukan, bagian atas layar tetap tampil secepat dulu karena
        ia tidak menunggu tabel klon, komposisi per blok, success rate, dan
        realisasi selesai dihitung.
      */}
      <Suspense fallback={<KerangkaRincian />}>
        <RincianKpi />
      </Suspense>
    </div>
  );
}
