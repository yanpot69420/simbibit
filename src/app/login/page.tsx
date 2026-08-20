import { Suspense } from "react";
import { FormMasuk } from "./form";
import { GaleriLapangan, InfoPublik } from "./info-publik";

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

  return (
    <main className="relative isolate min-h-screen">
      {/*
        Foto lapangan sebagai latar, dengan lapisan hijau rimba di atasnya.
        Lapisan itu bukan hiasan: foto lapangan terangnya berubah-ubah, dan
        tanpa penggelap yang tegas teks putih di atasnya hanya terbaca pada
        sebagian layar. Memakai warna sidebar yang sudah ada, bukan hitam,
        supaya halaman ini tetap terasa satu keluarga dengan aplikasinya.

        `fixed` supaya latar tidak ikut bergeser saat panel informasinya
        digulir di layar sempit.
      */}
      <div aria-hidden className="fixed inset-0 -z-10">
        <div
          className="h-full w-full bg-cover bg-center"
          style={{ backgroundImage: "url('/lapangan/latar-persemaian.jpg')" }}
        />
        <div className="absolute inset-0 bg-rimba/80" />
        <div className="absolute inset-0 bg-gradient-to-b from-rimba/70 via-transparent to-rimba/80" />
      </div>

      <div className="mx-auto flex min-h-screen max-w-5xl items-center p-4 py-10">
        {/*
          PUNCAK kedua kolom disejajarkan, bukan dipusatkan sendiri-sendiri.
          Sebelumnya keduanya `items-center` sementara tingginya jauh berbeda
          (722 px vs 329 px), sehingga kartu masuk mengambang di tengah panel
          data tanpa satu pun garis yang sejajar — itu yang membuatnya terasa
          janggal. Dengan `items-start`, keduanya berangkat dari garis yang
          sama dan seluruh blok yang dipusatkan secara vertikal oleh pembungkus
          di atas.

          Galeri foto ditaruh di kolom KANAN di bawah kartu masuk, bukan di
          dalam panel data seperti semula: ia memendekkan kolom kiri sekaligus
          memanjangkan kolom kanan, sehingga selisih tingginya tinggal wajar.
        */}
        <div className="grid w-full gap-6 lg:grid-cols-[1.35fr_1fr] lg:items-start lg:gap-8">
          <Suspense fallback={null}>
            <InfoPublik />
          </Suspense>

          <div className="order-1 space-y-4 lg:order-2">
            {/* Identitas kontraktor di depan; nama sistem turun ke dalam kartu.
                Teks putih di atas lapisan rimba/80 — kontrasnya jauh di atas
                ambang WCAG AA tanpa bergantung pada isi fotonya. */}
            <div className="flex items-center justify-center gap-3.5 lg:justify-start">
              {/*
                Logo duduk di atas alas putih, bukan langsung di atas foto.
                Latarnya memang sudah tembus pandang, tetapi gambarnya bertinta
                GELAP — garis tali-temali kapal dan tulisan "BAHTERA" hitam di
                atas hijau rimba praktis lenyap, dan yang tersisa hanya bintang
                merahnya. Alas putih mengembalikan logo ke latar yang memang
                dirancang untuknya, dan bentuknya terbaca sebagai stempel.
              */}
              <span className="grid shrink-0 place-items-center rounded-xl bg-kertas px-2.5 py-2 shadow-[0_2px_10px_rgba(16,24,40,.20)]">
                {/* eslint-disable-next-line @next/next/no-img-element -- optimizer next/image dimatikan di next.config */}
                <img
                  src="/logo-bahtera.png"
                  alt="Logo CV. Bangun Nusa Sejahtera"
                  width={224}
                  height={154}
                  className="h-10 w-auto"
                />
              </span>
              <div className="min-w-0 text-left">
                <h1 className="text-lg leading-tight font-semibold tracking-tight text-white sm:text-xl">
                  CV. Bangun Nusa Sejahtera
                </h1>
                {/* Tanpa baris lokasi: kabupatennya sudah disebut di panel
                    data sebelah, dan di layar sempit baris kedua itu membuat
                    kata "pucuk" tertinggal sendirian di barisnya. */}
                <p className="mt-1 text-xs leading-snug text-rimba-teks">
                  Kontraktor pengadaan bibit kakao sambung pucuk
                </p>
              </div>
            </div>

            {/* Alasannya sengaja tidak dirinci — pesan yang membedakan "akun
                dinonaktifkan" dari "sesi kedaluwarsa" ikut memberi tahu orang
                yang bukan pemilik akun. */}
            {sesi !== undefined && (
              <div className="rounded-md border border-ingat/40 bg-ingat-terang px-3 py-2 text-xs text-tinta">
                Sesi Anda sudah berakhir. Silakan masuk kembali.
              </div>
            )}

            <div className="rounded-xl border border-garis bg-kertas p-5 shadow-[0_2px_12px_rgba(16,24,40,.16)]">
              <p className="mb-4 text-[11px] font-medium tracking-wide text-samar uppercase">
                SIMBIBIT · Sistem Manajemen Persemaian
              </p>
              <FormMasuk lanjut={lanjut} />
            </div>

            <GaleriLapangan />
          </div>
        </div>
      </div>
    </main>
  );
}
