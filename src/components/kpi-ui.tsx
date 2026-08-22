/**
 * Komponen tampilan KPI bersama — dipakai pratinjau laporan (#11),
 * dashboard KPI (#12), dan dashboard pemeriksa (#13).
 * Presentasional; semua perhitungan datang dari lib/kpi.
 */

import * as React from "react";
import { angka, angkaRingkas, cn } from "@/lib/utils";
import type { Corong } from "@/lib/kpi";

/** Persen bergaya Indonesia; "tidak tersedia" bila null (bukan 0%). */
export function fpersen(n: number | null | undefined): string {
  if (n === null || n === undefined) return "tidak tersedia";
  return `${n.toFixed(1).replace(".", ",")}%`;
}

export type Nada = "baik" | "ingat" | "bahaya" | "netral";

/**
 * Menentukan nada dari capaian terhadap ambang.
 *
 * Dipisahkan menjadi fungsi supaya warna mengikuti MAKNA angka, bukan posisi
 * kartunya. Sebelumnya realisasi 2,4% tampil hijau hanya karena berada di
 * kartu utama — memberi kesan "aman" pada angka yang justru harus menarik
 * perhatian.
 */
export function nadaCapaian(
  persen: number | null,
  ambang: { baik: number; ingat: number } = { baik: 90, ingat: 60 },
): Nada {
  if (persen === null) return "netral";
  if (persen >= ambang.baik) return "baik";
  if (persen >= ambang.ingat) return "ingat";
  return "bahaya";
}

const AKSEN: Record<Nada, string> = {
  baik: "text-baik",
  ingat: "text-ingat",
  bahaya: "text-bahaya",
  netral: "text-tinta",
};

const PITA: Record<Nada, string> = {
  baik: "bg-baik",
  ingat: "bg-ingat",
  bahaya: "bg-bahaya",
  netral: "bg-garis-kuat",
};

/** Kartu angka besar. `nada` menyatakan penilaian, bukan sekadar hiasan. */
export function Statistik({
  label,
  nilai,
  ket,
  nada = "netral",
  takTersedia,
}: {
  label: string;
  nilai: React.ReactNode;
  ket?: React.ReactNode;
  nada?: Nada;
  takTersedia?: boolean;
}) {
  return (
    <div className="relative overflow-hidden rounded-lg border border-garis bg-kertas px-3.5 py-3">
      <span className={cn("absolute inset-y-0 left-0 w-1", PITA[nada])} aria-hidden />
      <div className="pl-1.5">
        <div className="text-[11px] font-medium uppercase tracking-wide text-redup">
          {label}
        </div>
        <div
          className={cn(
            "tabular mt-1 text-2xl font-semibold leading-none tracking-tight",
            takTersedia ? "text-samar italic text-base" : AKSEN[nada],
          )}
        >
          {takTersedia ? "tidak tersedia" : nilai}
        </div>
        {ket && <div className="mt-1.5 text-xs leading-snug text-redup">{ket}</div>}
      </div>
    </div>
  );
}

const NAMA_TAHAP_CORONG: [keyof Corong, string][] = [
  ["populasi", "Populasi"],
  ["siapSambung", "Siap sambung"],
  ["disambung", "Disambung"],
  ["berhasil", "Berhasil sambung"],
  ["lolosSeleksi", "Lolos seleksi"],
  ["siapSalur", "Siap salur (stok)"],
  ["tersalur", "Tersalur"],
];

/**
 * Corong produksi. Batang menyusut mengikuti jumlah, dan tiap tahap
 * menampilkan persentasenya terhadap populasi supaya penyusutan terbaca
 * tanpa perlu menghitung sendiri.
 */
export function CorongProduksi({
  data,
  proyeksi,
  sekarang,
}: {
  data: Corong;
  proyeksi?: { proyeksiCapaian: number; target: number; tersambungProyeksi: number };
  /**
   * Berapa yang MASIH berada di tiap tahap hari ini.
   *
   * Corong bersifat kumulatif — ia menghitung berapa yang PERNAH melewati satu
   * tahap sejak awal, dan angka itulah yang dilaporkan sebagai capaian
   * produksi. Ia tidak menjawab berapa yang masih menunggu dikerjakan, padahal
   * justru itu yang menentukan pekerjaan pekan depan. Kunci yang tidak diisi
   * ditampilkan sebagai "—", bukan nol: tahapnya memang tidak menyimpan bibit.
   */
  sekarang?: Partial<Record<keyof Corong, number>>;
}) {
  /*
   * Lebar batang memakai nilai TERBESAR di corong, bukan populasi.
   *
   * Populasi tidak dijamin yang terbesar: ia hanya dihitung dari bedeng yang
   * punya milestone ber-`jumlah_masuk`, sedangkan tahap sesudahnya
   * menjumlahkan kolom lain di seluruh bedeng. Bedeng baseline yang diimport
   * langsung pada tahap akhir menyumbang ke "lolos seleksi" dan "tersalur"
   * tetapi nol ke populasi — keadaan normal untuk 302 bedeng yang masuk lewat
   * import, bukan kasus aneh.
   *
   * Dengan populasi sebagai penyebut, batang bisa mencapai 1000% dan menembus
   * kartu sampai halaman tergeser ke samping berkali-kali lebarnya.
   */
  const nilaiTahap = NAMA_TAHAP_CORONG.map(([kunci]) => data[kunci]);
  const maksBatang = Math.max(...nilaiTahap, 1);

  return (
    <div className="space-y-2">
      {sekarang && (
        <div className="grid grid-cols-[1fr_auto] items-baseline gap-x-3 sm:grid-cols-[9.5rem_1fr_auto]">
          <span className="text-[11px] text-samar">Tahap</span>
          <span className="hidden sm:block" />
          <span className="flex items-baseline justify-end gap-3 text-[11px] text-samar">
            <span className="w-20 text-right">Masih di sini</span>
            <span className="text-right">Pernah dicapai</span>
          </span>
        </div>
      )}
      {NAMA_TAHAP_CORONG.map(([kunci, nama], i) => {
        const n = data[kunci];
        const lebar = Math.min(100, Math.max(0.6, (n / maksBatang) * 100));
        /*
         * Persentase TETAP dihitung terhadap populasi — itulah arti corongnya.
         * Nilai di atas 100% sengaja tidak disembunyikan: ia tanda data memang
         * tidak konsisten, dan menormalkannya diam-diam justru menutupi hal
         * yang harus terlihat (PRD §7.2). Yang diperbaiki geometrinya, bukan
         * angkanya.
         */
        const bagian = data.populasi > 0 ? (n / data.populasi) * 100 : null;
        const janggal = bagian !== null && bagian > 100;
        return (
          <div
            key={kunci}
            className="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-1 sm:grid-cols-[9.5rem_1fr_auto]"
          >
            <span className="text-xs text-redup sm:truncate">{nama}</span>
            {/* Batang pindah ke baris sendiri di layar sempit agar tetap terbaca.
                `overflow-hidden` adalah jaring pengaman: sekali pun lebarnya
                salah hitung lagi, ia terpotong di rel — tidak merusak halaman. */}
            <div className="col-span-2 h-5 overflow-hidden rounded bg-latar sm:col-span-1">
              {/*
                Warnanya dari tangga corong, bukan satu hijau merek yang
                dipudarkan `opacity`. Cara lama membuat tujuh batang nyaris tak
                terbedakan DAN menampilkan tahap terakhir paling pudar — padahal
                "Tersalur" justru tujuan seluruh pekerjaan. Tangga ini menanjak
                ke arah sebaliknya: makin hilir makin pekat.
              */}
              <div
                className="bar-tahap h-5 rounded transition-[width]"
                style={{
                  width: `${lebar}%`,
                  background: `var(--color-corong-${i + 1})`,
                }}
              />
            </div>
            {/*
              Dua angka dalam SATU simpul grid. Gridnya tiga kolom; anak
              keempat akan melompat ke baris berikutnya dan merusak barisnya.

              Kolom kiri: berapa yang MASIH berada di tahap itu hari ini.
              Sebelumnya angka itu tinggal di kartu terpisah, dan dua kartu
              bertahap bersebelahan dengan label sama tetapi angka berselisih
              lima belas kali lipat ("Siap sambung" 721 rb vs 47 rb) terbaca
              sebagai satu widget yang berulang, bukan dua ukuran berbeda.
              Disandingkan begini, selisihnya justru jadi isinya.
            */}
            <span className="flex items-baseline justify-end gap-3">
              {sekarang && (
                <span className="tabular w-20 shrink-0 text-right text-xs text-redup">
                  {sekarang[kunci] === undefined ? (
                    <span
                      className="text-samar"
                      title="Tahap ini tidak menyimpan bibit: yang tersalur sudah meninggalkan persemaian, dan stok siap salur sendiri sudah berupa angka sisa."
                    >
                      —
                    </span>
                  ) : (
                    angka(sekarang[kunci]!)
                  )}
                </span>
              )}
              <span className="tabular whitespace-nowrap text-right text-xs font-medium">
              {angka(n)}
              <span
                className={cn(
                  "ml-1.5",
                  janggal ? "font-medium text-ingat" : "font-normal text-samar",
                )}
                title={
                  janggal
                    ? "Melebihi populasi tercatat — kemungkinan bedeng baseline yang masuk sistem tanpa catatan jumlah awal."
                    : undefined
                }
              >
                {bagian === null ? "—" : `${bagian.toFixed(0)}%`}
              </span>
              </span>
            </span>
          </div>
        );
      })}

      {proyeksi && (
        <div className="mt-3 rounded-md border border-ingat/25 bg-ingat-terang px-3 py-2 text-xs leading-relaxed">
          <span className="font-semibold text-ingat">Proyeksi s.d. Des 2026:</span>{" "}
          <span className="tabular font-medium">
            {angkaRingkas(proyeksi.proyeksiCapaian)}
          </span>{" "}
          bibit —{" "}
          <span className="tabular">
            {fpersen(
              proyeksi.target ? (proyeksi.proyeksiCapaian / proyeksi.target) * 100 : null,
            )}
          </span>{" "}
          dari target {angkaRingkas(proyeksi.target)}. Pembatas: kapasitas penyambungan,
          bukan armada (Lampiran B).
        </div>
      )}
    </div>
  );
}
