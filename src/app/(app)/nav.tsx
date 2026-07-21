"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import type { Peran } from "@/db/schema";

type Butir = { href: string; label: string; peran?: Peran[] };

const BUTIR: Butir[] = [
  { href: "/", label: "Beranda" },
  { href: "/dashboard", label: "Dashboard", peran: ["admin", "operator"] },
  { href: "/bedeng", label: "Bedeng" },
  { href: "/pemeliharaan", label: "Pemeliharaan", peran: ["admin", "operator"] },
  { href: "/penyaluran", label: "Penyaluran" },
  { href: "/laporan", label: "Laporan" },
  { href: "/pemeriksa", label: "Pemeriksa" },
  { href: "/master", label: "Master data", peran: ["admin", "operator"] },
];

export function Nav({ peran }: { peran: Peran }) {
  const path = usePathname();

  const tampil = BUTIR.filter((b) => !b.peran || b.peran.includes(peran));

  return (
    <nav className="flex gap-0.5 overflow-x-auto">
      {tampil.map((b) => {
        const aktif = b.href === "/" ? path === "/" : path.startsWith(b.href);
        return (
          <Link
            key={b.href}
            href={b.href}
            className={cn(
              "whitespace-nowrap rounded px-3 py-1.5 text-sm transition-colors",
              aktif
                ? "bg-utama-terang font-medium text-utama"
                : "text-redup hover:bg-latar hover:text-tinta",
            )}
          >
            {b.label}
          </Link>
        );
      })}
    </nav>
  );
}
