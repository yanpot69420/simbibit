import { NextResponse } from "next/server";
import { db } from "@/db";
import { auditLog } from "@/db/schema";
import { wajibSesi } from "@/lib/guard";
import { bisaTulis } from "@/lib/guard";
import { htmlKePdf } from "@/lib/pdf";
import { laporanKeHtml } from "@/lib/dokumen/laporan-mingguan";
import {
  ambilAtauKunciSnapshot,
  bacaSnapshot,
  pekanBerjalan,
  susunDataLaporan,
} from "@/lib/laporan-mingguan";
import { hariIni } from "@/lib/utils";

/**
 * Cetak laporan mingguan sebagai PDF.
 *   ?mulai=YYYY-MM-DD&selesai=YYYY-MM-DD  — periode (default pekan berjalan)
 *   ?html=1                               — pratinjau HTML (setel tata letak)
 *
 * Operator/admin: pencetakan MENGUNCI snapshot (angka dibekukan).
 * Viewer: baca-saja — memakai snapshot bila ada, atau angka live tanpa mengunci.
 */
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

  let data;
  let terkunci = false;
  if (bisaTulis(sesi)) {
    const hasil = await ambilAtauKunciSnapshot(mulai, selesai, sesi.userId);
    data = hasil.data;
    terkunci = true;
  } else {
    data = (await bacaSnapshot(selesai)) ?? (await susunDataLaporan(mulai, selesai));
    terkunci = (await bacaSnapshot(selesai)) !== null;
  }

  const html = laporanKeHtml(data);
  if (url.searchParams.get("html") === "1") {
    return new NextResponse(html, {
      headers: { "content-type": "text/html; charset=utf-8" },
    });
  }

  const pdf = await htmlKePdf(html, {
    margin: "14mm",
    footer: `Laporan Mingguan ${data.nomor}`,
  });

  await db.insert(auditLog).values({
    aksi: "cetak",
    tabel: "laporan_snapshot",
    ringkasan: `Cetak laporan mingguan ${data.nomor}${terkunci ? " (snapshot terkunci)" : " (pratinjau)"}`,
    userId: sesi.userId,
  });

  const namaBerkas = `Laporan-${data.nomor}.pdf`;
  return new NextResponse(Buffer.from(pdf), {
    headers: {
      "content-type": "application/pdf",
      "content-disposition": `inline; filename="${namaBerkas}"`,
      "cache-control": "no-store",
    },
  });
}
