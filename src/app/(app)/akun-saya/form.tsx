"use client";

import { useActionState, useEffect, useRef } from "react";
import { gantiSandiSendiri, type HasilGantiSandi } from "./actions";
import { Bidang, Isian, Pesan, Tombol } from "@/components/ui";

const awal: HasilGantiSandi = {};

export function FormGantiSandi() {
  const [hasil, aksi, kirim] = useActionState(gantiSandiSendiri, awal);
  const formRef = useRef<HTMLFormElement>(null);

  // Kosongkan seluruh isian setelah berhasil supaya sandi tidak tertinggal
  // terbaca di layar — terutama pada komputer bersama di saung.
  useEffect(() => {
    if (hasil.sukses) formRef.current?.reset();
  }, [hasil.sukses]);

  return (
    <form ref={formRef} action={aksi} className="max-w-md space-y-3">
      <Bidang label="Sandi lama" wajib>
        <Isian
          name="sandiLama"
          type="password"
          autoComplete="current-password"
          required
          className="font-sans"
        />
      </Bidang>
      <Bidang label="Sandi baru" wajib hint="Minimal 8 karakter.">
        <Isian
          name="sandiBaru"
          type="password"
          autoComplete="new-password"
          minLength={8}
          required
          className="font-sans"
        />
      </Bidang>
      <Bidang label="Ulangi sandi baru" wajib>
        <Isian
          name="konfirmasi"
          type="password"
          autoComplete="new-password"
          minLength={8}
          required
          className="font-sans"
        />
      </Bidang>

      {hasil.galat && <Pesan nada="bahaya">{hasil.galat}</Pesan>}
      {hasil.sukses && <Pesan nada="baik">{hasil.sukses}</Pesan>}

      <Tombol varian="utama" type="submit" disabled={kirim}>
        {kirim ? "Menyimpan…" : "Ganti sandi"}
      </Tombol>
    </form>
  );
}
