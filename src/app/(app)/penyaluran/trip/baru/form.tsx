"use client";

import { useActionState, useState } from "react";
import { buatTrip, type HasilTrip } from "../actions";
import { Bidang, Isian, Pesan, Pilihan, Tombol } from "@/components/ui";
import { useAksiKabar } from "@/components/kabar";
import { useAlihkan } from "@/components/alihkan";
import { angka, hariIni } from "@/lib/utils";

type Kelompok = { id: number; nama: string; kabupaten: string };
type Armada = { id: number; kode: string };
type Varietas = { id: number; nama: string };
type Baris = { klonEntresId: string; jumlah: string; keterangan: string };

const awal: HasilTrip = {};

// Kelompok di Kabaena lewat feri Kabaena; sisanya lewat Amolengu–Labuan.
const KORIDOR_DEFAULT: Record<string, string> = {
  kabaena: "kabaena",
  buton: "amolengu_labuan",
  buton_utara: "amolengu_labuan",
};

export function FormTrip({
  kelompokList,
  armadaList,
  entresList,
}: {
  kelompokList: Kelompok[];
  armadaList: Armada[];
  entresList: Varietas[];
}) {
  const [hasil, aksi, kirim] = useActionState(
    useAksiKabar(buatTrip, { galatInline: true }),
    awal,
  );
  useAlihkan(hasil.alihkanKe);
  const [koridor, setKoridor] = useState("amolengu_labuan");
  const [baris, setBaris] = useState<Baris[]>([
    { klonEntresId: "", jumlah: "", keterangan: "" },
  ]);

  const total = baris.reduce((s, b) => s + (Number(b.jumlah) || 0), 0);

  function ubahBaris(i: number, patch: Partial<Baris>) {
    setBaris((prev) => prev.map((b, j) => (j === i ? { ...b, ...patch } : b)));
  }

  const muatanValid = baris
    .filter((b) => Number(b.jumlah) > 0)
    .map((b) => ({
      klonEntresId: b.klonEntresId ? Number(b.klonEntresId) : undefined,
      jumlah: Number(b.jumlah),
      keterangan: b.keterangan || undefined,
    }));

  return (
    <form action={aksi} className="space-y-4">
      <input type="hidden" name="muatan" value={JSON.stringify(muatanValid)} />

      <div className="grid gap-3 sm:grid-cols-2">
        <Bidang label="Kelompok tani tujuan" wajib hint="Satu trip untuk satu kelompok tani">
          <Pilihan
            name="kelompokTaniId"
            required
            defaultValue=""
            onChange={(e) => {
              const k = kelompokList.find((x) => String(x.id) === e.target.value);
              if (k) setKoridor(KORIDOR_DEFAULT[k.kabupaten] ?? "amolengu_labuan");
            }}
          >
            <option value="" disabled>— pilih kelompok —</option>
            {kelompokList.map((k) => (
              <option key={k.id} value={k.id}>{k.nama}</option>
            ))}
          </Pilihan>
        </Bidang>
        <Bidang label="Koridor" wajib>
          <Pilihan name="koridor" value={koridor} onChange={(e) => setKoridor(e.target.value)}>
            <option value="amolengu_labuan">Amolengu–Labuan (Buton / Buton Utara)</option>
            <option value="kabaena">Kabaena</option>
          </Pilihan>
        </Bidang>
        <Bidang label="Tanggal muat" wajib>
          <Isian name="tanggalMuat" type="date" required defaultValue={hariIni()} />
        </Bidang>
        <Bidang
          label="Tanggal feri"
          hint={koridor === "kabaena" ? "Feri Kabaena hanya 3×/minggu" : "Amolengu–Labuan tiap 1,5 jam"}
        >
          <Isian name="tanggalFeri" type="date" />
        </Bidang>
        <Bidang label="Armada">
          <Pilihan name="armadaId" defaultValue="">
            <option value="">—</option>
            {armadaList.map((a) => (
              <option key={a.id} value={a.id}>{a.kode}</option>
            ))}
          </Pilihan>
        </Bidang>
        <Bidang label="Sopir">
          <Isian name="sopir" className="font-sans" />
        </Bidang>
      </div>

      <div>
        <div className="mb-2 flex items-center justify-between">
          <span className="text-sm font-medium">Muatan</span>
          <Tombol
            varian="biasa"
            type="button"
            onClick={() => setBaris((p) => [...p, { klonEntresId: "", jumlah: "", keterangan: "" }])}
          >
            + Baris
          </Tombol>
        </div>
        <div className="space-y-2">
          {baris.map((b, i) => (
            <div key={i} className="grid grid-cols-[1fr_100px_1fr_auto] items-center gap-2">
              <Pilihan value={b.klonEntresId} onChange={(e) => ubahBaris(i, { klonEntresId: e.target.value })}>
                <option value="">Klon entres —</option>
                {entresList.map((v) => (
                  <option key={v.id} value={v.id}>{v.nama}</option>
                ))}
              </Pilihan>
              <Isian type="number" min={1} placeholder="Jumlah" value={b.jumlah}
                onChange={(e) => ubahBaris(i, { jumlah: e.target.value })} />
              <Isian placeholder="Keterangan (mis. Bedeng A-07)" className="font-sans" value={b.keterangan}
                onChange={(e) => ubahBaris(i, { keterangan: e.target.value })} />
              <Tombol varian="halus" type="button" className="text-bahaya"
                onClick={() => setBaris((p) => (p.length > 1 ? p.filter((_, j) => j !== i) : p))}>
                ×
              </Tombol>
            </div>
          ))}
        </div>
        <div className="mt-2 flex items-baseline justify-end gap-2 text-sm">
          <span className="text-redup">Total muatan:</span>
          <span className="tabular font-semibold">{angka(total)} batang</span>
        </div>
        {total > 8000 && (
          <p className="text-right text-xs text-ingat">
            Melebihi kapasitas satu truk (±8.000). Pastikan memang satu trip.
          </p>
        )}
      </div>

      {hasil.galat && <Pesan nada="bahaya">{hasil.galat}</Pesan>}

      <Tombol varian="utama" type="submit" disabled={kirim || total <= 0}>
        {kirim ? "Menyimpan…" : "Simpan trip"}
      </Tombol>
    </form>
  );
}
