"use client";

import { Tombol } from "./ui";

/**
 * Tombol hapus dengan konfirmasi. Master data jarang dihapus dan biasanya
 * hanya dinonaktifkan; tombol ini dipakai untuk baris yang benar-benar salah
 * masuk, dengan konfirmasi supaya tidak terpencet tak sengaja.
 */
export function HapusForm({
  action,
  id,
  nama,
}: {
  action: (formData: FormData) => void;
  id: number;
  nama: string;
}) {
  return (
    <form
      action={action}
      onSubmit={(e) => {
        if (!confirm(`Hapus "${nama}"? Tindakan ini tidak bisa dibatalkan.`)) {
          e.preventDefault();
        }
      }}
    >
      <input type="hidden" name="id" value={id} />
      <Tombol varian="halus" type="submit" className="text-xs text-bahaya">
        Hapus
      </Tombol>
    </form>
  );
}
