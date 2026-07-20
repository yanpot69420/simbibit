import { TautanTombol } from "@/components/ui";

export const metadata = { title: "Tidak berwenang — SIMBIBIT" };

export default function TidakBerwenang() {
  return (
    <main className="flex min-h-screen items-center justify-center p-4">
      <div className="max-w-md text-center">
        <h1 className="text-base font-semibold">Tidak berwenang</h1>
        <p className="mt-2 text-sm text-redup">
          Peran akun Anda tidak memiliki akses ke halaman itu. Akun pemeriksa
          bersifat baca-saja dan tidak dapat mengubah data.
        </p>
        <TautanTombol href="/" varian="utama" className="mt-4">
          Kembali ke beranda
        </TautanTombol>
      </div>
    </main>
  );
}
