"use client";

/**
 * Batas galat untuk seluruh halaman di dalam aplikasi.
 *
 * Tanpa berkas ini, galat apa pun yang lolos — kueri gagal, server action yang
 * melempar — menampilkan halaman bawaan Next berbahasa Inggris yang menelan
 * seluruh layar, termasuk menu. Pengguna "terdampar" dan biasanya menutup tab.
 * Di sini galatnya ditampung DI DALAM layout aplikasi: sidebar tetap ada, jadi
 * pengguna selalu bisa pindah halaman atau mencoba lagi.
 *
 * Pesan asli galat sengaja tidak ditampilkan: di produksi Next menggantinya
 * dengan teks umum, dan yang berguna bagi pelapor hanyalah kode `digest` —
 * kode itu yang dicocokkan dengan log server.
 */

import { useEffect } from "react";
import { TautanTombol, Tombol } from "@/components/ui";

export default function GalatHalaman({
  error,
  unstable_retry,
}: {
  error: Error & { digest?: string };
  unstable_retry: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="mx-auto max-w-lg py-10">
      <div className="rounded-lg border border-bahaya/30 bg-kertas p-5 shadow-[0_1px_2px_rgba(16,24,40,.04)]">
        <h1 className="text-base font-semibold">Halaman ini gagal dimuat</h1>
        <p className="mt-2 text-sm text-redup">
          Terjadi galat saat memproses permintaan. Data yang sudah tersimpan
          sebelumnya tidak terpengaruh. Coba muat ulang; bila galat yang sama
          muncul lagi, laporkan kode di bawah ini kepada admin.
        </p>
        {error.digest && (
          <p className="mt-3 break-all rounded-md bg-latar px-2.5 py-1.5 font-mono text-xs text-redup">
            Kode galat: {error.digest}
          </p>
        )}
        <div className="mt-4 flex flex-wrap gap-2">
          <Tombol varian="utama" type="button" onClick={() => unstable_retry()}>
            Coba lagi
          </Tombol>
          <TautanTombol href="/">Ke beranda</TautanTombol>
        </div>
      </div>
    </div>
  );
}
