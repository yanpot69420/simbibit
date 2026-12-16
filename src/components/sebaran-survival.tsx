"use client";

/**
 * Sebaran survival per bedeng, dikelompokkan per blok — satu titik satu bedeng.
 *
 * Untuk pemeriksa pertanyaannya bukan "berapa rata-ratanya" (itu sudah ada di
 * kartu Survival rate) melainkan "apakah mutunya merata": titik yang lepas dari
 * kelompoknya, dan titik di bawah garis target, langsung terlihat. Garis pendek
 * mendatar di tiap blok adalah median bedengnya.
 *
 * Posisi mendatar titik di dalam satu blok hanya sebaran agar titik tidak
 * bertumpuk (deterministik, tidak berubah tiap muat) — tidak bermakna.
 */

import { useEffect, useMemo, useRef, useState } from "react";
import { labelBatas, persenSatu } from "@/lib/survival";

export type KelompokSebaran = {
  kode: string;
  label: string;
  titik: { label: string; persen: number; hidup: number; disemai: number }[];
};

const TINGGI = 250;
const M = { kiri: 40, kanan: 74, atas: 12, bawah: 26 };

function median(v: number[]) {
  const s = [...v].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

export function SebaranSurvival({ kelompok, target }: { kelompok: KelompokSebaran[]; target: number }) {
  const wadah = useRef<HTMLDivElement>(null);
  const [lebar, setLebar] = useState(720);
  const [sorot, setSorot] = useState<{ k: number; t: number } | null>(null);

  useEffect(() => {
    const el = wadah.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setLebar(Math.max(300, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const g = useMemo(() => {
    const semua = kelompok.flatMap((k) => k.titik.map((t) => t.persen));
    const yMin = Math.floor(Math.min(target, ...semua)) - 1;
    const yMaks = Math.min(100, Math.ceil(Math.max(target, ...semua)) + 1);
    const lebarPlot = lebar - M.kiri - M.kanan;
    const tinggiPlot = TINGGI - M.atas - M.bawah;
    const pita = lebarPlot / Math.max(1, kelompok.length);
    const y = (p: number) => M.atas + (1 - (p - yMin) / (yMaks - yMin)) * tinggiPlot;
    const tengah = (i: number) => M.kiri + pita * (i + 0.5);
    // Sebaran mendatar deterministik: rasio emas modulo 1.
    const xTitik = (i: number, j: number) => tengah(i) + (((j * 0.618034) % 1) - 0.5) * pita * 0.62;
    const langkah = yMaks - yMin > 10 ? 5 : yMaks - yMin > 4 ? 2 : 1;
    const tick: number[] = [];
    for (let v = Math.ceil(yMin / langkah) * langkah; v <= yMaks; v += langkah) tick.push(v);
    return { y, tengah, xTitik, pita, tick, lebarPlot, tinggiPlot };
  }, [kelompok, target, lebar]);

  function gerak(e: React.PointerEvent<SVGSVGElement>) {
    const r = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - r.left;
    const py = e.clientY - r.top;
    let terbaik: { k: number; t: number } | null = null;
    let jarak = 18 * 18; // hanya titik dalam radius 18 px
    kelompok.forEach((k, i) =>
      k.titik.forEach((t, j) => {
        const d = (g.xTitik(i, j) - px) ** 2 + (g.y(t.persen) - py) ** 2;
        if (d < jarak) [jarak, terbaik] = [d, { k: i, t: j }];
      }),
    );
    setSorot(terbaik);
  }

  const p = sorot ? kelompok[sorot.k].titik[sorot.t] : null;
  const jumlah = kelompok.reduce((s, k) => s + k.titik.length, 0);
  const diBawah = kelompok.reduce((s, k) => s + k.titik.filter((t) => t.persen < target).length, 0);

  return (
    <div ref={wadah} className="relative w-full overflow-hidden">
      <svg
        width={lebar}
        height={TINGGI}
        role="img"
        aria-label={
          `Sebaran survival ${jumlah} bedeng di ${kelompok.length} blok; ` +
          `${diBawah} bedeng di bawah target ${labelBatas(target)}%.`
        }
        onPointerMove={gerak}
        onPointerLeave={() => setSorot(null)}
        className="block select-none"
      >
        {g.tick.map((v) => (
          <g key={v}>
            <line x1={M.kiri} x2={M.kiri + g.lebarPlot} y1={g.y(v)} y2={g.y(v)} stroke="#e3e8e5" />
            <text x={M.kiri - 6} y={g.y(v)} dy="0.32em" textAnchor="end" fontSize={11} fill="#66746c">
              {v}%
            </text>
          </g>
        ))}

        <line
          x1={M.kiri} x2={M.kiri + g.lebarPlot} y1={g.y(target)} y2={g.y(target)}
          stroke="#a3231d" strokeDasharray="5 4"
        />
        <text x={M.kiri + g.lebarPlot + 6} y={g.y(target)} dy="0.32em" fontSize={11} fill="#a3231d">
          Target {labelBatas(target)}%
        </text>

        {kelompok.map((k, i) => {
          const med = median(k.titik.map((t) => t.persen));
          return (
            <g key={k.kode}>
              {k.titik.map((t, j) => (
                <circle
                  key={t.label}
                  cx={g.xTitik(i, j)}
                  cy={g.y(t.persen)}
                  r={3.5}
                  fill={t.persen < target ? "#a3231d" : "#15653a"}
                  fillOpacity={0.85}
                  stroke="#ffffff"
                  strokeWidth={1}
                />
              ))}
              <line
                x1={g.tengah(i) - g.pita * 0.36} x2={g.tengah(i) + g.pita * 0.36}
                y1={g.y(med)} y2={g.y(med)} stroke="#111815" strokeWidth={2}
              />
              <text
                x={g.tengah(i)} y={TINGGI - 8} textAnchor="middle" fontSize={11} fill="#56655d"
              >
                {k.kode}
              </text>
            </g>
          );
        })}

        {p && sorot && (
          <circle
            cx={g.xTitik(sorot.k, sorot.t)} cy={g.y(p.persen)} r={6}
            fill="none" stroke="#111815" strokeWidth={2} pointerEvents="none"
          />
        )}
      </svg>

      {p && sorot && (
        <div
          role="status"
          className="pointer-events-none absolute z-10 w-max rounded-md border border-garis bg-kertas px-2.5 py-1.5 text-xs shadow-md"
          style={{
            left: Math.min(Math.max(g.xTitik(sorot.k, sorot.t) - 70, 0), lebar - 170),
            top: Math.max(0, g.y(p.persen) - 66),
          }}
        >
          <p className="font-semibold">{p.label}</p>
          <p className="tabular">
            {persenSatu(p.persen)}% · {p.hidup.toLocaleString("id-ID")} dari{" "}
            {p.disemai.toLocaleString("id-ID")}
          </p>
        </div>
      )}
    </div>
  );
}
