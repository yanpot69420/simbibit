"use client";

import { useActionState, useState } from "react";
import { simpanKematian, type HasilKematian } from "./actions";
import { Bidang, Isian, Pesan, Tabel, Td, Th, Tombol } from "@/components/ui";
import { useAksiKabar } from "@/components/kabar";
import { angka, hariIni } from "@/lib/utils";

type Bedeng = { id: number; label: string };
type Baris = { jumlah: string; penyebab: string };

const awal: HasilKematian = {};

/**
 * Grid kematian: satu blok = satu tabel, bedeng jadi baris. Operator HANYA
 * mengisi jumlah pada bedeng yang ada kematian — baris nol tidak perlu (form F-B).
 */
export function GridKematian({
  blokId,
  bedengList,
}: {
  blokId: number;
  bedengList: Bedeng[];
}) {
  const [hasil, aksi, kirim] = useActionState(
    useAksiKabar(simpanKematian, { galatInline: true }),
    awal,
  );
  const [tanggal, setTanggal] = useState(hariIni());
  const [nilai, setNilai] = useState<Record<number, Baris>>({});

  function ubah(id: number, patch: Partial<Baris>) {
    setNilai((prev) => {
      const kini = prev[id] ?? { jumlah: "", penyebab: "" };
      return { ...prev, [id]: { ...kini, ...patch } };
    });
  }

  const terisi = bedengList
    .filter((b) => Number(nilai[b.id]?.jumlah) > 0)
    .map((b) => ({
      bedengId: b.id,
      jumlah: Number(nilai[b.id].jumlah),
      penyebab: nilai[b.id].penyebab || undefined,
    }));

  const total = terisi.reduce((s, b) => s + b.jumlah, 0);

  return (
    <form action={aksi} className="space-y-3">
      <input type="hidden" name="blokId" value={blokId} />
      <input type="hidden" name="tanggalAktivitas" value={tanggal} />
      <input type="hidden" name="baris" value={JSON.stringify(terisi)} />

      <div className="max-w-xs">
        <Bidang label="Tanggal kematian" wajib>
          <Isian type="date" value={tanggal} onChange={(e) => setTanggal(e.target.value)} required />
        </Bidang>
      </div>

      <p className="text-xs text-redup">
        Isi jumlah hanya pada bedeng yang ada kematian. Bedeng tanpa kematian
        biarkan kosong — tidak perlu ditulis.
      </p>

      <div className="max-h-96 overflow-y-auto">
        <Tabel>
          <thead className="sticky top-0 bg-kertas">
            <tr>
              <Th>Bedeng</Th>
              <Th className="w-28">Jumlah mati</Th>
              <Th>Penyebab</Th>
            </tr>
          </thead>
          <tbody>
            {bedengList.map((b) => {
              const aktif = Number(nilai[b.id]?.jumlah) > 0;
              return (
                <tr key={b.id} className={aktif ? "bg-bahaya-terang/30" : ""}>
                  <Td className="font-medium">{b.label}</Td>
                  <Td>
                    <Isian
                      type="number"
                      min={0}
                      value={nilai[b.id]?.jumlah ?? ""}
                      onChange={(e) => ubah(b.id, { jumlah: e.target.value })}
                      className="py-1"
                    />
                  </Td>
                  <Td>
                    <Isian
                      className="py-1 font-sans"
                      placeholder={aktif ? "penyebab…" : ""}
                      value={nilai[b.id]?.penyebab ?? ""}
                      onChange={(e) => ubah(b.id, { penyebab: e.target.value })}
                      disabled={!aktif}
                    />
                  </Td>
                </tr>
              );
            })}
          </tbody>
        </Tabel>
      </div>

      <div className="flex items-center justify-between">
        <span className="tabular text-sm">
          {terisi.length} bedeng · <b>{angka(total)}</b> bibit mati
        </span>
        <Tombol varian="utama" type="submit" disabled={kirim || terisi.length === 0}>
          {kirim ? "Menyimpan…" : "Simpan kematian"}
        </Tombol>
      </div>

      {hasil.galat && <Pesan nada="bahaya">{hasil.galat}</Pesan>}
      {hasil.peringatan && <Pesan nada="ingat">{hasil.peringatan}</Pesan>}
    </form>
  );
}
