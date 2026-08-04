"use client";

import { useActionState, useState } from "react";
import {
  tambahBedeng,
  hapusBedeng,
  ubahAktifBedeng,
  type HasilTambahBedeng,
  type HasilHapusBedeng,
} from "../../../bedeng/actions";
import { Bidang, Isian, Pesan, Tombol } from "@/components/ui";

const awalTambah: HasilTambahBedeng = {};
const awalHapus: HasilHapusBedeng = {};

/**
 * Tambah bedeng untuk SATU blok — tanpa pilihan blok, karena konteksnya sudah
 * ditentukan halaman ini. Dukungan rentang dipertahankan: yang dibutuhkan
 * operator biasanya bukan "tambah satu", melainkan "blok ini ternyata 42,
 * tambahkan 39–42".
 */
export function FormTambahBedeng({
  blokId,
  kodeBlok,
}: {
  blokId: number;
  kodeBlok: string;
}) {
  const [hasil, aksi, kirim] = useActionState(tambahBedeng, awalTambah);
  const [rentang, setRentang] = useState(false);

  return (
    <form action={aksi} className="space-y-3">
      <input type="hidden" name="blokId" value={blokId} />

      <div className="grid gap-3 sm:grid-cols-2">
        <Bidang label={rentang ? "Nomor awal" : "Nomor bedeng"} wajib>
          <Isian name="dari" type="number" min={1} max={999} required />
        </Bidang>
        {rentang && (
          <Bidang label="Nomor akhir" wajib hint="Maksimal 100 sekali tambah.">
            <Isian name="sampai" type="number" min={1} max={999} required />
          </Bidang>
        )}
      </div>

      <label className="flex items-center gap-2 text-xs text-redup">
        <input
          type="checkbox"
          checked={rentang}
          onChange={(e) => setRentang(e.target.checked)}
        />
        Tambah beberapa sekaligus (rentang nomor)
      </label>

      <p className="text-xs text-samar">
        Nomor kartu dibuat otomatis: <b>KB-{kodeBlok}-07</b> untuk nomor 07.
        Nomor yang sudah ada dilewati, bukan menggagalkan seluruh rentang.
      </p>

      {hasil.galat && <Pesan nada="bahaya">{hasil.galat}</Pesan>}
      {hasil.sukses && <Pesan nada="baik">{hasil.sukses}</Pesan>}
      {hasil.peringatan && <Pesan nada="ingat">{hasil.peringatan}</Pesan>}

      <Tombol varian="utama" type="submit" disabled={kirim}>
        {kirim ? "Menyimpan…" : "Tambah bedeng"}
      </Tombol>
    </form>
  );
}

/**
 * Aksi per bedeng.
 *
 * Tombol Hapus hanya MUNCUL bila bedeng itu memang boleh dihapus — jumlah
 * rujukannya sudah dihitung server saat merender halaman. Menawarkan tombol
 * yang pasti ditolak lalu menampilkan paragraf panjang di dalam sel tabel
 * adalah kesalahan versi sebelumnya. Server tetap memeriksa ulang: data bisa
 * saja masuk di antara render dan klik.
 */
export function AksiBedeng({
  id,
  label,
  aktif,
  terpakai,
}: {
  id: number;
  label: string;
  aktif: boolean;
  terpakai: number;
}) {
  const [hasil, aksi, kirim] = useActionState(hapusBedeng, awalHapus);

  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center gap-1.5">
        <form action={ubahAktifBedeng}>
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="aktif" value={String(!aktif)} />
          <Tombol varian="halus" type="submit" className="text-xs">
            {aktif ? "Nonaktifkan" : "Aktifkan"}
          </Tombol>
        </form>

        {terpakai === 0 ? (
          <form
            action={aksi}
            onSubmit={(e) => {
              if (!confirm(`Hapus bedeng ${label}? Tindakan ini tidak bisa dibatalkan.`)) {
                e.preventDefault();
              }
            }}
          >
            <input type="hidden" name="id" value={id} />
            <Tombol
              varian="halus"
              type="submit"
              className="text-xs text-bahaya"
              disabled={kirim}
            >
              {kirim ? "…" : "Hapus"}
            </Tombol>
          </form>
        ) : (
          <span
            className="text-xs text-samar"
            title={`Sudah punya ${terpakai} data produksi — hanya bisa dinonaktifkan.`}
          >
            terpakai
          </span>
        )}
      </div>

      {hasil.galat && <Pesan nada="ingat" className="text-xs">{hasil.galat}</Pesan>}
    </div>
  );
}
