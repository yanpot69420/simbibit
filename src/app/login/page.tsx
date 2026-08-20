import { Suspense } from "react";
import { FormMasuk } from "./form";
import { InfoPublik } from "./info-publik";

export const metadata = {
  title: "SIMBIBIT — Persemaian Benih Kakao Sambung Pucuk",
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
    /*
     * Dua kolom di layar lebar: informasi persemaian di kiri, pintu masuk di
     * kanan. Di layar sempit informasinya turun ke BAWAH form — pengunjung
     * yang datang untuk masuk tidak boleh harus menggulir melewati angka
     * dulu, sedangkan yang datang untuk melihat angka memang sedang menjelajah.
     */
    <main className="mx-auto flex min-h-screen max-w-4xl flex-col justify-center gap-8 p-4 py-10 lg:flex-row lg:items-center lg:gap-10">
      {/* Tanpa pembungkus: `InfoPublik` membawa kelas tata letaknya sendiri,
          supaya ia benar-benar lenyap saat angkanya gagal diambil dan form
          masuk kembali ke tengah. */}
      <Suspense fallback={null}>
        <InfoPublik />
      </Suspense>

      <div className="order-1 w-full shrink-0 lg:order-2 lg:w-80">
        <div className="mb-6 text-center lg:text-left">
          <h1 className="text-lg font-semibold tracking-tight">SIMBIBIT</h1>
          <p className="mt-1 text-xs text-redup">
            Sistem Manajemen Persemaian Benih Kakao Sambung Pucuk
          </p>
        </div>

        {/* Alasannya sengaja tidak dirinci — pesan yang membedakan "akun
            dinonaktifkan" dari "sesi kedaluwarsa" ikut memberi tahu orang yang
            bukan pemilik akun. */}
        {sesi !== undefined && (
          <div className="mb-3 rounded-md border border-ingat/40 bg-ingat-terang/50 px-3 py-2 text-xs text-tinta">
            Sesi Anda sudah berakhir. Silakan masuk kembali.
          </div>
        )}

        <div className="rounded-lg border border-garis bg-kertas p-5 shadow-[0_1px_3px_rgba(0,0,0,.06)]">
          <FormMasuk lanjut={lanjut} />
        </div>

        <p className="mt-4 text-center text-xs text-redup lg:text-left">
          CV Bangun Nusa Sejahtera
        </p>
      </div>
    </main>
  );
}
