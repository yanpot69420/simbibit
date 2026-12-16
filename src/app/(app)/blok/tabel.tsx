"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Kartu, Lencana, Tabel, Td, Th, Tr, Kosong } from "@/components/ui";
import { LABEL_STATUS, NADA_STATUS } from "@/lib/status-bedeng";
import { KEADAAN, LABEL_KEADAAN, type Keadaan } from "@/lib/keadaan-bedeng";
import { BarKomposisi } from "@/components/komposisi";
import { BulletSurvival } from "@/components/bullet-survival";
import { Statistik } from "@/components/kpi-ui";
import { labelBatas, rentangBullet, selisihHari as selisihHariUtc } from "@/lib/survival";
import {
  angka,
  angkaRingkas,
  cn,
  hariIni,
  selisihHari,
  tanggalPanjang,
} from "@/lib/utils";

/**
 * "3 hari lalu" / "hari ini" — jarak yang langsung terbaca tanpa berhitung.
 *
 * Memakai `hariIni()` (tanggal setempat), BUKAN `toISOString()` yang selalu
 * UTC: di WITA hasilnya meleset sehari sepanjang 00:00–08:00, dan "kemarin"
 * yang salah pada layar harian lebih menyesatkan daripada tidak ada sama
 * sekali.
 */
function jarakHari(iso: string): string {
  const n = selisihHari(iso, hariIni());
  if (n <= 0) return "hari ini";
  if (n === 1) return "kemarin";
  return `${n} hari lalu`;
}

/**
 * "Siap sambung 9.900 · Tersambung 100" — dua keadaan terbesar, cukup untuk
 * menerangkan bar tanpa mengubah tinggi baris.
 */
function ringkasKeadaan(keadaan: Record<Keadaan, number> | null): string {
  if (!keadaan) return "belum ada catatan";
  const terisi = KEADAAN.filter((k) => keadaan[k] > 0).sort(
    (a, b) => keadaan[b] - keadaan[a],
  );
  if (terisi.length === 0) return "tidak ada bibit tercatat";
  const utama = terisi
    .slice(0, 2)
    .map((k) => `${LABEL_KEADAAN[k]} ${angka(keadaan[k])}`)
    .join(" · ");
  return terisi.length > 2 ? `${utama} · +${terisi.length - 2}` : utama;
}

export type BarisBedeng = {
  id: number;
  label: string; // A-07
  nomorKartu: string | null;
  klon: string | null;
  status: string;
  kodeBlok: string;
  /** Dibutuhkan tautan: detail bedeng bersarang di `/blok/<blokId>/<id>`. */
  blokId: number;
  tanggalSambung: string | null;
  aktif: boolean;

  /* --- keadaan, bukan identitas (lihat lib/ringkas-bedeng.ts) --- */
  /** Bibit hidup terkini; null = belum ada milestone berangka. */
  populasi: number | null;
  /**
   * Rincian populasi per keadaan. `status` di atas hanya menyebut tahap
   * TERJAUH yang pernah dicapai; isi sesungguhnya bisa campur — bedeng yang
   * baru sebagian disambung berstatus "tersambung" padahal mayoritas isinya
   * masih menunggu. Ini yang membedakan keduanya di layar.
   */
  keadaan: Record<Keadaan, number> | null;
  /** Tanggal milestone terakhir — penanda bedeng yang lama tak disentuh. */
  tanggalTerakhir: string | null;
  adaSelisih: boolean;
  jatuhTempoMonitoring: boolean;
  lewatJendela: boolean;

  /* --- survival (lib/survival-bedeng.ts) --- */
  /** Jumlah disemai; null = tidak diketahui (batch baseline). */
  disemai: number | null;
  /** Hidup ÷ disemai, 0–100; null bila disemai tidak diketahui. */
  survival: number | null;
  /** Tanggal semai batch paling awal — dasar umur bibit. */
  tanggalSemai: string | null;
};

/** Umur bibit dalam bulan, satu desimal: "11,5 bln". */
function umurBibit(tanggalSemai: string): string {
  const hari = selisihHariUtc(tanggalSemai, hariIni());
  if (hari < 60) return `${Math.max(0, hari)} hr`;
  return `${(hari / 30.44).toFixed(1).replace(".", ",")} bln`;
}

/** Bedeng yang isinya lebih dari satu keadaan — hanya di sana bar komposisi bermakna. */
const campuran = (k: Record<Keadaan, number> | null) =>
  k !== null && KEADAAN.filter((x) => k[x] > 0).length > 1;

type Urutan = "nomor" | "survival" | "populasi";

type RingkasBlok = {
  total: number;
  status: Map<string, number>;
  populasi: number;
  /** Bedeng yang populasinya belum diketahui — penyebut populasi tak utuh. */
  tanpaAngka: number;
  /** Jumlah BIBIT per keadaan se-blok. */
  keadaan: Record<Keadaan, number>;
  klon: Map<string, number>;
  perluTindakan: number;
  mendesak: number;
};

/**
 * Data server untuk layar depan daftar blok. Dikunci KODE blok, sama dengan
 * ringkasan klien di atas, supaya keduanya bisa digabung tanpa tabel id.
 */
export type DataStatusBlok = {
  /** `YYYY-MM` — sumbu sparkline, urut naik. */
  bulan: string[];
  perBlok: Record<
    string,
    {
      /** Σ disemai bedeng yang jumlahnya diketahui, dan kematiannya. */
      disemai: number;
      mati: number;
      mati30: number;
      bulanan: number[];
      terlambat: { label: string; jarak: number | null }[];
    }
  >;
};

export type InfoBlok = {
  id: number;
  kode: string;
  nama: string | null;
  aktif: boolean;
};

/** Longgar terhadap kapital, spasi, dan tanda hubung: "a07" menemukan "A-07". */
const normal = (s: string) => s.toLowerCase().replace(/[\s-]/g, "");

export function TabelBedeng({
  baris,
  infoBlok,
  bolehTulis,
  blokAwal,
  satuBlok = false,
  target,
  statusBlok,
}: {
  baris: BarisBedeng[];
  infoBlok: InfoBlok[];
  /** Viewer tidak diberi tautan ke layar kelola — ia akan ditolak di sana. */
  bolehTulis: boolean;
  blokAwal: string | null;
  /**
   * Dipakai halaman satu blok (`/blok/<id>`). Pemilih blok dan tautan
   * "Semua blok" disembunyikan: di sana bloknya sudah ditentukan alamat, dan
   * menawarkan pindah blok lewat cip akan membuat URL dan layar berselisih.
   */
  satuBlok?: boolean;
  /** Target survival dari Pengaturan — garis tegak pada bullet. */
  target: number;
  /** Layar depan daftar blok (tabel status). Tanpa ini, tak ada layar depan. */
  statusBlok?: DataStatusBlok;
}) {
  const router = useRouter();
  const [cari, setCari] = useState("");
  const [blok, setBlok] = useState<string | null>(blokAwal);
  const [status, setStatus] = useState<string | null>(null);
  const [denganNonaktif, setDenganNonaktif] = useState(false);
  const [urutan, setUrutan] = useState<Urutan>("nomor");
  const [tampilKosong, setTampilKosong] = useState(false);

  // Satu rentang untuk seluruh bedeng yang dikirim, supaya bullet sebanding
  // antar baris DAN tidak bergeser saat filter berubah.
  const rentang = useMemo(
    () => rentangBullet(baris.flatMap((b) => (b.survival === null ? [] : [b.survival])), target),
    [baris, target],
  );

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

  /*
   * Bedeng kosong dilipat ke ujung tabel selama operator tidak sedang mencari
   * atau menyaring status: ia tidak berisi bibit, dan di blok yang semua
   * isinya seragam deretan baris kosong hanya memisahkan bedeng yang berisi.
   * Saat mencari, semuanya tampil — nomor kartu bedeng kosong pun harus
   * bisa ditemukan.
   */
  const lipatKosong = !cari && !status && !tampilKosong;
  const tersembunyi = lipatKosong ? hasil.filter((b) => b.status === "kosong").length : 0;
  const tampil = useMemo(() => {
    const sisa = lipatKosong ? hasil.filter((b) => b.status !== "kosong") : hasil;
    if (urutan === "nomor") return sisa;
    // Nilai tak diketahui selalu di ujung, di urutan mana pun.
    const kunci = (b: BarisBedeng) => (urutan === "survival" ? b.survival : b.populasi);
    return [...sisa].sort((a, b) => {
      const x = kunci(a), y = kunci(b);
      if (x === null || y === null) return x === null ? (y === null ? 0 : 1) : -1;
      return urutan === "survival" ? x - y : y - x;
    });
  }, [hasil, lipatKosong, urutan]);
  // Kolom komposisi hanya bila ada isi campuran: bila setiap bedeng hanya
  // berisi satu keadaan, bar-nya penuh satu warna dan mengulang kolom Tahap.
  const adaCampuran = useMemo(() => tampil.some((b) => campuran(b.keadaan)), [tampil]);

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

  /**
   * Ringkasan tiap blok untuk kartu.
   *
   * Selain jumlah bedeng dan rincian status, kartu kini membawa POPULASI —
   * berapa bibit yang benar-benar ada di blok itu — beserta jumlah bedeng yang
   * menunggu tindakan. Tanpa keduanya, delapan kartu hanya berbeda pada huruf
   * kodenya: blok berisi 190 ribu bibit tampak sama pentingnya dengan blok
   * berisi 392 ribu, dan blok yang menyimpan selisih belum dijelaskan tidak
   * bisa dibedakan dari yang tuntas.
   */
  const ringkasBlok = useMemo(() => {
    type Ringkas = RingkasBlok;
    const nolKeadaan = () =>
      Object.fromEntries(KEADAAN.map((k) => [k, 0])) as Record<Keadaan, number>;

    const m = new Map<string, Ringkas>();
    for (const b of baris) {
      if (!b.aktif && !denganNonaktif) continue;
      let e = m.get(b.kodeBlok);
      if (!e) {
        e = {
          total: 0,
          status: new Map(),
          populasi: 0,
          tanpaAngka: 0,
          keadaan: nolKeadaan(),
          klon: new Map(),
          perluTindakan: 0,
          mendesak: 0,
        };
        m.set(b.kodeBlok, e);
      }
      e.total += 1;
      e.status.set(b.status, (e.status.get(b.status) ?? 0) + 1);
      if (b.populasi === null) e.tanpaAngka += 1;
      else e.populasi += b.populasi;
      if (b.keadaan) for (const k of KEADAAN) e.keadaan[k] += b.keadaan[k];
      if (b.klon) e.klon.set(b.klon, (e.klon.get(b.klon) ?? 0) + 1);
      if (b.adaSelisih || b.jatuhTempoMonitoring) e.perluTindakan += 1;
      if (b.lewatJendela) e.mendesak += 1;
    }
    return m;
  }, [baris, denganNonaktif]);

  const totalTampil = denganNonaktif
    ? baris.length
    : baris.length - jumlahNonaktif;
  /*
   * Pada halaman satu blok, filter bloknya BUKAN pilihan pemakai melainkan
   * alamat halaman — jadi ia tidak dihitung sebagai "filter yang bisa
   * dibersihkan". Tanpa pengecualian ini tombol Bersihkan filter selalu
   * tampil di sana, dan menekannya melepas satu-satunya penahan yang membuat
   * komponen ini merender tabel; layar lalu berganti jadi grid kartu blok di
   * dalam halaman blok itu sendiri, tanpa jalan kembali selain memuat ulang.
   */
  const adaFilter = Boolean(cari || status || (!satuBlok && blok));

  /*
   * Kartu blok hanya jadi layar depan. Begitu operator mengetik atau memilih
   * blok, tampilannya berganti tabel — mengetik nomor kartu harus langsung
   * memberi hasil, bukan menuntut memilih blok lebih dulu.
   */
  // `satuBlok` tidak pernah boleh jatuh ke mode kartu: bloknya sudah dipilih
  // oleh alamat halaman, dan kartunya akan menawarkan pindah ke dirinya sendiri.
  const modeKartu = !satuBlok && !cari && !blok && !status;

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
          : `${hasil.length} dari ${totalTampil} bedeng` +
            (tersembunyi > 0 ? ` · ${tersembunyi} kosong dilipat` : "")}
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
            setStatus(null);
            if (!satuBlok) setBlok(null);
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
          <TabelStatusBlok
            blok={urut}
            ringkas={ringkasBlok}
            data={statusBlok}
            target={target}
            bolehTulis={bolehTulis}
          />
        )}
      </div>
    );
  }

  return (
    <Kartu>
      <div className="space-y-3">
        {pencarian}

        {blok && !satuBlok && (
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

        {/* Filter blok — tidak ada gunanya saat bloknya sudah ditentukan URL. */}
        {!satuBlok && (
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
        )}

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

        {/* Urutan — "Survival terendah" menaikkan bedeng bermasalah ke atas. */}
        <Kelompok judul="Urutkan">
          <Cip aktif={urutan === "nomor"} onClick={() => setUrutan("nomor")}>Nomor</Cip>
          <Cip aktif={urutan === "survival"} onClick={() => setUrutan("survival")}>Survival terendah</Cip>
          <Cip aktif={urutan === "populasi"} onClick={() => setUrutan("populasi")}>Populasi terbesar</Cip>
        </Kelompok>

        {/* Tabel */}
        {tampil.length === 0 && tersembunyi === 0 ? (
          <Kosong>Tidak ada bedeng yang cocok dengan filter ini.</Kosong>
        ) : (
          <Tabel responsif>
            <thead>
              <tr>
                {/* Header lengket: dengan puluhan baris, judul kolom hilang
                    begitu operator menggulir. Penanda tindakan menempel pada
                    label bedeng, bukan kolom sendiri yang kosong di hampir
                    semua baris. */}
                <Th className="sticky top-0 z-10 bg-kertas">Bedeng</Th>
                <Th className="sticky top-0 z-10 bg-kertas">Klon / varietas</Th>
                {/* "Tahap terjauh", bukan "Status": isi bedeng bisa campur. */}
                <Th className="sticky top-0 z-10 bg-kertas">Tahap terjauh</Th>
                {adaCampuran && <Th className="sticky top-0 z-10 bg-kertas">Komposisi</Th>}
                <Th className="sticky top-0 z-10 bg-kertas text-right">Populasi / disemai</Th>
                <Th className="sticky top-0 z-10 bg-kertas">Survival · target {labelBatas(target)}%</Th>
                <Th className="sticky top-0 z-10 bg-kertas text-right">Umur</Th>
                <Th className="sticky top-0 z-10 bg-kertas">Dicatat</Th>
              </tr>
            </thead>
            <tbody>
              {tampil.map((b) => {
                const kosong = b.status === "kosong";
                return (
                  <Tr
                    key={b.id}
                    onClick={() => router.push(`/blok/${b.blokId}/${b.id}`)}
                    className={cn("cursor-pointer", kosong && "text-samar")}
                  >
                    <Td label="Bedeng" className="font-medium">
                      {/* Isi sel bermuatan lebih dari satu elemen selalu
                          dibungkus SATU div: di layar < lg tabel ini menjadi
                          kartu dan tiap sel berubah flex "label … nilai"
                          (globals.css, table.responsif). */}
                      <div className="min-w-0">
                        {/* Tetap tautan sungguhan demi keyboard & klik-kanan,
                            sementara seluruh baris ikut bisa diklik. */}
                        <Link
                          href={`/blok/${b.blokId}/${b.id}`}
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
                        {b.jatuhTempoMonitoring && (
                          <Lencana
                            nada={b.lewatJendela ? "bahaya" : "ingat"}
                            className="ml-1.5"
                          >
                            {b.lewatJendela ? "lewat H+21" : "monitoring"}
                          </Lencana>
                        )}
                        {b.adaSelisih && (
                          <Lencana nada="ingat" className="ml-1.5">
                            selisih
                          </Lencana>
                        )}
                        {b.nomorKartu && (
                          <div className="text-xs font-normal text-samar">{b.nomorKartu}</div>
                        )}
                      </div>
                    </Td>
                    <Td label="Klon / varietas">{b.klon ?? "—"}</Td>
                    <Td label="Tahap terjauh">
                      <div>
                        <Lencana nada={NADA_STATUS[b.status] ?? "netral"}>
                          {LABEL_STATUS[b.status]}
                        </Lencana>
                        {b.tanggalSambung && (
                          <div className="whitespace-nowrap text-xs text-samar">
                            sambung {tanggalPanjang(b.tanggalSambung)}
                          </div>
                        )}
                      </div>
                    </Td>
                    {adaCampuran && (
                      <Td label="Komposisi" className="min-w-[160px]">
                        <div className="min-w-0 flex-1">
                          {campuran(b.keadaan) ? (
                            <>
                              <BarKomposisi keadaan={b.keadaan} />
                              <div className="mt-1 truncate text-[11px] leading-tight text-samar">
                                {ringkasKeadaan(b.keadaan)}
                              </div>
                            </>
                          ) : (
                            <span className="text-[11px] text-samar">{ringkasKeadaan(b.keadaan)}</span>
                          )}
                        </div>
                      </Td>
                    )}
                    {/* Populasi kini (dari catatan tahap) berdampingan dengan
                        jumlah disemai — "berapa yang tersisa dari berapa". */}
                    <Td label="Populasi / disemai" className="tabular whitespace-nowrap text-right">
                      <div>
                        {b.populasi === null ? (
                          <span className="text-samar">—</span>
                        ) : (
                          <span className="font-medium">{angka(b.populasi)}</span>
                        )}
                        {b.disemai !== null && (
                          <span className="text-xs text-samar"> / {angka(b.disemai)}</span>
                        )}
                      </div>
                    </Td>
                    <Td label="Survival" className="min-w-[150px]">
                      <BulletSurvival persen={b.survival} target={target} rentang={rentang} />
                    </Td>
                    <Td label="Umur" className="tabular whitespace-nowrap text-right text-redup">
                      {b.tanggalSemai ? (
                        <span title={`disemai ${tanggalPanjang(b.tanggalSemai)}`}>
                          {umurBibit(b.tanggalSemai)}
                        </span>
                      ) : (
                        <span className="text-samar">—</span>
                      )}
                    </Td>
                    {/* Jarak hari saja; tanggal lengkapnya jadi tooltip. */}
                    <Td label="Dicatat" className="whitespace-nowrap text-redup">
                      {b.tanggalTerakhir ? (
                        <span title={tanggalPanjang(b.tanggalTerakhir)}>
                          {jarakHari(b.tanggalTerakhir)}
                        </span>
                      ) : (
                        <span className="text-samar">belum ada</span>
                      )}
                    </Td>
                  </Tr>
                );
              })}
            </tbody>
          </Tabel>
        )}
        {tersembunyi > 0 && (
          <button
            type="button"
            onClick={() => setTampilKosong(true)}
            className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs text-redup hover:bg-latar hover:text-tinta"
          >
            ▸ Tampilkan {tersembunyi} bedeng kosong
          </button>
        )}
        {tampilKosong && !cari && !status && (
          <button
            type="button"
            onClick={() => setTampilKosong(false)}
            className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs text-redup hover:bg-latar hover:text-tinta"
          >
            ▾ Lipat bedeng kosong
          </button>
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

const NAMA_BULAN = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
const namaBulan = (ym: string) => NAMA_BULAN[+ym.slice(5, 7) - 1];
const persenId = (v: number, d = 1) => v.toFixed(d).replace(".", ",");

/**
 * Layar depan daftar blok: baris angka persemaian lalu SATU BARIS PER BLOK.
 *
 * Dulu kartu per blok. Kartu memuat populasi dan bar komposisi, tetapi begitu
 * semua bibit sampai di tahap yang sama, bar-nya penuh satu warna di sebelas
 * kartu dan tidak ada yang bisa dibandingkan. Tabel status (pola "status
 * table" Stephen Few) menaruh tiap ukuran di kolomnya sendiri dengan skala
 * yang sama di semua baris, jadi blok yang menyimpang terbaca dari bentuk,
 * bukan dari membaca sebelas angka satu per satu.
 */
function TabelStatusBlok({
  blok,
  ringkas,
  data,
  target,
  bolehTulis,
}: {
  blok: InfoBlok[];
  ringkas: Map<string, RingkasBlok>;
  data: DataStatusBlok | undefined;
  target: number;
  bolehTulis: boolean;
}) {
  const router = useRouter();
  const baris = blok.map((b) => {
    const r = ringkas.get(b.kode)!;
    const d = data?.perBlok[b.kode];
    const survival = d && d.disemai > 0 ? ((d.disemai - d.mati) / d.disemai) * 100 : null;
    // Laju bulanan = kematian bulan itu ÷ disemai: sebanding antar blok yang
    // ukurannya berbeda empat kali lipat, tidak seperti jumlah mentah.
    const laju = d && d.disemai > 0 ? d.bulanan.map((m) => (m / d.disemai) * 100) : null;
    const perhatian =
      r.perluTindakan > 0 || (d?.terlambat.length ?? 0) > 0 || (survival !== null && survival < target);
    return { b, r, d, survival, laju, perhatian };
  });

  const totalPopulasi = baris.reduce((s, x) => s + x.r.populasi, 0);
  const totalDisemai = baris.reduce((s, x) => s + (x.d?.disemai ?? 0), 0);
  const totalMati = baris.reduce((s, x) => s + (x.d?.mati ?? 0), 0);
  const mati30 = baris.reduce((s, x) => s + (x.d?.mati30 ?? 0), 0);
  const blokMati30 = baris.filter((x) => (x.d?.mati30 ?? 0) > 0).length;
  const survivalTotal = totalDisemai > 0 ? ((totalDisemai - totalMati) / totalDisemai) * 100 : null;
  const perhatian = baris.filter((x) => x.perhatian);
  const populasiMaks = Math.max(1, ...baris.map((x) => x.r.populasi));
  const lajuMaks = Math.max(0.01, ...baris.flatMap((x) => x.laju ?? []));
  const rentang = rentangBullet(baris.flatMap((x) => (x.survival === null ? [] : [x.survival])), target);
  const bulan = data?.bulan ?? [];

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Statistik
          label="Populasi hidup"
          nilai={angkaRingkas(totalPopulasi)}
          ket={totalDisemai > 0 ? `dari ${angkaRingkas(totalDisemai)} disemai tercatat` : undefined}
        />
        <Statistik
          label="Survival persemaian"
          nilai={survivalTotal === null ? "tidak tersedia" : `${persenId(survivalTotal)}%`}
          takTersedia={survivalTotal === null}
          nada={survivalTotal === null ? "netral" : survivalTotal < target ? "bahaya" : "baik"}
          ket={`target ${labelBatas(target)}%`}
        />
        <Statistik
          label="Kematian 30 hari"
          nilai={angka(mati30)}
          ket={mati30 === 0 ? "tidak ada kematian tercatat" : `di ${blokMati30} blok`}
        />
        <Statistik
          label="Blok perlu perhatian"
          nilai={String(perhatian.length)}
          nada={perhatian.length > 0 ? "ingat" : "baik"}
          ket={
            perhatian.length === 0
              ? "jadwal & survival sesuai"
              : perhatian.map((x) => x.b.kode).join(", ")
          }
        />
      </div>

      <Kartu>
        <Tabel responsif>
          <thead>
            <tr>
              <Th>Blok</Th>
              <Th>Populasi hidup</Th>
              <Th>Survival · target {labelBatas(target)}%</Th>
              <Th>
                Laju mati / bulan
                {bulan.length > 0 && (
                  <span className="font-normal normal-case text-samar">
                    {" "}
                    {namaBulan(bulan[0])}–{namaBulan(bulan.at(-1)!)}
                  </span>
                )}
              </Th>
              <Th>Status</Th>
              {bolehTulis && <Th className="text-right">Struktur</Th>}
            </tr>
          </thead>
          <tbody>
            {baris.map(({ b, r, d, survival, laju }) => (
              <Tr key={b.kode} onClick={() => router.push(`/blok/${b.id}`)} className="cursor-pointer">
                <Td label="Blok">
                  <div className="min-w-0">
                    <Link
                      href={`/blok/${b.id}`}
                      onClick={(e) => e.stopPropagation()}
                      className="text-base font-semibold hover:text-utama hover:underline"
                    >
                      {b.kode}
                    </Link>
                    <span className="text-xs text-redup"> · {r.total} bedeng</span>
                    {!b.aktif && (
                      <Lencana nada="netral" className="ml-1.5">
                        nonaktif
                      </Lencana>
                    )}
                    <div className="max-w-[14rem] truncate text-xs text-samar">
                      {r.klon.size === 0
                        ? "Belum disambung"
                        : [...r.klon.entries()].sort((x, y) => y[1] - x[1]).map(([n]) => n).join(" & ")}
                    </div>
                  </div>
                </Td>
                <Td label="Populasi hidup" className="min-w-[150px]">
                  <div className="flex min-w-0 flex-1 items-center gap-2">
                    <div className="h-1.5 min-w-12 flex-1 rounded-full bg-netral-terang" aria-hidden>
                      <div
                        className="h-1.5 rounded-full bg-utama"
                        style={{ width: `${(r.populasi / populasiMaks) * 100}%` }}
                      />
                    </div>
                    <span className="tabular w-14 shrink-0 text-right text-sm">
                      {r.populasi > 0 ? angkaRingkas(r.populasi) : "—"}
                    </span>
                  </div>
                </Td>
                <Td label="Survival" className="min-w-[160px]">
                  <BulletSurvival persen={survival} target={target} rentang={rentang} />
                </Td>
                <Td label="Laju mati / bulan">
                  {laju ? (
                    <Sparkline nilai={laju} maks={lajuMaks} bulan={bulan} kode={b.kode} mentah={d!.bulanan} />
                  ) : (
                    <span className="text-xs text-samar">—</span>
                  )}
                </Td>
                <Td label="Status">
                  <div className="flex flex-wrap justify-end gap-1 lg:justify-start">
                    {r.perluTindakan > 0 && (
                      <Lencana nada={r.mendesak > 0 ? "bahaya" : "ingat"}>
                        {r.perluTindakan} bedeng perlu tindakan
                      </Lencana>
                    )}
                    {survival !== null && survival < target && (
                      <Lencana nada="bahaya">di bawah target</Lencana>
                    )}
                    {d?.terlambat.slice(0, 2).map((t) => (
                      <Lencana key={t.label} nada="ingat">
                        {t.label} {t.jarak === null ? "belum pernah" : `terlambat · ${t.jarak} hr`}
                      </Lencana>
                    ))}
                    {(d?.terlambat.length ?? 0) > 2 && (
                      <Lencana nada="ingat">+{d!.terlambat.length - 2}</Lencana>
                    )}
                    {r.perluTindakan === 0 &&
                      (d?.terlambat.length ?? 0) === 0 &&
                      !(survival !== null && survival < target) && (
                        <Lencana nada="baik">sesuai jadwal</Lencana>
                      )}
                  </div>
                </Td>
                {bolehTulis && (
                  <Td label="Struktur" className="text-right">
                    <Link
                      href={`/master/blok/${b.id}`}
                      onClick={(e) => e.stopPropagation()}
                      className="whitespace-nowrap text-xs font-medium text-utama hover:underline"
                    >
                      Kelola →
                    </Link>
                  </Td>
                )}
              </Tr>
            ))}
          </tbody>
        </Tabel>
        <p className="mt-3 text-[11px] text-samar">
          Survival = hidup ÷ disemai pada bedeng yang jumlah disemainya diketahui; garis tegak = target.
          Laju mati = kematian bulan itu ÷ disemai, skala sama di semua baris; bulan terakhir belum
          genap. Status jadwal memakai selang di Pengaturan, sama dengan rekap pemeliharaan.
        </p>
      </Kartu>
    </div>
  );
}

/** Garis tren kecil seukuran teks; titik merah = bulan tertinggi. */
function Sparkline({
  nilai,
  maks,
  bulan,
  kode,
  mentah,
}: {
  nilai: number[];
  maks: number;
  bulan: string[];
  kode: string;
  mentah: number[];
}) {
  const W = 84, H = 26, P = 3;
  const x = (i: number) => P + (i * (W - 2 * P)) / Math.max(1, nilai.length - 1);
  const y = (v: number) => H - P - (v / maks) * (H - 2 * P);
  const puncak = nilai.indexOf(Math.max(...nilai));
  const ringkas = bulan
    .map((b, i) => `${namaBulan(b)} ${persenId(nilai[i], 2)}% (${angka(mentah[i])})`)
    .join(", ");
  return (
    <div className="flex items-center gap-2">
      <svg width={W} height={H} role="img" aria-label={`Laju kematian blok ${kode}: ${ringkas}`}>
        <title>{ringkas}</title>
        <line x1={P} x2={W - P} y1={H - P} y2={H - P} stroke="#e3e8e5" />
        <polyline
          points={nilai.map((v, i) => `${x(i)},${y(v)}`).join(" ")}
          fill="none"
          stroke="#56655d"
          strokeWidth={1.5}
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        {nilai[puncak] > 0 && <circle cx={x(puncak)} cy={y(nilai[puncak])} r={2.5} fill="#a3231d" />}
      </svg>
      <span className="tabular text-[11px] text-samar">
        puncak {namaBulan(bulan[puncak])} {persenId(nilai[puncak], 1)}%
      </span>
    </div>
  );
}
