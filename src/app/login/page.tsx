import { FormMasuk } from "./form";
import { RingkasPersemaian, SLIDE } from "./info-publik";
import { Slideshow } from "./slideshow";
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
   * Diambil di sini, bukan di dalam komponen isinya, supaya halaman tahu lebih
   * dulu apakah angkanya ada. `ringkasPublikAman` tidak pernah melempar:
   * gangguan database boleh menghilangkan angka, ia tidak boleh menutup pintu
   * masuk.
   */
  const data = await ringkasPublikAman();

  return (
    /*
     * Layar terbagi dua. Kolom kanan sengaja LEBIH LEBAR dari sebelumnya
     * (maksimal 30rem, bukan panel sempit) supaya form tidak terlihat terjepit
     * di sisi layar; kolom kiri mengambil sisanya.
     *
     * Di layar sempit kolom kiri menyusut jadi kepala halaman: pengunjung yang
     * datang untuk masuk tidak boleh harus menggulir melewati foto dan angka
     * lebih dulu.
     */
    <main className="flex min-h-screen flex-col lg:grid lg:grid-cols-[1fr_minmax(27rem,30rem)]">
      <section className="relative isolate order-1 flex min-h-64 flex-col justify-end overflow-hidden p-6 sm:p-8 lg:min-h-screen lg:p-12">
        <Slideshow slides={SLIDE} />

        {/*
          Gradien, bukan lapisan rata. Bagian atas dibiarkan tipis supaya
          fotonya benar-benar terlihat; bagian bawah dipekatkan sampai hampir
          pejal karena di situlah seluruh teks duduk. Kontras teks karenanya
          tidak bergantung pada foto mana yang sedang tampil — dan pada
          slideshow itu berganti tiap enam detik.
        */}
        <div
          aria-hidden
          className="absolute inset-0 -z-10 bg-gradient-to-t from-rimba from-30% via-rimba/85 to-rimba/25"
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

        <h1 className="mt-7 text-2xl leading-tight font-semibold tracking-tight text-balance text-white sm:text-3xl lg:mt-9">
          Persemaian Benih Kakao Sambung Pucuk
        </h1>
        <p className="mt-2 text-sm text-rimba-teks">
          Desa Alebo, Kecamatan Konda, Kabupaten Konawe Selatan
        </p>

        {/*
          Di layar lebar ringkasannya ikut di panel kiri. Di layar sempit ia
          PINDAH ke bawah form — lihat bagian ketiga di bawah. Menaruhnya tetap
          di sini pada ponsel mendorong tombol Masuk ke y=935, di luar layar
          812 px: operator yang membuka halaman ini untuk bekerja harus
          menggulir dulu sebelum bisa mengetik.
        */}
        {data && <RingkasPersemaian data={data} className="mt-8 hidden lg:block" />}
      </section>

      <section className="order-2 flex items-center justify-center bg-kertas p-6 sm:p-10 lg:min-h-screen">
        <div className="w-full max-w-sm space-y-5">
          <div>
            <h2 className="text-xl font-semibold tracking-tight">
              Masuk ke SIMBIBIT
            </h2>
            <p className="mt-1.5 text-xs text-redup">
              Sistem Manajemen Persemaian Benih Kakao Sambung Pucuk
            </p>
          </div>

          {/* Alasannya sengaja tidak dirinci — pesan yang membedakan "akun
              dinonaktifkan" dari "sesi kedaluwarsa" ikut memberi tahu orang
              yang bukan pemilik akun. */}
          {sesi !== undefined && (
            <div className="rounded-md border border-ingat/40 bg-ingat-terang px-3 py-2 text-xs text-tinta">
              Sesi Anda sudah berakhir. Silakan masuk kembali.
            </div>
          )}

          <FormMasuk lanjut={lanjut} />
        </div>
      </section>

      {/* Hanya layar sempit: ringkasan turun ke bawah form, dengan latar rimba
          pejal supaya kontras teksnya tidak lagi bergantung pada foto. */}
      {data && (
        <section className="order-3 bg-rimba p-6 sm:p-8 lg:hidden">
          <RingkasPersemaian data={data} />
        </section>
      )}
    </main>
  );
}
