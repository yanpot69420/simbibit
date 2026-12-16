"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Kartu, Lencana, Tabel, Td, Th, Tr, Kosong } from "@/components/ui";
import { LABEL_STATUS, NADA_STATUS } from "@/lib/status-bedeng";
import { KEADAAN, LABEL_KEADAAN, type Keadaan } from "@/lib/keadaan-bedeng";
import { BarKomposisi } from "@/components/komposisi";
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
    type Ringkas = {
      total: number;
      status: Map<string, number>;
      populasi: number;
      /** Bedeng yang populasinya belum diketahui — penyebut populasi tak utuh. */
      tanpaAngka: number;
      /** Jumlah BIBIT per keadaan se-blok — bahan bar proporsi kartu. */
      keadaan: Record<Keadaan, number>;
      klon: Map<string, number>;
      perluTindakan: number;
      mendesak: number;
    };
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
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {urut.map((b) => {
              const r = ringkasBlok.get(b.kode)!;
              const keadaanTeratas = KEADAAN.filter((k) => r.keadaan[k] > 0)
                .map((k) => [k, r.keadaan[k]] as const)
                .sort((a, c) => c[1] - a[1]);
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
                <Link
                  href={`/blok/${b.id}`}
                  className="flex-1 rounded-t-lg p-3.5 text-left transition-colors hover:bg-latar/40"
                >
                  {/*
                    Kode blok jadi elemen TERBESAR di kartu. Yang dicari mata
                    saat memindai delapan kartu adalah "blok mana", bukan
                    "angka berapa" — sebelumnya kode 18 px kalah oleh populasi
                    20 px, dan selisih setipis itu terbaca sebagai
                    ketidakkonsistenan, bukan hierarki.
                    `labelBlok` DIHAPUS dari sini: isinya "Blok A", harfiah
                    kata "Blok" ditambah kode yang sudah tercetak besar.
                  */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-2xl font-semibold leading-none tracking-tight">
                        {b.kode}
                      </div>
                      {/*
                        Satu baris, dipotong bila kepanjangan. Sebelumnya baris
                        ini memuat jumlah bedeng SEKALIGUS klon dan membungkus
                        jadi 1–3 baris tergantung panjang namanya, sehingga
                        tinggi kartu ikut berbeda-beda dan barisnya tidak
                        sejajar. Jumlah bedeng dipindah ke baris populasi yang
                        posisinya tetap; komposisi klon lengkap tetap ada di
                        tabel begitu bloknya dibuka.
                      */}
                      <div className="mt-1.5 truncate text-xs text-redup">
                        {r.klon.size === 0
                          ? "Belum disambung"
                          : [...r.klon.entries()]
                              .sort((a, c) => c[1] - a[1])
                              .map(([nama]) => nama)
                              .join(" & ")}
                      </div>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1">
                      {r.perluTindakan > 0 && (
                        <Lencana nada={r.mendesak > 0 ? "bahaya" : "ingat"}>
                          {r.perluTindakan} perlu tindakan
                        </Lencana>
                      )}
                      {!b.aktif && <Lencana nada="netral">nonaktif</Lencana>}
                    </div>
                  </div>

                  {/* Angka pokok blok ini: berapa bibit yang benar-benar ada. */}
                  <div className="mt-3 flex items-baseline gap-1.5">
                    <span className="tabular text-lg font-semibold tracking-tight">
                      {r.populasi > 0 ? angkaRingkas(r.populasi) : "—"}
                    </span>
                    <span className="text-xs text-redup">bibit</span>
                    <span className="tabular ml-auto whitespace-nowrap text-xs text-redup">
                      {r.total} bedeng
                    </span>
                  </div>

                  {/*
                    Bar proporsi menghitung BIBIT per keadaan, bukan bedeng per
                    status. Keduanya terlihat mirip tetapi menjawab pertanyaan
                    berbeda: "berapa bedeng yang labelnya tersambung" tidak sama
                    dengan "berapa bibit yang sudah tersambung", dan sejak
                    penyambungan berjalan sebagian, satu bedeng berlabel
                    tersambung bisa berisi 99% batang bawah yang masih menunggu.
                    Yang dikejar operator adalah angka bibitnya.
                  */}
                  <div className="mt-2">
                    <BarKomposisi keadaan={r.keadaan} tinggi="h-1.5" />
                  </div>
                  <div className="mt-1.5 truncate text-xs text-redup">
                    {keadaanTeratas.length === 0
                      ? "Belum ada data tahap"
                      : keadaanTeratas
                          .slice(0, 2)
                          .map(([k, n]) => `${LABEL_KEADAAN[k]} ${angkaRingkas(n)}`)
                          .join(" · ")}
                    {keadaanTeratas.length > 2 && ` · +${keadaanTeratas.length - 2} lain`}
                  </div>
                </Link>

                {/*
                  Satu-satunya jalan dari layar Produksi ke tempat bedeng
                  ditambah dan dihapus. Sebelumnya tidak ada tautan apa pun
                  ke sana — komentar di page.tsx menulis "tempatnya di Master
                  data → Blok → Kelola", tetapi operator harus menebaknya
                  sendiri dan pindah menu.
                */}
                {bolehTulis && (
                  <div className="border-t border-garis/60 px-3.5 py-2">
                    {/* Ukuran teks dinaikkan ke 12 px berwarna utama: sebagai
                        11 px abu-abu ia terbaca sebagai keterangan, bukan
                        sesuatu yang bisa ditekan. */}
                    <Link
                      href={`/master/blok/${b.id}`}
                      className="text-xs font-medium text-utama hover:underline"
                    >
                      Kelola struktur →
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

        {/* Tabel */}
        {hasil.length === 0 ? (
          <Kosong>Tidak ada bedeng yang cocok dengan filter ini.</Kosong>
        ) : (
          <Tabel responsif>
            <thead>
              <tr>
                {/* Header lengket: dengan puluhan baris, judul kolom hilang
                    begitu operator menggulir. */}
                {/*
                  "Perlu tindakan" DIHAPUS sebagai kolom. Ia selebar 171 px
                  tetapi kosong di 9 dari 10 baris — seluruh sistem cuma punya
                  5 bedeng bertanda dari 289. Memberi kolom tetap untuk hal
                  yang hampir tak pernah muncul membuat setiap baris normal
                  membayar lebarnya; penandanya kini menempel pada label bedeng,
                  tempat ia justru lebih mudah dihubungkan dengan barisnya.
                */}
                <Th className="sticky top-0 z-10 bg-kertas">Bedeng</Th>
                <Th className="sticky top-0 z-10 bg-kertas">Klon / varietas</Th>
                {/*
                  "Status" diganti "Tahap terjauh". Kolom ini memang hanya
                  menyebut tahap TERJAUH yang pernah dicapai bedeng, dan
                  menamainya "Status" membuatnya terbaca sebagai keadaan seluruh
                  isi bedeng — padahal kolom Komposisi di sebelahnya kerap
                  menunjukkan sebaliknya.
                */}
                <Th className="sticky top-0 z-10 bg-kertas">Tahap terjauh</Th>
                <Th className="sticky top-0 z-10 bg-kertas">Komposisi</Th>
                <Th className="sticky top-0 z-10 bg-kertas text-right">Populasi</Th>
                <Th className="sticky top-0 z-10 bg-kertas">Dicatat</Th>
              </tr>
            </thead>
            <tbody>
              {hasil.map((b) => {
                const kosong = b.status === "kosong";
                return (
                  <Tr
                    key={b.id}
                    onClick={() => router.push(`/blok/${b.blokId}/${b.id}`)}
                    className={cn(
                      "cursor-pointer",
                      // Bedeng kosong diredupkan: 42 dari 302 tidak perlu
                      // menuntut perhatian yang sama dengan bedeng berisi.
                      kosong && "text-samar",
                    )}
                  >
                    <Td label="Bedeng" className="font-medium">
                      {/* Isi sel bermuatan lebih dari satu elemen selalu
                          dibungkus SATU div: di layar < lg tabel ini menjadi
                          kartu dan tiap sel berubah flex "label … nilai"
                          (globals.css, table.responsif). Tanpa pembungkus,
                          tiap anak jadi item flex sendiri — label, lencana,
                          dan nomor kartu tercerai-berai, dan teks komposisi
                          terjepit hingga terpotong jadi "Siap s…". */}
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
                        {/* Penanda menempel pada labelnya, bukan di kolom
                            tersendiri di ujung baris. */}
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
                        {/* Nomor kartu turun jadi baris kedua, bukan kolom
                            sendiri: ia hanya dibutuhkan saat mencocokkan kartu
                            fisik, dan isinya selalu bisa ditebak dari label. */}
                        {b.nomorKartu && (
                          <div className="text-xs text-samar">{b.nomorKartu}</div>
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
                    <Td label="Komposisi" className="min-w-[160px]">
                      {/* flex-1: di tampilan kartu pembungkus ini mengisi sisa
                          lebar di samping label, jadi bar dan teksnya bertumpuk
                          selebar kartu, bukan berbagi satu baris. */}
                      <div className="min-w-0 flex-1">
                        <BarKomposisi keadaan={b.keadaan} />
                        <div className="mt-1 truncate text-[11px] leading-tight text-samar">
                          {ringkasKeadaan(b.keadaan)}
                        </div>
                      </div>
                    </Td>
                    <Td label="Populasi" className="tabular text-right">
                      {b.populasi === null ? (
                        <span className="text-samar">—</span>
                      ) : (
                        angka(b.populasi)
                      )}
                    </Td>
                    {/* Jarak hari saja — itu yang menjawab "bedeng ini
                        terlantar atau tidak". Tanggal lengkapnya jadi tooltip;
                        memuat keduanya menghabiskan 210 px untuk satu fakta. */}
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
