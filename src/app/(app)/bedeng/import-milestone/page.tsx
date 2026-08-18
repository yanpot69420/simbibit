import { wajibBisaTulis } from "@/lib/guard";
import { Kartu, TautanTombol } from "@/components/ui";
import { ARTI_JUMLAH, TAHAP_MASSAL } from "@/lib/excel/milestone-massal";
import { ImportMilestoneUI } from "./ui";

export const metadata = { title: "Import riwayat milestone — SIMBIBIT" };

export default async function ImportMilestone() {
  await wajibBisaTulis();

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <div>
        <TautanTombol href="/bedeng" varian="halus" className="mb-1 text-xs">
          ← Blok
        </TautanTombol>
        <h1 className="text-base font-semibold">Import riwayat milestone</h1>
        <p className="text-xs text-redup">
          Mengisi riwayat tahap yang sudah terjadi sebelum sistem dipakai — kesiapan
          batang bawah, sambung, monitoring, seleksi — untuk banyak bedeng sekaligus.
        </p>
      </div>

      <Kartu
        judul="Beda dengan Import data baseline"
        ket="Keduanya memasukkan data lama, tetapi caranya berlawanan."
      >
        <ul className="space-y-1.5 text-xs text-redup">
          <li>
            <b className="text-tinta">Import data baseline</b> menaruh SATU potret per
            bedeng dan <b>menimpanya</b> tiap kali dijalankan. Dipakai sekali untuk
            menetapkan titik nol.
          </li>
          <li>
            <b className="text-tinta">Berkas ini</b> <b>menambah</b> catatan tahap dan
            tidak menghapus apa pun. Dipakai berkali-kali untuk membangun riwayat.
          </li>
        </ul>
        <div className="mt-3">
          <TautanTombol href="/bedeng/import-milestone/template" varian="biasa" className="text-xs">
            Unduh template
          </TautanTombol>
        </div>
      </Kartu>

      <Kartu judul="Arti kolom Jumlah per tahap" padat>
        <table className="w-full text-xs">
          <thead>
            <tr className="border-b border-garis text-left text-redup">
              <th className="px-[var(--kartu-p)] py-1.5 font-medium">Tahap</th>
              <th className="px-2 py-1.5 font-medium">Jumlah</th>
              <th className="px-2 py-1.5 font-medium">Jumlah 2</th>
            </tr>
          </thead>
          <tbody>
            {TAHAP_MASSAL.map((t) => (
              <tr key={t} className="border-b border-garis/60 last:border-0">
                <td className="px-[var(--kartu-p)] py-1.5 font-medium">{t}</td>
                <td className="px-2 py-1.5 text-redup">{ARTI_JUMLAH[t].utama}</td>
                <td className="px-2 py-1.5 text-samar">
                  {ARTI_JUMLAH[t].kedua ?? "tidak dipakai"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Kartu>

      <ImportMilestoneUI />
    </div>
  );
}
