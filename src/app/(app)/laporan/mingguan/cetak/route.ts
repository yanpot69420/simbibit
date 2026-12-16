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
  periodeLaporan,
  susunDataLaporan,
  type DataLaporan,
} from "@/lib/laporan-mingguan";
import { tanggalSah } from "@/lib/validasi";

/**
 * Cetak laporan mingguan sebagai PDF.
 *   ?selesai=YYYY-MM-DD  — cutoff; dijepit ke pekan utuh yang memuatnya
 *   ?html=1              — pratinjau HTML (setel tata letak)
 *
 * Operator/admin mencetak PDF/Excel: MENGUNCI snapshot (angka dibekukan).
 * Pratinjau HTML dan peran viewer: baca-saja, tidak mengunci apa pun.
 *
 * `mulai` tidak lagi diterima sebagai parameter: periode selalu diturunkan dari
 * cutoff supaya satu pekan hanya punya satu periode (lihat `periodeLaporan`).
 */
export async function GET(request: Request) {
  const sesi = await wajibSesi();
  const url = new URL(request.url);

  const cutoffDiminta = url.searchParams.get("selesai");
  if (cutoffDiminta && !tanggalSah(cutoffDiminta)) {
    return new NextResponse("Periode tidak sah", { status: 400 });
  }
  const { mulai, selesai } = periodeLaporan(cutoffDiminta);

  /*
   * Pratinjau TIDAK BOLEH mengunci.
   *
   * Sebelumnya penguncian dijalankan sebelum cabang `html=1` diperiksa,
   * sehingga operator yang sekadar mengintip tata letak di tengah pekan
   * membekukan angka pekan itu — dan laporan Jumat yang benar-benar
   * diserahkan ke PPK memakai angka hari Rabu, tanpa cara membukanya lagi
   * dari aplikasi. Tombol "Pratinjau cetak" memang dibuat terpisah dari
   * "Cetak PDF & kunci"; pemisahan itu sekarang benar-benar berlaku.
   */
  const pratinjau = url.searchParams.get("html") === "1";
  const mengunci = bisaTulis(sesi) && !pratinjau;

  let data: DataLaporan;
  let terkunci: boolean;
  if (mengunci) {
    data = (await ambilAtauKunciSnapshot(mulai, selesai, sesi.userId)).data;
    terkunci = true;
  } else {
    const beku = await bacaSnapshot(selesai);
    data = beku ?? (await susunDataLaporan(mulai, selesai));
    terkunci = beku !== null;
  }

  const html = laporanKeHtml(data);
  if (pratinjau) {
    // Pratinjau berhenti di sini: tanpa snapshot, tanpa render PDF, tanpa
    // baris audit — supaya melihat-lihat tidak meninggalkan jejak apa pun.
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
    ringkasan:
      `Cetak laporan mingguan ${data.nomor}` +
      (terkunci ? " (snapshot terkunci)" : " (angka live, baca-saja)"),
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
