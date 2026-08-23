import { permanentRedirect } from "next/navigation";

/**
 * Alamat lama Dashboard KPI.
 *
 * Isinya menyatu ke beranda. Bagi operator — satu-satunya peran yang dulu
 * melihat kedua entri di menu — isi beranda adalah himpunan bagian halaman
 * ini: kartu KPI dan corong yang sama persis, ditambah daftar tunggakan yang
 * tidak ada di sini. Dua halaman untuk itu berarti operator harus berpindah
 * hanya untuk melihat sisanya.
 *
 * Pemisahannya dulu terlihat seperti menjaga beranda tetap ringan, padahal
 * tidak: prop `ringkas` hanya menyembunyikan render sementara keenam
 * agregatnya tetap dijalankan. Sekarang beranda mengalirkan bagian beratnya,
 * jadi ia menampilkan segalanya tanpa menunggu.
 *
 * Pengalihan dipertahankan permanen: tautan yang sudah beredar dan penanda
 * buku peramban tidak boleh patah.
 */
export default function DashboardLama() {
  permanentRedirect("/");
}
