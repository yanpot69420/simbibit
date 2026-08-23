"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { tambahVarietas, type HasilForm } from "./actions";
import { Bidang, Isian, Pesan, Pilihan, Tombol } from "@/components/ui";
import { useAksiKabar } from "@/components/kabar";

const awal: HasilForm = {};

export function FormVarietas() {
  const [hasil, aksi, kirim] = useActionState(
    useAksiKabar(tambahVarietas, { galatInline: true }),
    awal,
  );
  const [buka, setBuka] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (hasil.sukses) formRef.current?.reset();
  }, [hasil.sukses]);

  if (!buka) {
    return <Tombol varian="utama" onClick={() => setBuka(true)}>+ Tambah varietas</Tombol>;
  }

  return (
    <form ref={formRef} action={aksi} className="grid gap-3 sm:grid-cols-3">
      <Bidang label="Nama" wajib>
        <Isian name="nama" required className="font-sans" placeholder="mis. Sulawesi 1" />
      </Bidang>
      <Bidang label="Tipe" wajib>
        <Pilihan name="tipe" defaultValue="entres">
          <option value="batang_bawah">Batang bawah</option>
          <option value="entres">Klon entres</option>
        </Pilihan>
      </Bidang>
      <Bidang label="Keterangan">
        <Isian name="keterangan" className="font-sans" />
      </Bidang>
      {hasil.galat && <Pesan nada="bahaya" className="sm:col-span-3">{hasil.galat}</Pesan>}
      <div className="flex gap-2 sm:col-span-3">
        <Tombol varian="utama" type="submit" disabled={kirim}>{kirim ? "Menyimpan…" : "Tambah"}</Tombol>
        <Tombol varian="halus" type="button" onClick={() => setBuka(false)}>Tutup</Tombol>
      </div>
    </form>
  );
}
