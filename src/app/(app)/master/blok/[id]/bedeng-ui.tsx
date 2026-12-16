"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import {
  tambahBedeng,
  hapusBedeng,
  hapusBedengMassal,
  ubahAktifBedeng,
  type HasilTambahBedeng,
  type HasilHapusBedeng,
  type HasilHapusMassal,
} from "../../../blok/actions";
import { Bidang, Isian, Pesan, Tombol } from "@/components/ui";
import { useAksiKabar } from "@/components/kabar";
import { FormAksi } from "@/components/form-aksi";

const awalTambah: HasilTambahBedeng = {};
const awalHapus: HasilHapusBedeng = {};
const awalMassal: HasilHapusMassal = {};

/** Perkiraan tinggi menu aksi bedeng (dua tombol + padding) untuk memilih arah buka. */
const TINGGI_MENU = 96;

type PosisiMenu = { right: number; top?: number; bottom?: number };

/**
 * Tambah bedeng untuk SATU blok — tanpa pilihan blok, karena konteksnya sudah
 * ditentukan halaman ini. Dukungan rentang dipertahankan: yang dibutuhkan
 * operator biasanya bukan "tambah satu", melainkan "blok ini ternyata 42,
 * tambahkan 39–42".
 */
export function FormTambahBedeng({
  blokId,
  kodeBlok,
}: {
  blokId: number;
  kodeBlok: string;
}) {
  const [hasil, aksi, kirim] = useActionState(
    useAksiKabar(tambahBedeng, { galatInline: true }),
    awalTambah,
  );
  const [rentang, setRentang] = useState(false);

  return (
    <form action={aksi} className="space-y-3">
      <input type="hidden" name="blokId" value={blokId} />

      <div className="grid gap-3 sm:grid-cols-2">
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
        Nomor kartu dibuat otomatis: <b>KB-{kodeBlok}-07</b> untuk nomor 07.
        Nomor yang sudah ada dilewati, bukan menggagalkan seluruh rentang.
      </p>

      {hasil.galat && <Pesan nada="bahaya">{hasil.galat}</Pesan>}
      {hasil.peringatan && <Pesan nada="ingat">{hasil.peringatan}</Pesan>}

      <Tombol varian="utama" type="submit" disabled={kirim}>
        {kirim ? "Menyimpan…" : "Tambah bedeng"}
      </Tombol>
    </form>
  );
}

/**
 * Ringkas daftar nomor menjadi rentang terbaca: ["25","26","27","30"] jadi
 * "25–27, 30". Daftar 14 nomor berderet lebih cepat dipahami sebagai satu
 * rentang daripada sebagai empat belas angka.
 */
function ringkasRentang(nomor: string[]): string {
  const angka = [...nomor].map(Number).filter(Number.isFinite).sort((a, b) => a - b);
  if (angka.length === 0) return "";

  const bagian: string[] = [];
  let mulai = angka[0];
  let akhir = angka[0];
  for (const n of angka.slice(1)) {
    if (n === akhir + 1) {
      akhir = n;
      continue;
    }
    bagian.push(mulai === akhir ? `${mulai}` : `${mulai}–${akhir}`);
    mulai = akhir = n;
  }
  bagian.push(mulai === akhir ? `${mulai}` : `${mulai}–${akhir}`);
  return bagian.join(", ");
}

/**
 * Hapus beberapa bedeng sekaligus lewat rentang nomor.
 *
 * Ada karena pembersihan setelah import baseline bukan pekerjaan satu-dua
 * baris: seed memakai pembagian sementara 6x38 + 2x37, dan blok yang di
 * lapangan ternyata lebih pendek meninggalkan belasan bedeng placeholder
 * sekaligus. Menghapusnya satu per satu berarti puluhan klik untuk satu
 * pekerjaan yang sama.
 *
 * Nomor yang boleh dihapus disebutkan DI DEPAN dan isian sudah terisi
 * seadanya, mengikuti pola ZonaHapusBlok: operator tahu hasilnya sebelum
 * menekan, bukan setelah ditolak.
 */
export function FormHapusBedengMassal({
  blokId,
  kodeBlok,
  nomorBolehHapus,
}: {
  blokId: number;
  kodeBlok: string;
  /** Nomor bedeng di blok ini yang belum menyentuh data apa pun. */
  nomorBolehHapus: string[];
}) {
  const [hasil, aksi, kirim] = useActionState(
    useAksiKabar(hapusBedengMassal, { galatInline: true }),
    awalMassal,
  );

  /*
   * Pesan hasil dirender di KEDUA cabang, bukan hanya di dalam form.
   *
   * Penghapusan yang berhasil sepenuhnya mengosongkan daftar yang boleh
   * dihapus, sehingga komponen berpindah ke cabang "tidak ada yang bisa
   * dihapus" — dan bila pesannya hanya ada di dalam form, laporan "5 bedeng
   * dihapus, 3 ditahan karena..." lenyap tepat pada saat operator paling
   * membutuhkannya. Daftar yang ditahan beserta alasannya justru satu-satunya
   * keluaran yang tidak bisa dibaca ulang dari layar.
   */
  const pesanHasil = (
    <>
      {hasil.galat && <Pesan nada="bahaya">{hasil.galat}</Pesan>}
      {hasil.peringatan && <Pesan nada="ingat">{hasil.peringatan}</Pesan>}
    </>
  );

  if (nomorBolehHapus.length === 0) {
    return (
      <div className="space-y-3">
        {pesanHasil}
        <p className="text-xs text-redup">
          Semua bedeng di blok ini sudah punya data, jadi tidak ada yang bisa
          dihapus. Bedeng yang tidak dipakai lagi bisa <b>dinonaktifkan</b> lewat
          tabel di atas — datanya tetap terbaca dan tetap dihitung di laporan.
        </p>
      </div>
    );
  }

  const angka = nomorBolehHapus.map(Number).filter(Number.isFinite);
  const min = Math.min(...angka);
  const maks = Math.max(...angka);

  return (
    <form
      action={aksi}
      className="space-y-3"
      onSubmit={(e) => {
        const f = new FormData(e.currentTarget);
        const d = f.get("dari");
        const s = f.get("sampai");
        if (
          !confirm(
            `Hapus bedeng ${kodeBlok}-${d} sampai ${kodeBlok}-${s}?\n\n` +
              `Bedeng yang sudah punya data akan dilewati, bukan dihapus. ` +
              `Sisanya hilang permanen dan tidak bisa dibatalkan.`,
          )
        ) {
          e.preventDefault();
        }
      }}
    >
      <input type="hidden" name="blokId" value={blokId} />

      <p className="text-xs text-redup">
        Belum menyentuh data apa pun, jadi boleh dihapus:{" "}
        <b>{ringkasRentang(nomorBolehHapus)}</b> ({nomorBolehHapus.length} bedeng).
      </p>

      <div className="grid gap-3 sm:grid-cols-2">
        <Bidang label="Dari nomor" wajib>
          <Isian name="dari" type="number" min={1} max={999} defaultValue={min} required />
        </Bidang>
        <Bidang label="Sampai nomor" wajib hint="Maksimal 100 sekali hapus.">
          <Isian name="sampai" type="number" min={1} max={999} defaultValue={maks} required />
        </Bidang>
      </div>

      {pesanHasil}

      <Tombol varian="bahaya" type="submit" disabled={kirim}>
        {kirim ? "Menghapus…" : "Hapus bedeng pada rentang ini"}
      </Tombol>
    </form>
  );
}

/**
 * Aksi per bedeng, disembunyikan di balik menu.
 *
 * Sebelumnya tiap baris memajang tombol teks penuh, sehingga kolom Aksi
 * melebar jadi 369 px — 38% lebar tabel — untuk satu tombol yang berulang 38
 * kali, dan halaman memuat 38 tombol "Nonaktifkan" yang identik. Isi tabel
 * jadi terdesak oleh kontrol yang jarang dipakai. Menu meringkasnya jadi satu
 * ikon, tanpa mengubah penjagaan apa pun.
 *
 * Tombol Hapus tetap hanya MUNCUL bila bedeng itu memang boleh dihapus —
 * jumlah rujukannya sudah dihitung server saat merender halaman. Menawarkan
 * tombol yang pasti ditolak adalah kesalahan versi sebelumnya. Server tetap
 * memeriksa ulang: data bisa saja masuk di antara render dan klik.
 */
export function AksiBedeng({
  id,
  label,
  aktif,
  terpakai,
}: {
  id: number;
  label: string;
  aktif: boolean;
  terpakai: number;
}) {
  const [hasil, aksi, kirim] = useActionState(
    useAksiKabar(hapusBedeng, { galatInline: true }),
    awalHapus,
  );
  const tombolRef = useRef<HTMLButtonElement>(null);
  /**
   * Posisi menu dalam koordinat LAYAR, bukan relatif ke sel.
   *
   * Menu dulu `absolute` di dalam sel tabel, dan tabelnya dibungkus wadah
   * `overflow-x-auto` (lihat `Tabel`). Wadah bergulir memotong apa pun yang
   * keluar dari batasnya, jadi menu baris-baris terakhir terpotong: tombol
   * "Nonaktifkan"/"Hapus" tidak terlihat, dan klik di tempatnya justru
   * mengenai latar penutup. Dengan `fixed`, menu lepas dari wadah itu; ia
   * dibuka ke atas bila ruang di bawah tombol tidak cukup.
   */
  const [posisi, setPosisi] = useState<PosisiMenu | null>(null);
  const buka = posisi !== null;
  const tutup = () => setPosisi(null);

  function alihkan() {
    if (buka) return tutup();
    const r = tombolRef.current?.getBoundingClientRect();
    if (!r) return;
    const kanan = window.innerWidth - r.right;
    setPosisi(
      window.innerHeight - r.bottom >= TINGGI_MENU + 8
        ? { right: kanan, top: r.bottom + 4 }
        : { right: kanan, bottom: window.innerHeight - r.top + 4 },
    );
  }

  // Posisi `fixed` tidak ikut bergulir bersama barisnya, jadi menu ditutup
  // begitu halaman atau tabel digulir maupun jendela diubah ukurannya.
  useEffect(() => {
    if (!buka) return;
    const tutupMenu = () => setPosisi(null);
    const tombolEsc = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setPosisi(null);
      tombolRef.current?.focus();
    };
    window.addEventListener("scroll", tutupMenu, true);
    window.addEventListener("resize", tutupMenu);
    window.addEventListener("keydown", tombolEsc);
    return () => {
      window.removeEventListener("scroll", tutupMenu, true);
      window.removeEventListener("resize", tutupMenu);
      window.removeEventListener("keydown", tombolEsc);
    };
  }, [buka]);

  return (
    <div className="relative space-y-1.5">
      <Tombol
        ref={tombolRef}
        varian="halus"
        type="button"
        className="px-2 text-xs"
        aria-label={`Aksi untuk bedeng ${label}`}
        aria-expanded={buka}
        onClick={alihkan}
      >
        ⋯
      </Tombol>

      {posisi && (
        <>
          {/* Latar penutup: satu klik di mana pun menutup menu, tanpa perlu
              pendengar global yang harus dibersihkan sendiri. */}
          <button
            type="button"
            aria-hidden
            tabIndex={-1}
            className="fixed inset-0 z-30 cursor-default"
            onClick={tutup}
          />
          <div
            style={posisi}
            className="fixed z-40 flex min-w-[9rem] flex-col items-stretch gap-1 rounded-md border border-garis bg-kertas p-1 shadow-lg"
          >
            <FormAksi
              action={ubahAktifBedeng}
              onSubmit={tutup}
              nilai={{ id, aktif: String(!aktif) }}
              label={aktif ? "Nonaktifkan" : "Aktifkan"}
              kelasTombol="w-full justify-start text-xs"
            />

            {terpakai === 0 ? (
              <form
                action={aksi}
                onSubmit={(e) => {
                  if (!confirm(`Hapus bedeng ${label}?`)) {
                    e.preventDefault();
                    return;
                  }
                  tutup();
                }}
              >
                <input type="hidden" name="id" value={id} />
                <Tombol
                  varian="halus"
                  type="submit"
                  className="w-full justify-start text-xs text-bahaya"
                  disabled={kirim}
                >
                  {kirim ? "Menghapus…" : "Hapus"}
                </Tombol>
              </form>
            ) : (
              <span
                className="px-2 py-1 text-xs text-samar"
                title={`Sudah punya ${terpakai} data produksi — hanya bisa dinonaktifkan.`}
              >
                Tidak bisa dihapus — sudah terpakai
              </span>
            )}
          </div>
        </>
      )}

      {hasil.galat && <Pesan nada="ingat" className="text-xs">{hasil.galat}</Pesan>}
    </div>
  );
}
