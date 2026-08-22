"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { simpanPenerimaan, type HasilForm } from "./actions";
import { Bidang, Isian, Pesan, Pilihan, Tombol } from "@/components/ui";
import { useAksiKabar } from "@/components/kabar";
import { angka } from "@/lib/utils";

const awal: HasilForm = {};

type Varietas = { id: number; nama: string };

export function FormPenerimaan({ varietasList }: { varietasList: Varietas[] }) {
  const [hasil, aksi, kirim] = useActionState(
    useAksiKabar(simpanPenerimaan, { galatInline: true }),
    awal,
  );
  const [buka, setBuka] = useState(false);
  const [pesan, setPesan] = useState(0);
  const [refraksi, setRefraksi] = useState(0);
  const [diterima, setDiterima] = useState(0);
  const formRef = useRef<HTMLFormElement>(null);

  // Kosongkan setelah berhasil; panel tetap terbuka untuk DO berikutnya.
  useEffect(() => {
    if (!hasil.sukses) return;
    formRef.current?.reset();
    // Mengembalikan angka bantu peringatan ke nol setelah form dikosongkan —
    // penyetelan sekali, bukan render berantai.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPesan(0);
    setRefraksi(0);
    setDiterima(0);
  }, [hasil.sukses]);

  if (!buka) {
    return <Tombol varian="utama" onClick={() => setBuka(true)}>+ Tambah penerimaan (DO)</Tombol>;
  }

  // Bantu operator melihat bila jumlah diterima tidak sama dengan pesan + refraksi.
  const harusnya = pesan + refraksi;
  const timpang = diterima > 0 && harusnya > 0 && diterima !== harusnya;

  return (
    <form ref={formRef} action={aksi} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-3">
        <Bidang label="Nomor DO" wajib>
          <Isian name="nomorDO" required className="font-sans" placeholder="DO-…/099-1" />
        </Bidang>
        <Bidang label="Tanggal terima" wajib>
          <Isian name="tanggalTerima" type="date" required />
        </Bidang>
        <Bidang label="Pemasok">
          <Isian name="pemasok" className="font-sans" defaultValue="PT Perkebunan Hasfarm Sukokulon" />
        </Bidang>
        <Bidang label="Varietas benih">
          <Pilihan name="varietasId">
            <option value="">—</option>
            {varietasList.map((v) => (
              <option key={v.id} value={v.id}>{v.nama}</option>
            ))}
          </Pilihan>
        </Bidang>
        <Bidang label="Jumlah pesan (butir)">
          <Isian name="jumlahPesan" type="number" min={0} value={pesan || ""} onChange={(e) => setPesan(Number(e.target.value))} />
        </Bidang>
        <Bidang label="Refraksi (butir)" hint="Kelebihan kirim di atas pesanan">
          <Isian name="refraksi" type="number" min={0} value={refraksi || ""} onChange={(e) => setRefraksi(Number(e.target.value))} />
        </Bidang>
        <Bidang label="Jumlah diterima (butir)" wajib hint="Dasar perhitungan jumlah disemai">
          <Isian name="jumlahDiterima" type="number" min={1} required value={diterima || ""} onChange={(e) => setDiterima(Number(e.target.value))} />
        </Bidang>
        <Bidang label="Nomor form (F-01)">
          <Isian name="nomorForm" className="font-sans" />
        </Bidang>
      </div>

      {timpang && (
        <Pesan nada="ingat">
          Jumlah diterima ({angka(diterima)}) tidak sama dengan pesan + refraksi ({angka(harusnya)}).
          Boleh dilanjutkan — tapi pastikan angkanya benar.
        </Pesan>
      )}
      {hasil.galat && <Pesan nada="bahaya">{hasil.galat}</Pesan>}

      <div className="flex gap-2">
        <Tombol varian="utama" type="submit" disabled={kirim}>
          {kirim ? "Menyimpan…" : "Tambah"}
        </Tombol>
        <Tombol varian="halus" type="button" onClick={() => setBuka(false)}>Tutup</Tombol>
      </div>
    </form>
  );
}
