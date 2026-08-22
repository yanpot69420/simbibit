"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/**
 * Berpindah halaman setelah sebuah aksi berhasil, atas perintah hasilnya.
 *
 * Dipakai aksi yang membuat halaman saat ini kehilangan isinya — hapus blok,
 * hapus draft BAST — dan aksi yang melahirkan halaman baru (buat draft BAST).
 *
 * Sebelumnya pengalihan itu dilakukan `redirect()` di server. Cara itu bekerja,
 * tetapi `redirect()` melempar: server action-nya tidak pernah mengembalikan
 * apa pun, sehingga tidak ada hasil yang bisa dibaca — dan tidak ada snackbar
 * maupun tombol Urungkan yang bisa muncul. Karena penyedia snackbar tinggal di
 * layout, kabarnya selamat melewati perpindahan yang dilakukan di sini.
 */
export function useAlihkan(kemana: string | undefined): void {
  const router = useRouter();
  useEffect(() => {
    if (kemana) router.push(kemana);
  }, [kemana, router]);
}
