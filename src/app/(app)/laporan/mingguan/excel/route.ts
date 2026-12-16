import { NextResponse } from "next/server";
import { db } from "@/db";
import { auditLog } from "@/db/schema";
import { wajibSesi, bisaTulis } from "@/lib/guard";
import { laporanKeExcel } from "@/lib/excel/laporan";
import {
  ambilAtauKunciSnapshot,
  bacaSnapshot,
  periodeLaporan,
  susunDataLaporan,
} from "@/lib/laporan-mingguan";
import { tanggalSah } from "@/lib/validasi";

/**
 * Export laporan mingguan ke Excel. Perilaku snapshot sama dengan route cetak:
 * operator/admin mengunci, viewer baca-saja. Tidak ada mode pratinjau di sini —
 * berkas yang terunduh adalah keluaran resmi, bukan intipan.
 */
export async function GET(request: Request) {
  const sesi = await wajibSesi();
  const url = new URL(request.url);

  const cutoffDiminta = url.searchParams.get("selesai");
  if (cutoffDiminta && !tanggalSah(cutoffDiminta)) {
    return new NextResponse("Periode tidak sah", { status: 400 });
  }
  const { mulai, selesai } = periodeLaporan(cutoffDiminta);

  const data = bisaTulis(sesi)
    ? (await ambilAtauKunciSnapshot(mulai, selesai, sesi.userId)).data
    : (await bacaSnapshot(selesai)) ?? (await susunDataLaporan(mulai, selesai));

  const xlsx = await laporanKeExcel(data);

  await db.insert(auditLog).values({
    aksi: "ekspor",
    tabel: "laporan_snapshot",
    ringkasan: `Export Excel laporan mingguan ${data.nomor}`,
    userId: sesi.userId,
  });

  const namaBerkas = `Laporan-${data.nomor}.xlsx`;
  return new NextResponse(Buffer.from(xlsx), {
    headers: {
      "content-type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "content-disposition": `attachment; filename="${namaBerkas}"`,
      "cache-control": "no-store",
    },
  });
}
