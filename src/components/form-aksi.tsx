"use client";

import { useActionState } from "react";
import { Tombol } from "./ui";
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
 *
 * TOMBOLNYA DIRENDER DI SINI, dan isian tersembunyinya dibangun dari `nilai`.
 * Versi pertama memakai render-prop `children={(sedang) => ...}` supaya
 * pemanggil bisa menonaktifkan tombolnya sendiri selagi aksi berjalan. Itu
 * keliru: sebagian besar pemanggil adalah server component, dan fungsi tidak
 * bisa diserialkan menyeberangi batas server→klien. Akibatnya "Functions are
 * not valid as a child of Client Components" — terbaca di log server,
 * TIDAK terlihat di layar karena halamannya tetap membalas 200.
 */
export function FormAksi({
  action,
  nilai,
  label,
  labelSedang = "…",
  varian = "halus",
  konfirmasi,
  className,
  kelasTombol,
  onSubmit,
  children,
}: {
  action: (prev: HasilAksi, formData: FormData) => Promise<HasilAksi>;
  /** Isian tersembunyi yang ikut terkirim, mis. `{ id: 3, aktif: "false" }`. */
  nilai?: Record<string, string | number>;
  label: React.ReactNode;
  labelSedang?: React.ReactNode;
  varian?: React.ComponentProps<typeof Tombol>["varian"];
  /** Bila diisi, tampilkan konfirmasi peramban dengan kalimat ini. */
  konfirmasi?: string;
  className?: string;
  kelasTombol?: string;
  onSubmit?: () => void;
  /** Isian tambahan yang terlihat, mis. kotak nomor polisi. */
  children?: React.ReactNode;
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
      {Object.entries(nilai ?? {}).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={String(v)} />
      ))}
      {children}
      <Tombol varian={varian} type="submit" disabled={sedang} className={kelasTombol}>
        {sedang ? labelSedang : label}
      </Tombol>
    </form>
  );
}
