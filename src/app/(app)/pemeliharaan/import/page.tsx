import { wajibBisaTulis } from "@/lib/guard";
import { Kartu, TautanTombol } from "@/components/ui";
import { ImporPemeliharaanUI } from "./ui";

export const metadata = { title: "Impor riwayat pemeliharaan — SIMBIBIT" };

export default async function ImporPemeliharaan() {
  await wajibBisaTulis();
  return <div className="mx-auto max-w-5xl space-y-4">
    <TautanTombol href="/pemeliharaan" varian="halus">← Pemeliharaan</TautanTombol>
    <h1 className="text-base font-semibold">Impor riwayat pemeliharaan</h1>
    <Kartu judul="Isi riwayat, bukan potret produksi">
      <ul className="list-disc space-y-2 pl-4 text-xs text-redup">
        <li>Workbook .xlsx maksimal 5 MB dan 5000 baris gabungan. Gunakan tepat dua sheet dan header template: Kegiatan (blok+tanggal) serta Kematian (bedeng+tanggal).</li>
        <li>Tanggal berupa teks YYYY-MM-DD, nyata dan tidak di masa depan. Kode blok dan nomor bedeng wajib teks persis seperti master, termasuk nol awal; keduanya harus aktif. Tidak membuat master otomatis.</li>
        <li>Semua kegiatan wajib Ya/Tidak eksplisit. Sel kosong bukan Tidak. Jumlah mati harus diketahui dan bilangan bulat positif; jangan mengarang kehilangan untuk menutup selisih sumber.</li>
        <li>Pilih sumber sesuai bukti: baseline untuk rekonstruksi tanpa form asli, atau form untuk catatan asli. Nomor form boleh kosong, jangan dikarang.</li>
        <li>Baris identik dilewati; konflik dengan data lama/manual dan duplikat workbook diblokir. Semua atau tidak sama sekali. Tidak tersedia Urungkan impor; perubahan lama melalui alur koreksi terpisah.</li>
        <li>Kematian dihitung sekali pada tanggal aktivitas dan dapat memengaruhi stok serta survival rate. Rekonsiliasi downstream perlu review terarah terpisah; flag lama, selisih sumber 356, dan snapshot resmi tidak diubah.</li>
      </ul>
      <a href="/pemeliharaan/import/template" download className="mt-3 inline-flex items-center rounded-md border border-garis bg-kertas px-3 py-1.5 text-sm font-medium text-tinta hover:bg-latar">Unduh template pemeliharaan</a>
    </Kartu>
    <ImporPemeliharaanUI />
  </div>;
}
