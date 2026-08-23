/**
 * Bar bertumpuk proporsi keadaan bibit dalam satu bedeng.
 *
 * Tanpa "use client" dan tanpa hook, jadi ia sah dipakai halaman server
 * (detail bedeng) maupun komponen klien (daftar bedeng). Ia hanya boleh
 * menarik `keadaan-bedeng.ts`; menarik `komposisi-bedeng.ts` yang `server-only`
 * akan mematahkan pemakaian di klien.
 */

import { angkaRingkas, cn } from "@/lib/utils";
import {
  KEADAAN,
  LABEL_KEADAAN,
  VAR_KEADAAN,
  VAR_KEADAAN_TERANG,
  WARNA_KEADAAN,
  WARNA_KEADAAN_TERANG,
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
    /*
     * CELAH 2 px memisahkan potongan, bukan garis tepi.
     *
     * Inilah pembeda yang sebenarnya. Tujuh keadaan ini tahap corong, jadi
     * warnanya wajib satu rona menanjak — dan enam langkah satu rona mustahil
     * berjarak cukup untuk dibedakan dari warnanya saja (terukur ~ΔE 8, ambang
     * 15). Celah sewarna permukaan menutup selisih itu tanpa mengorbankan
     * urutannya. Garis tepi tidak dipakai: ia menambah tinta yang bukan data.
     *
     * Lebarnya lewat `flex-grow`, bukan `width: %`. Dengan basis nol, celah
     * memakan ruang lebih dulu lalu sisanya dibagi menurut proporsi — kalau
     * memakai persen, jumlahnya melewati 100% dan potongan terakhir terpotong.
     */
    <div
      className={cn("flex w-full gap-[2px] overflow-hidden rounded-full", tinggi, className)}
      role="img"
      aria-label={terisi
        .map((k) => `${LABEL_KEADAAN[k]} ${angka(keadaan[k])}`)
        .join(", ")}
    >
      {terisi.map((k) => (
        <div
          key={k}
          className={cn("bar-tahap min-w-px", WARNA_KEADAAN[k])}
          style={{ flex: `${keadaan[k]} 1 0%` }}
          title={`${LABEL_KEADAAN[k]}: ${angka(keadaan[k])} (${Math.round(
            (keadaan[k] / total) * 100,
          )}%)`}
        />
      ))}
    </div>
  );
}

/**
 * Batang per keadaan — satu baris per tahap, bukan satu bar bertumpuk.
 *
 * Bar bertumpuk bagus untuk melihat proporsi sekilas, tetapi tahap yang kecil
 * praktis lenyap di dalamnya: "perlu perawatan" 4.438 dari 1,87 juta hanya
 * selebar 0,2% dan tidak akan pernah terbaca. Bentuk ini memberi tiap tahap
 * baris sendiri sehingga semuanya terlihat dan bisa dibandingkan.
 *
 * Panjang batang diukur terhadap tahap TERBESAR, bukan terhadap total —
 * alasan yang sama dengan corong pada dokumen cetak. Dengan total sebagai
 * penyebut, enam dari tujuh batang akan berdempet di ujung kiri dan grafiknya
 * berhenti bercerita. Porsi sesungguhnya tetap disebut sebagai angka persen di
 * sebelah kanan, jadi tidak ada yang disembunyikan.
 */
export function BatangKeadaan({
  keadaan,
  className,
}: {
  keadaan: Record<Keadaan, number> | null;
  className?: string;
}) {
  if (!keadaan) return null;
  const terisi = KEADAAN.filter((k) => keadaan[k] > 0);
  if (terisi.length === 0) return null;

  const total = KEADAAN.reduce((s, k) => s + keadaan[k], 0);
  const maks = Math.max(...terisi.map((k) => keadaan[k]), 1);

  return (
    <ul className={cn("space-y-2", className)}>
      {terisi.map((k) => {
        const persen = total > 0 ? (keadaan[k] / total) * 100 : 0;
        return (
          <li key={k}>
            <div className="flex items-baseline justify-between gap-3">
              <span className="flex min-w-0 items-center gap-1.5">
                <TitikKeadaan keadaan={k} />
                <span className="truncate text-xs">{LABEL_KEADAAN[k]}</span>
              </span>
              <span className="shrink-0 text-xs">
                <span className="tabular font-semibold">{angka(keadaan[k])}</span>
                <span className="tabular ml-1.5 text-redup">
                  {persen < 0.1 ? "<0,1%" : `${persen.toFixed(1).replace(".", ",")}%`}
                </span>
              </span>
            </div>
            <div className="bar-tahap mt-1 h-2 w-full overflow-hidden rounded-full bg-netral-terang">
              <div
                className={cn("h-full rounded-full", WARNA_KEADAAN[k])}
                style={{ width: `${Math.max(1.5, (keadaan[k] / maks) * 100)}%` }}
              />
            </div>
          </li>
        );
      })}
    </ul>
  );
}

/** Titik warna + label, dipakai di legenda dan rincian. */
export function TitikKeadaan({
  keadaan,
  nada = "gelap",
}: {
  keadaan: Keadaan;
  /** `terang` = titik berdiri di atas permukaan GELAP, bukan titiknya yang terang. */
  nada?: "terang" | "gelap";
}) {
  return (
    <span
      className={cn(
        "bar-tahap inline-block size-2.5 shrink-0 rounded-[3px]",
        (nada === "terang" ? WARNA_KEADAAN_TERANG : WARNA_KEADAAN)[keadaan],
      )}
      aria-hidden
    />
  );
}

/**
 * Donat proporsi keadaan, dengan total di tengahnya.
 *
 * Dipilih donat, bukan pai penuh: lubang tengahnya memuat angka total sehingga
 * grafik dan angka pokoknya menempati satu ruang, bukan dua. Untuk halaman
 * yang harus ringkas, satu baris yang dihemat itu nyata.
 *
 * Yang PERLU DISADARI tentang bentuk ini: sebaran datanya sangat timpang —
 * satu tahap menguasai dua pertiga lingkaran sementara "perlu perawatan" hanya
 * 0,2% dan tidak akan lebih tebal dari sehelai rambut. Karena itu legenda di
 * sebelahnya membawa ANGKA PASTI tiap tahap, bukan sekadar nama warna. Yang
 * tidak terbaca di lingkarannya tetap terbaca di daftarnya.
 *
 * Digambar dengan `stroke-dasharray` pada satu lingkaran per tahap, bukan
 * dengan path busur: sudut-sudutnya jadi urusan browser, dan celah pemisah
 * antar potongan cukup diatur lewat panjang garisnya.
 */
export function DonatKeadaan({
  keadaan,
  total,
  ukuran = 132,
  nada = "gelap",
  className,
}: {
  keadaan: Record<Keadaan, number> | null;
  /** Angka di tengah donat. */
  total: number;
  ukuran?: number;
  /** `terang` untuk di atas foto/latar gelap. */
  nada?: "terang" | "gelap";
  className?: string;
}) {
  if (!keadaan) return null;
  const terisi = KEADAAN.filter((k) => keadaan[k] > 0);
  const jumlah = KEADAAN.reduce((s, k) => s + keadaan[k], 0);
  if (jumlah <= 0) return null;

  const R = 46;
  const KELILING = 2 * Math.PI * R;
  // Celah 1,2 satuan antar potongan supaya batasnya terbaca tanpa garis putih
  // yang akan bertabrakan dengan latar gelap maupun terang.
  const CELAH = 1.2;

  /*
   * Offset dihitung sebagai jumlah kumulatif TANPA mengubah variabel di luar
   * `map`. Bentuk `let jalan = 0` yang dimutasi dari dalam callback ditolak
   * aturan React Compiler — ia tidak bisa menjamin nilainya sama pada render
   * berikutnya. Dengan tujuh potongan, menjumlah ulang tiap langkah tidak ada
   * biayanya.
   */
  const panjangPenuh = terisi.map((k) => (keadaan[k] / jumlah) * KELILING);
  const potongan = terisi.map((k, i) => ({
    k,
    panjang: Math.max(panjangPenuh[i] - CELAH, 0.6),
    offset: -panjangPenuh.slice(0, i).reduce((a, b) => a + b, 0),
  }));

  const terang = nada === "terang";

  return (
    <div className={cn("shrink-0", className)}>
      <svg
        viewBox="0 0 120 120"
        width={ukuran}
        height={ukuran}
        role="img"
        aria-label={terisi
          .map((k) => `${LABEL_KEADAAN[k]} ${angka(keadaan[k])}`)
          .join(", ")}
      >
        {/* Lintasan tipis di belakang: menjaga bentuk cincin tetap terbaca
            walau potongan terpekat kebetulan jatuh di atas latar segelap ia. */}
        <circle
          cx="60" cy="60" r={R} fill="none" strokeWidth="15"
          stroke={terang ? "rgba(255,255,255,.18)" : "var(--color-netral-terang)"}
        />
        {potongan.map((p) => (
          <circle
            key={p.k}
            cx="60" cy="60" r={R} fill="none" strokeWidth="15" strokeLinecap="butt"
            stroke={(terang ? VAR_KEADAAN_TERANG : VAR_KEADAAN)[p.k]}
            strokeDasharray={`${p.panjang} ${KELILING - p.panjang}`}
            strokeDashoffset={p.offset}
            transform="rotate(-90 60 60)"
          />
        ))}
        <text
          x="60" y="57" textAnchor="middle"
          className="tabular"
          style={{
            fontSize: "15px",
            fontWeight: 600,
            fill: terang ? "#fff" : "var(--color-tinta)",
          }}
        >
          {angkaRingkas(total)}
        </text>
        <text
          x="60" y="71" textAnchor="middle"
          style={{
            fontSize: "8px",
            fill: terang ? "var(--color-rimba-teks)" : "var(--color-redup)",
          }}
        >
          bibit
        </text>
      </svg>
    </div>
  );
}

/** Legenda donat: nama tahap beserta angka pastinya. */
export function LegendaKeadaan({
  keadaan,
  nada = "gelap",
  className,
}: {
  keadaan: Record<Keadaan, number> | null;
  nada?: "terang" | "gelap";
  className?: string;
}) {
  if (!keadaan) return null;
  const terisi = KEADAAN.filter((k) => keadaan[k] > 0);
  const terang = nada === "terang";

  return (
    <ul className={cn("min-w-0 space-y-1", className)}>
      {terisi.map((k) => (
        <li key={k} className="flex items-baseline gap-2 text-xs">
          <span className="mt-0.5 self-start">
            <TitikKeadaan keadaan={k} nada={nada} />
          </span>
          <span className={cn("min-w-0 flex-1 truncate", terang ? "text-rimba-teks" : "text-redup")}>
            {LABEL_KEADAAN[k]}
          </span>
          <span className={cn("tabular shrink-0 font-medium", terang ? "text-white" : "text-tinta")}>
            {angka(keadaan[k])}
          </span>
        </li>
      ))}
    </ul>
  );
}
