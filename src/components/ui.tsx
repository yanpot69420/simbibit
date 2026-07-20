/**
 * Kit UI ringkas. Ditulis sendiri alih-alih menarik pustaka komponen penuh:
 * aplikasi ini hanya butuh form, tabel, dan kartu — dan komponen yang bisa
 * dibaca utuh dalam satu berkas lebih mudah dirawat setelah serah terima.
 */

import * as React from "react";
import Link from "next/link";
import { cn } from "@/lib/utils";

/* ------------------------------- Tombol ------------------------------- */

type VarianTombol = "utama" | "biasa" | "bahaya" | "halus";

const GAYA_TOMBOL: Record<VarianTombol, string> = {
  utama: "bg-utama text-white hover:bg-utama/90 border-utama",
  biasa: "bg-kertas text-tinta hover:bg-latar border-garis",
  bahaya: "bg-bahaya text-white hover:bg-bahaya/90 border-bahaya",
  halus: "bg-transparent text-redup hover:bg-latar border-transparent",
};

const DASAR_TOMBOL =
  "inline-flex items-center justify-center gap-2 rounded border px-3 py-1.5 text-sm font-medium transition-colors disabled:opacity-50 disabled:pointer-events-none";

export function Tombol({
  varian = "biasa",
  className,
  ...props
}: React.ComponentProps<"button"> & { varian?: VarianTombol }) {
  return (
    <button
      {...props}
      className={cn(DASAR_TOMBOL, GAYA_TOMBOL[varian], className)}
    />
  );
}

export function TautanTombol({
  varian = "biasa",
  className,
  ...props
}: React.ComponentProps<typeof Link> & { varian?: VarianTombol }) {
  return (
    <Link
      {...props}
      className={cn(DASAR_TOMBOL, GAYA_TOMBOL[varian], className)}
    />
  );
}

/* -------------------------------- Form -------------------------------- */

const DASAR_ISIAN =
  "w-full rounded border border-garis bg-kertas px-2.5 py-1.5 text-sm placeholder:text-redup/60 disabled:bg-latar";

export function Isian({
  className,
  ...props
}: React.ComponentProps<"input">) {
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

export function AreaTeks({
  className,
  ...props
}: React.ComponentProps<"textarea">) {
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
      {hint && !galat && (
        <span className="mt-1 block text-xs text-redup">{hint}</span>
      )}
      {galat && (
        <span className="mt-1 block text-xs text-bahaya">{galat}</span>
      )}
    </label>
  );
}

/* -------------------------------- Kartu ------------------------------- */

export function Kartu({
  judul,
  aksi,
  children,
  className,
}: {
  judul?: React.ReactNode;
  aksi?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section
      className={cn(
        "rounded-lg border border-garis bg-kertas shadow-[0_1px_2px_rgba(0,0,0,.04)]",
        className,
      )}
    >
      {(judul || aksi) && (
        <header className="flex items-center justify-between gap-3 border-b border-garis px-4 py-2.5">
          <h2 className="text-sm font-semibold">{judul}</h2>
          {aksi}
        </header>
      )}
      <div className="p-4">{children}</div>
    </section>
  );
}

/* -------------------------------- Tabel ------------------------------- */

export function Tabel({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div className="overflow-x-auto">
      <table className={cn("w-full border-collapse text-sm", className)}>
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
        "border-b border-garis px-2.5 py-2 text-left text-xs font-semibold text-redup",
        className,
      )}
    />
  );
}

export function Td({ className, ...props }: React.ComponentProps<"td">) {
  return (
    <td
      {...props}
      className={cn("border-b border-garis/70 px-2.5 py-1.5", className)}
    />
  );
}

/* -------------------------------- Lencana ----------------------------- */

type NadaLencana = "netral" | "utama" | "bahaya" | "ingat";

const GAYA_LENCANA: Record<NadaLencana, string> = {
  netral: "bg-latar text-redup border-garis",
  utama: "bg-utama-terang text-utama border-utama/25",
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
        "inline-flex items-center rounded border px-1.5 py-0.5 text-xs font-medium whitespace-nowrap",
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
    <div
      className={cn(
        "rounded border px-3 py-2 text-sm",
        GAYA_LENCANA[nada],
        className,
      )}
    >
      {children}
    </div>
  );
}

export function Kosong({ children }: { children: React.ReactNode }) {
  return (
    <p className="py-8 text-center text-sm text-redup">{children}</p>
  );
}
