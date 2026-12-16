/**
 * Bullet bar survival: garis dari kiri sampai nilai, titik di nilai, garis
 * tegak pendek di target. Dipakai berderet di tabel, jadi rentangnya WAJIB
 * sama untuk semua baris (lihat `rentangBullet`).
 *
 * Di bawah target, titik dan angkanya merah DAN angkanya diberi tanda "!" —
 * warna saja tidak terbaca oleh pemakai buta warna atau di cetakan.
 */

import { cn } from "@/lib/utils";
import { labelBatas, persenSatu } from "@/lib/survival";

export function BulletSurvival({
  persen,
  target,
  rentang,
  className,
}: {
  persen: number | null;
  target: number;
  rentang: [number, number];
  className?: string;
}) {
  if (persen === null) {
    return <span className={cn("text-xs text-samar", className)}>tidak diketahui</span>;
  }
  const [bawah, atas] = rentang;
  const pos = (v: number) => `${Math.min(100, Math.max(0, ((v - bawah) / (atas - bawah)) * 100))}%`;
  const kurang = persen < target;
  return (
    <div
      className={cn("flex min-w-0 flex-1 items-center gap-2", className)}
      title={`Survival ${persenSatu(persen)}% · target ${labelBatas(target)}%`}
    >
      <div className="relative h-3 min-w-16 flex-1" aria-hidden>
        <div className="absolute inset-x-0 top-[5px] h-0.5 rounded-full bg-netral-terang" />
        <div
          className={cn("absolute left-0 top-[5px] h-0.5 rounded-full", kurang ? "bg-bahaya" : "bg-utama")}
          style={{ width: pos(persen) }}
        />
        <div className="absolute top-0 h-3 w-px bg-redup" style={{ left: pos(target) }} />
        <div
          className={cn(
            "absolute top-0.5 size-2 -translate-x-1/2 rounded-full ring-2 ring-kertas",
            kurang ? "bg-bahaya" : "bg-utama",
          )}
          style={{ left: pos(persen) }}
        />
      </div>
      <span className={cn("tabular w-12 shrink-0 text-right text-xs", kurang ? "font-semibold text-bahaya" : "text-tinta")}>
        {persenSatu(persen)}%{kurang && " !"}
      </span>
    </div>
  );
}
