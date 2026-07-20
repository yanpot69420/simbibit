"use client";

import { useActionState } from "react";
import { masuk, type HasilMasuk } from "./actions";
import { Bidang, Isian, Pesan, Tombol } from "@/components/ui";

const awal: HasilMasuk = {};

export function FormMasuk({ lanjut }: { lanjut?: string }) {
  const [hasil, aksi, sedangKirim] = useActionState(masuk, awal);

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
        <Isian
          name="password"
          type="password"
          autoComplete="current-password"
          required
          className="font-sans"
        />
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
