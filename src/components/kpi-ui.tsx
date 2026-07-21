/**
 * Komponen tampilan KPI bersama — dipakai pratinjau laporan (#11),
 * dashboard KPI (#12), dan dashboard pemeriksa (#13).
 * Presentasional (tanpa "use client"); semua perhitungan datang dari lib/kpi.
 */

import * as React from "react";
import { angka } from "@/lib/utils";
import { cn } from "@/lib/utils";
import type { Corong } from "@/lib/kpi";

/** Persen bergaya Indonesia; "tidak tersedia" bila null (bukan 0%). */
export function fpersen(n: number | null | undefined): string {
  if (n === null || n === undefined) return "tidak tersedia";
  return `${n.toFixed(1).replace(".", ",")}%`;
}

type Nada = "utama" | "ingat" | "bahaya" | "netral";
const AKSEN: Record<Nada, string> = {
  utama: "text-utama",
  ingat: "text-ingat",
  bahaya: "text-bahaya",
  netral: "text-tinta",
};

/** Kartu angka besar (stat tile). */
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
    <div className="rounded-lg border border-garis bg-kertas px-4 py-3">
      <div className="text-xs text-redup">{label}</div>
      <div
        className={cn(
          "tabular mt-0.5 text-2xl font-semibold",
          takTersedia ? "text-redup italic" : AKSEN[nada],
        )}
      >
        {takTersedia ? "tidak tersedia" : nilai}
      </div>
      {ket && <div className="mt-0.5 text-xs text-redup">{ket}</div>}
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
 * Corong produksi. Bila `proyeksi` diberikan, ditampilkan garis proyeksi
 * capaian & target di bawah corong (dashboard #12).
 */
export function CorongProduksi({
  data,
  proyeksi,
}: {
  data: Corong;
  proyeksi?: { proyeksiCapaian: number; target: number; tersambungProyeksi: number };
}) {
  const maks = Math.max(data.populasi, 1);
  return (
    <div className="space-y-1.5">
      {NAMA_TAHAP_CORONG.map(([kunci, nama]) => {
        const n = data[kunci];
        const lebar = Math.max(0.5, (n / maks) * 100);
        return (
          <div key={kunci} className="flex items-center gap-2">
            <span className="w-32 shrink-0 text-xs text-redup">{nama}</span>
            <div className="h-5 flex-1 rounded bg-latar">
              <div
                className="flex h-5 items-center rounded bg-utama px-1.5"
                style={{ width: `${lebar}%` }}
                title={angka(n)}
              />
            </div>
            <span className="tabular w-20 shrink-0 text-right text-xs font-medium">
              {angka(n)}
            </span>
          </div>
        );
      })}

      {proyeksi && (
        <div className="mt-3 rounded border border-ingat/30 bg-ingat-terang px-3 py-2 text-xs">
          <span className="font-medium text-ingat">Proyeksi capaian s.d. Des 2026:</span>{" "}
          ±{angka(proyeksi.proyeksiCapaian)} bibit ·{" "}
          <span className="text-redup">
            {fpersen(proyeksi.target ? (proyeksi.proyeksiCapaian / proyeksi.target) * 100 : null)}{" "}
            dari target {angka(proyeksi.target)}. Pembatas: kapasitas penyambungan (Lampiran B).
          </span>
        </div>
      )}
    </div>
  );
}
