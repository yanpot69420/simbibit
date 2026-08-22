"use client";

import { useActionState } from "react";
import { simpanLog, type HasilLog } from "./actions";
import { AreaTeks, Bidang, Isian, Pesan, Tombol } from "@/components/ui";
import { useAksiKabar } from "@/components/kabar";
import { hariIni } from "@/lib/utils";

const awal: HasilLog = {};

const KEGIATAN = [
  { nama: "siram", label: "Penyiraman" },
  { nama: "pupuk", label: "Pemupukan" },
  { nama: "penyiangan", label: "Penyiangan" },
  { nama: "hama", label: "Pengendalian hama" },
  { nama: "pemangkasan", label: "Pemangkasan" },
] as const;

export function LogForm({ blokId }: { blokId: number }) {
  const [hasil, aksi, kirim] = useActionState(
    useAksiKabar(simpanLog, { galatInline: true }),
    awal,
  );

  return (
    <form action={aksi} className="space-y-3">
      <input type="hidden" name="blokId" value={blokId} />

      <div className="grid gap-3 sm:grid-cols-2">
        <Bidang label="Tanggal kegiatan" wajib>
          <Isian name="tanggalAktivitas" type="date" required defaultValue={hariIni()} />
        </Bidang>
        <Bidang label="Nomor form (F-B)">
          <Isian name="nomorForm" className="font-sans" />
        </Bidang>
      </div>

      <div>
        <span className="mb-1 block text-xs font-medium text-redup">Kegiatan dilakukan</span>
        <div className="flex flex-wrap gap-3">
          {KEGIATAN.map((k) => (
            <label key={k.nama} className="flex items-center gap-1.5 text-sm">
              <input type="checkbox" name={k.nama} /> {k.label}
            </label>
          ))}
        </div>
      </div>

      <Bidang label="Catatan">
        <AreaTeks name="catatan" rows={2} className="font-sans" />
      </Bidang>

      {hasil.galat && <Pesan nada="bahaya">{hasil.galat}</Pesan>}

      <Tombol varian="utama" type="submit" disabled={kirim}>
        {kirim ? "Menyimpan…" : "Simpan log kegiatan"}
      </Tombol>
    </form>
  );
}
