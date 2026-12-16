"use client";

/**
 * Linimasa satu blok: rentang tiap tahap produksi (semai → kesiapan → sambung
 * → … → seleksi) di atas, kematian per bulan di bawah, pada SATU sumbu waktu.
 *
 * Keduanya sengaja sejajar: pertanyaan yang dijawab adalah "kematian memuncak
 * di tahap apa", dan itu hanya terbaca bila bulan puncak kematian berada
 * tepat di bawah tahap yang sedang berjalan. Dua grafik terpisah dengan sumbu
 * masing-masing memaksa pembaca mencocokkan tanggal sendiri.
 *
 * Kematian digambar sebagai batang per bulan, satu warna abu-abu; bulan
 * tertinggi merah dan berlabel. Sumbu kematian tidak diberi skala tersendiri
 * di samping sumbu waktu — nilainya ada di label puncak dan tooltip.
 */

import { useEffect, useMemo, useRef, useState } from "react";

export type DataLinimasa = {
  tahap: { label: string; dari: string; sampai: string; bedeng: number }[];
  kematianBulanan: [string, number][];
  hariIni: string;
  /** Jumlah bedeng aktif di blok — pembanding jumlah bedeng per tahap. */
  totalBedeng: number;
};

const BULAN = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
const ms = (s: string) => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +(s.slice(8, 10) || 1));
const tgl = (s: string) => `${+s.slice(8, 10)} ${BULAN[+s.slice(5, 7) - 1]}`;
const tglTahun = (s: string) => `${tgl(s)} ${s.slice(0, 4)}`;

const KIRI = 78;
const KANAN = 12;
const BARIS = 24;
const TINGGI_MATI = 70;

export function LinimasaBlok({ data }: { data: DataLinimasa }) {
  const wadah = useRef<HTMLDivElement>(null);
  const [lebar, setLebar] = useState(720);
  const [sorot, setSorot] = useState<number | null>(null);

  useEffect(() => {
    const el = wadah.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setLebar(Math.max(300, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const g = useMemo(() => {
    const semua = [
      ...data.tahap.flatMap((t) => [t.dari, t.sampai]),
      ...data.kematianBulanan.map(([b]) => `${b}-01`),
      data.hariIni,
    ];
    const awalMs = Math.min(...semua.map(ms));
    const akhirMs = Math.max(...semua.map(ms));
    // Sumbu dari awal bulan pertama sampai akhir bulan terakhir.
    const a = new Date(awalMs);
    const z = new Date(akhirMs);
    const t0 = Date.UTC(a.getUTCFullYear(), a.getUTCMonth(), 1);
    const t1 = Date.UTC(z.getUTCFullYear(), z.getUTCMonth() + 1, 1);
    const lebarPlot = lebar - KIRI - KANAN;
    const x = (v: number) => KIRI + ((v - t0) / (t1 - t0)) * lebarPlot;
    const bulan: number[] = [];
    for (let d = new Date(t0); d.getTime() < t1; d.setUTCMonth(d.getUTCMonth() + 1)) bulan.push(d.getTime());
    // Label bulan dijarangkan bila sempit: minimal ~34 px per label.
    const langkahLabel = Math.max(1, Math.ceil(34 / (lebarPlot / bulan.length)));
    const yTahapAkhir = 22 + data.tahap.length * BARIS;
    const yDasar = yTahapAkhir + 14 + TINGGI_MATI;
    const maksMati = Math.max(1, ...data.kematianBulanan.map(([, j]) => j));
    return { x, bulan, langkahLabel, yTahapAkhir, yDasar, maksMati, t0, t1 };
  }, [data, lebar]);

  const tinggi = g.yDasar + 22;
  const puncak = data.kematianBulanan.reduce<[string, number] | null>(
    (p, m) => (p === null || m[1] > p[1] ? m : p),
    null,
  );
  const xHariIni = g.x(ms(data.hariIni));
  const sorotan = sorot === null ? null : data.kematianBulanan[sorot];

  return (
    <div ref={wadah} className="relative w-full overflow-hidden">
      <svg
        width={lebar}
        height={tinggi}
        role="img"
        className="block select-none"
        aria-label={
          `Linimasa blok: ${data.tahap.map((t) => `${t.label} ${tglTahun(t.dari)} sampai ${tglTahun(t.sampai)}`).join("; ")}.` +
          (puncak ? ` Kematian tertinggi ${BULAN[+puncak[0].slice(5, 7) - 1]} ${puncak[0].slice(0, 4)}: ${puncak[1].toLocaleString("id-ID")} bibit.` : "")
        }
      >
        {/* Garis bulan — samar, hanya penanda waktu. */}
        {g.bulan.map((b, i) => (
          <g key={b}>
            <line x1={g.x(b)} x2={g.x(b)} y1={14} y2={g.yDasar} stroke="#eef1f0" />
            {i % g.langkahLabel === 0 && (
              <text x={g.x(b) + 3} y={g.yDasar + 15} fontSize={11} fill="#66746c">
                {BULAN[new Date(b).getUTCMonth()]}
                {new Date(b).getUTCMonth() === 0 && ` ${new Date(b).getUTCFullYear() % 100}`}
              </text>
            )}
          </g>
        ))}

        {/* Tahap */}
        {data.tahap.map((t, i) => {
          const y = 22 + i * BARIS;
          const x1 = g.x(ms(t.dari));
          const x2 = Math.max(x1 + 4, g.x(ms(t.sampai) + 86400000));
          const teks = t.dari === t.sampai ? tgl(t.dari) : `${tgl(t.dari)} – ${tgl(t.sampai)}`;
          const teksPenuh = t.bedeng < data.totalBedeng ? `${teks} · ${t.bedeng} bedeng` : teks;
          const muatKanan = x2 + 6 + teksPenuh.length * 6 < lebar - KANAN;
          return (
            <g key={t.label}>
              <text x={0} y={y + 11} fontSize={12} fill="#111815">
                {t.label}
              </text>
              <rect x={x1} y={y} width={x2 - x1} height={14} rx={3} fill="#15653a">
                <title>{`${t.label}: ${tglTahun(t.dari)} – ${tglTahun(t.sampai)} · ${t.bedeng} bedeng`}</title>
              </rect>
              <text
                x={muatKanan ? x2 + 6 : x1 - 6}
                y={y + 11}
                fontSize={11}
                fill="#56655d"
                textAnchor={muatKanan ? "start" : "end"}
              >
                {teksPenuh}
              </text>
            </g>
          );
        })}

        {/* Kematian per bulan */}
        <text x={0} y={g.yTahapAkhir + 28} fontSize={12} fill="#111815">
          Mati / bulan
        </text>
        <line x1={KIRI} x2={lebar - KANAN} y1={g.yDasar} y2={g.yDasar} stroke="#c9d2cc" />
        {data.kematianBulanan.map(([b, j], i) => {
          const awal = ms(`${b}-01`);
          const akhir = Date.UTC(+b.slice(0, 4), +b.slice(5, 7), 1);
          const xa = g.x(awal) + 2;
          const w = Math.max(2, g.x(akhir) - g.x(awal) - 4);
          const h = (j / g.maksMati) * TINGGI_MATI;
          const isPuncak = puncak !== null && b === puncak[0];
          return (
            <g key={b}>
              <rect
                x={xa}
                y={g.yDasar - h}
                width={w}
                height={h}
                rx={2}
                fill={isPuncak ? "#a3231d" : sorot === i ? "#56655d" : "#c9d2cc"}
              />
              {/* Sasaran hover setinggi area, bukan setinggi batang. */}
              <rect
                x={xa}
                y={g.yTahapAkhir + 14}
                width={w}
                height={TINGGI_MATI}
                fill="transparent"
                onPointerEnter={() => setSorot(i)}
                onPointerLeave={() => setSorot(null)}
              />
              {isPuncak && (
                <text
                  x={xa + w / 2}
                  y={g.yDasar - h - 4}
                  fontSize={11}
                  fill="#a3231d"
                  textAnchor="middle"
                  pointerEvents="none"
                >
                  {j.toLocaleString("id-ID")}
                </text>
              )}
            </g>
          );
        })}

        {/* Hari ini */}
        {xHariIni >= KIRI && (
          <g pointerEvents="none">
            <line x1={xHariIni} x2={xHariIni} y1={12} y2={g.yDasar} stroke="#56655d" strokeWidth={1.5} strokeDasharray="6 4" />
            <text x={xHariIni - 4} y={10} fontSize={11} fill="#56655d" textAnchor="end">
              hari ini
            </text>
          </g>
        )}
      </svg>

      {sorotan && (
        <div
          role="status"
          className="pointer-events-none absolute z-10 w-max rounded-md border border-garis bg-kertas px-2.5 py-1.5 text-xs shadow-md"
          style={{
            left: Math.min(Math.max(g.x(ms(`${sorotan[0]}-01`)) - 40, 0), lebar - 150),
            top: g.yTahapAkhir - 30,
          }}
        >
          <p className="font-semibold">
            {BULAN[+sorotan[0].slice(5, 7) - 1]} {sorotan[0].slice(0, 4)}
          </p>
          <p className="tabular">{sorotan[1].toLocaleString("id-ID")} bibit mati</p>
        </div>
      )}
    </div>
  );
}
