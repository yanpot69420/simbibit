import { FormMasuk } from "./form";
import { AngkaUtama, RincianTahap, RingkasSatuBaris } from "./info-publik";
import { PanelKanan } from "./panel-kanan";
import { ringkasPublikAman } from "@/lib/publik";

export const metadata = {
  title: "CV. Bangun Nusa Sejahtera — Persemaian Benih Kakao Sambung Pucuk",
  description:
    "Kemajuan produksi bibit kakao sambung pucuk di Desa Alebo, Konawe Selatan.",
};

// searchParams asinkron sejak Next 16.
export default async function HalamanMasuk({
  searchParams,
}: {
  searchParams: Promise<{ lanjut?: string; sesi?: string }>;
}) {
  const { lanjut, sesi } = await searchParams;

  /*
   * Diambil SEKALI di sini, bukan di dalam tiap komponen.
   *
   * Angkanya dipakai di dua tempat — panel kiri di atas foto dan rincian di
   * panel kanan — dan panel kanan perlu tahu lebih dulu apakah datanya ada
   * untuk memutuskan apakah sakelarnya ditampilkan. Menunggu tiap komponen
   * gagal sendiri-sendiri tidak memberi jawaban itu.
   */
  const data = await ringkasPublikAman();

  return (
    /*
     * Layar terbagi dua: foto lapangan di kiri, panel kerja di kanan.
     *
     * Sebelumnya foto dipasang sebagai latar seluruh halaman lalu diredam
     * lapisan 80% dan ditutupi tiga kartu putih — 187 KB yang berakhir sebagai
     * tekstur hijau. Dengan pembagian ini ia mendapat separuh layar dan
     * warnanya sendiri, sementara teks tetap duduk di bagian bawah tempat
     * gradiennya paling pekat.
     *
     * Di layar sempit kolom kiri menyusut jadi kepala halaman: pengunjung yang
     * datang untuk masuk tidak boleh harus menggulir melewati foto dan angka
     * lebih dulu.
     */
    <main className="min-h-screen lg:grid lg:grid-cols-[1.15fr_minmax(24rem,0.85fr)]">
      <section className="relative isolate flex flex-col justify-end overflow-hidden p-6 sm:p-8 lg:min-h-screen lg:p-12">
        <div
          aria-hidden
          className="absolute inset-0 -z-10 bg-cover bg-center"
          style={{ backgroundImage: "url('/lapangan/latar-persemaian.jpg')" }}
        />
        {/*
          Gradien, bukan lapisan rata. Bagian atas dibiarkan tipis supaya
          fotonya benar-benar terlihat; bagian bawah dipekatkan sampai hampir
          pejal karena di situlah teksnya duduk. Kontras teks karenanya tidak
          bergantung pada isi foto yang dipasang.
        */}
        <div
          aria-hidden
          className="absolute inset-0 -z-10 bg-gradient-to-t from-rimba via-rimba/75 to-rimba/25"
        />

        <div className="flex items-center gap-3.5">
          {/*
            Logo duduk di atas alas putih. Latarnya memang sudah tembus
            pandang, tetapi gambarnya bertinta GELAP — garis tali-temali kapal
            dan tulisan "BAHTERA" hitam di atas hijau rimba praktis lenyap, dan
            yang tersisa hanya bintang merahnya.
          */}
          <span className="grid shrink-0 place-items-center rounded-xl bg-kertas px-2.5 py-2 shadow-[0_2px_10px_rgba(16,24,40,.25)]">
            {/* eslint-disable-next-line @next/next/no-img-element -- optimizer next/image dimatikan di next.config */}
            <img
              src="/logo-bahtera.png"
              alt="Logo CV. Bangun Nusa Sejahtera"
              width={224}
              height={154}
              className="h-10 w-auto"
            />
          </span>
          <div className="min-w-0">
            <p className="text-lg leading-tight font-semibold tracking-tight text-white sm:text-xl">
              CV. Bangun Nusa Sejahtera
            </p>
            <p className="mt-1 text-xs leading-snug text-rimba-teks">
              Kontraktor pengadaan bibit kakao sambung pucuk
            </p>
          </div>
        </div>

        <h1 className="mt-8 text-2xl leading-tight font-semibold tracking-tight text-balance text-white sm:text-3xl lg:mt-10">
          Persemaian Benih Kakao Sambung Pucuk
        </h1>
        <p className="mt-2 text-sm text-rimba-teks">
          Desa Alebo, Kecamatan Konda, Kabupaten Konawe Selatan
        </p>

        {data && (
          <>
            {/* Layar lebar: empat angka utama di atas foto. */}
            <AngkaUtama
              data={data}
              nada="terang"
              className="mt-8 hidden max-w-lg lg:grid"
            />
            {/* Layar sempit: satu baris saja — angka lengkapnya ada di panel
                kanan, dan kepala halaman tidak boleh mendorong form ke bawah. */}
            <div className="mt-5 lg:hidden">
              <RingkasSatuBaris data={data} />
            </div>
          </>
        )}
      </section>

      <section className="flex items-center justify-center bg-kertas p-6 sm:p-8 lg:min-h-screen">
        <div className="w-full max-w-sm">
          <PanelKanan
            masuk={
              <div className="space-y-4">
                <div>
                  <h2 className="text-base font-semibold tracking-tight">
                    Masuk ke SIMBIBIT
                  </h2>
                  <p className="mt-1 text-xs text-redup">
                    Sistem Manajemen Persemaian
                  </p>
                </div>

                {/* Alasannya sengaja tidak dirinci — pesan yang membedakan
                    "akun dinonaktifkan" dari "sesi kedaluwarsa" ikut memberi
                    tahu orang yang bukan pemilik akun. */}
                {sesi !== undefined && (
                  <div className="rounded-md border border-ingat/40 bg-ingat-terang px-3 py-2 text-xs text-tinta">
                    Sesi Anda sudah berakhir. Silakan masuk kembali.
                  </div>
                )}

                <FormMasuk lanjut={lanjut} />
              </div>
            }
            rincian={data ? <RincianTahap data={data} /> : null}
          />
        </div>
      </section>
    </main>
  );
}
