/**
 * Pita penanda lingkungan.
 *
 * Pemeriksa PPK/BPSB bisa datang kapan saja, dan staging berisi DATA KARANGAN.
 * Bila mereka diberi tautan yang keliru, angka contoh akan terbaca sebagai
 * laporan resmi — kesalahan yang merusak kepercayaan dan sulit ditarik kembali.
 * Karena itu penandanya dibuat mencolok dan ada di setiap halaman, bukan
 * sekadar catatan kecil.
 *
 * Diaktifkan lewat variabel lingkungan `LINGKUNGAN`. Bila kosong atau bernilai
 * "produksi", tidak ada yang ditampilkan.
 *
 * Di bawah `lg` pita menempel TEPAT DI BAWAH header ponsel (`top-14`, tinggi
 * header `h-14`) dengan lapisan di bawahnya (`z-20` < header `z-30` < laci
 * menu `z-50`). Dulu pita `top-0 z-50` menempel di titik yang sama dengan
 * header sehingga tombol "Buka menu" tertutup begitu halaman digulir, dan pita
 * bahkan menimpa item "Beranda" di laci menu.
 */

const LABEL: Record<string, { teks: string; gaya: string }> = {
  staging: {
    teks: "LINGKUNGAN UJI (STAGING) — data di sini KARANGAN, bukan data lapangan. Jangan dijadikan acuan laporan.",
    gaya: "bg-ingat text-white",
  },
  pengembangan: {
    teks: "LINGKUNGAN PENGEMBANGAN — data di sini karangan.",
    gaya: "bg-redup text-white",
  },
};

export function PitaLingkungan() {
  const kunci = (process.env.LINGKUNGAN ?? "").trim().toLowerCase();
  const info = LABEL[kunci];
  if (!info) return null;

  return (
    <div
      className={`tanpa-cetak sticky top-14 z-20 px-4 py-1.5 text-center text-xs font-semibold tracking-wide lg:top-0 ${info.gaya}`}
      role="status"
    >
      {info.teks}
    </div>
  );
}
