import { Suspense } from "react";
import { FormMasuk } from "./form";
import { InfoPublik } from "./info-publik";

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

      <div className="mx-auto flex min-h-screen max-w-5xl flex-col justify-center gap-8 p-4 py-10 lg:flex-row lg:items-center lg:gap-10">
        {/* Tanpa pembungkus: `InfoPublik` membawa kelas tata letaknya sendiri,
            supaya ia benar-benar lenyap saat angkanya gagal diambil dan form
            masuk kembali ke tengah. */}
        <Suspense fallback={null}>
          <InfoPublik />
        </Suspense>

        <div className="order-1 w-full shrink-0 lg:order-2 lg:w-[21rem]">
          {/* Identitas kontraktor di depan; nama sistem turun ke dalam kartu.
              Teks putih di atas lapisan rimba/80 — kontrasnya jauh di atas
              ambang WCAG AA tanpa bergantung pada isi fotonya. */}
          <div className="mb-5 text-center lg:text-left">
            <h1 className="text-xl leading-tight font-semibold tracking-tight text-white">
              CV. Bangun Nusa Sejahtera
            </h1>
            <p className="mt-1.5 text-xs leading-relaxed text-rimba-teks">
              Kontraktor pengadaan bibit kakao sambung pucuk
              <br />
              Kabupaten Konawe Selatan, Sulawesi Tenggara
            </p>
          </div>

          {/* Alasannya sengaja tidak dirinci — pesan yang membedakan "akun
              dinonaktifkan" dari "sesi kedaluwarsa" ikut memberi tahu orang yang
              bukan pemilik akun. */}
          {sesi !== undefined && (
            <div className="mb-3 rounded-md border border-ingat/40 bg-ingat-terang px-3 py-2 text-xs text-tinta">
              Sesi Anda sudah berakhir. Silakan masuk kembali.
            </div>
          )}

          <div className="rounded-xl border border-garis bg-kertas p-5 shadow-[0_2px_12px_rgba(16,24,40,.16)]">
            <p className="mb-4 text-[11px] font-medium tracking-wide text-samar uppercase">
              SIMBIBIT · Sistem Manajemen Persemaian
            </p>
            <FormMasuk lanjut={lanjut} />
          </div>
        </div>
      </div>
    </main>
  );
}
