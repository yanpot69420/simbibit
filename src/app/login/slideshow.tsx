"use client";

import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";

export type Slide = { src: string; alt: string };

const JEDA_MS = 6000;

/**
 * Slideshow foto lapangan sebagai latar panel kiri.
 *
 * Tiga hal yang ditangani di sini, dan semuanya bukan hiasan:
 *
 * 1. SLIDE DIMUAT SAAT DIBUTUHKAN. Keempat foto berjumlah 379 KB. Kalau
 *    semuanya dipasang sejak awal, pengunjung membayar seluruhnya hanya untuk
 *    melihat yang pertama — dan `loading="lazy"` tidak menolong karena semua
 *    slide secara teknis berada di dalam viewport, hanya beropasitas nol.
 *    Karena itu hanya slide sampai indeks TERJAUH yang pernah dicapai yang
 *    dipasang ke pohon; muat pertama halaman ini menarik satu foto saja.
 *
 * 2. HORMATI `prefers-reduced-motion`. Gambar yang berganti sendiri tiap enam
 *    detik adalah gerakan, dan sebagian orang menyetel sistemnya untuk
 *    menghindarinya. Setelan itu dibaca saat penghitung waktu hendak dipasang,
 *    bukan disimpan ke state — menyimpannya berarti menulis state dari dalam
 *    badan effect, yang ditolak aturan React Compiler dan memang menimbulkan
 *    render beruntun.
 *
 * 3. BERHENTI SAAT TAB TERSEMBUNYI. Tanpa itu penghitung waktu terus berjalan
 *    di tab yang tidak dilihat siapa pun, dan foto sudah berpindah entah ke
 *    mana saat pengunjung kembali.
 */
export function Slideshow({ slides }: { slides: Slide[] }) {
  const [aktif, setAktif] = useState(0);
  /** Indeks terjauh yang pernah dicapai; hanya sampai sini yang dipasang. */
  const [terjauh, setTerjauh] = useState(0);
  /** Dinaikkan saat tab kembali terlihat, untuk memasang ulang penghitung. */
  const [tanda, setTanda] = useState(0);

  useEffect(() => {
    const saatBerubah = () => setTanda((t) => t + 1);
    document.addEventListener("visibilitychange", saatBerubah);
    return () => document.removeEventListener("visibilitychange", saatBerubah);
  }, []);

  useEffect(() => {
    if (slides.length < 2) return;
    if (document.hidden) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const jam = setTimeout(() => {
      const berikut = (aktif + 1) % slides.length;
      setAktif(berikut);
      setTerjauh((m) => Math.max(m, berikut));
    }, JEDA_MS);
    return () => clearTimeout(jam);
  }, [aktif, tanda, slides.length]);

  const pilih = (i: number) => {
    setAktif(i);
    setTerjauh((m) => Math.max(m, i));
  };

  return (
    <>
      <div aria-hidden className="absolute inset-0 -z-10 bg-rimba">
        {slides.map((s, i) =>
          i <= terjauh ? (
            /* eslint-disable-next-line @next/next/no-img-element -- optimizer next/image dimatikan di next.config */
            <img
              key={s.src}
              src={s.src}
              alt=""
              className={cn(
                "absolute inset-0 h-full w-full object-cover transition-opacity duration-1000 motion-reduce:transition-none",
                i === aktif ? "opacity-100" : "opacity-0",
              )}
              // Slide pertama menentukan kesan pertama halaman; sisanya baru
              // dipasang setelah gilirannya, jadi tidak perlu diprioritaskan.
              fetchPriority={i === 0 ? "high" : "auto"}
              decoding="async"
            />
          ) : null,
        )}
      </div>

      {/*
        Titik penanda sekaligus kendali. Ditaruh di pojok kanan atas, jauh dari
        blok teks di bawah, supaya ia tidak pernah menutupi angka.
      */}
      {slides.length > 1 && (
        <div className="absolute top-5 right-5 z-10 flex gap-1.5 sm:top-6 sm:right-6">
          {slides.map((s, i) => (
            <button
              key={s.src}
              type="button"
              onClick={() => pilih(i)}
              aria-label={`Foto ${i + 1} dari ${slides.length}: ${s.alt}`}
              aria-current={i === aktif}
              className={cn(
                "h-1.5 rounded-full transition-all",
                i === aktif ? "w-5 bg-white" : "w-1.5 bg-white/45 hover:bg-white/70",
              )}
            />
          ))}
        </div>
      )}

      {/* Keterangan foto yang sedang tampil — pembaca layar ikut diberi tahu
          bahwa isinya berganti, tanpa memotong apa yang sedang dibacakan. */}
      <p aria-live="polite" className="sr-only">
        {slides[aktif]?.alt}
      </p>
    </>
  );
}
