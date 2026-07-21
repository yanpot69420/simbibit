"use client";

import { useActionState } from "react";
import { simpanMutasi, type HasilMutasi } from "./mutasi-actions";
import { AreaTeks, Bidang, Isian, Pesan, Pilihan, Tombol } from "@/components/ui";

const awal: HasilMutasi = {};

export type PilihanBedeng = {
  id: number;
  label: string;
  klon: string | null;
};

/**
 * Form mutasi bibit keluar dari bedeng ini.
 * Daftar tujuan sudah disaring di server ke bedeng yang klonnya sama atau
 * belum berklon, sehingga invariant "1 bedeng = 1 klon" tidak dilanggar
 * hanya karena operator salah pilih.
 */
export function MutasiForm({
  bedengAsalId,
  tujuanList,
  populasi,
}: {
  bedengAsalId: number;
  tujuanList: PilihanBedeng[];
  populasi: number | null;
}) {
  const [hasil, aksi, sedangKirim] = useActionState(simpanMutasi, awal);
  const hariIni = new Date().toISOString().slice(0, 10);

  return (
    <form action={aksi} className="space-y-3">
      <input type="hidden" name="bedengAsalId" value={bedengAsalId} />

      <p className="text-xs text-redup">
        Mencatat sortir/pindah bibit ke bedeng lain. Angka ini otomatis
        memperhitungkan rekonsiliasi milestone berikutnya, sehingga pemindahan
        yang dicatat tidak lagi muncul sebagai selisih.
        {populasi !== null && (
          <> Populasi terkini bedeng ini: <b className="tabular">{populasi.toLocaleString("id-ID")}</b>.</>
        )}
      </p>

      <div className="grid gap-3 sm:grid-cols-2">
        <Bidang label="Bedeng tujuan" wajib>
          <Pilihan name="bedengTujuanId" required defaultValue="">
            <option value="" disabled>— pilih bedeng —</option>
            {tujuanList.map((t) => (
              <option key={t.id} value={t.id}>
                {t.label}
                {t.klon ? ` · ${t.klon}` : " · belum berklon"}
              </option>
            ))}
          </Pilihan>
        </Bidang>

        <Bidang label="Jumlah bibit" wajib>
          <Isian name="jumlah" type="number" min={1} required />
        </Bidang>

        <Bidang label="Tanggal aktivitas" wajib hint="Tanggal kejadian di lapangan.">
          <Isian name="tanggal" type="date" defaultValue={hariIni} required />
        </Bidang>

        <Bidang label="Nomor form" hint="Mis. KB-A-07 / Mutasi">
          <Isian name="nomorForm" className="font-sans" />
        </Bidang>
      </div>

      <Bidang label="Alasan" hint="Mis. penjarangan, konsolidasi sisa bedeng, pemisahan bibit sakit.">
        <AreaTeks name="alasan" rows={2} className="font-sans" />
      </Bidang>

      {hasil.galat && <Pesan nada="bahaya">{hasil.galat}</Pesan>}
      {hasil.sukses && <Pesan nada="utama">{hasil.sukses}</Pesan>}
      {hasil.peringatan && <Pesan nada="ingat">{hasil.peringatan}</Pesan>}

      {tujuanList.length === 0 ? (
        <Pesan nada="ingat">
          Tidak ada bedeng tujuan yang sah. Tujuan harus berklon entres sama
          dengan bedeng ini, atau belum berklon.
        </Pesan>
      ) : (
        <Tombol varian="utama" type="submit" disabled={sedangKirim}>
          {sedangKirim ? "Menyimpan…" : "Simpan mutasi"}
        </Tombol>
      )}
    </form>
  );
}
