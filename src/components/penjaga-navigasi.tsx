"use client";

/**
 * Penjaga perubahan yang belum tersimpan.
 *
 * Form milestone berisi belasan isian dan dipakai puluhan kali sehari. Satu
 * klik keliru ke menu samping menghapus seluruh isian tanpa peringatan apa
 * pun — dan operator baru sadar setelah kembali dan menemukan form kosong.
 *
 * Dua lapisan, karena keduanya menangkap hal berbeda:
 *  1. `onNavigate` pada Link — menangkap perpindahan halaman DI DALAM
 *     aplikasi, yang tidak pernah memicu `beforeunload` karena tidak ada
 *     permintaan halaman baru. Ini pola yang dianjurkan dokumentasi Next.js
 *     versi ini (lihat panduan `link.md`, bagian memblokir navigasi).
 *  2. `beforeunload` — menangkap tutup tab, muat ulang, dan tautan ke luar.
 *
 * Sengaja TIDAK memblokir pengiriman form itu sendiri: begitu operator menekan
 * Simpan, penanda dilepas oleh form yang bersangkutan.
 */

import { createContext, useContext, useEffect, useState } from "react";
import Link from "next/link";

type Konteks = {
  adaPerubahan: boolean;
  setAdaPerubahan: (v: boolean) => void;
};

const KonteksPenjaga = createContext<Konteks>({
  adaPerubahan: false,
  setAdaPerubahan: () => {},
});

const PESAN = "Ada isian yang belum disimpan. Tinggalkan halaman ini?";

export function PenyediaPenjagaNavigasi({
  children,
}: {
  children: React.ReactNode;
}) {
  const [adaPerubahan, setAdaPerubahan] = useState(false);

  useEffect(() => {
    if (!adaPerubahan) return;
    const jaga = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", jaga);
    return () => window.removeEventListener("beforeunload", jaga);
  }, [adaPerubahan]);

  return (
    <KonteksPenjaga.Provider value={{ adaPerubahan, setAdaPerubahan }}>
      {children}
    </KonteksPenjaga.Provider>
  );
}

export function usePenjagaNavigasi() {
  return useContext(KonteksPenjaga);
}

/**
 * Menandai form ini punya perubahan yang belum tersimpan.
 *
 * Penanda dilepas saat komponen dilepas, supaya form yang hilang dari layar
 * tidak meninggalkan penjagaan yang menggantung selamanya.
 */
export function usePenandaPerubahan(adaPerubahan: boolean) {
  const { setAdaPerubahan } = usePenjagaNavigasi();
  useEffect(() => {
    setAdaPerubahan(adaPerubahan);
    return () => setAdaPerubahan(false);
  }, [adaPerubahan, setAdaPerubahan]);
}

/** Link yang menanyakan konfirmasi bila ada isian belum tersimpan. */
export function TautanTerjaga({
  children,
  ...props
}: React.ComponentProps<typeof Link>) {
  const { adaPerubahan } = usePenjagaNavigasi();
  return (
    <Link
      {...props}
      onNavigate={(e) => {
        if (adaPerubahan && !window.confirm(PESAN)) e.preventDefault();
      }}
    >
      {children}
    </Link>
  );
}
