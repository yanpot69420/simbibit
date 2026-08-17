/**
 * Label dan nada warna status bedeng.
 *
 * Berdiri sendiri sebagai modul BIASA — bukan bagian dari `bedeng/tabel.tsx`
 * yang bertanda `"use client"`. Alasannya bukan kerapian, melainkan kebenaran:
 * mengimpor nilai dari modul klien ke dalam Server Component tidak memberi
 * objeknya, melainkan REFERENSI klien. `LABEL_STATUS[status]` di sisi server
 * karenanya selalu `undefined`, dan halaman detail blok diam-diam menampilkan
 * `siap_salur` alih-alih `Siap salur` — tanpa galat apa pun, hanya teks mentah
 * yang mudah dikira memang begitu bentuknya.
 *
 * Modul ini tidak menyentuh React, sehingga aman dipakai kedua sisi.
 */

export const LABEL_STATUS: Record<string, string> = {
  kosong: "Kosong",
  semai: "Semai",
  pemeliharaan_awal: "Pemeliharaan awal",
  siap_sambung: "Siap sambung",
  tersambung: "Tersambung",
  pemeliharaan_pasca: "Pemeliharaan pasca",
  seleksi: "Seleksi",
  siap_salur: "Siap salur",
  tersalur: "Tersalur",
};

/**
 * Nada status mengikuti MAKNA, bukan sekadar variasi warna. Hanya dua status
 * yang diberi warna: `tersambung` (kuning — menunggu monitoring, muncul di
 * daftar tunggakan) dan `siap_salur`/`tersalur` (hijau — tujuan akhir).
 * Sisanya netral, supaya yang berwarna benar-benar berarti.
 */
export const NADA_STATUS: Record<string, "netral" | "baik" | "ingat"> = {
  tersambung: "ingat",
  siap_salur: "baik",
  tersalur: "baik",
};

/** Kelas titik penanda untuk rincian status di kartu blok. */
export const TITIK_NADA: Record<string, string> = {
  ingat: "bg-ingat",
  baik: "bg-baik",
};
