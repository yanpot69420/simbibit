"use client";

import { useActionState, useState } from "react";
import { tambahArmada, type HasilArmada } from "./actions";
import { Bidang, Isian, Kartu, Pesan, Tombol } from "@/components/ui";
import { useAksiKabar } from "@/components/kabar";

const awal: HasilArmada = {};

export function TambahArmadaForm() {
  const [buka, setBuka] = useState(false);
  const [hasil, aksi, sedangKirim] = useActionState(
    useAksiKabar(tambahArmada, { galatInline: true }),
    awal,
  );

  return (
    <Kartu
      judul="Tambah armada"
      ket={buka ? undefined : "Untuk truk tambahan di luar armada bawaan."}
      aksi={
        <Tombol
          varian="halus"
          type="button"
          className="text-xs"
          onClick={() => setBuka((b) => !b)}
        >
          {buka ? "Tutup" : "Tambah armada"}
        </Tombol>
      }
    >
      {!buka ? (
        <p className="text-xs text-samar">
          Klik <b>Tambah armada</b> bila ada truk sewa atau tambahan saat puncak salur.
        </p>
      ) : (
        <form action={aksi} className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-3">
            <Bidang label="Kode" wajib hint="Mis. Fuso 6">
              <Isian name="kode" className="font-sans" required maxLength={16} />
            </Bidang>
            <Bidang label="Nomor polisi">
              <Isian name="nomorPolisi" className="font-sans" placeholder="DT 1234 XX" maxLength={16} />
            </Bidang>
            <Bidang label="Kapasitas (bibit/trip)" wajib>
              <Isian name="kapasitas" type="number" min={1} defaultValue={8000} required />
            </Bidang>
          </div>

          {hasil.galat && <Pesan nada="bahaya">{hasil.galat}</Pesan>}
    
          <Tombol varian="utama" type="submit" disabled={sedangKirim}>
            {sedangKirim ? "Menyimpan…" : "Simpan armada"}
          </Tombol>
        </form>
      )}
    </Kartu>
  );
}
