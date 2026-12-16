import { NextResponse } from "next/server";
import { db } from "@/db";
import { auditLog } from "@/db/schema";
import { wajibSesi } from "@/lib/guard";
import { htmlKePdf } from "@/lib/pdf";
import { ambilDataSuratJalan, suratJalanKeHtml } from "@/lib/dokumen/surat-jalan";
import { idSah } from "@/lib/validasi";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const sesi = await wajibSesi();
  const { id } = await params;
  const tripId = idSah(id);
  if (tripId === null) {
    return new NextResponse("Nomor trip tidak sah", { status: 400 });
  }

  const data = await ambilDataSuratJalan(tripId);
  if (!data) return new NextResponse("Trip tidak ditemukan", { status: 404 });

  const html = suratJalanKeHtml(data);
  if (new URL(request.url).searchParams.get("html") === "1") {
    return new NextResponse(html, {
      headers: { "content-type": "text/html; charset=utf-8" },
    });
  }

  const pdf = await htmlKePdf(html, {
    margin: "14mm",
    footer: `Surat Jalan ${data.trip.nomorTrip}`,
  });

  await db.insert(auditLog).values({
    aksi: "cetak",
    tabel: "trip",
    recordId: tripId,
    ringkasan: `Cetak surat jalan ${data.trip.nomorTrip}`,
    userId: sesi.userId,
  });

  const nama = `SuratJalan-${data.trip.nomorTrip.replace(/[^\w.-]+/g, "_")}.pdf`;
  return new NextResponse(Buffer.from(pdf), {
    headers: {
      "content-type": "application/pdf",
      "content-disposition": `inline; filename="${nama}"`,
      "cache-control": "no-store",
    },
  });
}
