"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { TautanTerjaga as Link } from "@/components/penjaga-navigasi";
import { usePathname } from "next/navigation";
import {
  ChevronsLeft,
  Database,
  Droplets,
  FileText,
  House,
  Menu,
  PanelLeft,
  ShieldCheck,
  Sprout,
  Truck,
  UserRound,
  X,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { keluar } from "../login/actions";
import type { Peran } from "@/db/schema";

type Butir = { href: string; label: string; ikon: LucideIcon; peran?: Peran[] };
type Grup = { judul?: string; butir: Butir[] };

/**
 * Menu dikelompokkan supaya jumlahnya tidak lagi terasa seperti delapan
 * item sejajar. Pengelompokan mengikuti alur kerja: produksi dulu, lalu
 * penyaluran, lalu keluaran (laporan), baru pengaturan.
 */
const GRUP: Grup[] = [
  { butir: [{ href: "/", label: "Beranda", ikon: House }] },
  {
    judul: "Produksi",
    butir: [
      { href: "/blok", label: "Blok", ikon: Sprout },
      { href: "/pemeliharaan", label: "Pemeliharaan", ikon: Droplets, peran: ["admin", "operator"] },
    ],
  },
  {
    judul: "Penyaluran",
    butir: [{ href: "/penyaluran", label: "Trip & BAST", ikon: Truck }],
  },
  {
    judul: "Laporan",
    butir: [
      // Laporan didahulukan: ia keluaran yang tidak ada di tempat lain.
      { href: "/laporan", label: "Laporan", ikon: FileText },

      // "Dashboard KPI" TIDAK ADA lagi di sini: isinya menyatu ke beranda.
      // Dulu ia hanya tampil untuk operator, karena beranda admin sudah berupa
      // dashboard penuh dan beranda pemeriksa sudah berupa halaman Pemeriksa.
      // Bagi operator pun isinya bertindih hampir seluruhnya — yang khas
      // beranda cuma daftar tunggakan — jadi dua entri berarti satu perpindahan
      // halaman hanya untuk melihat sisanya. Rutenya dipertahankan sebagai
      // pengalihan.
      //
      // "Pemeriksa" tetap disembunyikan dari viewer yang berandanya memang isi
      // halaman itu; bagi admin dan operator ia berguna untuk meninjau tampilan
      // yang dilihat pemeriksa menjelang kunjungan.
      { href: "/pemeriksa", label: "Pemeriksa", ikon: ShieldCheck, peran: ["admin", "operator"] },
    ],
  },
  {
    judul: "Sistem",
    butir: [{ href: "/master", label: "Master data", ikon: Database, peran: ["admin", "operator"] }],
  },
];

const LABEL_PERAN: Record<string, string> = {
  admin: "Admin teknis",
  operator: "Operator",
  viewer: "Pemeriksa",
};

const KUNCI_CIUT = "simbibit_sidebar_ciut";

/**
 * Preferensi "sidebar diciutkan" disimpan di localStorage dan dibaca lewat
 * useSyncExternalStore, bukan useState+useEffect.
 *
 * Alasannya: localStorage adalah sumber data DI LUAR React. Membacanya lewat
 * efek berarti render pertama selalu memakai nilai keliru lalu dikoreksi —
 * sidebar berkedip dari lebar ke ciut. Snapshot server mengembalikan `false`
 * sehingga HTML server dan hidrasi klien tetap cocok.
 */
const pendengar = new Set<() => void>();
function langganCiut(cb: () => void) {
  pendengar.add(cb);
  return () => void pendengar.delete(cb);
}
const bacaCiutKlien = () => localStorage.getItem(KUNCI_CIUT) === "1";
const bacaCiutServer = () => false;

export function Sidebar({
  peran,
  nama,
  instansi,
}: {
  peran: Peran;
  nama: string;
  instansi?: string | null;
}) {
  const path = usePathname();
  const [bukaPonsel, setBukaPonsel] = useState(false);
  const ciut = useSyncExternalStore(langganCiut, bacaCiutKlien, bacaCiutServer);

  // Laci ponsel: Esc menutupnya, dan halaman di belakangnya tidak ikut
  // bergulir selama laci terbuka.
  useEffect(() => {
    if (!bukaPonsel) return;
    const tombol = (e: KeyboardEvent) => {
      if (e.key === "Escape") setBukaPonsel(false);
    };
    const luapanLama = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", tombol);
    return () => {
      document.body.style.overflow = luapanLama;
      window.removeEventListener("keydown", tombol);
    };
  }, [bukaPonsel]);

  function toggleCiut() {
    localStorage.setItem(KUNCI_CIUT, ciut ? "0" : "1");
    pendengar.forEach((cb) => cb());
  }

  const aktif = (href: string) =>
    href === "/" ? path === "/" : path.startsWith(href);

  /*
   * Isi menu dirender dua kali: sidebar desktop dan laci ponsel. Keadaan
   * "ciut" hanya berlaku untuk sidebar desktop — dulu satu salinan `isi`
   * dipakai bersama, sehingga setelah menu diciutkan di desktop, laci ponsel
   * ikut tampil ikon saja tanpa label.
   */
  const buatIsi = (ciut: boolean) => (
    <div className="flex h-full flex-col bg-rimba text-rimba-teks">
      {/* Merek */}
      <div
        className={cn(
          "flex items-center gap-2.5 border-b border-white/10 px-4",
          ciut ? "lg:justify-center lg:px-2" : "",
          "h-14 shrink-0",
        )}
      >
        <Sprout className="size-5 shrink-0 text-white" strokeWidth={2.2} />
        {!ciut && (
          <div className="min-w-0">
            <div className="truncate text-sm font-semibold tracking-tight text-white">
              SIMBIBIT
            </div>
            <div className="truncate text-[10px] leading-tight text-rimba-teks/70">
              Persemaian Kakao
            </div>
          </div>
        )}
        <button
          type="button"
          onClick={() => setBukaPonsel(false)}
          className="ml-auto rounded p-1 text-white/70 hover:bg-white/10 hover:text-white lg:hidden"
          aria-label="Tutup menu"
        >
          <X className="size-5" />
        </button>
      </div>

      {/* Menu */}
      <nav className="flex-1 overflow-y-auto px-2 py-3">
        {GRUP.map((g, i) => {
          const tampil = g.butir.filter((b) => !b.peran || b.peran.includes(peran));
          if (tampil.length === 0) return null;
          return (
            <div key={g.judul ?? i} className={i > 0 ? "mt-4" : ""}>
              {g.judul && !ciut && (
                <div className="px-2.5 pb-1 text-[10px] font-semibold uppercase tracking-wider text-rimba-teks/45">
                  {g.judul}
                </div>
              )}
              {g.judul && ciut && <div className="mx-2.5 mb-2 border-t border-white/10" />}
              <ul className="space-y-0.5">
                {tampil.map((b) => {
                  const on = aktif(b.href);
                  const Ikon = b.ikon;
                  return (
                    <li key={b.href}>
                      <Link
                        href={b.href}
                        title={ciut ? b.label : undefined}
                        // Drawer ditutup karena penggunanya mengklik, bukan
                        // sebagai reaksi atas perubahan path di dalam efek.
                        onClick={() => setBukaPonsel(false)}
                        className={cn(
                          "flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm transition-colors",
                          ciut ? "lg:justify-center lg:px-2" : "",
                          on
                            ? "bg-white/15 font-medium text-white"
                            : "text-rimba-teks/85 hover:bg-white/10 hover:text-white",
                        )}
                      >
                        <Ikon className="size-4 shrink-0" strokeWidth={2} />
                        {!ciut && <span className="truncate">{b.label}</span>}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </nav>

      {/* Pengguna + keluar */}
      <div className="shrink-0 border-t border-white/10 p-2">
        {/* Nama pengguna sekaligus pintu ke "Akun saya" — satu-satunya layar
            yang bisa dibuka semua peran, termasuk pemeriksa. */}
        {!ciut && (
          <Link
            href="/akun-saya"
            title="Akun saya"
            onClick={() => setBukaPonsel(false)}
            className="mb-1 block rounded-md px-2.5 py-1 hover:bg-white/10"
          >
            <div className="truncate text-xs font-medium text-white">{nama}</div>
            <div className="truncate text-[10px] text-rimba-teks/60">
              {LABEL_PERAN[peran]}
              {instansi ? ` · ${instansi.toUpperCase()}` : ""}
            </div>
          </Link>
        )}
        <div className={cn("flex gap-1", ciut ? "lg:flex-col" : "")}>
          {/* Saat menu diciutkan, blok nama hilang — jadi pintunya jadi ikon. */}
          {ciut && (
            <Link
              href="/akun-saya"
              title="Akun saya"
              aria-label="Akun saya"
              onClick={() => setBukaPonsel(false)}
              className="flex items-center justify-center rounded-md p-1.5 text-rimba-teks/85 hover:bg-white/10 hover:text-white"
            >
              <UserRound className="size-4" />
            </Link>
          )}
          <form action={keluar} className="flex-1">
            <button
              type="submit"
              title="Keluar"
              className={cn(
                "w-full rounded-md px-2.5 py-1.5 text-left text-xs text-rimba-teks/85 hover:bg-white/10 hover:text-white",
                ciut ? "lg:text-center" : "",
              )}
            >
              {ciut ? "⎋" : "Keluar"}
            </button>
          </form>
          <button
            type="button"
            onClick={toggleCiut}
            title={ciut ? "Lebarkan menu" : "Ciutkan menu"}
            aria-label={ciut ? "Lebarkan menu" : "Ciutkan menu"}
            className="hidden rounded-md p-1.5 text-rimba-teks/70 hover:bg-white/10 hover:text-white lg:block"
          >
            {ciut ? <PanelLeft className="size-4" /> : <ChevronsLeft className="size-4" />}
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Bilah atas — hanya ponsel/tablet */}
      <header className="tanpa-cetak sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-garis bg-kertas px-4 lg:hidden">
        <button
          type="button"
          onClick={() => setBukaPonsel(true)}
          className="rounded-md p-1.5 text-redup hover:bg-latar hover:text-tinta"
          aria-label="Buka menu"
        >
          <Menu className="size-5" />
        </button>
        <div className="flex items-center gap-2">
          <Sprout className="size-4 text-utama" strokeWidth={2.2} />
          <span className="text-sm font-semibold tracking-tight">SIMBIBIT</span>
        </div>
      </header>

      {/* Drawer ponsel */}
      {bukaPonsel && (
        <div className="tanpa-cetak fixed inset-0 z-50 lg:hidden">
          <button
            type="button"
            aria-label="Tutup menu"
            onClick={() => setBukaPonsel(false)}
            className="absolute inset-0 bg-black/45"
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Menu navigasi"
            className="absolute inset-y-0 left-0 w-64 shadow-xl"
          >
            {buatIsi(false)}
          </div>
        </div>
      )}

      {/* Sidebar tetap — desktop */}
      <aside
        className={cn(
          "tanpa-cetak fixed inset-y-0 left-0 z-30 hidden lg:block",
          ciut ? "lg:w-16" : "lg:w-60",
        )}
      >
        {buatIsi(ciut)}
      </aside>

      {/* Pengganjal selebar sidebar agar konten tidak tertimpa. */}
      <div className={cn("hidden shrink-0 lg:block", ciut ? "lg:w-16" : "lg:w-60")} />
    </>
  );
}
