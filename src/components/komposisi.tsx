/**
 * Bar bertumpuk proporsi keadaan bibit dalam satu bedeng.
 *
 * Tanpa "use client" dan tanpa hook, jadi ia sah dipakai halaman server
 * (detail bedeng) maupun komponen klien (daftar bedeng). Ia hanya boleh
 * menarik `keadaan-bedeng.ts`; menarik `komposisi-bedeng.ts` yang `server-only`
 * akan mematahkan pemakaian di klien.
 */

import { cn } from "@/lib/utils";
import {
  KEADAAN,
  LABEL_KEADAAN,
  WARNA_KEADAAN,
  type Keadaan,
} from "@/lib/keadaan-bedeng";

const angka = (n: number) => n.toLocaleString("id-ID");

export function BarKomposisi({
  keadaan,
  tinggi = "h-2",
  className,
}: {
  keadaan: Record<Keadaan, number> | null;
  tinggi?: string;
  className?: string;
}) {
  const total = keadaan ? KEADAAN.reduce((s, k) => s + keadaan[k], 0) : 0;

  // Populasi belum diketahui BUKAN populasi nol (PRD §9). Keduanya digambar
  // berbeda supaya bedeng yang belum dicatat tidak tampak seperti bedeng habis.
  if (!keadaan || total === 0) {
    return (
      <div
        className={cn(
          "w-full rounded-full border border-dashed border-garis-kuat",
          tinggi,
          className,
        )}
        title={keadaan ? "Tidak ada bibit tercatat." : "Belum ada catatan tahap."}
      />
    );
  }

  const terisi = KEADAAN.filter((k) => keadaan[k] > 0);

  return (
    <div
      className={cn("bar-tahap flex w-full overflow-hidden rounded-full", tinggi, className)}
      role="img"
      aria-label={terisi
        .map((k) => `${LABEL_KEADAAN[k]} ${angka(keadaan[k])}`)
        .join(", ")}
    >
      {terisi.map((k) => (
        <div
          key={k}
          className={WARNA_KEADAAN[k]}
          style={{ width: `${(keadaan[k] / total) * 100}%` }}
          title={`${LABEL_KEADAAN[k]}: ${angka(keadaan[k])} (${Math.round(
            (keadaan[k] / total) * 100,
          )}%)`}
        />
      ))}
    </div>
  );
}

/**
 * Batang per keadaan — satu baris per tahap, bukan satu bar bertumpuk.
 *
 * Bar bertumpuk bagus untuk melihat proporsi sekilas, tetapi tahap yang kecil
 * praktis lenyap di dalamnya: "perlu perawatan" 4.438 dari 1,87 juta hanya
 * selebar 0,2% dan tidak akan pernah terbaca. Bentuk ini memberi tiap tahap
 * baris sendiri sehingga semuanya terlihat dan bisa dibandingkan.
 *
 * Panjang batang diukur terhadap tahap TERBESAR, bukan terhadap total —
 * alasan yang sama dengan corong pada dokumen cetak. Dengan total sebagai
 * penyebut, enam dari tujuh batang akan berdempet di ujung kiri dan grafiknya
 * berhenti bercerita. Porsi sesungguhnya tetap disebut sebagai angka persen di
 * sebelah kanan, jadi tidak ada yang disembunyikan.
 */
export function BatangKeadaan({
  keadaan,
  className,
}: {
  keadaan: Record<Keadaan, number> | null;
  className?: string;
}) {
  if (!keadaan) return null;
  const terisi = KEADAAN.filter((k) => keadaan[k] > 0);
  if (terisi.length === 0) return null;

  const total = KEADAAN.reduce((s, k) => s + keadaan[k], 0);
  const maks = Math.max(...terisi.map((k) => keadaan[k]), 1);

  return (
    <ul className={cn("space-y-2", className)}>
      {terisi.map((k) => {
        const persen = total > 0 ? (keadaan[k] / total) * 100 : 0;
        return (
          <li key={k}>
            <div className="flex items-baseline justify-between gap-3">
              <span className="flex min-w-0 items-center gap-1.5">
                <TitikKeadaan keadaan={k} />
                <span className="truncate text-xs">{LABEL_KEADAAN[k]}</span>
              </span>
              <span className="shrink-0 text-xs">
                <span className="tabular font-semibold">{angka(keadaan[k])}</span>
                <span className="tabular ml-1.5 text-redup">
                  {persen < 0.1 ? "<0,1%" : `${persen.toFixed(1).replace(".", ",")}%`}
                </span>
              </span>
            </div>
            <div className="bar-tahap mt-1 h-2 w-full overflow-hidden rounded-full bg-netral-terang">
              <div
                className={cn("h-full rounded-full", WARNA_KEADAAN[k])}
                style={{ width: `${Math.max(1.5, (keadaan[k] / maks) * 100)}%` }}
              />
            </div>
          </li>
        );
      })}
    </ul>
  );
}

/** Titik warna + label, dipakai di legenda dan rincian. */
export function TitikKeadaan({ keadaan }: { keadaan: Keadaan }) {
  return (
    <span
      className={cn(
        "bar-tahap inline-block size-2.5 shrink-0 rounded-[3px]",
        WARNA_KEADAAN[keadaan],
      )}
      aria-hidden
    />
  );
}
