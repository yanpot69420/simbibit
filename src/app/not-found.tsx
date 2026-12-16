/**
 * 404 untuk alamat yang tidak cocok dengan rute mana pun. Berada di luar
 * layout aplikasi (tidak ada sesi yang dibaca di sini), jadi tampil sebagai
 * halaman tunggal seperti halaman "Tidak berwenang".
 */

import { TautanTombol } from "@/components/ui";

export const metadata = { title: "Halaman tidak ditemukan — SIMBIBIT" };

export default function HalamanTidakAda() {
  return (
    <main className="flex min-h-screen items-center justify-center p-4">
      <div className="max-w-md text-center">
        <p className="text-xs font-semibold uppercase tracking-wide text-samar">404</p>
        <h1 className="mt-1 text-base font-semibold">Halaman tidak ditemukan</h1>
        <p className="mt-2 text-sm text-redup">
          Alamat yang Anda buka tidak ada di SIMBIBIT. Periksa kembali tautannya,
          atau kembali ke beranda.
        </p>
        <TautanTombol href="/" varian="utama" className="mt-4">
          Kembali ke beranda
        </TautanTombol>
      </div>
    </main>
  );
}
