"use client";

import { useActionState } from "react";
import { simpanPengaturan, type HasilPengaturan } from "./actions";
import { KUNCI_DIIZINKAN } from "./kunci";
import { Bidang, Isian, Pesan, Tombol } from "@/components/ui";
import { useAksiKabar } from "@/components/kabar";

const awal: HasilPengaturan = {};

export function FormPengaturan({
  nilai,
}: {
  nilai: Record<string, { nilai: string; keterangan: string | null }>;
}) {
  const [hasil, aksi, sedangKirim] = useActionState(
    useAksiKabar(simpanPengaturan, { galatInline: true }),
    awal,
  );

  return (
    <form action={aksi} className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        {Object.entries(KUNCI_DIIZINKAN).map(([kunci, def]) => {
          const isi = nilai[kunci];
          if (!isi) return null;
          return (
            <Bidang
              key={kunci}
              label={def.satuan ? `${def.label} (${def.satuan})` : def.label}
              hint={isi.keterangan ?? undefined}
            >
              <Isian
                name={kunci}
                defaultValue={isi.nilai}
                type={def.jenis === "tanggal" ? "date" : "text"}
                inputMode={
                  def.jenis === "angka" || def.jenis === "desimal" || def.jenis === "persen" ? "decimal" : undefined
                }
                className={def.jenis === "teks" ? "font-sans" : undefined}
              />
            </Bidang>
          );
        })}
      </div>

      {hasil.galat && <Pesan nada="bahaya">{hasil.galat}</Pesan>}

      <Tombol varian="utama" type="submit" disabled={sedangKirim}>
        {sedangKirim ? "Menyimpan…" : "Simpan pengaturan"}
      </Tombol>
    </form>
  );
}
