"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";

/**
 * Panel kanan halaman login: satu ruang, dua tampilan yang bisa ditukar —
 * form masuk dan rincian tahap.
 *
 * Ditukar, bukan ditumpuk. Sebelumnya kolom ini memuat tiga kartu putih
 * berurutan (identitas, form, galeri) sehingga tidak ada yang menonjol dan
 * halamannya terbaca seperti tumpukan widget. Dengan sakelar, tiap tampilan
 * mendapat seluruh ruang panel dan pengunjung memilih mana yang ia butuhkan.
 *
 * "Masuk" jadi tampilan awal karena operator membuka halaman ini setiap hari
 * dan hampir selalu untuk bekerja; pengunjung yang datang untuk melihat angka
 * cukup menekan sekali.
 *
 * Keduanya tetap TERPASANG dan hanya disembunyikan dengan `hidden`, bukan
 * dilepas dari pohon: melepasnya akan menghapus apa yang sudah diketik di
 * form begitu pengunjung mengintip rincian lalu kembali.
 */
export function PanelKanan({
  masuk,
  rincian,
}: {
  masuk: React.ReactNode;
  /** `null` bila angkanya gagal diambil — sakelarnya ikut tidak ditampilkan. */
  rincian: React.ReactNode | null;
}) {
  const [tab, setTab] = useState<"masuk" | "rincian">("masuk");

  // Tanpa rincian, sakelar hanya akan menawarkan satu pilihan yang tidak ada
  // isinya. Panel kembali menjadi form masuk polos, seperti sebelum halaman
  // ini punya angka sama sekali.
  if (!rincian) return <>{masuk}</>;

  const tombol = (nilai: "masuk" | "rincian", label: string) => (
    <button
      type="button"
      role="tab"
      aria-selected={tab === nilai}
      aria-controls={`panel-${nilai}`}
      id={`tab-${nilai}`}
      onClick={() => setTab(nilai)}
      className={cn(
        "rounded-md px-3 py-2 text-xs font-medium transition-colors",
        tab === nilai
          ? "bg-kertas text-tinta shadow-[0_1px_3px_rgba(16,24,40,.10)]"
          : "text-redup hover:text-tinta",
      )}
    >
      {label}
    </button>
  );

  return (
    <div>
      <div
        role="tablist"
        aria-label="Tampilan panel"
        className="mb-5 grid grid-cols-2 gap-1 rounded-lg bg-latar p-1"
      >
        {tombol("masuk", "Masuk")}
        {tombol("rincian", "Rincian tahap")}
      </div>

      <div
        role="tabpanel"
        id="panel-masuk"
        aria-labelledby="tab-masuk"
        hidden={tab !== "masuk"}
      >
        {masuk}
      </div>
      <div
        role="tabpanel"
        id="panel-rincian"
        aria-labelledby="tab-rincian"
        hidden={tab !== "rincian"}
      >
        {rincian}
      </div>
    </div>
  );
}
