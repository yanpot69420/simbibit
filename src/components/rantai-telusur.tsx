/**
 * Rantai ketertelusuran untuk BPSB: benih diterima → populasi awal → disambung
 * → monitoring → lolos seleksi → label BPSB → tersalur.
 *
 * Yang ditanyakan auditor mutu bukan "berapa banyak", melainkan "di titik mana
 * jejaknya terputus". Karena itu tiap mata rantai punya tiga keadaan:
 *   ada    — tercatat;
 *   kosong — tahap sesudahnya sudah berisi tetapi tahap ini tidak punya
 *            catatan (jejak terputus; ditandai ikon + kata, bukan warna saja);
 *   belum  — memang belum sampai ke tahap ini (bukan kekurangan data).
 */

import { ChevronRight, TriangleAlert } from "lucide-react";
import { cn } from "@/lib/utils";

export type MataRantai = {
  label: string;
  nilai: string;
  ket: string;
  keadaan: "ada" | "kosong" | "belum";
};

export function RantaiTelusur({ rantai }: { rantai: MataRantai[] }) {
  return (
    <ol className="grid grid-cols-2 gap-2 sm:grid-cols-4 xl:flex xl:items-stretch xl:gap-1">
      {rantai.map((m, i) => (
        <li key={m.label} className="flex min-w-0 items-stretch xl:flex-1">
          <div
            className={cn(
              "flex min-w-0 flex-1 flex-col rounded-md border px-2.5 py-2",
              m.keadaan === "kosong"
                ? "border-ingat/35 bg-ingat-terang"
                : m.keadaan === "belum"
                  ? "border-dashed border-garis-kuat bg-latar/60"
                  : "border-garis bg-kertas",
            )}
          >
            <span className="text-[11px] font-medium text-redup">
              <span className="tabular mr-1 text-samar">{i + 1}.</span>
              {m.label}
            </span>
            <span
              className={cn(
                "tabular mt-0.5 text-base font-semibold leading-tight",
                m.keadaan === "kosong" ? "text-ingat" : m.keadaan === "belum" ? "text-redup" : "text-tinta",
              )}
            >
              {m.nilai}
            </span>
            <span
              className={cn(
                "mt-0.5 flex items-start gap-1 text-[11px] leading-snug",
                m.keadaan === "kosong" ? "font-medium text-ingat" : "text-samar",
              )}
            >
              {m.keadaan === "kosong" && <TriangleAlert className="mt-px size-3 shrink-0" aria-hidden />}
              {m.ket}
            </span>
          </div>
          {i < rantai.length - 1 && (
            <ChevronRight className="hidden size-4 shrink-0 self-center text-samar xl:block" aria-hidden />
          )}
        </li>
      ))}
    </ol>
  );
}
