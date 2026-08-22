"use client";

import { useActionState } from "react";
import { useAksiKabar } from "./kabar";
import type { HasilAksi } from "@/lib/hasil-aksi";

const awal: HasilAksi = {};

/**
 * Form satu-tombol di dalam tabel — nonaktifkan, aktifkan, ubah status.
 *
 * Sebelumnya aksi-aksi ini `Promise<void>`: halaman berubah dan pemakai
 * dibiarkan menyimpulkan sendiri apakah tekanan tadi berhasil. Yang paling
 * membingungkan justru saat TIDAK terjadi apa-apa — sesi kedaluwarsa atau
 * baris sudah dihapus orang lain — karena layar terlihat persis sama.
 *
 * Sekarang hasilnya lewat snackbar, sekaligus membawa tombol Urungkan.
 * Galatnya ikut ke snackbar (tidak `galatInline`): tombol semacam ini duduk
 * di sel tabel yang tidak punya tempat menaruh kalimat.
 */
export function FormAksi({
  action,
  children,
  konfirmasi,
  className,
  onSubmit,
}: {
  action: (prev: HasilAksi, formData: FormData) => Promise<HasilAksi>;
  /** Simpul biasa, atau fungsi yang menerima status "sedang berjalan". */
  children: React.ReactNode | ((sedang: boolean) => React.ReactNode);
  /** Bila diisi, tampilkan konfirmasi peramban dengan kalimat ini. */
  konfirmasi?: string;
  className?: string;
  onSubmit?: () => void;
}) {
  const [, aksi, sedang] = useActionState(useAksiKabar(action), awal);

  return (
    <form
      action={aksi}
      className={className}
      onSubmit={(e) => {
        if (konfirmasi && !confirm(konfirmasi)) {
          e.preventDefault();
          return;
        }
        onSubmit?.();
      }}
    >
      {typeof children === "function" ? children(sedang) : children}
    </form>
  );
}
