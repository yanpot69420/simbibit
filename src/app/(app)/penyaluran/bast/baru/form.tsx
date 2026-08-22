"use client";

import { useActionState, useState } from "react";
import { buatBast, type HasilBast } from "../actions";
import { Bidang, Isian, Pesan, Pilihan, Tombol } from "@/components/ui";
import { useAksiKabar } from "@/components/kabar";
import { useAlihkan } from "@/components/alihkan";
import { angka, hariIni, terbilang } from "@/lib/utils";

type Kelompok = { id: number; nama: string; ketua: string };
type Varietas = { id: number; nama: string };
type BarisAlokasi = { klonEntresId: string; jumlah: string; keterangan: string };

const awal: HasilBast = {};

export function FormBast({
  kelompokList,
  entresList,
  namaKontraktor,
  stokTersedia,
}: {
  kelompokList: Kelompok[];
  entresList: Varietas[];
  namaKontraktor: string;
  /** Stok siap salur saat ini; null berarti belum ada catatan Seleksi. */
  stokTersedia: number | null;
}) {
  const [hasil, aksi, kirim] = useActionState(
    useAksiKabar(buatBast, { galatInline: true }),
    awal,
  );
  useAlihkan(hasil.alihkanKe);
  const [ketua, setKetua] = useState("");
  const [baris, setBaris] = useState<BarisAlokasi[]>([
    { klonEntresId: "", jumlah: "", keterangan: "" },
  ]);

  const total = baris.reduce((s, b) => s + (Number(b.jumlah) || 0), 0);

  function ubahBaris(i: number, patch: Partial<BarisAlokasi>) {
    setBaris((prev) => prev.map((b, j) => (j === i ? { ...b, ...patch } : b)));
  }

  const alokasiValid = baris
    .filter((b) => Number(b.jumlah) > 0)
    .map((b) => ({
      klonEntresId: b.klonEntresId ? Number(b.klonEntresId) : undefined,
      jumlah: Number(b.jumlah),
      keterangan: b.keterangan || undefined,
    }));

  return (
    <form action={aksi} className="space-y-4">
      <input type="hidden" name="alokasi" value={JSON.stringify(alokasiValid)} />

      <div className="grid gap-3 sm:grid-cols-2">
        <Bidang label="Kelompok tani penerima" wajib>
          <Pilihan
            name="kelompokTaniId"
            required
            defaultValue=""
            onChange={(e) => {
              const k = kelompokList.find((x) => String(x.id) === e.target.value);
              setKetua(k?.ketua ?? "");
            }}
          >
            <option value="" disabled>— pilih kelompok —</option>
            {kelompokList.map((k) => (
              <option key={k.id} value={k.id}>{k.nama} ({k.ketua})</option>
            ))}
          </Pilihan>
        </Bidang>
        <Bidang label="Tanggal BAST" wajib>
          <Isian name="tanggal" type="date" required defaultValue={hariIni()} />
        </Bidang>
      </div>

      <fieldset className="rounded border border-garis p-3">
        <legend className="px-1 text-xs font-medium text-redup">Pihak Pertama (penyerah)</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          <Bidang label="Nama" wajib>
            <Isian name="pihakPertamaNama" required className="font-sans" />
          </Bidang>
          <Bidang label="Jabatan">
            <Isian name="pihakPertamaJabatan" className="font-sans" defaultValue="Penanggung Jawab Lapangan" />
          </Bidang>
        </div>
        <p className="mt-1 text-xs text-redup">Atas nama {namaKontraktor}.</p>
      </fieldset>

      <div className="grid gap-3 sm:grid-cols-2">
        <fieldset className="rounded border border-garis p-3">
          <legend className="px-1 text-xs font-medium text-redup">Pihak Kedua (penerima)</legend>
          <Bidang label="Ketua kelompok tani" hint="Otomatis dari kelompok; boleh diubah">
            <Isian
              name="ketuaPenerima"
              className="font-sans"
              value={ketua}
              onChange={(e) => setKetua(e.target.value)}
            />
          </Bidang>
        </fieldset>
        <fieldset className="rounded border border-garis p-3">
          <legend className="px-1 text-xs font-medium text-redup">Saksi</legend>
          <div className="grid gap-3 sm:grid-cols-2">
            <Bidang label="Nama saksi">
              <Isian name="saksiNama" className="font-sans" />
            </Bidang>
            <Bidang label="Jabatan">
              <Isian name="saksiJabatan" className="font-sans" defaultValue="Perangkat Desa" />
            </Bidang>
          </div>
        </fieldset>
      </div>

      <div>
        <div className="mb-2 flex items-center justify-between">
          <span className="text-sm font-medium">Rincian muatan</span>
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
              <Pilihan
                value={b.klonEntresId}
                onChange={(e) => ubahBaris(i, { klonEntresId: e.target.value })}
              >
                <option value="">Klon entres —</option>
                {entresList.map((v) => (
                  <option key={v.id} value={v.id}>{v.nama}</option>
                ))}
              </Pilihan>
              <Isian
                type="number"
                min={1}
                placeholder="Jumlah"
                value={b.jumlah}
                onChange={(e) => ubahBaris(i, { jumlah: e.target.value })}
              />
              <Isian
                placeholder="Keterangan (mis. Blok A)"
                className="font-sans"
                value={b.keterangan}
                onChange={(e) => ubahBaris(i, { keterangan: e.target.value })}
              />
              <Tombol
                varian="halus"
                type="button"
                className="text-bahaya"
                onClick={() => setBaris((p) => (p.length > 1 ? p.filter((_, j) => j !== i) : p))}
              >
                ×
              </Tombol>
            </div>
          ))}
        </div>
        <div className="mt-2 flex items-baseline justify-end gap-2 text-sm">
          <span className="text-redup">Total:</span>
          <span className="tabular font-semibold">{angka(total)} batang</span>
        </div>
        {total > 0 && (
          <p className="text-right text-xs text-redup">Terbilang: {terbilang(total)}</p>
        )}

        {/*
          Stok ditampilkan SAMBIL mengetik, bukan setelah penerbitan ditolak.
          Draft yang melebihi stok tetap boleh disimpan — blokir kerasnya ada
          di penerbitan (PRD §7.2), dan menahan draft akan menghalangi operator
          menyiapkan dokumen sebelum data seleksi hari itu selesai diinput.
          Yang tidak boleh adalah membiarkannya mengetik tanpa acuan sama
          sekali lalu menabrak penolakan di layar berikutnya.
        */}
        <div className="mt-2 flex items-baseline justify-end gap-2 text-xs">
          <span className="text-redup">Stok siap salur:</span>
          <span className="tabular">
            {stokTersedia === null ? (
              <span className="text-samar italic">belum diketahui</span>
            ) : (
              `${angka(stokTersedia)} batang`
            )}
          </span>
        </div>
        {stokTersedia !== null && total > stokTersedia && (
          <Pesan nada="ingat" className="mt-2">
            Total melebihi stok siap salur sebanyak{" "}
            <b>{angka(total - stokTersedia)} batang</b>. Draft tetap boleh
            disimpan, tetapi <b>penerbitannya akan ditolak</b> selama stoknya
            belum mencukupi.
          </Pesan>
        )}
      </div>

      {hasil.galat && <Pesan nada="bahaya">{hasil.galat}</Pesan>}

      <div className="flex gap-2">
        <Tombol varian="utama" type="submit" disabled={kirim || total <= 0}>
          {kirim ? "Menyimpan…" : "Simpan sebagai draft"}
        </Tombol>
      </div>
      <p className="text-xs text-redup">
        Draft belum resmi. Nomor BAST dibuat saat disimpan; penerbitan dilakukan di halaman berikutnya.
      </p>
    </form>
  );
}
