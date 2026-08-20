/**
 * Panel informasi persemaian yang tampil TANPA MASUK.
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
import { BatangKeadaan } from "@/components/komposisi";
import { ringkasPublik } from "@/lib/publik";

/**
 * Foto lapangan. Sengaja dipilih yang memperlihatkan pekerjaan, bukan potret
 * orang — panel ini tentang persemaiannya. Pemilik data menyatakan pekerja
 * yang tampak sudah memberi persetujuan untuk ditayangkan.
 */
const FOTO = [
  { src: "/lapangan/sambung-siang.jpg", alt: "Dua pekerja menyambung bibit kakao di bawah naungan paranet" },
  { src: "/lapangan/sambung-malam.jpg", alt: "Penyambungan berlanjut pada malam hari dengan lampu kepala" },
  { src: "/lapangan/entres.jpg", alt: "Batang entres dipotong sebelum dipakai menyambung" },
];

/**
 * Galeri foto lapangan — komponen TERPISAH dan tanpa data.
 *
 * Dipisah dari `InfoPublik` karena ia tidak menyentuh database sama sekali:
 * saat angkanya gagal diambil, foto tetap boleh tampil sehingga halaman tidak
 * kembali kosong melompong. Tempatnya juga berbeda — ia mengisi kolom kanan
 * di bawah kartu masuk, supaya tinggi kedua kolom tidak berselisih jauh.
 */
export function GaleriLapangan() {
  return (
    <div className="rounded-xl border border-garis bg-kertas/95 p-3 shadow-[0_2px_12px_rgba(16,24,40,.10)] backdrop-blur-sm">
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
      <p className="mt-2 text-center text-[11px] leading-tight text-samar">
        Penyambungan di persemaian Alebo, Agustus 2026
      </p>
    </div>
  );
}

export async function InfoPublik() {
  /*
   * Kegagalan mengambil angka TIDAK BOLEH menjatuhkan halaman login.
   *
   * Sebelum ini halaman login sama sekali tidak menyentuh database, sehingga
   * ia tetap tampil walau Postgres sedang bermasalah. Menambahkan panel ini
   * tanpa penjaga akan membalik keadaan itu: satu gangguan database membuat
   * operator tidak bisa membuka layar masuk sama sekali — persis saat ia
   * paling butuh tahu apa yang terjadi. Panelnya boleh hilang; pintunya tidak.
   */
  let data: Awaited<ReturnType<typeof ringkasPublik>>;
  try {
    data = await ringkasPublik();
  } catch (e) {
    /*
     * Ditelan supaya halaman tetap tampil, tetapi TIDAK didiamkan: tanpa baris
     * ini panel bisa lenyap berhari-hari tanpa seorang pun tahu, karena
     * pengunjung yang tidak melihatnya juga tidak tahu ia seharusnya ada.
     * Satu-satunya yang bisa menyadari adalah log server.
     */
    console.error(
      "[publik] gagal mengambil ringkasan; panel disembunyikan:",
      e instanceof Error ? e.message : e,
    );
    return null;
  }

  return (
    /*
     * Kelas tata letak menempel di sini, bukan di pembungkus pada page.tsx.
     * Saat panel gagal tampil, komponen ini mengembalikan null dan seluruh
     * elemennya ikut hilang — kalau kelasnya ada di pembungkus, div kosong
     * selebar `flex-1` tetap memakan ruang dan form masuk terdorong melenceng
     * dari tengah pada keadaan yang justru paling perlu terlihat rapi.
     */
    <section className="order-2 min-w-0 lg:order-1">
      {/*
        Kartu buram di atas foto, bukan teks langsung di atas fotonya.
        Foto lapangan terangnya berubah-ubah dari satu bagian ke bagian lain,
        dan teks putih di atasnya hanya terbaca selama kebetulan jatuh di
        bagian yang gelap. Dengan kartu, kontras teksnya tidak lagi bergantung
        pada gambar apa pun yang dipasang di belakangnya.
      */}
      <div className="rounded-xl border border-garis bg-kertas/95 p-5 shadow-[0_2px_12px_rgba(16,24,40,.10)] backdrop-blur-sm sm:p-6">
        <h2 className="text-base leading-snug font-semibold tracking-tight">
          Persemaian Benih Kakao Sambung Pucuk
        </h2>
        <p className="mt-1 text-xs text-redup">
          Desa Alebo, Kecamatan Konda, Kabupaten Konawe Selatan
        </p>

        <div className="mt-5 flex flex-wrap items-baseline gap-x-8 gap-y-3">
          <div>
            <div className="tabular text-3xl leading-none font-semibold tracking-tight">
              {angka(data.totalBibit)}
            </div>
            <div className="mt-1.5 text-xs text-redup">bibit di persemaian</div>
          </div>
          <div>
            <div className="tabular text-3xl leading-none font-semibold tracking-tight">
              {angka(data.tersalur)}
            </div>
            <div className="mt-1.5 text-xs text-redup">bibit sudah disalurkan</div>
          </div>
        </div>

        <div className="mt-5 border-t border-garis pt-4">
          <p className="mb-3 text-xs font-medium text-redup">
            Bibit menurut tahapnya
          </p>
          <BatangKeadaan keadaan={data.keadaan} />
        </div>

        <dl className="mt-4 grid gap-x-6 gap-y-2 border-t border-garis pt-3 text-xs sm:grid-cols-2">
          <div className="flex justify-between gap-3">
            <dt className="text-redup">Blok</dt>
            <dd className="tabular">{angka(data.jumlahBlok)}</dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-redup">Bedeng</dt>
            <dd className="tabular">{angka(data.jumlahBedeng)}</dd>
          </div>
          {data.klon.length > 0 && (
            <div className="flex justify-between gap-3 sm:col-span-2">
              <dt className="text-redup">Klon entres</dt>
              <dd className="text-right">{data.klon.join(" · ")}</dd>
            </div>
          )}
        </dl>

        {/*
          Tanggal acuan SELALU disebut. Angka produksi tanpa tanggal mudah
          dikutip sebagai keadaan hari ini padahal ia potret pekan lalu.
        */}
        <p className="mt-3 text-[11px] leading-tight text-samar">
          Angka per {tanggalPanjang(data.tanggalAcuan)}
          {data.dariSnapshot
            ? " — dibekukan dari laporan mingguan, sama dengan yang dilaporkan resmi."
            : " — angka berjalan; laporan mingguan pertama belum dibekukan."}
        </p>
      </div>
    </section>
  );
}
