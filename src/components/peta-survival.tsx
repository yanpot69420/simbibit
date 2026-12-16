/**
 * Peta survival bedeng: satu kotak per bedeng, diwarnai menurut survival.
 *
 * Menjawab "bedeng mana yang harus didatangi" sekilas pandang — pertanyaan yang
 * tidak dijawab tabel bedeng, karena di tabel survival harus dibaca baris demi
 * baris. Kotak diurutkan menurut nomor bedeng (posisi fisiknya belum tercatat
 * di aplikasi), dan tiap kotak membawa angkanya sendiri sehingga warna hanya
 * mempercepat, bukan satu-satunya pembawa informasi.
 *
 * Komponen server tanpa hook; tautannya memakai TautanTerjaga seperti tabel
 * bedeng.
 */

import { TautanTerjaga as Link } from "@/components/penjaga-navigasi";
import { Tabel, Td, Th, Tr } from "@/components/ui";
import {
  TANGGA_SURVIVAL,
  labelBatas,
  persenSatu,
  skalaSurvival,
} from "@/lib/survival";
import { angka, cn } from "@/lib/utils";

export type KotakSurvival = {
  id: number;
  /** Label lengkap, mis. "A-07". */
  label: string;
  /** Teks di dalam kotak, mis. "07". */
  nomor: string;
  href: string;
  disemai: number | null;
  mati: number;
  hidup: number | null;
  persen: number | null;
};

export function PetaSurvival({
  kotak,
  target,
  nilaiSkala,
}: {
  kotak: KotakSurvival[];
  target: number;
  /**
   * Survival SELURUH persemaian, penentu rentang warna. Dengan rentang per blok,
   * blok terlemah tampil sama hijaunya dengan blok terbaik — warnanya tidak
   * bisa dibandingkan antar halaman.
   */
  nilaiSkala?: number[];
}) {
  const diketahui = kotak.filter((k) => k.persen !== null);
  const skala = skalaSurvival(nilaiSkala ?? diketahui.map((k) => k.persen!), target);
  const diBawah = diketahui.filter((k) => k.persen! < target);
  const tanpaAngka = kotak.length - diketahui.length;
  const urut = [...diketahui].sort((a, b) => a.persen! - b.persen! || a.label.localeCompare(b.label));

  return (
    <div className="space-y-3">
      <Legenda batas={skala.batas} target={target} adaTakDiketahui={tanpaAngka > 0} />

      <ul
        className="grid gap-1.5 [grid-template-columns:repeat(auto-fill,minmax(3.5rem,1fr))]"
        aria-label="Peta survival bedeng"
      >
        {kotak.map((k) => {
          const keterangan =
            k.persen === null
              ? `${k.label}: survival tidak diketahui — jumlah disemai tidak tercatat`
              : `${k.label}: survival ${persenSatu(k.persen)}% — ${angka(k.hidup)} hidup dari ` +
                `${angka(k.disemai)} disemai, ${angka(k.mati)} mati` +
                (k.persen < target ? ` (di bawah target ${labelBatas(target)}%)` : "");
          if (k.persen === null) {
            return (
              <li key={k.id}>
                <Link
                  href={k.href}
                  title={keterangan}
                  aria-label={keterangan}
                  className="flex h-12 flex-col items-center justify-center rounded border border-dashed border-garis-kuat text-samar hover:bg-latar"
                >
                  <span className="text-xs font-semibold">{k.nomor}</span>
                  <span className="text-[10px]">—</span>
                </Link>
              </li>
            );
          }
          const warna = TANGGA_SURVIVAL[skala.kelas(k.persen)];
          const kurang = k.persen < target;
          return (
            <li key={k.id}>
              <Link
                href={k.href}
                title={keterangan}
                aria-label={keterangan}
                style={{ backgroundColor: warna.isi, color: warna.teks }}
                className={cn(
                  "relative flex h-12 flex-col items-center justify-center rounded leading-tight",
                  "hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2",
                  // Status di bawah target dibawa bingkai + ikon, bukan warna saja.
                  kurang && "outline-2 outline-offset-1 outline-bahaya",
                )}
              >
                <span className="text-xs font-semibold">{k.nomor}</span>
                <span className="tabular text-[11px] font-medium">{persenSatu(k.persen)}</span>
                {kurang && (
                  <span
                    aria-hidden
                    className="absolute -top-1.5 -right-1.5 flex size-4 items-center justify-center rounded-full bg-bahaya text-[9px] font-bold text-white"
                  >
                    !
                  </span>
                )}
              </Link>
            </li>
          );
        })}
      </ul>

      <p className="text-xs text-redup">
        {diBawah.length > 0 ? (
          <>
            <b className="font-semibold text-bahaya">{angka(diBawah.length)} bedeng</b> di bawah
            target {labelBatas(target)}%: {diBawah.sort((a, b) => a.persen! - b.persen!).map((k) => k.label).join(", ")}.
          </>
        ) : diketahui.length > 0 ? (
          <>Semua bedeng yang diketahui angkanya mencapai target {labelBatas(target)}%.</>
        ) : null}
        {tanpaAngka > 0 && <> {angka(tanpaAngka)} bedeng tanpa jumlah disemai tidak dihitung.</>}
      </p>

      {/* Tampilan tabel: urutan dari survival terendah, untuk dibaca tanpa warna. */}
      {urut.length > 0 && (
        <details className="group text-xs">
          <summary className="cursor-pointer text-utama hover:underline">
            Lihat sebagai tabel (urut dari survival terendah)
          </summary>
          <div className="mt-2 max-h-80 overflow-y-auto">
            <Tabel responsif>
              <thead>
                <tr>
                  <Th>Bedeng</Th>
                  <Th className="text-right">Disemai</Th>
                  <Th className="text-right">Mati</Th>
                  <Th className="text-right">Hidup</Th>
                  <Th className="text-right">Survival</Th>
                </tr>
              </thead>
              <tbody>
                {urut.map((k) => (
                  <Tr key={k.id}>
                    <Td label="Bedeng">
                      <Link href={k.href} className="font-medium text-utama hover:underline">
                        {k.label}
                      </Link>
                    </Td>
                    <Td label="Disemai" className="tabular text-right">{angka(k.disemai)}</Td>
                    <Td label="Mati" className="tabular text-right">{angka(k.mati)}</Td>
                    <Td label="Hidup" className="tabular text-right">{angka(k.hidup)}</Td>
                    <Td
                      label="Survival"
                      className={cn(
                        "tabular text-right font-medium",
                        k.persen! < target && "text-bahaya",
                      )}
                    >
                      {persenSatu(k.persen!)}%
                    </Td>
                  </Tr>
                ))}
              </tbody>
            </Tabel>
          </div>
        </details>
      )}
    </div>
  );
}

function Legenda({
  batas,
  target,
  adaTakDiketahui,
}: {
  batas: number[];
  target: number;
  adaTakDiketahui: boolean;
}) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-[11px] text-redup">
      <div className="flex items-center gap-1.5">
        <span>Survival</span>
        <ol className="flex gap-[2px]" aria-label="Legenda warna survival">
          {TANGGA_SURVIVAL.map((w, i) => (
            <li key={w.isi} className="flex flex-col items-center">
              <span className="block h-2.5 w-9 rounded-sm" style={{ backgroundColor: w.isi }} />
              <span className="tabular mt-0.5">
                {labelBatas(batas[i])}–{labelBatas(batas[i + 1])}
              </span>
            </li>
          ))}
        </ol>
        <span>%</span>
      </div>
      <div className="flex items-center gap-1.5">
        <span className="flex size-4 items-center justify-center rounded-full bg-bahaya text-[9px] font-bold text-white">
          !
        </span>
        <span>di bawah target {labelBatas(target)}%</span>
      </div>
      {adaTakDiketahui && (
        <div className="flex items-center gap-1.5">
          <span className="block h-3 w-4 rounded-sm border border-dashed border-garis-kuat" />
          <span>jumlah disemai tidak diketahui</span>
        </div>
      )}
    </div>
  );
}
