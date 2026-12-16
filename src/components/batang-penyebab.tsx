/**
 * Kematian per penyebab — batang mendatar, terbesar di atas.
 *
 * Diurutkan dari terbesar supaya "penyebab mana yang harus ditangani lebih
 * dulu" terbaca dari urutan, bukan dari membandingkan panjang. Pareto klasik
 * menambahkan garis persen kumulatif pada sumbu kedua; itu sengaja tidak
 * dipakai — porsi tiap penyebab ditulis langsung sebagai angka.
 *
 * Satu warna untuk semua batang: penyebab adalah kategori yang tidak perlu
 * dibedakan lewat warna, labelnya sudah tertulis di sampingnya.
 */

import { angka } from "@/lib/utils";

const MAKS_BARIS = 8;

export function BatangPenyebab({
  data,
}: {
  data: { penyebab: string; jumlah: number; kejadian: number }[];
}) {
  const total = data.reduce((s, d) => s + d.jumlah, 0);
  if (total === 0) return null;
  // Ekor panjang dilipat jadi "Lainnya" agar daftar tetap terbaca di ponsel.
  const atas = data.slice(0, MAKS_BARIS);
  const ekor = data.slice(MAKS_BARIS);
  const baris = ekor.length
    ? [...atas, {
        penyebab: `Lainnya (${ekor.length} penyebab)`,
        jumlah: ekor.reduce((s, d) => s + d.jumlah, 0),
        kejadian: ekor.reduce((s, d) => s + d.kejadian, 0),
      }]
    : atas;
  const terbesar = Math.max(...baris.map((b) => b.jumlah));

  return (
    <ul className="space-y-2 text-xs" aria-label="Kematian per penyebab">
      {baris.map((b) => {
        const porsi = Math.round((b.jumlah / total) * 100);
        return (
          <li key={b.penyebab}>
            <div className="flex items-baseline justify-between gap-3">
              <span className="min-w-0 truncate" title={b.penyebab}>{b.penyebab}</span>
              <span className="tabular shrink-0 text-redup">
                <b className="font-semibold text-tinta">{angka(b.jumlah)}</b> · {porsi}% ·{" "}
                {angka(b.kejadian)} kejadian
              </span>
            </div>
            <div className="mt-1 h-2 rounded-full bg-latar">
              <div
                className="h-2 rounded-full bg-utama"
                style={{ width: `${Math.max(1, (b.jumlah / terbesar) * 100)}%` }}
              />
            </div>
          </li>
        );
      })}
    </ul>
  );
}
