import { wajibBisaTulis } from "@/lib/guard";
import { TautanTombol } from "@/components/ui";
import { ImportUI } from "./ui";

export const metadata = { title: "Import baseline — SIMBIBIT" };

export default async function ImportBaseline() {
  await wajibBisaTulis();

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <div>
        <TautanTombol href="/bedeng" varian="halus" className="mb-1 text-xs">
          ← Bedeng
        </TautanTombol>
        <h1 className="text-base font-semibold">Import data baseline</h1>
        <p className="text-xs text-redup">
          Memasukkan posisi 302 bedeng yang sudah berjalan sejak sebelum sistem ada,
          langsung dari papan lapangan. Bisa dijalankan berulang saat data papan diperbarui.
        </p>
      </div>
      <ImportUI />
    </div>
  );
}
