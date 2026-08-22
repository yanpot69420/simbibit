"use client";

import { useActionState, useState } from "react";
import { tambahAkun, resetSandi, type HasilAkun } from "./actions";
import {
  Bidang,
  Isian,
  Kartu,
  Pesan,
  Pilihan,
  Tombol,
} from "@/components/ui";
import { useAksiKabar } from "@/components/kabar";

const awal: HasilAkun = {};

export function TambahAkunForm() {
  const [buka, setBuka] = useState(false);
  const [peran, setPeran] = useState("viewer");
  const [hasil, aksi, sedangKirim] = useActionState(
    useAksiKabar(tambahAkun, { galatInline: true }),
    awal,
  );

  return (
    <Kartu
      judul="Tambah akun"
      ket={buka ? undefined : "Mis. pemeriksa baru dari PPK atau BPSB."}
      aksi={
        <Tombol
          varian="halus"
          type="button"
          className="text-xs"
          onClick={() => setBuka((b) => !b)}
        >
          {buka ? "Tutup" : "Tambah akun"}
        </Tombol>
      }
    >
      {!buka ? (
        <p className="text-xs text-samar">
          Klik <b>Tambah akun</b> untuk membuat akun baru.
        </p>
      ) : (
        <form action={aksi} className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <Bidang label="Nama pengguna" wajib hint="Huruf kecil, angka, titik, strip.">
              <Isian name="username" className="font-sans" required autoComplete="off" />
            </Bidang>
            <Bidang label="Nama lengkap" wajib>
              <Isian name="nama" className="font-sans" required />
            </Bidang>
            <Bidang label="Peran" wajib>
              <Pilihan
                name="peran"
                value={peran}
                onChange={(e) => setPeran(e.target.value)}
                required
              >
                <option value="viewer">Pemeriksa (baca-saja)</option>
                <option value="operator">Operator</option>
                <option value="admin">Admin teknis</option>
              </Pilihan>
            </Bidang>
            {peran === "viewer" && (
              <Bidang label="Instansi" wajib hint="Menentukan bagian dashboard yang tampil lebih dulu.">
                <Pilihan name="instansi" required defaultValue="ppk">
                  <option value="ppk">PPK / Kementerian</option>
                  <option value="bpsb">BPSB</option>
                </Pilihan>
              </Bidang>
            )}
            <Bidang label="Kata sandi awal" wajib hint="Minimal 8 karakter.">
              <Isian name="sandi" type="password" className="font-sans" required minLength={8} />
            </Bidang>
          </div>

          {hasil.galat && <Pesan nada="bahaya">{hasil.galat}</Pesan>}

          <Tombol varian="utama" type="submit" disabled={sedangKirim}>
            {sedangKirim ? "Menyimpan…" : "Buat akun"}
          </Tombol>
        </form>
      )}
    </Kartu>
  );
}

export function ResetSandiKontrol({ id, username }: { id: number; username: string }) {
  const [buka, setBuka] = useState(false);
  /*
   * SENGAJA tidak lewat snackbar. Pesan berhasilnya bukan sekadar penanda
   * "tersimpan" melainkan peringatan yang harus dibaca sampai habis: sesi
   * yang sedang berjalan tidak ikut terputus. Kalimat itu tidak boleh
   * menghilang sendiri setelah beberapa detik.
   */
  const [hasil, aksi, sedangKirim] = useActionState(resetSandi, awal);

  if (hasil.sukses) {
    return <Pesan nada="baik" className="text-xs">{hasil.sukses}</Pesan>;
  }

  return (
    <div className="space-y-1.5">
      <Tombol
        varian="halus"
        type="button"
        className="text-xs"
        onClick={() => setBuka((b) => !b)}
      >
        {buka ? "Batal" : "Reset sandi"}
      </Tombol>
      {buka && (
        <form action={aksi} className="flex flex-wrap items-center gap-1.5">
          <input type="hidden" name="id" value={id} />
          <Isian
            name="sandi"
            type="password"
            placeholder={`Sandi baru ${username}`}
            className="max-w-[190px] font-sans"
            required
            minLength={8}
          />
          <Tombol varian="utama" type="submit" className="text-xs" disabled={sedangKirim}>
            {sedangKirim ? "…" : "Simpan"}
          </Tombol>
          {hasil.galat && <Pesan nada="bahaya" className="w-full text-xs">{hasil.galat}</Pesan>}
        </form>
      )}
    </div>
  );
}
