"use client";

import { useActionState } from "react";
import { Tombol } from "./ui";
import { useAksiKabar } from "./kabar";
import type { HasilAksi } from "@/lib/hasil-aksi";

const awal: HasilAksi = {};

/**
 * Tombol hapus dengan konfirmasi. Master data jarang dihapus dan biasanya
 * hanya dinonaktifkan; tombol ini dipakai untuk baris yang benar-benar salah
 * masuk, dengan konfirmasi supaya tidak terpencet tak sengaja.
 *
 * Hasilnya lewat snackbar, bukan pesan inline: tombolnya duduk di dalam sel
 * tabel yang tidak punya ruang untuk kalimat, dan baris yang dihapus lenyap
 * bersama tempat pesannya. Snackbar itu pula yang membawa tombol Urungkan.
 *
 * Aksinya menerima `HasilAksi` sebagai keadaan sebelumnya — bukan tipe
 * hasilnya sendiri. Tanpa penyeragaman itu tiap tabel butuh komponen tombol
 * hapusnya sendiri, sebab parameter fungsi bersifat kontravarian dan
 * `HasilForm` milik satu modul tidak bisa menggantikan `HasilAksi` di posisi
 * masukan. Nilai KEMBALIANNYA tetap boleh lebih kaya.
 */
export function HapusForm({
  action,
  id,
  nama,
}: {
  action: (prev: HasilAksi, formData: FormData) => Promise<HasilAksi>;
  id: number;
  nama: string;
}) {
  const [, aksi, sedang] = useActionState(useAksiKabar(action), awal);

  return (
    <form
      action={aksi}
      onSubmit={(e) => {
        // Konfirmasinya tidak lagi menyebut "tidak bisa dibatalkan": sejak ada
        // snackbar ber-Undo, kalimat itu tidak benar lagi.
        if (!confirm(`Hapus "${nama}"?`)) e.preventDefault();
      }}
    >
      <input type="hidden" name="id" value={id} />
      <Tombol
        varian="halus"
        type="submit"
        disabled={sedang}
        className="text-xs text-bahaya"
      >
        {sedang ? "Menghapus…" : "Hapus"}
      </Tombol>
    </form>
  );
}
