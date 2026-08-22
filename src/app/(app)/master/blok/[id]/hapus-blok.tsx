"use client";

import { useActionState } from "react";
import { hapusBlok, type HasilUbah } from "../actions";
import { Pesan, Tombol } from "@/components/ui";
import { useAksiKabar } from "@/components/kabar";
import { useAlihkan } from "@/components/alihkan";

const awal: HasilUbah = {};

/**
 * Zona hapus blok.
 *
 * Prasyaratnya dinyatakan DI DEPAN, bukan setelah tombol ditekan. Versi lama
 * hanya menyodorkan tombol Hapus lalu menolak dengan paragraf panjang di
 * dalam sel tabel yang sempit — operator tidak punya cara tahu apakah
 * tindakannya akan berhasil sebelum mencoba.
 */
export function ZonaHapusBlok({
  id,
  kode,
  penahan,
}: {
  id: number;
  kode: string;
  /** Rincian data yang menahan penghapusan; kosong berarti boleh dihapus. */
  penahan: { label: string; jumlah: number }[];
}) {
  const [hasil, aksi, kirim] = useActionState(
    useAksiKabar(hapusBlok, { galatInline: true }),
    awal,
  );
  const bisaDihapus = penahan.length === 0;

  // Bloknya sudah tidak ada, jadi halaman ini harus ditinggalkan — tetapi
  // setelah kabarnya sempat terkirim. Lihat `useAlihkan`.
  useAlihkan(hasil.alihkanKe);

  return (
    <div className="rounded-lg border border-bahaya/30 bg-bahaya-terang/40 p-[var(--kartu-p)]">
      <h2 className="text-sm font-semibold text-bahaya">Hapus blok</h2>

      {bisaDihapus ? (
        <p className="mt-1 text-xs text-redup">
          Blok <b>{kode}</b> belum menyentuh data apa pun, jadi boleh dihapus.
          Sesaat setelahnya masih bisa diurungkan lewat kabar di sudut layar.
        </p>
      ) : (
        <p className="mt-1 text-xs text-redup">
          Blok <b>{kode}</b> <b>tidak bisa dihapus</b> karena masih dipakai{" "}
          {penahan.map((p) => `${p.jumlah} ${p.label}`).join(", ")}. Menghapusnya
          akan memutus riwayat produksi. Gunakan <b>Nonaktifkan</b> di atas — blok
          hilang dari pilihan input, sementara data lamanya tetap terbaca dan
          tetap dihitung di laporan.
        </p>
      )}

      {hasil.galat && (
        <Pesan nada="bahaya" className="mt-2 text-xs">{hasil.galat}</Pesan>
      )}

      {bisaDihapus && (
        <form
          action={aksi}
          className="mt-3"
          onSubmit={(e) => {
            if (!confirm(`Hapus blok "${kode}"?`)) e.preventDefault();
          }}
        >
          <input type="hidden" name="id" value={id} />
          <Tombol varian="bahaya" type="submit" disabled={kirim}>
            {kirim ? "Menghapus…" : `Hapus blok ${kode}`}
          </Tombol>
        </form>
      )}
    </div>
  );
}
