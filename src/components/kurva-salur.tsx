"use client";

/**
 * Kurva S penyaluran untuk PPK: realisasi kumulatif BAST sah terhadap rencana.
 *
 * Bentuk ini dipilih karena sudah menjadi bahasa laporan kemajuan proyek
 * pemerintah: pembaca langsung mencari jarak antara dua garis di "hari ini"
 * (deviasi). Rencana digambar sebagai garis acuan putus-putus abu-abu,
 * realisasi sebagai garis bertangga hijau — naik hanya pada tanggal BAST
 * terbit, karena serah terima memang terjadi per dokumen, bukan mengalir.
 *
 * Satu sumbu (bibit kumulatif). Arahkan kursor ke mana pun di area grafik
 * untuk membaca rencana, realisasi, dan deviasi pada tanggal itu.
 */

import { useEffect, useMemo, useRef, useState } from "react";
import { rencanaPada } from "@/lib/rencana-salur";

export type DataKurvaSalur = {
  mulai: string;
  batas: string;
  target: number;
  hariIni: string;
  realisasi: [string, number][];
};

const BULAN = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
const HARI = 86_400_000;
const ms = (s: string) => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +(s.slice(8, 10) || 1));
const iso = (t: number) => new Date(t).toISOString().slice(0, 10);
const tglPanjang = (s: string) => `${+s.slice(8, 10)} ${BULAN[+s.slice(5, 7) - 1]} ${s.slice(0, 4)}`;

function ringkas(n: number): string {
  const a = Math.abs(n);
  if (a >= 1_000_000) return `${(n / 1_000_000).toLocaleString("id-ID", { maximumFractionDigits: 2 })} jt`;
  if (a >= 1_000) return `${Math.round(n / 1_000).toLocaleString("id-ID")} rb`;
  return Math.round(n).toLocaleString("id-ID");
}

/** Langkah sumbu yang "bulat": 1, 2, 2,5, atau 5 × 10^k. */
function langkahBulat(maks: number, jumlah = 4): number {
  const kasar = maks / jumlah;
  const p = 10 ** Math.floor(Math.log10(kasar || 1));
  for (const m of [1, 2, 2.5, 5, 10]) if (m * p >= kasar) return m * p;
  return 10 * p;
}

const KIRI = 52;
const KANAN = 96;
const ATAS = 20;
const TINGGI_PLOT = 180;

export function KurvaSalur({ data }: { data: DataKurvaSalur }) {
  const wadah = useRef<HTMLDivElement>(null);
  const [lebar, setLebar] = useState(720);
  const [kursor, setKursor] = useState<number | null>(null);

  useEffect(() => {
    const el = wadah.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setLebar(Math.max(300, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const g = useMemo(() => {
    const awal = ms(data.mulai);
    const akhirData = Math.max(ms(data.batas), ms(data.hariIni));
    const a = new Date(awal);
    const z = new Date(akhirData);
    const t0 = Date.UTC(a.getUTCFullYear(), a.getUTCMonth(), 1);
    const t1 = Date.UTC(z.getUTCFullYear(), z.getUTCMonth() + 1, 1);
    const lebarPlot = Math.max(60, lebar - KIRI - KANAN);
    const x = (t: number) => KIRI + ((t - t0) / (t1 - t0)) * lebarPlot;
    const tDariX = (px: number) => t0 + ((px - KIRI) / lebarPlot) * (t1 - t0);

    const maksReal = data.realisasi.at(-1)?.[1] ?? 0;
    const langkah = langkahBulat(Math.max(data.target, maksReal, 1));
    const puncak = Math.ceil(Math.max(data.target, maksReal, 1) / langkah) * langkah;
    const y = (v: number) => ATAS + TINGGI_PLOT - (v / puncak) * TINGGI_PLOT;
    const garisY: number[] = [];
    for (let v = 0; v <= puncak + 1; v += langkah) garisY.push(v);

    const bulan: number[] = [];
    for (let d = new Date(t0); d.getTime() < t1; d.setUTCMonth(d.getUTCMonth() + 1)) bulan.push(d.getTime());
    const langkahLabel = Math.max(1, Math.ceil(32 / (lebarPlot / bulan.length)));
    return { x, y, tDariX, t0, t1, garisY, bulan, langkahLabel, lebarPlot };
  }, [data, lebar]);

  /** Realisasi kumulatif pada tanggal tertentu (tangga: berlaku sejak tanggal BAST). */
  const realPada = (tanggal: string) => {
    let v = 0;
    for (const [t, k] of data.realisasi) {
      if (t > tanggal) break;
      v = k;
    }
    return v;
  };

  const yDasar = ATAS + TINGGI_PLOT;
  const tinggi = yDasar + 24;
  const tHariIni = ms(data.hariIni);
  const akhirReal = Math.min(tHariIni, g.t1 - HARI);

  // Jalur realisasi bertangga, dari awal rencana sampai hari ini.
  let jalur = `M${g.x(ms(data.mulai))},${g.y(0)}`;
  let terakhir = 0;
  for (const [t, k] of data.realisasi) {
    const px = g.x(Math.max(ms(t), ms(data.mulai)));
    jalur += ` H${px} V${g.y(k)}`;
    terakhir = k;
  }
  jalur += ` H${g.x(akhirReal)}`;

  const rencanaKini = rencanaPada(data.hariIni, data.mulai, data.batas, data.target);
  const deviasi = terakhir - rencanaKini;
  const xKini = g.x(tHariIni);
  const kiniDalamSumbu = tHariIni >= g.t0 && tHariIni < g.t1;

  const tKursor = kursor === null ? null : Math.round(g.tDariX(kursor) / HARI) * HARI;
  const tglKursor = tKursor === null ? null : iso(Math.min(Math.max(tKursor, g.t0), g.t1 - HARI));
  const masaDepan = tglKursor !== null && tglKursor > data.hariIni;

  return (
    <div ref={wadah} className="relative w-full overflow-hidden">
      <svg
        width={lebar}
        height={tinggi}
        role="img"
        className="block select-none"
        aria-label={
          `Kurva S penyaluran. Rencana garis lurus dari ${tglPanjang(data.mulai)} ke ${ringkas(data.target)} bibit pada ${tglPanjang(data.batas)}. ` +
          `Realisasi BAST sah per ${tglPanjang(data.hariIni)}: ${terakhir.toLocaleString("id-ID")} bibit; rencana ${rencanaKini.toLocaleString("id-ID")}; deviasi ${deviasi.toLocaleString("id-ID")}.`
        }
        onPointerMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          const px = e.clientX - r.left;
          setKursor(px >= KIRI && px <= KIRI + g.lebarPlot ? px : null);
        }}
        onPointerLeave={() => setKursor(null)}
      >
        {/* Kisi horizontal — samar */}
        {g.garisY.map((v) => (
          <g key={v}>
            <line x1={KIRI} x2={KIRI + g.lebarPlot} y1={g.y(v)} y2={g.y(v)} stroke={v === 0 ? "#c9d2cc" : "#eef1f0"} />
            <text x={KIRI - 6} y={g.y(v) + 4} fontSize={11} fill="#66746c" textAnchor="end">
              {v === 0 ? "0" : ringkas(v)}
            </text>
          </g>
        ))}
        {g.bulan.map((b, i) =>
          i % g.langkahLabel === 0 ? (
            <text key={b} x={g.x(b) + 3} y={yDasar + 16} fontSize={11} fill="#66746c">
              {BULAN[new Date(b).getUTCMonth()]}
              {new Date(b).getUTCMonth() === 0 && ` ${new Date(b).getUTCFullYear() % 100}`}
            </text>
          ) : null,
        )}

        {/* Rencana: garis acuan putus-putus */}
        <line
          x1={g.x(ms(data.mulai))}
          y1={g.y(0)}
          x2={g.x(ms(data.batas))}
          y2={g.y(data.target)}
          stroke="#56655d"
          strokeWidth={1.5}
          strokeDasharray="6 4"
        />
        <text x={g.x(ms(data.batas)) + 6} y={g.y(data.target) + 4} fontSize={11} fill="#56655d">
          Rencana {ringkas(data.target)}
        </text>

        {/* Hari ini & deviasi */}
        {kiniDalamSumbu && (
          <g pointerEvents="none">
            <line x1={xKini} x2={xKini} y1={ATAS - 8} y2={yDasar} stroke="#c9d2cc" />
            <text x={xKini - 4} y={ATAS - 10} fontSize={11} fill="#56655d" textAnchor="end">
              hari ini
            </text>
            {deviasi < 0 && (
              <>
                <line x1={xKini} x2={xKini} y1={g.y(rencanaKini)} y2={g.y(terakhir)} stroke="#a3231d" strokeWidth={2} />
                <text
                  x={xKini - 6}
                  y={(g.y(rencanaKini) + g.y(terakhir)) / 2 + 4}
                  fontSize={11}
                  fill="#a3231d"
                  textAnchor="end"
                >
                  deviasi −{ringkas(-deviasi)}
                </text>
              </>
            )}
          </g>
        )}

        {/* Realisasi: garis bertangga */}
        <path d={jalur} fill="none" stroke="#15653a" strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round" />
        <circle cx={g.x(akhirReal)} cy={g.y(terakhir)} r={4.5} fill="#15653a" stroke="#fff" strokeWidth={2} />
        <text x={g.x(akhirReal) + 8} y={g.y(terakhir) - 6} fontSize={11} fill="#111815" fontWeight={600}>
          Realisasi {ringkas(terakhir)}
        </text>

        {/* Kursor */}
        {tglKursor !== null && (
          <line
            x1={g.x(ms(tglKursor))}
            x2={g.x(ms(tglKursor))}
            y1={ATAS}
            y2={yDasar}
            stroke="#111815"
            strokeOpacity={0.35}
            pointerEvents="none"
          />
        )}
      </svg>

      {tglKursor !== null && (
        <div
          role="status"
          className="pointer-events-none absolute z-10 w-max rounded-md border border-garis bg-kertas px-2.5 py-1.5 text-xs shadow-md"
          style={{ left: Math.min(Math.max(g.x(ms(tglKursor)) + 10, 0), lebar - 190), top: ATAS }}
        >
          <p className="font-semibold">{tglPanjang(tglKursor)}</p>
          <p className="tabular">
            Rencana: {rencanaPada(tglKursor, data.mulai, data.batas, data.target).toLocaleString("id-ID")}
          </p>
          {masaDepan ? (
            <p className="text-redup">Realisasi: belum terjadi</p>
          ) : (
            <>
              <p className="tabular">Realisasi: {realPada(tglKursor).toLocaleString("id-ID")}</p>
              <p className="tabular text-redup">
                Deviasi:{" "}
                {(realPada(tglKursor) - rencanaPada(tglKursor, data.mulai, data.batas, data.target)).toLocaleString(
                  "id-ID",
                  { signDisplay: "exceptZero" },
                )}
              </p>
            </>
          )}
        </div>
      )}
    </div>
  );
}
