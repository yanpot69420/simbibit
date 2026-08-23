"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { simpanPersonel, type HasilForm } from "./actions";
import { Bidang, Isian, Pesan, Pilihan, Tombol } from "@/components/ui";
import { useAksiKabar } from "@/components/kabar";
import { labelBlok } from "@/lib/utils";

const awal: HasilForm = {};

type Blok = { id: number; kode: string; nama: string | null };

export function FormPersonel({ blokList }: { blokList: Blok[] }) {
  // Galat tetap inline di bawah isian; sukses naik ke snackbar bersama
  // tombol Urungkan.
  const [hasil, aksi, kirim] = useActionState(
    useAksiKabar(simpanPersonel, { galatInline: true }),
    awal,
  );
  const [buka, setBuka] = useState(false);
  const [jabatan, setJabatan] = useState("supervisor");
  const formRef = useRef<HTMLFormElement>(null);

  // Kosongkan form setelah berhasil; panel dibiarkan terbuka untuk entri
  // berturut-turut. reset() DOM, bukan setState — aman di dalam effect.
  useEffect(() => {
    if (hasil.sukses) formRef.current?.reset();
  }, [hasil.sukses]);

  if (!buka) {
    return (
      <Tombol varian="utama" onClick={() => setBuka(true)}>
        + Tambah personel
      </Tombol>
    );
  }

  return (
    <form ref={formRef} action={aksi} className="grid gap-3 sm:grid-cols-3">
      <Bidang label="Nama" wajib className="sm:col-span-1">
        <Isian name="nama" required className="font-sans" />
      </Bidang>
      <Bidang label="Jabatan" wajib>
        <Pilihan name="jabatan" value={jabatan} onChange={(e) => setJabatan(e.target.value)}>
          <option value="manager">Manager</option>
          <option value="supervisor">Supervisor</option>
          <option value="petugas_sambung">Petugas sambung</option>
        </Pilihan>
      </Bidang>
      <Bidang
        label="Blok tanggung jawab"
        hint={jabatan !== "supervisor" ? "Hanya untuk supervisor" : undefined}
      >
        <Pilihan name="blokId" disabled={jabatan !== "supervisor"}>
          <option value="">—</option>
          {blokList.map((b) => (
            <option key={b.id} value={b.id}>{labelBlok(b.kode, b.nama)}</option>
          ))}
        </Pilihan>
      </Bidang>

      {hasil.galat && <Pesan nada="bahaya" className="sm:col-span-3">{hasil.galat}</Pesan>}

      <div className="flex gap-2 sm:col-span-3">
        <Tombol varian="utama" type="submit" disabled={kirim}>
          {kirim ? "Menyimpan…" : "Tambah"}
        </Tombol>
        <Tombol varian="halus" type="button" onClick={() => setBuka(false)}>Tutup</Tombol>
      </div>
    </form>
  );
}
