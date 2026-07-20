"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { simpanKelompok, type HasilForm } from "./actions";
import type { KelompokTani } from "@/db/schema";
import { AreaTeks, Bidang, Isian, Pesan, Pilihan, Tombol } from "@/components/ui";

const awal: HasilForm = {};

export function FormKelompok({ data }: { data?: KelompokTani }) {
  const [hasil, aksi, kirim] = useActionState(simpanKelompok, awal);
  const [buka, setBuka] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);

  const sedangEdit = Boolean(data);

  // Setelah berhasil menambah, kosongkan form dan biarkan panel terbuka —
  // operator sering menambahkan beberapa kelompok berturut-turut.
  // form.reset() adalah aksi DOM, bukan setState, jadi aman di dalam effect.
  useEffect(() => {
    if (hasil.sukses && !sedangEdit) formRef.current?.reset();
  }, [hasil.sukses, sedangEdit]);

  if (!sedangEdit && !buka) {
    return (
      <Tombol varian="utama" onClick={() => setBuka(true)}>
        + Tambah kelompok tani
      </Tombol>
    );
  }

  return (
    <form ref={formRef} action={aksi} className="space-y-3">
      {data && <input type="hidden" name="id" value={data.id} />}

      <div className="grid gap-3 sm:grid-cols-2">
        <Bidang label="Nama kelompok" wajib>
          <Isian name="nama" defaultValue={data?.nama} required className="font-sans" />
        </Bidang>
        <Bidang label="Ketua kelompok" wajib>
          <Isian name="ketua" defaultValue={data?.ketua} required className="font-sans" />
        </Bidang>
        <Bidang label="Desa">
          <Isian name="desa" defaultValue={data?.desa ?? ""} className="font-sans" />
        </Bidang>
        <Bidang label="Kecamatan">
          <Isian name="kecamatan" defaultValue={data?.kecamatan ?? ""} className="font-sans" />
        </Bidang>
        <Bidang label="Kabupaten" wajib>
          <Pilihan name="kabupaten" defaultValue={data?.kabupaten ?? "buton_utara"}>
            <option value="buton_utara">Buton Utara</option>
            <option value="buton">Buton</option>
            <option value="kabaena">Kabaena</option>
          </Pilihan>
        </Bidang>
        <Bidang
          label="Target alokasi (batang)"
          hint="Dari CPCL. Bisa diubah sampai kontrak terbit."
        >
          <Isian name="targetAlokasi" type="number" min={0} defaultValue={data?.targetAlokasi ?? 0} />
        </Bidang>
      </div>

      <Bidang label="Catatan">
        <AreaTeks name="catatan" rows={2} defaultValue={data?.catatan ?? ""} className="font-sans" />
      </Bidang>

      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="terkunci" defaultChecked={data?.terkunci} />
        Kunci target alokasi (kontrak sudah terbit)
      </label>

      {hasil.galat && <Pesan nada="bahaya">{hasil.galat}</Pesan>}
      {hasil.sukses && (
        <Pesan nada="utama">
          {sedangEdit ? "Perubahan tersimpan." : "Tersimpan. Silakan tambah lagi atau tutup."}
        </Pesan>
      )}

      <div className="flex gap-2">
        <Tombol varian="utama" type="submit" disabled={kirim}>
          {kirim ? "Menyimpan…" : sedangEdit ? "Simpan perubahan" : "Tambah"}
        </Tombol>
        {!sedangEdit && (
          <Tombol varian="halus" type="button" onClick={() => setBuka(false)}>
            Tutup
          </Tombol>
        )}
      </div>
    </form>
  );
}
