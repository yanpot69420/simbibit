/**
 * 404 untuk `notFound()` di halaman aplikasi (mis. bedeng atau BAST yang
 * nomornya tidak ada). Dirender di dalam layout aplikasi, jadi menu tetap
 * tersedia — berbeda dari 404 bawaan Next yang berbahasa Inggris dan polos.
 */

import { TautanTombol } from "@/components/ui";

export default function TidakDitemukan() {
  return (
    <div className="mx-auto max-w-lg py-10">
      <div className="rounded-lg border border-garis bg-kertas p-5 shadow-[0_1px_2px_rgba(16,24,40,.04)]">
        <p className="text-xs font-semibold uppercase tracking-wide text-samar">404</p>
        <h1 className="mt-1 text-base font-semibold">Data tidak ditemukan</h1>
        <p className="mt-2 text-sm text-redup">
          Alamat ini menunjuk data yang tidak ada — mungkin sudah dihapus,
          nomornya keliru, atau tautannya tidak lengkap.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <TautanTombol href="/" varian="utama">
            Ke beranda
          </TautanTombol>
          <TautanTombol href="/blok">Daftar blok</TautanTombol>
        </div>
      </div>
    </div>
  );
}
