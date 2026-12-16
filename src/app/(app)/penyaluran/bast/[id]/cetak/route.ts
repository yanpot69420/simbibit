import { NextResponse } from "next/server";
import { db } from "@/db";
import { auditLog } from "@/db/schema";
import { wajibSesi } from "@/lib/guard";
import { htmlKePdf } from "@/lib/pdf";
import { ambilDataBast, bastKeHtml } from "@/lib/dokumen/bast";
import { idSah } from "@/lib/validasi";

/**
 * Cetak BAST sebagai PDF.
 * `?html=1` menampilkan versi HTML-nya — dipakai saat menyetel tata letak,
 * supaya tidak perlu menunggu Chromium setiap kali mengubah satu margin.
 */
export async function GET(
  request: Request,
  // params asinkron sejak Next 16.
  { params }: { params: Promise<{ id: string }> },
) {
  const sesi = await wajibSesi();
  const { id } = await params;
  const bastId = idSah(id);

  if (bastId === null) {
    return new NextResponse("Nomor BAST tidak sah", { status: 400 });
  }

  const data = await ambilDataBast(bastId);
  if (!data) {
    return new NextResponse("BAST tidak ditemukan", { status: 404 });
  }

  const html = bastKeHtml(data);

  if (new URL(request.url).searchParams.get("html") === "1") {
    return new NextResponse(html, {
      headers: { "content-type": "text/html; charset=utf-8" },
    });
  }

  const pdf = await htmlKePdf(html, {
    margin: "14mm",
    footer: `BAST ${data.bast.nomor}`,
  });

  // Pencetakan laporan resmi ikut tercatat di audit log (PRD §14).
  await db.insert(auditLog).values({
    aksi: "cetak",
    tabel: "bast",
    recordId: bastId,
    ringkasan: `Cetak BAST ${data.bast.nomor}`,
    userId: sesi.userId,
  });

  const namaBerkas = `BAST-${data.bast.nomor.replace(/[^\w.-]+/g, "_")}.pdf`;

  return new NextResponse(Buffer.from(pdf), {
    headers: {
      "content-type": "application/pdf",
      "content-disposition": `inline; filename="${namaBerkas}"`,
      "cache-control": "no-store",
    },
  });
}
