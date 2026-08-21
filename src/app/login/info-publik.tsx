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

import { angka, tanggalPanjang } from "@/lib/utils";
import { DonatKeadaan, LegendaKeadaan } from "@/components/komposisi";
import type { Slide } from "./slideshow";
import type { RingkasPublik } from "@/lib/publik";

/**
 * Foto lapangan untuk slideshow panel kiri.
 *
 * Overlay geo-tag — kompas, peta kecil, dan cap tanggal beserta koordinat —
 * sudah DIPANGKAS dari berkasnya, bukan ditutupi di layar: yang tidak ada di
 * berkasnya tidak bisa bocor ke mana pun.
 *
 * Pemilik data menyatakan pekerja yang tampak sudah memberi persetujuan untuk
 * ditayangkan.
 */
export const SLIDE: Slide[] = [
  { src: "/lapangan/slide-1.jpg", alt: "Sejumlah pekerja menyambung bibit kakao di bawah naungan paranet" },
  { src: "/lapangan/slide-2.jpg", alt: "Dua pekerja menyambung bibit kakao di barisan bedeng" },
  { src: "/lapangan/slide-3.jpg", alt: "Penyambungan berlanjut pada malam hari dengan lampu kepala" },
  { src: "/lapangan/slide-4.jpg", alt: "Batang entres dipotong sebelum dipakai menyambung" },
];

/**
 * Ringkasan keadaan persemaian untuk panel kiri.
 *
 * Bentuknya donat, bukan tujuh batang bertumpuk seperti sebelumnya: lubang
 * tengahnya memuat total bibit sehingga grafik dan angka pokoknya menempati
 * satu ruang. Legenda di sebelahnya membawa angka pasti tiap tahap — yang
 * tidak terbaca pada lingkaran tetap terbaca pada daftarnya.
 *
 * Dua angka pendamping di bawah sengaja hanya dua, bukan empat. "Siap salur"
 * sudah tercantum di legenda dan total sudah ada di tengah donat; mengulangnya
 * hanya akan membuat pembaca mencocokkan angka yang sama dua kali.
 */
export function RingkasPersemaian({
  data,
  className,
}: {
  data: RingkasPublik;
  className?: string;
}) {
  const pendamping = [
    { nilai: data.sudahDisambung, label: "sudah disambung" },
    { nilai: data.tersalur, label: "sudah disalurkan" },
  ];

  return (
    <div className={className}>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-4">
        <DonatKeadaan
          keadaan={data.keadaan}
          total={data.totalBibit}
          nada="terang"
          ukuran={124}
        />
        <LegendaKeadaan
          keadaan={data.keadaan}
          nada="terang"
          className="min-w-[15rem] flex-1"
        />
      </div>

      <dl className="mt-6 flex flex-wrap gap-x-10 gap-y-4 border-t border-white/15 pt-5">
        {pendamping.map((p) => (
          <div key={p.label}>
            <dd className="tabular text-2xl leading-none font-semibold tracking-tight text-white">
              {angka(p.nilai)}
            </dd>
            <dt className="mt-1.5 text-xs text-rimba-teks">{p.label}</dt>
          </div>
        ))}
      </dl>

      {/*
        Tanggal acuan SELALU disebut. Angka produksi tanpa tanggal mudah
        dikutip sebagai keadaan hari ini padahal ia potret pekan lalu.
      */}
      <p className="mt-5 text-[11px] leading-tight text-rimba-teks/80">
        Angka per {tanggalPanjang(data.tanggalAcuan)}
        {data.dariSnapshot
          ? " — dibekukan dari laporan mingguan, sama dengan yang dilaporkan resmi."
          : " — angka berjalan; laporan mingguan pertama belum dibekukan."}
        {" "}Blok {angka(data.jumlahBlok)} · Bedeng {angka(data.jumlahBedeng)}
        {data.klon.length > 0 && ` · Klon ${data.klon.join(", ")}`}.
      </p>
    </div>
  );
}
