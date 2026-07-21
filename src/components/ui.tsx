/**
 * Kit UI ringkas. Ditulis sendiri alih-alih menarik pustaka komponen penuh:
 * aplikasi ini hanya butuh form, tabel, dan kartu — dan komponen yang bisa
 * dibaca utuh dalam satu berkas lebih mudah dirawat setelah serah terima.
 *
 * Kepadatan (padat/lapang) diatur lewat variabel CSS yang diwarisi dari
 * pembungkus halaman, bukan lewat prop di tiap komponen. Dengan begitu satu
 * kelas di halaman mengubah seluruh isinya sekaligus (lihat globals.css).
 */

import * as React from "react";
import Link from "next/link";
import { cn } from "@/lib/utils";

/* ------------------------------- Tombol ------------------------------- */

type VarianTombol = "utama" | "biasa" | "bahaya" | "halus";

const GAYA_TOMBOL: Record<VarianTombol, string> = {
  utama:
    "bg-utama text-white border-utama hover:bg-utama-gelap hover:border-utama-gelap shadow-[0_1px_2px_rgba(0,0,0,.08)]",
  biasa:
    "bg-kertas text-tinta border-garis hover:bg-latar hover:border-garis-kuat",
  bahaya: "bg-bahaya text-white border-bahaya hover:brightness-110",
  halus: "bg-transparent text-redup border-transparent hover:bg-latar hover:text-tinta",
};

const DASAR_TOMBOL =
  "inline-flex items-center justify-center gap-1.5 rounded-md border px-3 py-1.5 text-sm font-medium transition-colors disabled:opacity-50 disabled:pointer-events-none";

export function Tombol({
  varian = "biasa",
  className,
  ...props
}: React.ComponentProps<"button"> & { varian?: VarianTombol }) {
  return (
    <button {...props} className={cn(DASAR_TOMBOL, GAYA_TOMBOL[varian], className)} />
  );
}

export function TautanTombol({
  varian = "biasa",
  className,
  ...props
}: React.ComponentProps<typeof Link> & { varian?: VarianTombol }) {
  return <Link {...props} className={cn(DASAR_TOMBOL, GAYA_TOMBOL[varian], className)} />;
}

/* -------------------------------- Form -------------------------------- */

const DASAR_ISIAN =
  "w-full rounded-md border border-garis bg-kertas px-2.5 py-1.5 text-sm placeholder:text-samar disabled:bg-latar focus:border-utama";

export function Isian({ className, ...props }: React.ComponentProps<"input">) {
  return <input {...props} className={cn(DASAR_ISIAN, "tabular", className)} />;
}

export function Pilihan({
  className,
  children,
  ...props
}: React.ComponentProps<"select">) {
  return (
    <select {...props} className={cn(DASAR_ISIAN, className)}>
      {children}
    </select>
  );
}

export function AreaTeks({ className, ...props }: React.ComponentProps<"textarea">) {
  return <textarea {...props} className={cn(DASAR_ISIAN, className)} />;
}

/** Label + isian + pesan galat, tata letak seragam untuk semua form. */
export function Bidang({
  label,
  hint,
  galat,
  wajib,
  children,
  className,
}: {
  label: string;
  hint?: string;
  galat?: string;
  wajib?: boolean;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <label className={cn("block", className)}>
      <span className="mb-1 block text-xs font-medium text-redup">
        {label}
        {wajib && <span className="text-bahaya"> *</span>}
      </span>
      {children}
      {hint && !galat && <span className="mt-1 block text-xs text-samar">{hint}</span>}
      {galat && <span className="mt-1 block text-xs text-bahaya">{galat}</span>}
    </label>
  );
}

/* -------------------------------- Kartu ------------------------------- */

export function Kartu({
  judul,
  aksi,
  ket,
  children,
  className,
  padat,
}: {
  judul?: React.ReactNode;
  aksi?: React.ReactNode;
  /** Keterangan singkat di bawah judul — menggantikan paragraf abu-abu di badan kartu. */
  ket?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  /** Hilangkan padding badan, mis. saat isinya tabel penuh lebar. */
  padat?: boolean;
}) {
  return (
    <section
      className={cn(
        "rounded-lg border border-garis bg-kertas shadow-[0_1px_2px_rgba(16,24,40,.04)]",
        className,
      )}
    >
      {(judul || aksi) && (
        <header className="flex items-start justify-between gap-3 border-b border-garis px-[var(--kartu-p)] py-2.5">
          <div className="min-w-0">
            <h2 className="text-sm font-semibold tracking-tight">{judul}</h2>
            {ket && <p className="mt-0.5 text-xs text-redup">{ket}</p>}
          </div>
          {aksi && <div className="shrink-0">{aksi}</div>}
        </header>
      )}
      <div className={padat ? "" : "p-[var(--kartu-p)]"}>{children}</div>
    </section>
  );
}

/* -------------------------------- Tabel ------------------------------- */

/**
 * `responsif` mengubah tiap baris menjadi kartu bertumpuk di layar sempit
 * (lihat globals.css). Bersifat OPT-IN: tabel yang selnya belum diberi
 * `label` tetap memakai geser horizontal seperti sebelumnya, sehingga
 * halaman lama tidak berubah perilakunya tanpa sengaja.
 */
export function Tabel({
  children,
  className,
  responsif,
}: {
  children: React.ReactNode;
  className?: string;
  responsif?: boolean;
}) {
  return (
    // overflow-x-auto tetap dipasang walau responsif: di atas breakpoint
    // tabelnya kembali jadi tabel biasa, dan tanpa pembungkus ini tabel lebar
    // mendorong seluruh halaman sehingga muncul geser horizontal di body.
    <div className="overflow-x-auto">
      <table
        className={cn(
          "w-full border-collapse text-sm",
          responsif && "responsif",
          className,
        )}
      >
        {children}
      </table>
    </div>
  );
}

export function Th({ className, ...props }: React.ComponentProps<"th">) {
  return (
    <th
      {...props}
      className={cn(
        "border-b border-garis px-[var(--sel-x)] py-[var(--sel-y)] text-left text-[11px] font-semibold uppercase tracking-wide text-redup",
        className,
      )}
    />
  );
}

/** `label` mengisi data-label, dipakai tampilan kartu di layar sempit. */
export function Td({
  className,
  label,
  ...props
}: React.ComponentProps<"td"> & { label?: string }) {
  return (
    <td
      {...props}
      data-label={label}
      className={cn(
        "border-b border-garis/60 px-[var(--sel-x)] py-[var(--sel-y)]",
        className,
      )}
    />
  );
}

/** Baris tabel dengan sorotan bergantian saat disorot kursor. */
export function Tr({ className, ...props }: React.ComponentProps<"tr">) {
  return <tr {...props} className={cn("hover:bg-latar/60", className)} />;
}

/* -------------------------------- Lencana ----------------------------- */

type NadaLencana = "netral" | "utama" | "baik" | "bahaya" | "ingat";

const GAYA_LENCANA: Record<NadaLencana, string> = {
  netral: "bg-netral-terang text-redup border-garis",
  utama: "bg-utama-terang text-utama border-utama/25",
  baik: "bg-baik-terang text-baik border-baik/25",
  bahaya: "bg-bahaya-terang text-bahaya border-bahaya/25",
  ingat: "bg-ingat-terang text-ingat border-ingat/25",
};

export function Lencana({
  nada = "netral",
  children,
  className,
}: {
  nada?: NadaLencana;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded border px-1.5 py-0.5 text-[11px] font-medium whitespace-nowrap",
        GAYA_LENCANA[nada],
        className,
      )}
    >
      {children}
    </span>
  );
}

/* ------------------------------- Pesan -------------------------------- */

export function Pesan({
  nada = "netral",
  children,
  className,
}: {
  nada?: NadaLencana;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("rounded-md border px-3 py-2 text-sm", GAYA_LENCANA[nada], className)}>
      {children}
    </div>
  );
}

export function Kosong({ children }: { children: React.ReactNode }) {
  return (
    <p className="rounded-md border border-dashed border-garis py-7 text-center text-sm text-samar">
      {children}
    </p>
  );
}

/* ------------------------------ Judul halaman ------------------------- */

/** Kepala halaman seragam: judul, keterangan, dan aksi di kanan. */
export function JudulHalaman({
  judul,
  ket,
  aksi,
  kembali,
}: {
  judul: React.ReactNode;
  ket?: React.ReactNode;
  aksi?: React.ReactNode;
  kembali?: { href: string; label: string };
}) {
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        {kembali && (
          <Link
            href={kembali.href}
            className="mb-1 inline-block text-xs text-redup hover:text-utama hover:underline"
          >
            ← {kembali.label}
          </Link>
        )}
        <h1 className="flex flex-wrap items-center gap-2 text-lg font-semibold tracking-tight">
          {judul}
        </h1>
        {ket && <p className="mt-0.5 max-w-3xl text-xs text-redup">{ket}</p>}
      </div>
      {aksi && <div className="flex flex-wrap gap-2">{aksi}</div>}
    </div>
  );
}
