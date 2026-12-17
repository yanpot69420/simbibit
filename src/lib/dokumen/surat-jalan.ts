import "server-only";
import { db } from "@/db";
import { armada, kelompokTani, masterVarietas, pengaturan, trip, tripMuatan } from "@/db/schema";
import { eq } from "drizzle-orm";
import { escapeHtml, GAYA_CETAK } from "@/lib/pdf";
import { angka, tanggalPanjang } from "@/lib/utils";

const KAB: Record<string, string> = {
  buton_utara: "Buton Utara", buton: "Buton", kabaena: "Kabaena",
};
const KORIDOR: Record<string, string> = {
  amolengu_labuan: "Penyeberangan Amolengu–Labuan",
  kabaena: "Penyeberangan Kabaena",
};

export type DataSuratJalan = NonNullable<Awaited<ReturnType<typeof ambilDataSuratJalan>>>;

export async function ambilDataSuratJalan(id: number) {
  const [baris] = await db
    .select({ trip, kelompok: kelompokTani, armada })
    .from(trip)
    .innerJoin(kelompokTani, eq(kelompokTani.id, trip.kelompokTaniId))
    .leftJoin(armada, eq(armada.id, trip.armadaId))
    .where(eq(trip.id, id))
    .limit(1);
  if (!baris) return null;

  const muatan = await db
    .select({ jumlah: tripMuatan.jumlah, keterangan: tripMuatan.keterangan, klon: masterVarietas.nama })
    .from(tripMuatan)
    .leftJoin(masterVarietas, eq(masterVarietas.id, tripMuatan.klonEntresId))
    .where(eq(tripMuatan.tripId, id));

  const setelan = Object.fromEntries(
    (await db.select().from(pengaturan)).map((p) => [p.kunci, p.nilai]),
  );

  return { ...baris, muatan, setelan };
}

export function suratJalanKeHtml(d: DataSuratJalan): string {
  const { trip: t, kelompok, armada: arm, muatan, setelan } = d;
  const total = muatan.reduce((s, m) => s + m.jumlah, 0) || t.totalMuatan;

  const baris = muatan
    .map(
      (m, i) => `
      <tr>
        <td class="tengah">${i + 1}</td>
        <td>F1 Hybrida${m.klon ? " × " + escapeHtml(m.klon) : ""}</td>
        <td class="angka">${angka(m.jumlah)}</td>
        <td>${escapeHtml(m.keterangan ?? "")}</td>
      </tr>`,
    )
    .join("");

  return `<!doctype html>
<html lang="id"><head><meta charset="utf-8"><style>${GAYA_CETAK}</style></head>
<body>
<div class="kop">
  <div class="nama">${escapeHtml(setelan.nama_kontraktor ?? "CV Bangun Nusa Sejahtera")}</div>
  <div class="alamat">Persemaian Benih Kakao Sambung Pucuk — Desa Alebo, Kecamatan Konda, Konawe Selatan</div>
</div>

<h1>SURAT JALAN</h1>
<p class="tengah" style="margin:0 0 6mm">Nomor: ${escapeHtml(t.nomorTrip)}</p>

<table class="pihak" style="margin-bottom:4mm">
  <tr><td style="width:38mm">Tanggal muat</td><td>: ${tanggalPanjang(t.tanggalMuat)}</td>
      <td style="width:34mm">Armada</td><td>: ${escapeHtml(arm?.kode ?? "-")}${arm?.nomorPolisi ? " (" + escapeHtml(arm.nomorPolisi) + ")" : ""}</td></tr>
  <tr><td>Tanggal feri</td><td>: ${t.tanggalFeri ? tanggalPanjang(t.tanggalFeri) : "-"}</td>
      <td>Sopir</td><td>: ${escapeHtml(t.sopir ?? "-")}</td></tr>
  <tr><td>Rute</td><td>: ${escapeHtml(KORIDOR[t.koridor] ?? t.koridor)}</td>
      <td>Tujuan</td><td>: ${escapeHtml(KAB[kelompok.kabupaten] ?? kelompok.kabupaten)}</td></tr>
</table>

<table class="pihak" style="margin-bottom:3mm">
  <tr><td style="width:38mm">Kelompok tani</td><td>: <b>${escapeHtml(kelompok.nama)}</b> — Ketua ${escapeHtml(kelompok.ketua)}</td></tr>
  <tr><td>Alamat</td><td>: ${escapeHtml(kelompok.desa ?? "-")}, ${escapeHtml(kelompok.kecamatan ?? "-")}, ${escapeHtml(KAB[kelompok.kabupaten] ?? "")}</td></tr>
</table>

<table class="rincian">
  <tr>
    <th style="width:12mm">No.</th>
    <th>Jenis bibit</th>
    <th style="width:34mm">Jumlah (batang)</th>
    <th style="width:52mm">Keterangan / asal</th>
  </tr>
  ${baris}
  <tr>
    <td colspan="2" class="kanan"><b>TOTAL MUATAN</b></td>
    <td class="angka"><b>${angka(total)}</b></td>
    <td></td>
  </tr>
</table>

<div class="penutup">
<p style="margin:3mm 0">Bibit di atas dimuat dalam keadaan baik untuk diserahkan kepada kelompok tani penerima.</p>

<table class="ttd">
  <tr>
    <td style="width:34%">Petugas Muat
      <div class="ruang"></div>
      <span class="nama">&nbsp;</span><br><span class="jabatan">Nama jelas</span>
    </td>
    <td style="width:32%">Sopir
      <div class="ruang"></div>
      <span class="nama">${escapeHtml(t.sopir ?? "")}</span><br><span class="jabatan">Nama jelas</span>
    </td>
    <td style="width:34%">Penerima
      <div class="ruang"></div>
      <span class="nama">${escapeHtml(kelompok.ketua)}</span><br><span class="jabatan">Ketua Kelompok Tani</span>
    </td>
  </tr>
</table>
</div>

<p class="catatan-kaki">Rangkap 3 — arsip persemaian, sopir, dan kelompok tani. Dihasilkan oleh SIMBIBIT.</p>
</body></html>`;
}
