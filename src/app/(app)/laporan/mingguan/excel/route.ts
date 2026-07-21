import { NextResponse } from "next/server";
import { db } from "@/db";
import { auditLog } from "@/db/schema";
import { wajibSesi, bisaTulis } from "@/lib/guard";
import { laporanKeExcel } from "@/lib/excel/laporan";
import {
  ambilAtauKunciSnapshot,
  bacaSnapshot,
  pekanBerjalan,
  susunDataLaporan,
} from "@/lib/laporan-mingguan";
import { hariIni } from "@/lib/utils";

/** Export laporan mingguan ke Excel. Perilaku snapshot sama dengan route cetak. */
export async function GET(request: Request) {
  const sesi = await wajibSesi();
  const url = new URL(request.url);
  const def = pekanBerjalan(hariIni());
  const mulai = url.searchParams.get("mulai") || def.mulai;
  const selesai = url.searchParams.get("selesai") || def.selesai;

  const iso = /^\d{4}-\d{2}-\d{2}$/;
  if (!iso.test(mulai) || !iso.test(selesai) || mulai > selesai) {
    return new NextResponse("Periode tidak sah", { status: 400 });
  }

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
