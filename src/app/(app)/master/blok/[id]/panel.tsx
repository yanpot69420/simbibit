"use client";

import { useState } from "react";
import { Tombol } from "@/components/ui";

/**
 * Bagian yang tertutup secara bawaan dan dibuka lewat tombol.
 *
 * Halaman kelola blok sebelumnya menumpuk lima kartu setara ke bawah: 450 px
 * form sebelum satu bedeng pun terlihat, dan dua zona berbahaya terdampar 3,4
 * layar di bawah tabel 38 baris — ditemukan tidak sengaja saat mencari hal
 * lain. Yang dikerjakan hampir setiap kali halaman ini dibuka adalah MELIHAT
 * bedeng; mengubah identitas blok dan menghapus adalah tindakan langka. Yang
 * langka disimpan tertutup, yang sering dibiarkan terbuka.
 */
export function Panel({
  judul,
  ket,
  labelBuka,
  nada = "biasa",
  children,
}: {
  judul: string;
  ket?: string;
  labelBuka?: string;
  /** `bahaya` memberi bingkai merah — dipakai zona hapus. */
  nada?: "biasa" | "bahaya";
  children: React.ReactNode;
}) {
  const [buka, setBuka] = useState(false);
  const bahaya = nada === "bahaya";

  return (
    <section
      className={
        bahaya
          ? "rounded-lg border border-bahaya/30 bg-bahaya-terang/40"
          : "rounded-lg border border-garis bg-kertas shadow-[0_1px_2px_rgba(16,24,40,.04)]"
      }
    >
      <header className="flex items-start justify-between gap-3 px-[var(--kartu-p)] py-2.5">
        <div className="min-w-0">
          <h2
            className={
              bahaya
                ? "text-sm font-semibold tracking-tight text-bahaya"
                : "text-sm font-semibold tracking-tight"
            }
          >
            {judul}
          </h2>
          {ket && <p className="mt-0.5 text-xs text-redup">{ket}</p>}
        </div>
        <Tombol
          varian="halus"
          type="button"
          className={bahaya ? "shrink-0 text-xs text-bahaya" : "shrink-0 text-xs"}
          onClick={() => setBuka((v) => !v)}
          aria-expanded={buka}
        >
          {buka ? "Tutup" : (labelBuka ?? "Buka")}
        </Tombol>
      </header>

      {buka && (
        <div className="border-t border-garis/60 px-[var(--kartu-p)] py-3">
          {children}
        </div>
      )}
    </section>
  );
}
