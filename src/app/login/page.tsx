import { FormMasuk } from "./form";

export const metadata = { title: "Masuk — SIMBIBIT" };

// searchParams asinkron sejak Next 16.
export default async function HalamanMasuk({
  searchParams,
}: {
  searchParams: Promise<{ lanjut?: string; sesi?: string }>;
}) {
  const { lanjut, sesi } = await searchParams;

  return (
    <main className="flex min-h-screen items-center justify-center p-4">
      <div className="w-full max-w-sm">
        <div className="mb-6 text-center">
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

        <p className="mt-4 text-center text-xs text-redup">
          CV Bangun Nusa Sejahtera
        </p>
      </div>
    </main>
  );
}
