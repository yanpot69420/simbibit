"use client";

import { useActionState, useState } from "react";
import {
  ubahVarietas,
  hapusVarietas,
  type HasilUbah,
} from "./actions";
import { AreaTeks, Bidang, Isian, Pesan, Tombol } from "@/components/ui";

const awal: HasilUbah = {};

/**
 * Kontrol ubah & hapus untuk satu varietas.
 *
 * Hapus sengaja tidak diberi konfirmasi berlapis di sini: server sudah menolak
 * penghapusan varietas yang pernah dipakai, sehingga yang bisa terhapus hanyalah
 * entri yang belum menyentuh data apa pun.
 */
export function BarisVarietasKontrol({
  id,
  nama,
  keterangan,
}: {
  id: number;
  nama: string;
  keterangan: string | null;
}) {
  const [mode, setMode] = useState<"tutup" | "ubah">("tutup");
  const [hasilUbah, aksiUbah, kirimUbah] = useActionState(ubahVarietas, awal);
  const [hasilHapus, aksiHapus, kirimHapus] = useActionState(hapusVarietas, awal);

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
          <Tombol varian="halus" type="submit" className="text-xs text-bahaya" disabled={kirimHapus}>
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
          <Bidang label="Nama" wajib>
            <Isian name="nama" defaultValue={nama} className="font-sans" required />
          </Bidang>
          <Bidang label="Keterangan">
            <AreaTeks name="keterangan" rows={2} defaultValue={keterangan ?? ""} className="font-sans" />
          </Bidang>
          <p className="text-xs text-samar">
            Tipe tidak bisa diubah — ia menentukan di mana varietas boleh dipakai.
          </p>
          {hasilUbah.galat && <Pesan nada="bahaya" className="text-xs">{hasilUbah.galat}</Pesan>}
          <Tombol varian="utama" type="submit" className="text-xs" disabled={kirimUbah}>
            {kirimUbah ? "Menyimpan…" : "Simpan"}
          </Tombol>
        </form>
      )}
    </div>
  );
}
