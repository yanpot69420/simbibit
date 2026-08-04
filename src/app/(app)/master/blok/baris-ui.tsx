"use client";

import { useActionState, useState } from "react";
import { ubahBlok, hapusBlok, type HasilUbah } from "./actions";
import { Bidang, Isian, Pesan, Tombol } from "@/components/ui";

const awal: HasilUbah = {};

/**
 * Kontrol ubah & hapus untuk satu blok.
 *
 * Isian kode dinonaktifkan begitu blok punya bedeng. Input yang `disabled`
 * tidak ikut terkirim, sehingga server menerima kode `undefined` dan tidak
 * mengubah apa pun — tetapi server TETAP memeriksa ulang sendiri, karena
 * penjagaan di klien hanya penjelasan, bukan penjaga.
 */
export function BarisBlokKontrol({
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
  const [mode, setMode] = useState<"tutup" | "ubah">("tutup");
  const [hasilUbah, aksiUbah, kirimUbah] = useActionState(ubahBlok, awal);
  const [hasilHapus, aksiHapus, kirimHapus] = useActionState(hapusBlok, awal);

  const kodeTerkunci = jumlahBedeng > 0;

  if (hasilUbah.sukses) {
    return <Pesan nada="baik" className="text-xs">{hasilUbah.sukses}</Pesan>;
  }
  if (hasilHapus.sukses) {
    return <Pesan nada="baik" className="text-xs">{hasilHapus.sukses}</Pesan>;
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-1.5">
        <Tombol
          varian="halus"
          type="button"
          className="text-xs"
          onClick={() => setMode((m) => (m === "ubah" ? "tutup" : "ubah"))}
        >
          {mode === "ubah" ? "Batal" : "Ubah"}
        </Tombol>
        <form action={aksiHapus}>
          <input type="hidden" name="id" value={id} />
          <Tombol
            varian="halus"
            type="submit"
            className="text-xs text-bahaya"
            disabled={kirimHapus}
          >
            {kirimHapus ? "…" : "Hapus"}
          </Tombol>
        </form>
      </div>

      {hasilHapus.galat && (
        <Pesan nada="ingat" className="text-xs">{hasilHapus.galat}</Pesan>
      )}

      {mode === "ubah" && (
        <form action={aksiUbah} className="space-y-2 rounded border border-garis p-2">
          <input type="hidden" name="id" value={id} />
          <Bidang
            label="Kode"
            hint={
              kodeTerkunci
                ? `Terkunci — blok ini sudah punya ${jumlahBedeng} bedeng, dan kode ikut tercetak di nomor kartu KB-${kode}-01.`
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
          <Bidang label="Nama">
            <Isian
              name="nama"
              defaultValue={nama ?? ""}
              maxLength={64}
              className="font-sans"
              placeholder="mis. Blok Timur"
            />
          </Bidang>
          <Bidang label="Urutan">
            <Isian name="urutan" type="number" min={0} max={999} defaultValue={urutan} />
          </Bidang>
          {hasilUbah.galat && (
            <Pesan nada="bahaya" className="text-xs">{hasilUbah.galat}</Pesan>
          )}
          <Tombol varian="utama" type="submit" className="text-xs" disabled={kirimUbah}>
            {kirimUbah ? "Menyimpan…" : "Simpan"}
          </Tombol>
        </form>
      )}
    </div>
  );
}
