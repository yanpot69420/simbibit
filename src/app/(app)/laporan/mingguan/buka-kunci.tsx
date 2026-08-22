"use client";

import { useActionState, useState } from "react";
import { AreaTeks, Pesan, Tombol } from "@/components/ui";
import { useAksiKabar } from "@/components/kabar";
import { bukaKunciLaporan, type HasilBukaKunci } from "./actions";

const awal: HasilBukaKunci = {};

/**
 * Jalan keluar bila sebuah pekan terlanjur dikunci dengan angka yang keliru.
 *
 * Sengaja diletakkan paling bawah, tertutup secara bawaan, dan hanya muncul
 * untuk admin. Tindakan ini melonggarkan janji utama laporan — bahwa angka
 * yang sudah diserahkan ke PPK tidak berubah — jadi ia harus terasa lebih
 * berat daripada mencetak, bukan sekadar tombol lain yang sejajar.
 */
export function BukaKunciLaporan({
  selesai,
  nomor,
}: {
  selesai: string;
  nomor: string;
}) {
  const [buka, setBuka] = useState(false);
  const [hasil, aksi, kirim] = useActionState(
    useAksiKabar(bukaKunciLaporan, { galatInline: true }),
    awal,
  );

  return (
    <div className="rounded-lg border border-bahaya/30 bg-bahaya-terang/40 p-[var(--kartu-p)]">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold text-bahaya">Buka kunci {nomor}</h2>
          <p className="mt-1 text-xs text-redup">
            Untuk pekan yang terlanjur dikunci dengan angka keliru. Setelah
            dibuka, angkanya live lagi dan dibekukan ulang saat dicetak
            berikutnya — hasilnya bisa berbeda dari cetakan yang sudah
            diserahkan.
          </p>
        </div>
        <Tombol
          varian="halus"
          type="button"
          className="text-xs text-bahaya"
          onClick={() => setBuka((v) => !v)}
        >
          {buka ? "Batal" : "Buka kunci"}
        </Tombol>
      </div>

      {/* Kabar pendeknya sudah muncul di snackbar bersama tombol Urungkan;
          yang tinggal di sini akibatnya, yang harus terbaca sampai habis. */}
      {hasil.peringatan && (
        <Pesan nada="ingat" className="mt-2">{hasil.peringatan}</Pesan>
      )}

      {buka && !hasil.sukses && (
        <form action={aksi} className="mt-3 space-y-2">
          <input type="hidden" name="selesai" value={selesai} />
          <AreaTeks
            name="alasan"
            rows={2}
            required
            minLength={10}
            placeholder="Alasan membuka kunci (wajib, tercatat permanen di audit log)"
            className="font-sans"
          />
          {hasil.galat && <Pesan nada="bahaya" className="text-xs">{hasil.galat}</Pesan>}
          <Tombol varian="bahaya" type="submit" disabled={kirim}>
            {kirim ? "Membuka…" : "Konfirmasi buka kunci"}
          </Tombol>
        </form>
      )}
    </div>
  );
}
