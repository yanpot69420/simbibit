"use client";

import { useActionState } from "react";
import { ubahBlok, type HasilUbah } from "../actions";
import { Bidang, Isian, Pesan, Tombol } from "@/components/ui";
import { useAksiKabar } from "@/components/kabar";

const awal: HasilUbah = {};

/**
 * Form ubah blok.
 *
 * Berbeda dari versi lama yang dijejalkan ke dalam sel tabel: di sini form
 * TETAP tampil setelah berhasil, pesannya muncul di bawahnya. Versi lama
 * mengganti seluruh kontrol dengan pesan sukses, sehingga tombolnya lenyap
 * sampai halaman dimuat ulang — operator yang ingin membetulkan sekali lagi
 * harus menebak bahwa ia perlu me-refresh.
 */
export function FormUbahBlok({
  id,
  kode,
  nama,
  urutan,
  jumlahBedeng,
}: {
  id: number;
  kode: string;
  nama: string | null;
  urutan: number;
  jumlahBedeng: number;
}) {
  const [hasil, aksi, kirim] = useActionState(
    useAksiKabar(ubahBlok, { galatInline: true }),
    awal,
  );
  const kodeTerkunci = jumlahBedeng > 0;

  return (
    <form action={aksi} className="space-y-3">
      <input type="hidden" name="id" value={id} />

      <div className="grid gap-3 sm:grid-cols-3">
        <Bidang
          label="Kode"
          hint={
            kodeTerkunci
              ? `Terkunci — sudah ada ${jumlahBedeng} bedeng, dan kode ikut tercetak di nomor kartu KB-${kode}-01.`
              : "Masih bisa diubah selama blok belum punya bedeng."
          }
        >
          <Isian
            name="kode"
            defaultValue={kode}
            maxLength={8}
            disabled={kodeTerkunci}
            required={!kodeTerkunci}
          />
        </Bidang>
        <Bidang label="Nama" hint="Bebas, boleh dikosongkan.">
          <Isian
            name="nama"
            defaultValue={nama ?? ""}
            maxLength={64}
            className="font-sans"
            placeholder="mis. Blok Timur"
          />
        </Bidang>
        <Bidang label="Urutan" hint="Menentukan susunan tampilan blok.">
          <Isian name="urutan" type="number" min={0} max={999} defaultValue={urutan} />
        </Bidang>
      </div>

      {hasil.galat && <Pesan nada="bahaya">{hasil.galat}</Pesan>}

      <Tombol varian="utama" type="submit" disabled={kirim}>
        {kirim ? "Menyimpan…" : "Simpan perubahan"}
      </Tombol>
    </form>
  );
}
