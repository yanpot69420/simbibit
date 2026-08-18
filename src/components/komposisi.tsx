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
