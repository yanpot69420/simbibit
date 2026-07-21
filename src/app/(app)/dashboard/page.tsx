/**
 * Dashboard KPI + corong proyeksi (#12).
 * Isinya ada di ./isi.tsx supaya beranda bisa memakainya ulang.
 * Kepadatan PADAT: operator mengejar input harian < 45 menit, jadi lebih
 * banyak baris terlihat lebih berharga daripada kelegaan.
 */

import { wajibSesi } from "@/lib/guard";
import { JudulHalaman } from "@/components/ui";
import { IsiDashboard } from "./isi";

export const metadata = { title: "Dashboard — SIMBIBIT" };

export default async function Dashboard() {
  await wajibSesi();

  return (
    <div className="padat space-y-4">
      <JudulHalaman
        judul="Dashboard KPI"
        ket={
          <>
            Angka langsung tanpa cutoff. Untuk laporan resmi ber-snapshot, gunakan{" "}
            <a className="text-utama underline" href="/laporan/mingguan">
              Laporan mingguan
            </a>
            .
          </>
        }
      />
      <IsiDashboard />
    </div>
  );
}
