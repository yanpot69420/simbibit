/**
 * Tanda "sedang memuat" saat berpindah halaman.
 *
 * Beberapa halaman (dashboard, rekap, laporan mingguan) menghitung ulang dari
 * ratusan bedeng dan bisa butuh beberapa detik. Tanpa berkas ini, layar lama
 * diam saja setelah menu ditekan sehingga pengguna menekan ulang atau mengira
 * aplikasinya macet. Kerangkanya sengaja netral: judul dan dua kartu.
 */

export default function Memuat() {
  return (
    <div role="status" aria-live="polite" className="animate-pulse">
      <span className="sr-only">Memuat halaman…</span>
      <div className="h-6 w-48 rounded bg-garis/70" />
      <div className="mt-2 h-3.5 w-72 max-w-full rounded bg-garis/50" />
      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        <div className="h-40 rounded-lg border border-garis bg-kertas" />
        <div className="h-40 rounded-lg border border-garis bg-kertas" />
      </div>
      <div className="mt-4 h-64 rounded-lg border border-garis bg-kertas" />
    </div>
  );
}
