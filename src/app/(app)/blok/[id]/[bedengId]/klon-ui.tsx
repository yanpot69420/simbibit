"use client";

import { useActionState, useState } from "react";
import { AreaTeks, Pesan, Pilihan, Tombol } from "@/components/ui";
import { useAksiKabar } from "@/components/kabar";
import { gantiKlonBedeng, type HasilGantiKlon } from "./klon-actions";

const awal: HasilGantiKlon = {};

/**
 * Jalan keluar bila klon entres sebuah bedeng terlanjur salah tercatat.
 *
 * Bentuknya panel yang terbuka di tempat, BUKAN dialog bertumpuk. Aplikasi ini
 * sudah memakai pola yang sama untuk buka kunci laporan dan penerbitan BAST,
 * dan menambah pola ketiga hanya menambah beban rawat tanpa membuat apa pun
 * lebih jelas.
 *
 * Tertutup secara bawaan dan menyebutkan akibatnya lebih dahulu: mengubah klon
 * ikut menulis ulang seluruh catatan sambung bedeng ini, jadi ia harus terasa
 * lebih berat daripada memilih dropdown pada form milestone.
 */
export function GantiKlonKontrol({
  bedengId,
  klonSekarang,
  varietasList,
  catatanSambung,
}: {
  bedengId: number;
  klonSekarang: string | null;
  /** Klon entres + varietas batang bawah (untuk bedeng seedling). */
  varietasList: { id: number; nama: string; tipe: "entres" | "batang_bawah" }[];
  /** Berapa catatan sambung yang akan ikut diperbarui — angka penentu. */
  catatanSambung: number;
}) {
  const [buka, setBuka] = useState(false);
  const [hasil, aksi, kirim] = useActionState(
    useAksiKabar(gantiKlonBedeng, { galatInline: true }),
    awal,
  );

  return (
    <div className="border-t border-garis p-[var(--kartu-p)]">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <p className="min-w-0 text-xs text-redup">
          Klon/varietas bedeng ini <b>{klonSekarang ?? "belum ditetapkan"}</b>. Form
          milestone menolak catatan sambung berklon lain — bila klonnya memang salah
          tercatat, ubah di sini. Bedeng seedling (tidak disambung) memakai varietas
          batang bawahnya.
        </p>
        <Tombol
          varian="halus"
          type="button"
          className="text-xs"
          onClick={() => setBuka((v) => !v)}
        >
          {buka ? "Batal" : "Ganti klon / varietas"}
        </Tombol>
      </div>

      {buka && !hasil.sukses && (
        <form action={aksi} className="mt-3 space-y-2">
          <input type="hidden" name="bedengId" value={bedengId} />

          {/* Angka penentu disebut lebih dulu, bukan sekadar "yakin?" — supaya
              operator tahu persis seberapa jauh perubahannya menjalar. */}
          <Pesan nada="ingat" className="text-xs">
            Perubahan ini juga menulis ulang klon pada{" "}
            <b>
              {catatanSambung} catatan sambung
            </b>{" "}
            bedeng ini, agar rekap klon tidak berselisih dengan identitas bedeng.
            Alasannya tercatat permanen di laporan rekonsiliasi dan audit log.
          </Pesan>

          <Pilihan name="klonEntresId" required defaultValue="">
            <option value="" disabled>
              — pilih klon / varietas yang benar —
            </option>
            <optgroup label="Klon entres (bedeng disambung)">
              {varietasList
                .filter((v) => v.tipe === "entres")
                .map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.nama}
                  </option>
                ))}
            </optgroup>
            <optgroup label="Varietas batang bawah (bedeng seedling)">
              {varietasList
                .filter((v) => v.tipe === "batang_bawah")
                .map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.nama}
                  </option>
                ))}
            </optgroup>
          </Pilihan>

          <AreaTeks
            name="alasan"
            rows={2}
            required
            minLength={10}
            placeholder="Alasan penggantian (wajib, minimal 10 karakter)"
            className="font-sans"
          />

          {hasil.galat && (
            <Pesan nada="bahaya" className="text-xs">
              {hasil.galat}
            </Pesan>
          )}

          <Tombol varian="utama" type="submit" disabled={kirim}>
            {kirim ? "Menyimpan…" : "Konfirmasi ganti klon"}
          </Tombol>
        </form>
      )}
    </div>
  );
}
