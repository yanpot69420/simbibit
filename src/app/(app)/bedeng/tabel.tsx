"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Lencana, Tabel, Td, Th, Tr, Kosong } from "@/components/ui";
import { cn, tanggalPanjang } from "@/lib/utils";

export type BarisBedeng = {
  id: number;
  label: string; // A-07
  nomorKartu: string | null;
  klon: string | null;
  status: string;
  kodeBlok: string;
  tanggalSambung: string | null;
  aktif: boolean;
};

export const LABEL_STATUS: Record<string, string> = {
  kosong: "Kosong",
  semai: "Semai",
  pemeliharaan_awal: "Pemeliharaan awal",
  siap_sambung: "Siap sambung",
  tersambung: "Tersambung",
  pemeliharaan_pasca: "Pemeliharaan pasca",
  seleksi: "Seleksi",
  siap_salur: "Siap salur",
  tersalur: "Tersalur",
};

/**
 * Nada status mengikuti MAKNA, bukan sekadar variasi warna. Hanya dua status
 * yang diberi warna: `tersambung` (kuning — menunggu monitoring, muncul di
 * daftar tunggakan) dan `siap_salur`/`tersalur` (hijau — tujuan akhir).
 * Sisanya netral, supaya yang berwarna benar-benar berarti.
 */
const NADA_STATUS: Record<string, "netral" | "baik" | "ingat"> = {
  tersambung: "ingat",
  siap_salur: "baik",
  tersalur: "baik",
};

/** Longgar terhadap kapital, spasi, dan tanda hubung: "a07" menemukan "A-07". */
const normal = (s: string) => s.toLowerCase().replace(/[\s-]/g, "");

export function TabelBedeng({
  baris,
  blokTersedia,
  blokAwal,
}: {
  baris: BarisBedeng[];
  blokTersedia: string[];
  blokAwal: string | null;
}) {
  const router = useRouter();
  const [cari, setCari] = useState("");
  const [blok, setBlok] = useState<string | null>(blokAwal);
  const [status, setStatus] = useState<string | null>(null);
  const [denganNonaktif, setDenganNonaktif] = useState(false);

  const jumlahNonaktif = useMemo(
    () => baris.filter((b) => !b.aktif).length,
    [baris],
  );

  // Penyaringan dilakukan di klien: 302 baris itu kecil, dan operator yang
  // memegang kartu fisik butuh hasil seketika saat mengetik — bukan menunggu
  // satu perjalanan ke server per ketikan.
  const hasil = useMemo(() => {
    const q = normal(cari);
    return baris.filter((b) => {
      if (!b.aktif && !denganNonaktif) return false;
      if (blok && b.kodeBlok !== blok) return false;
      if (status && b.status !== status) return false;
      if (!q) return true;
      return (
        normal(b.label).includes(q) ||
        (b.nomorKartu ? normal(b.nomorKartu).includes(q) : false) ||
        (b.klon ? normal(b.klon).includes(q) : false)
      );
    });
  }, [baris, cari, blok, status, denganNonaktif]);

  // Jumlah dihitung dari data yang sudah tersaring filter LAIN, sehingga
  // angkanya menjawab "kalau saya klik ini, berapa yang muncul?".
  const jumlahStatus = useMemo(() => {
    const m = new Map<string, number>();
    for (const b of baris) {
      if (!b.aktif && !denganNonaktif) continue;
      if (blok && b.kodeBlok !== blok) continue;
      m.set(b.status, (m.get(b.status) ?? 0) + 1);
    }
    return m;
  }, [baris, blok, denganNonaktif]);

  const jumlahBlok = useMemo(() => {
    const m = new Map<string, number>();
    for (const b of baris) {
      if (!b.aktif && !denganNonaktif) continue;
      if (status && b.status !== status) continue;
      m.set(b.kodeBlok, (m.get(b.kodeBlok) ?? 0) + 1);
    }
    return m;
  }, [baris, status, denganNonaktif]);

  const totalTampil = denganNonaktif
    ? baris.length
    : baris.length - jumlahNonaktif;
  const adaFilter = Boolean(cari || blok || status);

  return (
    <div className="space-y-3">
      {/* Pencarian */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[15rem] flex-1">
          <input
            type="search"
            value={cari}
            onChange={(e) => setCari(e.target.value)}
            placeholder="Cari bedeng, kartu, atau klon…  (mis. A-07, KB-A-07)"
            aria-label="Cari bedeng"
            className="w-full rounded-md border border-garis bg-kertas px-3 py-1.5 text-sm placeholder:text-samar focus:border-utama"
          />
        </div>
        <span className="tabular text-xs text-redup">
          {hasil.length} dari {totalTampil} bedeng
        </span>
        {jumlahNonaktif > 0 && (
          <button
            type="button"
            onClick={() => setDenganNonaktif((v) => !v)}
            className={cn(
              "rounded-md border px-2 py-1 text-xs transition-colors",
              denganNonaktif
                ? "border-utama bg-utama text-white"
                : "border-garis bg-kertas text-redup hover:text-tinta",
            )}
          >
            {denganNonaktif ? "Sembunyikan" : "Tampilkan"} {jumlahNonaktif} nonaktif
          </button>
        )}
        {adaFilter && (
          <button
            type="button"
            onClick={() => {
              setCari("");
              setBlok(null);
              setStatus(null);
            }}
            className="rounded-md px-2 py-1 text-xs text-redup hover:bg-latar hover:text-tinta"
          >
            Bersihkan filter
          </button>
        )}
      </div>

      {/* Filter blok */}
      <Kelompok judul="Blok">
        {/* `totalTampil`, bukan `baris.length`: cip per-blok di sebelahnya
            menghitung tanpa bedeng nonaktif, jadi memakai jumlah mentah di
            sini membuat "Semua" tidak sama dengan jumlah cip di kanannya —
            dan tidak sama dengan hitungan di kepala tabel. */}
        <Cip aktif={!blok} onClick={() => setBlok(null)} jumlah={totalTampil}>
          Semua
        </Cip>
        {blokTersedia.map((k) => (
          <Cip
            key={k}
            aktif={blok === k}
            onClick={() => setBlok(blok === k ? null : k)}
            jumlah={jumlahBlok.get(k) ?? 0}
          >
            {k}
          </Cip>
        ))}
      </Kelompok>

      {/* Filter status — hanya status yang benar-benar ada datanya */}
      <Kelompok judul="Status">
        <Cip aktif={!status} onClick={() => setStatus(null)}>
          Semua
        </Cip>
        {Object.keys(LABEL_STATUS)
          .filter((s) => (jumlahStatus.get(s) ?? 0) > 0)
          .map((s) => (
            <Cip
              key={s}
              aktif={status === s}
              onClick={() => setStatus(status === s ? null : s)}
              jumlah={jumlahStatus.get(s) ?? 0}
              nada={NADA_STATUS[s]}
            >
              {LABEL_STATUS[s]}
            </Cip>
          ))}
      </Kelompok>

      {/* Tabel */}
      {hasil.length === 0 ? (
        <Kosong>Tidak ada bedeng yang cocok dengan filter ini.</Kosong>
      ) : (
        <Tabel responsif>
          <thead>
            <tr>
              {/* Header lengket: dengan puluhan baris, judul kolom hilang
                  begitu operator menggulir. */}
              <Th className="sticky top-0 z-10 bg-kertas">Bedeng</Th>
              <Th className="sticky top-0 z-10 bg-kertas">Kartu</Th>
              <Th className="sticky top-0 z-10 bg-kertas">Klon entres</Th>
              <Th className="sticky top-0 z-10 bg-kertas">Status</Th>
              <Th className="sticky top-0 z-10 bg-kertas">Tgl sambung</Th>
            </tr>
          </thead>
          <tbody>
            {hasil.map((b) => {
              const kosong = b.status === "kosong";
              return (
                <Tr
                  key={b.id}
                  onClick={() => router.push(`/bedeng/${b.id}`)}
                  className={cn(
                    "cursor-pointer",
                    // Bedeng kosong diredupkan: 42 dari 302 tidak perlu
                    // menuntut perhatian yang sama dengan bedeng berisi.
                    kosong && "text-samar",
                  )}
                >
                  <Td label="Bedeng" className="font-medium">
                    {/* Tetap tautan sungguhan demi keyboard & klik-kanan,
                        sementara seluruh baris ikut bisa diklik. */}
                    <Link
                      href={`/bedeng/${b.id}`}
                      className="hover:text-utama hover:underline"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {b.label}
                    </Link>
                    {!b.aktif && (
                      <Lencana nada="netral" className="ml-1.5">
                        nonaktif
                      </Lencana>
                    )}
                  </Td>
                  <Td label="Kartu" className="text-redup">
                    {b.nomorKartu ?? "—"}
                  </Td>
                  <Td label="Klon entres">{b.klon ?? "—"}</Td>
                  <Td label="Status">
                    <Lencana nada={NADA_STATUS[b.status] ?? "netral"}>
                      {LABEL_STATUS[b.status]}
                    </Lencana>
                  </Td>
                  <Td label="Tgl sambung" className="whitespace-nowrap text-redup">
                    {b.tanggalSambung ? tanggalPanjang(b.tanggalSambung) : "—"}
                  </Td>
                </Tr>
              );
            })}
          </tbody>
        </Tabel>
      )}
    </div>
  );
}

function Kelompok({ judul, children }: { judul: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="mr-0.5 text-[11px] font-semibold uppercase tracking-wide text-samar">
        {judul}
      </span>
      {children}
    </div>
  );
}

function Cip({
  aktif,
  onClick,
  jumlah,
  nada,
  children,
}: {
  aktif: boolean;
  onClick: () => void;
  jumlah?: number;
  nada?: "netral" | "baik" | "ingat";
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-xs transition-colors",
        aktif
          ? "border-utama bg-utama text-white"
          : "border-garis bg-kertas text-redup hover:border-garis-kuat hover:text-tinta",
      )}
    >
      {!aktif && nada === "ingat" && (
        <span className="size-1.5 rounded-full bg-ingat" aria-hidden />
      )}
      {!aktif && nada === "baik" && (
        <span className="size-1.5 rounded-full bg-baik" aria-hidden />
      )}
      {children}
      {jumlah !== undefined && (
        <span className={cn("tabular", aktif ? "text-white/75" : "text-samar")}>
          {jumlah}
        </span>
      )}
    </button>
  );
}
