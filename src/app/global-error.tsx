"use client";

/**
 * Batas galat terakhir: dipakai bila layout akar sendiri yang gagal. Ia
 * menggantikan layout akar, sehingga wajib membawa `<html>`/`<body>` dan
 * gayanya sendiri. Sengaja dibuat sesederhana mungkin — di titik ini bagian
 * aplikasi mana pun bisa jadi sedang rusak.
 */

import "./globals.css";

export default function GalatGlobal({
  error,
  unstable_retry,
}: {
  error: Error & { digest?: string };
  unstable_retry: () => void;
}) {
  return (
    <html lang="id" className="h-full antialiased">
      <body className="min-h-full">
        <title>Galat — SIMBIBIT</title>
        <main className="flex min-h-screen items-center justify-center p-4">
          <div className="max-w-md text-center">
            <h1 className="text-base font-semibold">SIMBIBIT gagal dimuat</h1>
            <p className="mt-2 text-sm text-redup">
              Terjadi galat yang tidak terduga. Coba muat ulang halaman; bila
              masih gagal, laporkan kode di bawah ini kepada admin.
            </p>
            {error.digest && (
              <p className="mt-3 break-all font-mono text-xs text-redup">
                Kode galat: {error.digest}
              </p>
            )}
            <button
              type="button"
              onClick={() => unstable_retry()}
              className="mt-4 rounded-md border border-utama bg-utama px-3 py-1.5 text-sm font-medium text-white"
            >
              Coba lagi
            </button>
          </div>
        </main>
      </body>
    </html>
  );
}
