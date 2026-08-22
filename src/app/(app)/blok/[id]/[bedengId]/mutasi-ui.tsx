"use client";

import { useActionState, useState } from "react";
import { simpanMutasi, type HasilMutasi } from "./mutasi-actions";
import { AreaTeks, Bidang, Isian, Kartu, Pesan, Tombol } from "@/components/ui";
import { useAksiKabar } from "@/components/kabar";
import { angka, hariIni as tanggalHariIni } from "@/lib/utils";

const awal: HasilMutasi = {};

export type PilihanBedeng = {
  id: number;
  label: string;
  klon: string | null;
};

/**
 * Form mutasi bibit keluar dari bedeng ini.
 *
 * Dua keputusan tampilan:
 *  - Form DITUTUP secara bawaan. Mutasi jarang dilakukan, sedangkan "Catat
 *    milestone" adalah pekerjaan harian; form mutasi yang selalu terbuka
 *    mendorong pekerjaan harian itu ke bawah layar tanpa imbalan setara.
 *  - Bedeng tujuan dipilih lewat isian berpencarian (datalist bawaan browser),
 *    bukan dropdown berisi ratusan opsi. Native dipilih agar alur tab-enter
 *    operator tidak rusak dan tidak ada komponen custom yang harus dirawat PIC.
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
  const [buka, setBuka] = useState(false);
  const [kueri, setKueri] = useState("");
  const [hasil, aksi, sedangKirim] = useActionState(
    useAksiKabar(simpanMutasi, { galatInline: true }),
    awal,
  );

  // Pencocokan longgar terhadap kapital, spasi, DAN tanda hubung, supaya
  // "a-21", "A 21", "a21", dan "A-21" sama-sama diterima. Operator mengetik
  // sambil memegang kartu fisik; menuntut tanda hubung yang persis hanya
  // menambah kegagalan yang tidak perlu.
  const normal = (s: string) => s.toLowerCase().replace(/[\s-]/g, "");
  const cocok = tujuanList.find((t) => normal(t.label) === normal(kueri));
  // Tanggal setempat, bukan UTC. Selain benar menurut kalender operator, ini
  // membuat nilai hasil render server (TZ=WITA) dan render klien (juga WITA)
  // sama, sehingga atribut `max` tidak berubah saat hidrasi.
  const hariIni = tanggalHariIni();

  return (
    <Kartu
      judul="Mutasi bibit"
      ket={buka ? undefined : "Sortir atau pindah bibit ke bedeng lain."}
      aksi={
        <Tombol
          varian="halus"
          type="button"
          className="text-xs"
          onClick={() => setBuka((b) => !b)}
        >
          {buka ? "Tutup" : "Catat mutasi"}
        </Tombol>
      }
    >
      {!buka ? (
        <p className="text-xs text-samar">
          {populasi !== null ? (
            <>
              Populasi terkini bedeng ini{" "}
              <b className="tabular text-tinta">{angka(populasi)}</b> bibit.
            </>
          ) : (
            "Populasi terkini belum diketahui."
          )}{" "}
          Klik <b>Catat mutasi</b> bila ada bibit yang dipindah ke bedeng lain.
        </p>
      ) : (
        <form action={aksi} className="space-y-3">
          <input type="hidden" name="bedengAsalId" value={bedengAsalId} />
          <input type="hidden" name="bedengTujuanId" value={cocok?.id ?? ""} />

          <p className="text-xs text-redup">
            Angka ini otomatis diperhitungkan pada rekonsiliasi milestone
            berikutnya, sehingga pemindahan yang dicatat tidak muncul sebagai
            selisih.
          </p>

          <div className="grid gap-3 sm:grid-cols-2">
            <Bidang
              label="Bedeng tujuan"
              wajib
              hint="Ketik nomornya, mis. A-21. Hanya bedeng berklon sama atau belum berklon."
              galat={
                kueri && !cocok ? "Bedeng tidak ditemukan / klon berbeda." : undefined
              }
            >
              <Isian
                list="daftar-bedeng-tujuan"
                value={kueri}
                onChange={(e) => setKueri(e.target.value)}
                placeholder="A-21"
                autoComplete="off"
                required
              />
              <datalist id="daftar-bedeng-tujuan">
                {tujuanList.map((t) => (
                  <option key={t.id} value={t.label}>
                    {t.klon ?? "belum berklon"}
                  </option>
                ))}
              </datalist>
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

          <Bidang
            label="Alasan"
            hint="Mis. penjarangan, konsolidasi sisa bedeng, pemisahan bibit sakit."
          >
            <AreaTeks name="alasan" rows={2} className="font-sans" />
          </Bidang>

          {hasil.galat && <Pesan nada="bahaya">{hasil.galat}</Pesan>}
          {hasil.peringatan && <Pesan nada="ingat">{hasil.peringatan}</Pesan>}

          {tujuanList.length === 0 ? (
            <Pesan nada="ingat">
              Tidak ada bedeng tujuan yang sah. Tujuan harus berklon entres sama
              dengan bedeng ini, atau belum berklon.
            </Pesan>
          ) : (
            <Tombol varian="utama" type="submit" disabled={sedangKirim || !cocok}>
              {sedangKirim ? "Menyimpan…" : "Simpan mutasi"}
            </Tombol>
          )}
        </form>
      )}
    </Kartu>
  );
}
