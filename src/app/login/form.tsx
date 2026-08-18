"use client";

import { useActionState, useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { masuk, type HasilMasuk } from "./actions";
import { Bidang, Isian, Pesan, Tombol } from "@/components/ui";

const awal: HasilMasuk = {};

export function FormMasuk({ lanjut }: { lanjut?: string }) {
  const [hasil, aksi, sedangKirim] = useActionState(masuk, awal);
  const [tampilSandi, setTampilSandi] = useState(false);

  return (
    <form action={aksi} className="space-y-3">
      {lanjut && <input type="hidden" name="lanjut" value={lanjut} />}

      <Bidang label="Nama pengguna" wajib>
        <Isian
          name="username"
          autoComplete="username"
          autoFocus
          required
          className="font-sans"
        />
      </Bidang>

      <Bidang label="Kata sandi" wajib>
        {/*
          Tombol lihat sandi diletakkan DI DALAM isian, bukan sebagai kotak
          centang di bawahnya: sandi yang salah ketik baru terasa setelah
          ditolak, dan pada layar yang dipakai di saung berdebu, mengetik
          ulang buta adalah sumber kegagalan masuk yang paling sering.

          `pr-10` menyediakan ruang supaya sandi panjang tidak tertimpa
          tombolnya, dan tombolnya `tabIndex={-1}` agar urutan tab tetap
          nama pengguna -> sandi -> Masuk, tidak tersela.
        */}
        <div className="relative">
          <Isian
            name="password"
            type={tampilSandi ? "text" : "password"}
            autoComplete="current-password"
            required
            className="font-sans pr-10"
          />
          <button
            type="button"
            onClick={() => setTampilSandi((v) => !v)}
            tabIndex={-1}
            aria-label={tampilSandi ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}
            aria-pressed={tampilSandi}
            title={tampilSandi ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}
            className="absolute inset-y-0 right-0 flex items-center rounded-r-md px-2.5 text-redup transition-colors hover:text-tinta focus-visible:text-tinta"
          >
            {tampilSandi ? (
              <EyeOff className="size-4" aria-hidden />
            ) : (
              <Eye className="size-4" aria-hidden />
            )}
          </button>
        </div>
      </Bidang>

      {hasil.galat && <Pesan nada="bahaya">{hasil.galat}</Pesan>}

      <Tombol
        type="submit"
        varian="utama"
        className="w-full"
        disabled={sedangKirim}
      >
        {sedangKirim ? "Memeriksa…" : "Masuk"}
      </Tombol>
    </form>
  );
}
