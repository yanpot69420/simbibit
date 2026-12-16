/**
 * Potongan tampilan beranda: baris tenggat kontrak, antrian kerja, dan daftar
 * kelengkapan data untuk pemeriksa. Semuanya server component — tidak ada
 * keadaan di sisi klien, hanya tautan.
 *
 * Status selalu dibawa ikon + kata, bukan warna saja: daftar ini dibaca di
 * ponsel di bawah terik, tempat beda merah dan kuning mudah hilang.
 */

import Link from "next/link";
import { CircleAlert, CircleCheck, CircleX, Clock, TriangleAlert, type LucideIcon } from "lucide-react";
import { Kosong } from "@/components/ui";
import { Statistik, fpersen, type Nada } from "@/components/kpi-ui";
import { angka, angkaRingkas, cn, tanggalPanjang } from "@/lib/utils";
import { labelBatas } from "@/lib/survival";
import {
  LABEL_KELOMPOK_ANTRIAN,
  type ButirAntrian,
  type ButirKelengkapan,
  type KelompokAntrian,
  type Tenggat,
} from "@/lib/beranda";

/** "Selasa, 16 Desember 2026 · 16 hari menuju batas kontrak 31 Desember 2026" */
export function kalimatTenggat(t: Tenggat): string {
  const hari = new Date(`${t.hariIni}T00:00:00`).toLocaleDateString("id-ID", { weekday: "long" });
  const kini = `${hari}, ${tanggalPanjang(t.hariIni)}`;
  if (t.lewat) return `${kini} · batas kontrak ${tanggalPanjang(t.batas)} sudah lewat`;
  if (t.sisaHari === 1) return `${kini} · hari terakhir batas kontrak`;
  return `${kini} · ${t.sisaHari} hari menuju batas kontrak ${tanggalPanjang(t.batas)}`;
}

export function BarisTenggat({
  t,
  stokSiapSalur,
  survival,
  target,
}: {
  t: Tenggat;
  stokSiapSalur: number;
  survival: number | null;
  target: number;
}) {
  const persenSalur = t.target ? (t.tersalur / t.target) * 100 : null;

  let laju: { nilai: React.ReactNode; ket: React.ReactNode; nada: Nada };
  if (t.sisa === 0) {
    laju = { nilai: "tercapai", ket: "target kontrak sudah tersalur", nada: "baik" };
  } else if (t.lewat) {
    laju = {
      nilai: "lewat batas",
      ket: `sisa ${angka(t.sisa)} bibit belum tersalur`,
      nada: "bahaya",
    };
  } else {
    const kurang = t.kapasitasHarian > 0 && t.lajuPerlu! > t.kapasitasHarian;
    laju = {
      nilai: `${angkaRingkas(t.lajuPerlu)}/hari`,
      ket:
        t.armadaAktif === 0 ? (
          "belum ada armada aktif di Master data"
        ) : (
          <>
            {kurang && <b className="font-semibold text-bahaya">melebihi </b>}
            kapasitas armada ±{angkaRingkas(t.kapasitasHarian)}/hari ({t.armadaAktif} truk, siklus{" "}
            {String(t.siklus).replace(".", ",")} hari)
          </>
        ),
      nada: kurang ? "bahaya" : t.lajuPerlu! > t.kapasitasHarian * 0.8 ? "ingat" : "baik",
    };
  }

  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <Statistik
        label="Tersalur (BAST sah)"
        nilai={angkaRingkas(t.tersalur)}
        ket={`dari target ${angkaRingkas(t.target)} · ${fpersen(persenSalur)}`}
      />
      <Statistik label="Laju salur dibutuhkan" nilai={laju.nilai} ket={laju.ket} nada={laju.nada} />
      <Statistik
        label="Stok siap salur"
        nilai={angkaRingkas(stokSiapSalur)}
        ket={
          t.sisa === 0
            ? "lolos seleksi, belum teralokasi"
            : stokSiapSalur >= t.sisa
              ? "cukup untuk sisa target"
              : `kurang ${angkaRingkas(t.sisa - stokSiapSalur)} dari sisa target`
        }
        nada={t.sisa > 0 && stokSiapSalur < t.sisa ? "ingat" : "netral"}
      />
      <Statistik
        label="Survival persemaian"
        nilai={fpersen(survival)}
        takTersedia={survival === null}
        ket={
          survival === null
            ? "jumlah semai belum diketahui"
            : `target ${labelBatas(target)}% · ${survival >= target ? "tercapai" : "di bawah target"}`
        }
        nada={survival === null ? "netral" : survival >= target ? "baik" : "bahaya"}
      />
    </div>
  );
}

/* ------------------------------------------------------------------ */

const URUTAN_KELOMPOK: KelompokAntrian[] = ["tunggakan", "pemeliharaan", "pencatatan", "penyaluran"];

const IKON_NADA: Record<ButirAntrian["nada"], { ikon: LucideIcon; kelas: string; kata: string }> = {
  bahaya: { ikon: CircleAlert, kelas: "text-bahaya", kata: "Mendesak" },
  ingat: { ikon: TriangleAlert, kelas: "text-ingat", kata: "Terlambat" },
  netral: { ikon: Clock, kelas: "text-redup", kata: "Perlu dicek" },
};

/** Ringkasan untuk lencana judul kartu: jumlah butir dan yang terlambat. */
export function ringkasAntrian(butir: ButirAntrian[]) {
  const terlambat = butir.filter((b) => b.nada !== "netral").length;
  const mendesak = butir.some((b) => b.nada === "bahaya");
  return { jumlah: butir.length, terlambat, mendesak };
}

export function AntrianKerja({ butir }: { butir: ButirAntrian[] }) {
  if (butir.length === 0) {
    return <Kosong>Tidak ada yang menunggu. Input harian dan jadwal pemeliharaan sudah beres.</Kosong>;
  }
  return (
    <div className="space-y-3">
      {URUTAN_KELOMPOK.map((k) => {
        const isi = butir.filter((b) => b.kelompok === k);
        if (isi.length === 0) return null;
        return (
          <section key={k} aria-label={LABEL_KELOMPOK_ANTRIAN[k]}>
            <h3 className="mb-1 text-[11px] font-medium uppercase tracking-wide text-redup">
              {LABEL_KELOMPOK_ANTRIAN[k]}
            </h3>
            <ul className="divide-y divide-garis/70 border-y border-garis/70">
              {isi.map((b, i) => {
                const { ikon: Ikon, kelas, kata } = IKON_NADA[b.nada];
                return (
                  <li key={`${k}-${i}`}>
                    <Link
                      href={b.href}
                      className="group flex items-start gap-2.5 py-2 hover:bg-latar/60"
                    >
                      <Ikon className={cn("mt-0.5 size-4 shrink-0", kelas)} aria-hidden />
                      <span className="min-w-0 flex-1">
                        <span className="sr-only">{kata}: </span>
                        <span className="block text-sm group-hover:underline">{b.judul}</span>
                        <span className="block text-xs text-redup">{b.ket}</span>
                      </span>
                      <span className="shrink-0 pt-0.5 text-xs font-medium text-utama">
                        {b.aksi} →
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

/* ------------------------------------------------------------------ */

export function DaftarKelengkapan({ butir }: { butir: ButirKelengkapan[] }) {
  // Yang kosong naik ke atas; urutan dalam tiap kelompok tetap.
  const urut = [...butir.filter((b) => !b.ok), ...butir.filter((b) => b.ok)];
  return (
    <ul className="divide-y divide-garis/70">
      {urut.map((b) => (
        <li key={b.kunci}>
          <Link href={b.href} className="group flex items-start gap-2.5 py-2 hover:bg-latar/60">
            {b.ok ? (
              <CircleCheck className="mt-0.5 size-4 shrink-0 text-utama" aria-hidden />
            ) : (
              <CircleX className="mt-0.5 size-4 shrink-0 text-bahaya" aria-hidden />
            )}
            <span className="min-w-0 flex-1">
              <span className="sr-only">{b.ok ? "Lengkap" : "Belum lengkap"}: </span>
              <span className="block text-sm group-hover:underline">{b.judul}</span>
              <span className="block text-xs text-redup">{b.ket}</span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
