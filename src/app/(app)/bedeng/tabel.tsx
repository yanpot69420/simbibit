"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Kartu, Lencana, Tabel, Td, Th, Tr, Kosong } from "@/components/ui";
import { cn, labelBlok, tanggalPanjang } from "@/lib/utils";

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

export type InfoBlok = {
  id: number;
  kode: string;
  nama: string | null;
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

const TITIK_NADA: Record<string, string> = {
  ingat: "bg-ingat",
  baik: "bg-baik",
};

/** Longgar terhadap kapital, spasi, dan tanda hubung: "a07" menemukan "A-07". */
const normal = (s: string) => s.toLowerCase().replace(/[\s-]/g, "");

export function TabelBedeng({
  baris,
  infoBlok,
  bolehTulis,
  blokAwal,
}: {
  baris: BarisBedeng[];
  infoBlok: InfoBlok[];
  /** Viewer tidak diberi tautan ke layar kelola — ia akan ditolak di sana. */
  bolehTulis: boolean;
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

  /** Ringkasan tiap blok untuk kartu: total + rincian status yang ada isinya. */
  const ringkasBlok = useMemo(() => {
    const m = new Map<string, { total: number; status: Map<string, number> }>();
    for (const b of baris) {
      if (!b.aktif && !denganNonaktif) continue;
      let e = m.get(b.kodeBlok);
      if (!e) {
        e = { total: 0, status: new Map() };
        m.set(b.kodeBlok, e);
      }
      e.total += 1;
      e.status.set(b.status, (e.status.get(b.status) ?? 0) + 1);
    }
    return m;
  }, [baris, denganNonaktif]);

  const totalTampil = denganNonaktif
    ? baris.length
    : baris.length - jumlahNonaktif;
  const adaFilter = Boolean(cari || blok || status);

  /*
   * Kartu blok hanya jadi layar depan. Begitu operator mengetik atau memilih
   * blok, tampilannya berganti tabel — mengetik nomor kartu harus langsung
   * memberi hasil, bukan menuntut memilih blok lebih dulu.
   */
  const modeKartu = !cari && !blok && !status;

  const pencarian = (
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
        {modeKartu
          ? `${totalTampil} bedeng di ${ringkasBlok.size} blok`
          : `${hasil.length} dari ${totalTampil} bedeng`}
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
  );

  if (modeKartu) {
    const urut = infoBlok.filter((b) => ringkasBlok.has(b.kode));
    return (
      <div className="space-y-4">
        <Kartu>{pencarian}</Kartu>

        {urut.length === 0 ? (
          <Kartu>
            <Kosong>
              Belum ada bedeng. Tambahkan lewat{" "}
              <Link href="/master/blok" className="text-utama hover:underline">
                Master data → Blok
              </Link>
              .
            </Kosong>
          </Kartu>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {urut.map((b) => {
              const r = ringkasBlok.get(b.kode)!;
              const rincian = Object.keys(LABEL_STATUS)
                .filter((s) => (r.status.get(s) ?? 0) > 0)
                .map((s) => [s, r.status.get(s)!] as const);
              return (
                /*
                 * Kartu dibungkus div, bukan satu <button> utuh, supaya
                 * tautan "Kelola bedeng" bisa berdiri sendiri di dalamnya —
                 * elemen interaktif tidak boleh bersarang di dalam button.
                 */
                <div
                  key={b.kode}
                  className="flex flex-col rounded-lg border border-garis bg-kertas shadow-[0_1px_2px_rgba(16,24,40,.04)] transition-colors hover:border-utama"
                >
                <button
                  type="button"
                  onClick={() => setBlok(b.kode)}
                  className="flex-1 rounded-t-lg p-3.5 text-left transition-colors hover:bg-latar/40"
                >
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-lg font-semibold tracking-tight">
                      {b.kode}
                    </span>
                    <span className="tabular text-xs text-redup">
                      {r.total} bedeng
                    </span>
                  </div>

                  <div className="mt-0.5 flex items-center gap-1.5">
                    <span className="truncate text-xs text-redup">
                      {labelBlok(b.kode, b.nama)}
                    </span>
                    {!b.aktif && <Lencana nada="netral">nonaktif</Lencana>}
                  </div>

                  <div className="mt-2.5 flex flex-wrap gap-x-3 gap-y-1 border-t border-garis/60 pt-2">
                    {rincian.map(([s, n]) => {
                      const nada = NADA_STATUS[s];
                      return (
                        <span
                          key={s}
                          className="inline-flex items-center gap-1 text-[11px]"
                        >
                          {nada && (
                            <span
                              className={cn(
                                "size-1.5 rounded-full",
                                TITIK_NADA[nada],
                              )}
                              aria-hidden
                            />
                          )}
                          <span className="text-redup">{LABEL_STATUS[s]}</span>
                          <span className="tabular font-medium">{n}</span>
                        </span>
                      );
                    })}
                  </div>
                </button>

                {/*
                  Satu-satunya jalan dari layar Produksi ke tempat bedeng
                  ditambah dan dihapus. Sebelumnya tidak ada tautan apa pun
                  ke sana — komentar di page.tsx menulis "tempatnya di Master
                  data → Blok → Kelola", tetapi operator harus menebaknya
                  sendiri dan pindah menu.
                */}
                {bolehTulis && (
                  <div className="border-t border-garis/60 px-3.5 py-1.5 text-right">
                    <Link
                      href={`/master/blok/${b.id}`}
                      className="text-[11px] text-redup hover:text-utama hover:underline"
                    >
                      Kelola bedeng →
                    </Link>
                  </div>
                )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  return (
    <Kartu>
      <div className="space-y-3">
        {pencarian}

        {blok && (
          <button
            type="button"
            onClick={() => {
              setBlok(null);
              setStatus(null);
            }}
            className="inline-flex items-center gap-1 text-xs text-redup hover:text-utama hover:underline"
          >
            ← Semua blok
          </button>
        )}

        {/* Filter blok */}
        <Kelompok judul="Blok">
          <Cip aktif={!blok} onClick={() => setBlok(null)} jumlah={totalTampil}>
            Semua
          </Cip>
          {infoBlok.map((b) => (
            <Cip
              key={b.kode}
              aktif={blok === b.kode}
              onClick={() => setBlok(blok === b.kode ? null : b.kode)}
              jumlah={jumlahBlok.get(b.kode) ?? 0}
            >
              {b.kode}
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
    </Kartu>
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
