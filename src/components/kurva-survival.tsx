"use client";

/**
 * Kurva populasi satu bedeng: bibit hidup dari hari semai sampai hari ini.
 *
 * Garis bertangga, bukan garis miring: kematian tercatat sebagai kejadian
 * bertanggal, dan di antara dua kejadian jumlahnya memang tetap. Garis miring
 * akan mengarang kematian yang "menyebar" di hari-hari tanpa catatan.
 *
 * Angkanya survival, bukan stok bedeng: penyaluran dan seleksi yang ditolak
 * tidak menurunkan garis (sama dengan `survivalRate()` di kpi.ts). Stok bedeng
 * ada di kartu Komposisi.
 *
 * Satu sumbu saja (jumlah bibit). Persennya ditulis di label ujung dan tooltip,
 * bukan sebagai sumbu kedua.
 */

import { useEffect, useMemo, useRef, useState } from "react";
import { persenSatu, labelBatas } from "@/lib/survival";

export type DataKurva = {
  disemai: number;
  tanggalSemai: string;
  /** Tanggal akhir kurva (hari ini dari server — menghindari selisih hidrasi). */
  sampai: string;
  kematian: { tanggal: string; jumlah: number; penyebab: string | null }[];
  tonggak: { label: string; dari: string; sampai: string }[];
  target: number;
};

const TINGGI = 260;
const M = { kiri: 52, kanan: 88, atas: 40, bawah: 26 };
const BULAN = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];

const hari = (s: string) => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10));
const angka = (n: number) => n.toLocaleString("id-ID");
const tglPanjang = (s: string) =>
  `${+s.slice(8, 10)} ${BULAN[+s.slice(5, 7) - 1]} ${s.slice(0, 4)}`;

/** Langkah sumbu "bagus": 1, 2, 5 × 10^n. */
function langkahBagus(rentang: number, jumlah: number) {
  const kasar = rentang / jumlah;
  const p = 10 ** Math.floor(Math.log10(kasar));
  const n = kasar / p;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * p;
}

type Titik = { t: string; hidup: number; mati: number; penyebab: string | null };

export function KurvaSurvival({ data }: { data: DataKurva }) {
  const wadah = useRef<HTMLDivElement>(null);
  const [lebar, setLebar] = useState(640);
  const [sorot, setSorot] = useState<number | null>(null);

  useEffect(() => {
    const el = wadah.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setLebar(Math.max(280, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const g = useMemo(() => {
    const { disemai, tanggalSemai, kematian, target } = data;
    const akhir = data.sampai > tanggalSemai ? data.sampai : tanggalSemai;

    // Titik: awal, tiap kematian (sesudah semai, sampai hari ini), lalu ujung.
    const titik: Titik[] = [{ t: tanggalSemai, hidup: disemai, mati: 0, penyebab: null }];
    let hidup = disemai;
    for (const k of kematian) {
      if (k.tanggal < tanggalSemai || k.tanggal > akhir) continue;
      hidup = Math.max(0, hidup - k.jumlah);
      titik.push({ t: k.tanggal, hidup, mati: k.jumlah, penyebab: k.penyebab });
    }
    const ujung: Titik = { t: akhir, hidup, mati: 0, penyebab: null };
    if (titik.at(-1)!.t !== akhir) titik.push(ujung);

    const levelTarget = (disemai * target) / 100;
    const terendah = Math.min(hidup, levelTarget);
    const jarak = Math.max(disemai - terendah, disemai * 0.02);
    const langkahY = langkahBagus(jarak * 1.3, 4);
    const yMin = Math.max(0, Math.floor((terendah - jarak * 0.25) / langkahY) * langkahY);
    const yMaks = Math.ceil(disemai / langkahY) * langkahY;

    const lebarPlot = lebar - M.kiri - M.kanan;
    const tinggiPlot = TINGGI - M.atas - M.bawah;
    const t0 = hari(tanggalSemai);
    const t1 = Math.max(hari(akhir), t0 + 86400000);
    const x = (s: string) => M.kiri + ((hari(s) - t0) / (t1 - t0)) * lebarPlot;
    const y = (v: number) => M.atas + (1 - (v - yMin) / (yMaks - yMin)) * tinggiPlot;

    // Garis bertangga: datar sampai tanggal kejadian, lalu turun tegak.
    let d = `M${x(titik[0].t)},${y(titik[0].hidup)}`;
    for (let i = 1; i < titik.length; i++) {
      d += ` H${x(titik[i].t)} V${y(titik[i].hidup)}`;
    }

    const tickY: number[] = [];
    for (let v = yMin; v <= yMaks + 1e-9; v += langkahY) tickY.push(v);

    // Tanda bulan: tanggal 1 tiap bulan; dijarangkan bila terlalu rapat.
    const bulan: string[] = [];
    const [ty, tm] = [+tanggalSemai.slice(0, 4), +tanggalSemai.slice(5, 7)];
    for (let i = 1; ; i++) {
      const dt = new Date(Date.UTC(ty, tm - 1 + i, 1));
      const s = dt.toISOString().slice(0, 10);
      if (s > akhir) break;
      bulan.push(s);
    }
    const jarang = Math.max(1, Math.ceil((bulan.length * 44) / lebarPlot));

    return { titik, d, x, y, tickY, bulan, jarang, levelTarget, hidup, lebarPlot, tinggiPlot, yMin };
  }, [data, lebar]);

  const persenAkhir = (g.hidup / data.disemai) * 100;
  const kurang = persenAkhir < data.target;
  const kejadian = g.titik.filter((p) => p.mati > 0);

  function gerak(e: React.PointerEvent<SVGSVGElement>) {
    const r = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - r.left;
    let terdekat = 0;
    let jarak = Infinity;
    g.titik.forEach((p, i) => {
      const dx = Math.abs(g.x(p.t) - px);
      if (dx < jarak) [jarak, terdekat] = [dx, i];
    });
    setSorot(terdekat);
  }

  const p = sorot === null ? null : g.titik[sorot];

  return (
    <div ref={wadah} className="relative w-full overflow-hidden">
      <svg
        width={lebar}
        height={TINGGI}
        role="img"
        aria-label={
          `Kurva populasi: ${angka(data.disemai)} disemai ${tglPanjang(data.tanggalSemai)}, ` +
          `${angka(g.hidup)} hidup per ${tglPanjang(data.sampai)} (${persenSatu(persenAkhir)}%), ` +
          `${kejadian.length} kejadian kematian. Rinciannya ada di tabel Riwayat kematian.`
        }
        onPointerMove={gerak}
        onPointerLeave={() => setSorot(null)}
        className="block touch-pan-y select-none"
      >
        {/* Penanda milestone: pita tipis untuk rentang, garis putus untuk satu tanggal. */}
        {data.tonggak.map((m, i) => {
          if (m.sampai < data.tanggalSemai || m.dari > data.sampai) return null;
          const x0 = g.x(m.dari < data.tanggalSemai ? data.tanggalSemai : m.dari);
          const x1 = g.x(m.sampai > data.sampai ? data.sampai : m.sampai);
          const barisLabel = i % 2 === 0 ? 12 : 26;
          return (
            <g key={m.label}>
              {x1 - x0 >= 2 ? (
                <rect x={x0} y={M.atas} width={x1 - x0} height={g.tinggiPlot} fill="#eef1f0" />
              ) : (
                <line
                  x1={x0} x2={x0} y1={M.atas} y2={M.atas + g.tinggiPlot}
                  stroke="#c9d2cc" strokeDasharray="3 3"
                />
              )}
              <line x1={x0} x2={x0} y1={barisLabel + 3} y2={M.atas} stroke="#c9d2cc" />
              <text x={x0 + 3} y={barisLabel} fontSize={11} fill="#56655d">
                {m.label}
              </text>
            </g>
          );
        })}

        {/* Kisi & sumbu Y: resesif, di belakang data. */}
        {g.tickY.map((v) => (
          <g key={v}>
            <line
              x1={M.kiri} x2={M.kiri + g.lebarPlot} y1={g.y(v)} y2={g.y(v)}
              stroke="#e3e8e5"
            />
            <text
              x={M.kiri - 6} y={g.y(v)} dy="0.32em" textAnchor="end"
              fontSize={11} fill="#66746c" className="tabular"
            >
              {angka(v)}
            </text>
          </g>
        ))}

        {/* Sumbu X: awal bulan. */}
        {g.bulan.map((s, i) =>
          i % g.jarang === 0 ? (
            <text
              key={s} x={g.x(s)} y={TINGGI - 8} textAnchor="middle" fontSize={11} fill="#66746c"
            >
              {BULAN[+s.slice(5, 7) - 1]}
              {s.slice(5, 7) === "01" ? ` ${s.slice(2, 4)}` : ""}
            </text>
          ) : null,
        )}

        {/* Target: garis acuan, dilabeli di kanan. */}
        <line
          x1={M.kiri} x2={M.kiri + g.lebarPlot}
          y1={g.y(g.levelTarget)} y2={g.y(g.levelTarget)}
          stroke="#a3231d" strokeWidth={1} strokeDasharray="5 4"
        />
        <text
          x={M.kiri + g.lebarPlot + 6} y={g.y(g.levelTarget)} dy="0.32em"
          fontSize={11} fill="#a3231d"
        >
          Target {labelBatas(data.target)}%
        </text>

        {/* Kurva. */}
        <path d={g.d} fill="none" stroke="#15653a" strokeWidth={2} strokeLinejoin="round" />

        {/* Kejadian kematian: titik di dasar tiap anak tangga, cincin permukaan 2 px. */}
        {kejadian.map((k) => (
          <circle
            key={k.t} cx={g.x(k.t)} cy={g.y(k.hidup)} r={4}
            fill="#15653a" stroke="#ffffff" strokeWidth={2}
          />
        ))}

        {/* Label ujung: angka akhir langsung di garis, tanpa legenda. */}
        <text
          x={g.x(data.sampai) + 6}
          y={g.y(g.hidup)}
          dy={Math.abs(g.y(g.hidup) - g.y(g.levelTarget)) < 14 ? "-0.6em" : "0.32em"}
          fontSize={12}
          fontWeight={600}
          fill={kurang ? "#a3231d" : "#111815"}
        >
          {persenSatu(persenAkhir)}%
        </text>

        {/* Lapisan sorot: garis bidik + titik. */}
        {p && (
          <g pointerEvents="none">
            <line
              x1={g.x(p.t)} x2={g.x(p.t)} y1={M.atas} y2={M.atas + g.tinggiPlot}
              stroke="#56655d" strokeWidth={1}
            />
            <circle cx={g.x(p.t)} cy={g.y(p.hidup)} r={5} fill="#15653a" stroke="#fff" strokeWidth={2} />
          </g>
        )}
      </svg>

      {p && (
        <div
          role="status"
          className="pointer-events-none absolute z-10 w-max max-w-[15rem] rounded-md border border-garis bg-kertas px-2.5 py-1.5 text-xs shadow-md"
          style={{
            left: Math.min(Math.max(g.x(p.t) - 60, 0), lebar - 200),
            top: Math.max(0, g.y(p.hidup) - 78),
          }}
        >
          <p className="text-redup">{tglPanjang(p.t)}</p>
          <p className="tabular font-semibold">
            {angka(p.hidup)} hidup · {persenSatu((p.hidup / data.disemai) * 100)}%
          </p>
          {p.mati > 0 && (
            <p className="text-bahaya">
              −{angka(p.mati)} mati{p.penyebab ? ` · ${p.penyebab}` : ""}
            </p>
          )}
          {sorot === 0 && <p className="text-redup">Disemai {angka(data.disemai)}</p>}
        </div>
      )}
    </div>
  );
}
