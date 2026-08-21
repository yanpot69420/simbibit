/**
 * Isi informasi persemaian yang tampil TANPA MASUK.
 *
 * Ditempatkan di halaman login, bukan di rute publik tersendiri: seluruh rute
 * lain memang sudah dialihkan ke sini oleh `proxy.ts`, sehingga halaman ini
 * otomatis pintu depan aplikasi. Tidak ada rute baru berarti tidak ada
 * perubahan pada matcher proxy — berkas yang sudah menyimpan riwayat gelung
 * pengalihan, dan tidak perlu disentuh untuk pekerjaan ini.
 *
 * Angkanya dari `lib/publik.ts` yang menyebut kolomnya satu per satu; jangan
 * menambah data di sini dengan memanggil kpi.ts atau kueri sendiri.
 */

import { angka, angkaRingkas, tanggalPanjang } from "@/lib/utils";
import { BatangKeadaan } from "@/components/komposisi";
import { cn } from "@/lib/utils";
import type { RingkasPublik } from "@/lib/publik";

/**
 * Foto lapangan. Sengaja dipilih yang memperlihatkan pekerjaan, bukan potret
 * orang — bagian ini tentang persemaiannya. Pemilik data menyatakan pekerja
 * yang tampak sudah memberi persetujuan untuk ditayangkan.
 */
const FOTO = [
  { src: "/lapangan/sambung-siang.jpg", alt: "Dua pekerja menyambung bibit kakao di bawah naungan paranet" },
  { src: "/lapangan/sambung-malam.jpg", alt: "Penyambungan berlanjut pada malam hari dengan lampu kepala" },
  { src: "/lapangan/entres.jpg", alt: "Batang entres dipotong sebelum dipakai menyambung" },
];

/**
 * Empat angka utama.
 *
 * Panduan dashboard publik menyarankan tiga sampai lima angka besar dan
 * sisanya sebagai rincian. Sebelumnya halaman ini menayangkan dua belas angka
 * sekaligus — dua besar, tujuh batang, tiga statistik — sehingga tidak ada
 * yang menonjol dan tidak ada cerita yang terbaca. Empat ini menyusun satu
 * kalimat: dari sekian bibit, sekian sudah disambung, sekian siap salur,
 * sekian sudah sampai ke petani.
 *
 * `nada` membedakan penempatannya: di atas foto teksnya putih, di dalam panel
 * putih teksnya gelap. Isi dan urutannya persis sama supaya pengunjung yang
 * berpindah antar keduanya tidak perlu mencocokkan ulang.
 */
export function AngkaUtama({
  data,
  nada,
  className,
}: {
  data: RingkasPublik;
  nada: "terang" | "gelap";
  className?: string;
}) {
  const terang = nada === "terang";
  const butir: { nilai: number; label: string; utama?: boolean }[] = [
    { nilai: data.totalBibit, label: "bibit di persemaian", utama: true },
    { nilai: data.sudahDisambung, label: "sudah disambung" },
    { nilai: data.siapSalur, label: "siap salur" },
    { nilai: data.tersalur, label: "sudah disalurkan" },
  ];

  return (
    /*
      Tiga kolom, dan yang pertama merentang penuh: satu angka besar di atas
      lalu tiga pendamping sejajar di bawahnya. Dengan dua kolom, empat butir
      menyisakan satu sel kosong di pojok yang terbaca sebagai kelalaian tata
      letak, bukan sebagai ruang.
    */
    <dl className={cn("grid grid-cols-3 gap-x-5 gap-y-4", className)}>
      {butir.map((b) => (
        <div key={b.label} className={cn(b.utama && "col-span-3")}>
          <dd
            className={cn(
              "tabular leading-none font-semibold tracking-tight",
              b.utama ? "text-4xl sm:text-5xl" : "text-xl sm:text-2xl",
              terang ? "text-white" : "text-tinta",
            )}
          >
            {angka(b.nilai)}
          </dd>
          <dt
            className={cn(
              "mt-2 text-xs",
              terang ? "text-rimba-teks" : "text-redup",
            )}
          >
            {b.label}
          </dt>
        </div>
      ))}
    </dl>
  );
}

/** Galeri foto lapangan — tanpa data, jadi ia tidak bisa ikut gagal. */
export function GaleriLapangan() {
  return (
    <ul className="grid grid-cols-3 gap-2">
      {FOTO.map((f) => (
        <li key={f.src}>
          {/* eslint-disable-next-line @next/next/no-img-element -- optimizer next/image dimatikan di next.config */}
          <img
            src={f.src}
            alt={f.alt}
            width={640}
            height={853}
            loading="lazy"
            decoding="async"
            className="aspect-[4/3] w-full rounded-md border border-garis object-cover"
          />
        </li>
      ))}
    </ul>
  );
}

/**
 * Tampilan "Rincian tahap" pada panel kanan.
 *
 * Di layar lebar, empat angka utama sudah tampil di atas foto sebelah kiri,
 * jadi di sini ia disembunyikan agar tidak diulang. Di layar sempit panel
 * kirinya menyusut jadi kepala halaman tanpa angka — di situ angkanya justru
 * dibutuhkan, sehingga ia muncul kembali.
 */
export function RincianTahap({ data }: { data: RingkasPublik }) {
  return (
    <div className="space-y-5">
      <AngkaUtama data={data} nada="gelap" className="lg:hidden" />

      <div>
        <h2 className="text-sm font-semibold tracking-tight">
          Bibit menurut tahapnya
        </h2>
        <p className="mt-1 mb-3 text-[11px] leading-tight text-samar">
          Panjang batang dibandingkan terhadap tahap terbesar, bukan terhadap
          total — kalau tidak, enam dari tujuh akan berdempet di ujung kiri.
        </p>
        <BatangKeadaan keadaan={data.keadaan} />
      </div>

      <dl className="grid gap-x-6 gap-y-2 border-t border-garis pt-3 text-xs">
        <div className="flex justify-between gap-3">
          <dt className="text-redup">Blok</dt>
          <dd className="tabular">{angka(data.jumlahBlok)}</dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt className="text-redup">Bedeng</dt>
          <dd className="tabular">{angka(data.jumlahBedeng)}</dd>
        </div>
        {data.klon.length > 0 && (
          <div className="flex justify-between gap-3">
            <dt className="text-redup">Klon entres</dt>
            <dd className="text-right">{data.klon.join(" · ")}</dd>
          </div>
        )}
      </dl>

      <div className="border-t border-garis pt-4">
        <GaleriLapangan />
        <p className="mt-2 text-center text-[11px] leading-tight text-samar">
          Penyambungan di persemaian Alebo, Agustus 2026
        </p>
      </div>

      {/*
        Tanggal acuan SELALU disebut. Angka produksi tanpa tanggal mudah
        dikutip sebagai keadaan hari ini padahal ia potret pekan lalu.
      */}
      <p className="border-t border-garis pt-3 text-[11px] leading-tight text-samar">
        Angka per {tanggalPanjang(data.tanggalAcuan)}
        {data.dariSnapshot
          ? " — dibekukan dari laporan mingguan, sama dengan yang dilaporkan resmi."
          : " — angka berjalan; laporan mingguan pertama belum dibekukan."}
      </p>
    </div>
  );
}

/** Ringkasan satu baris untuk kepala halaman di layar sempit. */
export function RingkasSatuBaris({ data }: { data: RingkasPublik }) {
  return (
    <p className="text-xs text-rimba-teks">
      <span className="tabular font-semibold text-white">
        {angkaRingkas(data.totalBibit)}
      </span>{" "}
      bibit di persemaian ·{" "}
      <span className="tabular font-semibold text-white">
        {angkaRingkas(data.tersalur)}
      </span>{" "}
      sudah disalurkan
    </p>
  );
}
