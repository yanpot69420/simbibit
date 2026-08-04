"use client";

import { useActionState, useState } from "react";
import { tambahBedeng, type HasilTambahBedeng } from "./actions";
import { Bidang, Isian, Kartu, Pesan, Pilihan, Tombol } from "@/components/ui";
import { labelBlok } from "@/lib/utils";

const awal: HasilTambahBedeng = {};

/**
 * Form tambah bedeng. Tertutup secara bawaan karena penambahan bedeng adalah
 * pekerjaan penyesuaian awal, bukan pekerjaan harian — sama alasannya dengan
 * form mutasi di halaman detail.
 */
export function TambahBedengForm({
  blokList,
}: {
  blokList: { id: number; kode: string; nama: string | null }[];
}) {
  const [buka, setBuka] = useState(false);
  const [rentang, setRentang] = useState(false);
  const [hasil, aksi, sedangKirim] = useActionState(tambahBedeng, awal);

  return (
    <Kartu
      judul="Tambah bedeng"
      ket={
        buka
          ? undefined
          : "Jumlah bedeng bawaan masih pembagian sementara — sesuaikan bila lapangan berbeda."
      }
      aksi={
        <Tombol
          varian="halus"
          type="button"
          className="text-xs"
          onClick={() => setBuka((b) => !b)}
        >
          {buka ? "Tutup" : "Tambah bedeng"}
        </Tombol>
      }
    >
      {!buka ? (
        <p className="text-xs text-samar">
          Klik <b>Tambah bedeng</b> untuk menambah satu bedeng atau sekaligus
          beberapa nomor dalam satu blok.
        </p>
      ) : (
        <form action={aksi} className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-3">
            <Bidang label="Blok" wajib>
              <Pilihan name="blokId" required defaultValue="">
                <option value="" disabled>
                  — pilih blok —
                </option>
                {blokList.map((b) => (
                  <option key={b.id} value={b.id}>
                    {labelBlok(b.kode, b.nama)}
                  </option>
                ))}
              </Pilihan>
            </Bidang>

            <Bidang label={rentang ? "Nomor awal" : "Nomor bedeng"} wajib>
              <Isian name="dari" type="number" min={1} max={999} required />
            </Bidang>

            {rentang && (
              <Bidang label="Nomor akhir" wajib hint="Maksimal 100 sekali tambah.">
                <Isian name="sampai" type="number" min={1} max={999} required />
              </Bidang>
            )}
          </div>

          <label className="flex items-center gap-2 text-xs text-redup">
            <input
              type="checkbox"
              checked={rentang}
              onChange={(e) => setRentang(e.target.checked)}
            />
            Tambah beberapa sekaligus (rentang nomor)
          </label>

          <p className="text-xs text-samar">
            Nomor kartu dibuat otomatis mengikuti pola <b>KB-&#123;blok&#125;-&#123;nomor&#125;</b>.
            Nomor yang sudah ada akan dilewati, bukan menggagalkan seluruh rentang.
          </p>

          {hasil.galat && <Pesan nada="bahaya">{hasil.galat}</Pesan>}
          {hasil.sukses && <Pesan nada="baik">{hasil.sukses}</Pesan>}
          {hasil.peringatan && <Pesan nada="ingat">{hasil.peringatan}</Pesan>}

          <Tombol varian="utama" type="submit" disabled={sedangKirim}>
            {sedangKirim ? "Menyimpan…" : "Simpan bedeng"}
          </Tombol>
        </form>
      )}
    </Kartu>
  );
}
