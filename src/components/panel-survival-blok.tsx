"use client";

/**
 * Panel kecil survival per blok — satu panel per blok, skala SAMA di semua
 * panel, supaya kecepatan menurun bisa dibandingkan sekilas.
 *
 * Tiap panel menggambar blok itu sendiri dengan tegas dan blok lain sebagai
 * garis abu-abu tipis di belakangnya: pembanding tanpa legenda dan tanpa
 * sebelas warna. Blok yang sedang dibuka di halaman diberi bingkai.
 *
 * Teks sengaja berada di HTML, bukan di SVG: SVG-nya meregang mengikuti lebar
 * panel (`preserveAspectRatio="none"`), dan teks di dalamnya akan ikut gepeng.
 * Garis memakai `vector-effect: non-scaling-stroke` agar tebalnya tetap 2 px.
 */

import { useState } from "react";
import { TautanTerjaga as Link } from "@/components/penjaga-navigasi";
import { cn } from "@/lib/utils";
import { labelBatas, persenSatu } from "@/lib/survival";

export type SeriBlok = {
  kode: string;
  label: string;
  href: string;
  disemai: number;
  tanggalSemai: string;
  langkah: [string, number][];
};

const BULAN = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
const hari = (s: string) => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10));
const keTanggal = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const tglPendek = (s: string) => `${+s.slice(8, 10)} ${BULAN[+s.slice(5, 7) - 1]} ${s.slice(2, 4)}`;

/** Persen hidup blok pada tanggal t (kematian s.d. t). */
function persenPada(s: SeriBlok, t: string) {
  let mati = 0;
  for (const [tg, kum] of s.langkah) {
    if (tg > t) break;
    mati = kum;
  }
  return ((s.disemai - mati) / s.disemai) * 100;
}

const W = 200;
const H = 90;

export function PanelSurvivalBlok({
  seri,
  aktif,
  sampai,
  target,
}: {
  seri: SeriBlok[];
  /** Kode blok yang sedang dibuka di halaman. */
  aktif: string | null;
  /** Ujung sumbu waktu — hari ini dari server. */
  sampai: string;
  target: number;
}) {
  const [sorot, setSorot] = useState<{ kode: string; t: string } | null>(null);

  const t0 = Math.min(...seri.map((s) => hari(s.tanggalSemai)));
  const t1 = Math.max(hari(sampai), t0 + 86400000);
  const akhir = seri.map((s) => persenPada(s, sampai));
  // Sumbu Y bersama: 100% di atas, di bawah survival terendah dan target.
  const yMin = Math.max(0, Math.floor(Math.min(target, ...akhir)) - 2);
  const x = (s: string) => ((hari(s) - t0) / (t1 - t0)) * W;
  const y = (p: number) => ((100 - p) / (100 - yMin)) * H;

  const jalur = (s: SeriBlok) => {
    let d = `M${x(s.tanggalSemai)},${y(100)}`;
    for (const [tg, kum] of s.langkah) {
      if (tg > sampai) break;
      d += ` H${x(tg)} V${y(((s.disemai - kum) / s.disemai) * 100)}`;
    }
    return d + ` H${x(sampai)}`;
  };
  const jalurSemua = seri.map(jalur);

  return (
    <div className="space-y-2">
      <ul className="grid gap-2 [grid-template-columns:repeat(auto-fill,minmax(8.5rem,1fr))]">
        {seri.map((s, i) => {
          const persen = akhir[i];
          const kurang = persen < target;
          const disorot = sorot?.kode === s.kode ? sorot : null;
          const nilaiSorot = disorot ? persenPada(s, disorot.t) : null;
          return (
            <li key={s.kode}>
              <Link
                href={s.href}
                aria-label={`${s.label}: survival ${persenSatu(persen)}% per ${tglPendek(sampai)}`}
                className={cn(
                  "block rounded-md border bg-kertas p-2 hover:border-garis-kuat",
                  s.kode === aktif ? "border-utama ring-1 ring-utama" : "border-garis",
                )}
              >
                <div className="flex items-baseline justify-between gap-2 text-xs">
                  <span className="truncate font-medium">{s.label}</span>
                  <span className={cn("tabular font-semibold", kurang ? "text-bahaya" : "text-tinta")}>
                    {persenSatu(nilaiSorot ?? persen)}%
                  </span>
                </div>
                <div
                  className="relative mt-1"
                  onPointerMove={(e) => {
                    const r = e.currentTarget.getBoundingClientRect();
                    const f = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
                    setSorot({ kode: s.kode, t: keTanggal(t0 + f * (t1 - t0)) });
                  }}
                  onPointerLeave={() => setSorot(null)}
                >
                  <svg
                    viewBox={`0 -2 ${W} ${H + 4}`}
                    preserveAspectRatio="none"
                    className="block h-20 w-full"
                    aria-hidden
                  >
                    <line x1={0} x2={W} y1={y(100)} y2={y(100)} stroke="#e3e8e5" vectorEffect="non-scaling-stroke" />
                    <line
                      x1={0} x2={W} y1={y(target)} y2={y(target)}
                      stroke="#a3231d" strokeDasharray="4 3" vectorEffect="non-scaling-stroke"
                    />
                    {jalurSemua.map((d, j) =>
                      j === i ? null : (
                        <path key={j} d={d} fill="none" stroke="#c9d2cc" strokeWidth={1} vectorEffect="non-scaling-stroke" />
                      ),
                    )}
                    <path d={jalurSemua[i]} fill="none" stroke="#15653a" strokeWidth={2} vectorEffect="non-scaling-stroke" />
                    {disorot && (
                      <line
                        x1={x(disorot.t)} x2={x(disorot.t)} y1={0} y2={H}
                        stroke="#56655d" vectorEffect="non-scaling-stroke"
                      />
                    )}
                  </svg>
                </div>
                <p className="mt-0.5 text-[10px] text-samar">
                  {disorot ? tglPendek(disorot.t) : `disemai ${tglPendek(s.tanggalSemai)}`}
                </p>
              </Link>
            </li>
          );
        })}
      </ul>
      <p className="text-[11px] text-samar">
        Semua panel berskala sama: atas 100%, bawah {yMin}%, sumbu datar {tglPendek(keTanggal(t0))} –{" "}
        {tglPendek(sampai)}. Garis abu-abu = blok lain; garis putus merah = target {labelBatas(target)}%.
        Arahkan kursor ke panel untuk melihat survival pada tanggal tertentu.
      </p>
    </div>
  );
}
