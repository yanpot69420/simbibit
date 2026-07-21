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

import { wajibSesi } from "@/lib/guard";
import { Kartu, Lencana, TautanTombol, JudulHalaman } from "@/components/ui";
import { ambilTunggakan } from "@/lib/tunggakan";
import { DaftarTunggakan } from "./tunggakan";
import { IsiDashboard } from "./dashboard/isi";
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

        <p className="text-xs text-samar">
          Klaim audit trail penuh berlaku sejak go-live 1 Agustus 2026. Data{" "}
          <i>baseline</i> (produksi sebelum sistem ada, tanpa form bertanda tangan)
          ditandai terpisah dan tidak dicampur dengan data ber-form.
        </p>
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
        <IsiDashboard />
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
            <TautanTombol href="/bedeng" varian="utama">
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

      <div className="flex items-baseline justify-between gap-3 pt-1">
        <h2 className="text-sm font-semibold tracking-tight">Ringkasan KPI</h2>
        <TautanTombol href="/dashboard" varian="halus" className="text-xs">
          Lihat dashboard lengkap →
        </TautanTombol>
      </div>

      <IsiDashboard ringkas />
    </div>
  );
}
