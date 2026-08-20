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
import { KEADAAN, LABEL_KEADAAN } from "@/lib/keadaan-bedeng";
import { BarKomposisi, TitikKeadaan } from "@/components/komposisi";
import { ringkasPublik } from "@/lib/publik";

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

  const terisi = KEADAAN.filter((k) => data.keadaan[k] > 0);

  return (
    /*
     * Kelas tata letak menempel di sini, bukan di pembungkus pada page.tsx.
     * Saat panel gagal tampil, komponen ini mengembalikan null dan seluruh
     * elemennya ikut hilang — kalau kelasnya ada di pembungkus, div kosong
     * selebar `flex-1` tetap memakan ruang dan form masuk terdorong melenceng
     * dari tengah pada keadaan yang justru paling perlu terlihat rapi.
     */
    <section className="order-2 min-w-0 flex-1 space-y-4 lg:order-1">
      <div>
        <h2 className="text-base font-semibold tracking-tight">
          Persemaian Benih Kakao Sambung Pucuk
        </h2>
        <p className="mt-1 text-xs text-redup">
          Desa Alebo, Kecamatan Konda, Kabupaten Konawe Selatan
        </p>
      </div>

      <div className="rounded-lg border border-garis bg-kertas p-4 shadow-[0_1px_3px_rgba(0,0,0,.06)]">
        <div className="flex flex-wrap items-baseline gap-x-6 gap-y-2">
          <div>
            <div className="tabular text-2xl leading-none font-semibold tracking-tight">
              {angka(data.totalBibit)}
            </div>
            <div className="mt-1 text-xs text-redup">bibit di persemaian</div>
          </div>
          <div>
            <div className="tabular text-2xl leading-none font-semibold tracking-tight">
              {angka(data.tersalur)}
            </div>
            <div className="mt-1 text-xs text-redup">bibit sudah disalurkan</div>
          </div>
        </div>

        {terisi.length > 0 && (
          <div className="mt-4">
            <BarKomposisi keadaan={data.keadaan} tinggi="h-2.5" />
            <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
              {terisi.map((k) => (
                <li key={k} className="flex items-center gap-1.5 text-xs">
                  <TitikKeadaan keadaan={k} />
                  <span className="text-redup">{LABEL_KEADAAN[k]}</span>
                  <span className="tabular font-medium">{angka(data.keadaan[k])}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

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
      </div>

      {/*
        Tanggal acuan SELALU disebut. Angka produksi tanpa tanggal mudah
        dikutip sebagai keadaan hari ini padahal ia potret pekan lalu.
      */}
      <p className="text-xs text-samar">
        Angka per {tanggalPanjang(data.tanggalAcuan)}
        {data.dariSnapshot
          ? " — dibekukan dari laporan mingguan, sama dengan yang dilaporkan resmi."
          : " — angka berjalan; laporan mingguan pertama belum dibekukan."}
      </p>
    </section>
  );
}
