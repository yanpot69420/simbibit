"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { tambahBlok, type HasilForm } from "./actions";
import { Bidang, Isian, Pesan, Tombol } from "@/components/ui";

const awal: HasilForm = {};

export function FormBlok() {
  const [hasil, aksi, kirim] = useActionState(tambahBlok, awal);
  const [buka, setBuka] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (hasil.sukses) formRef.current?.reset();
  }, [hasil.sukses]);

  if (!buka) {
    return (
      <Tombol varian="utama" onClick={() => setBuka(true)}>
        + Tambah blok
      </Tombol>
    );
  }

  return (
    <form ref={formRef} action={aksi} className="grid gap-3 sm:grid-cols-3">
      <Bidang label="Kode" wajib hint="Huruf/angka, maksimal 8. Mis. I, 1, 10, TMR.">
        <Isian name="kode" required maxLength={8} placeholder="mis. I" />
      </Bidang>
      <Bidang label="Nama" hint="Bebas, boleh dikosongkan.">
        <Isian
          name="nama"
          maxLength={64}
          className="font-sans"
          placeholder="mis. Blok Timur"
        />
      </Bidang>
      <Bidang label="Urutan" hint="Kosongkan untuk menaruh di paling belakang.">
        <Isian name="urutan" type="number" min={0} max={999} />
      </Bidang>

      <p className="text-xs text-samar sm:col-span-3">
        Kode dipakai pada label bedeng (<b>A-07</b>) dan nomor kartu
        (<b>KB-A-07</b>), jadi buat sependek mungkin. Ia terkunci begitu blok ini
        punya bedeng — nama tetap bisa diubah kapan saja.
      </p>

      {hasil.galat && (
        <Pesan nada="bahaya" className="sm:col-span-3">
          {hasil.galat}
        </Pesan>
      )}
      {hasil.sukses && (
        <Pesan nada="utama" className="sm:col-span-3">
          Tersimpan.
        </Pesan>
      )}
      <div className="flex gap-2 sm:col-span-3">
        <Tombol varian="utama" type="submit" disabled={kirim}>
          {kirim ? "Menyimpan…" : "Tambah"}
        </Tombol>
        <Tombol varian="halus" type="button" onClick={() => setBuka(false)}>
          Tutup
        </Tombol>
      </div>
    </form>
  );
}
