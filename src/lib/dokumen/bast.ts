/**
 * Template cetak BAST.
 * Mengikuti kerangka pada docs/form/Form_Kertas_dan_BAST.html:
 * kop, nomor, para pihak, paragraf pernyataan, tabel rincian, terbilang,
 * grid tanda tangan, dan saksi perangkat desa (PRD §11.3, keputusan S4).
 */

import "server-only";
import { db } from "@/db";
import { alokasiBast, bast, kelompokTani, masterVarietas, pengaturan } from "@/db/schema";
import { eq } from "drizzle-orm";
import { escapeHtml, GAYA_CETAK } from "@/lib/pdf";
import { angka, tanggalPanjang, terbilang } from "@/lib/utils";

const NAMA_KABUPATEN: Record<string, string> = {
  buton_utara: "Buton Utara",
  buton: "Buton",
  kabaena: "Kabaena",
};

export type DataBast = NonNullable<Awaited<ReturnType<typeof ambilDataBast>>>;

export async function ambilDataBast(id: number) {
  const [baris] = await db
    .select({
      bast: bast,
      kelompok: kelompokTani,
    })
    .from(bast)
    .innerJoin(kelompokTani, eq(kelompokTani.id, bast.kelompokTaniId))
    .where(eq(bast.id, id))
    .limit(1);

  if (!baris) return null;

  const rincian = await db
    .select({
      jumlah: alokasiBast.jumlah,
      keterangan: alokasiBast.keterangan,
      klon: masterVarietas.nama,
    })
    .from(alokasiBast)
    .leftJoin(masterVarietas, eq(masterVarietas.id, alokasiBast.klonEntresId))
    .where(eq(alokasiBast.bastId, id));

  const setelan = Object.fromEntries(
    (await db.select().from(pengaturan)).map((p) => [p.kunci, p.nilai]),
  );

  return { ...baris, rincian, setelan };
}

export function bastKeHtml(d: DataBast): string {
  const { bast: b, kelompok, rincian, setelan } = d;

  const total =
    rincian.reduce((s, r) => s + r.jumlah, 0) || b.totalJumlah || 0;

  const tgl = new Date(b.tanggal + "T00:00:00");
  const HARI = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];

  const barisRincian =
    rincian.length > 0
      ? rincian
          .map(
            (r, i) => `
        <tr>
          <td class="tengah">${i + 1}</td>
          <td>F1 Hybrida</td>
          <td>${escapeHtml(r.klon ?? "-")}</td>
          <td class="angka">${angka(r.jumlah)}</td>
          <td>${escapeHtml(r.keterangan ?? "")}</td>
        </tr>`,
          )
          .join("")
      : `<tr><td class="tengah">1</td><td>F1 Hybrida</td><td>-</td>
         <td class="angka">${angka(b.totalJumlah)}</td><td></td></tr>`;

  return `<!doctype html>
<html lang="id"><head><meta charset="utf-8"><style>${GAYA_CETAK}</style></head>
<body>
${b.status === "batal" ? '<div class="batal">BATAL</div>' : ""}

<div class="kop">
  <div class="nama">${escapeHtml(setelan.nama_kontraktor ?? "CV Bangun Nusa Sejahtera")}</div>
  <div class="alamat">Persemaian Benih Kakao Sambung Pucuk — Desa Alebo, Kecamatan Konda, Konawe Selatan</div>
</div>

<h1>BERITA ACARA SERAH TERIMA</h1>
<h2>BIBIT KAKAO SAMBUNG PUCUK</h2>
<p class="tengah" style="margin:0 0 5mm">Nomor: ${escapeHtml(b.nomor)}</p>

<p style="text-align:justify;margin:0 0 4mm">
  Pada hari ini <b>${HARI[tgl.getDay()]}</b> tanggal <b>${tanggalPanjang(b.tanggal)}</b>,
  kami yang bertanda tangan di bawah ini:
</p>

<table class="pihak" style="margin-bottom:4mm">
  <tr><td style="width:7mm">1.</td><td style="width:36mm">Nama</td><td>: ${escapeHtml(b.pihakPertamaNama ?? "")}</td></tr>
  <tr><td></td><td>Jabatan</td><td>: ${escapeHtml(b.pihakPertamaJabatan ?? "")}</td></tr>
  <tr><td></td><td>Perusahaan</td><td>: ${escapeHtml(setelan.nama_kontraktor ?? "CV Bangun Nusa Sejahtera")}</td></tr>
  <tr><td></td><td colspan="2" style="padding-top:1.5mm">Selanjutnya disebut sebagai <b>PIHAK PERTAMA</b>.</td></tr>
</table>

<table class="pihak" style="margin-bottom:4mm">
  <tr><td style="width:7mm">2.</td><td style="width:36mm">Nama</td><td>: ${escapeHtml(b.ketuaPenerima ?? kelompok.ketua)}</td></tr>
  <tr><td></td><td>Jabatan</td><td>: Ketua Kelompok Tani</td></tr>
  <tr><td></td><td>Kelompok Tani</td><td>: ${escapeHtml(kelompok.nama)}</td></tr>
  <tr><td></td><td>Desa / Kecamatan</td><td>: ${escapeHtml(kelompok.desa ?? "-")} / ${escapeHtml(kelompok.kecamatan ?? "-")}</td></tr>
  <tr><td></td><td>Kabupaten</td><td>: ${escapeHtml(NAMA_KABUPATEN[kelompok.kabupaten] ?? kelompok.kabupaten)}</td></tr>
  <tr><td></td><td colspan="2" style="padding-top:1.5mm">Selanjutnya disebut sebagai <b>PIHAK KEDUA</b>.</td></tr>
</table>

<p style="text-align:justify;margin:0 0 2mm">
  PIHAK PERTAMA menyerahkan dan PIHAK KEDUA menerima bantuan bibit kakao sambung pucuk
  dengan rincian sebagai berikut:
</p>

<table class="rincian">
  <tr>
    <th style="width:11mm">No.</th>
    <th style="width:38mm">Batang bawah</th>
    <th style="width:38mm">Klon entres</th>
    <th style="width:30mm">Jumlah (batang)</th>
    <th>Keterangan</th>
  </tr>
  ${barisRincian}
  <tr>
    <td colspan="3" class="kanan"><b>JUMLAH</b></td>
    <td class="angka"><b>${angka(total)}</b></td>
    <td></td>
  </tr>
</table>

<p style="margin:0 0 3mm">Terbilang: <i>${escapeHtml(b.terbilang ?? terbilang(total))} batang</i></p>

<div class="penutup">
<p style="text-align:justify;margin:0 0 3mm">
  PIHAK KEDUA menyatakan telah menerima bibit tersebut di atas dalam keadaan baik dan
  sesuai jumlah, serta bersedia memelihara dan memanfaatkannya sebagaimana peruntukannya.
</p>

<p style="text-align:justify;margin:0 0 3mm">
  Demikian Berita Acara Serah Terima ini dibuat dengan sebenarnya untuk dipergunakan
  sebagaimana mestinya.
</p>

<table class="ttd">
  <tr>
    <td style="width:34%"><b>PIHAK PERTAMA</b><br>Yang Menyerahkan
      <div class="ruang"></div>
      <span class="nama">${escapeHtml(b.pihakPertamaNama ?? "")}</span><br>
      <span class="jabatan">${escapeHtml(b.pihakPertamaJabatan ?? "")}</span>
    </td>
    <td style="width:32%"><b>SAKSI</b><br>&nbsp;
      <div class="ruang"></div>
      <span class="nama">${escapeHtml(b.saksiNama ?? "")}</span><br>
      <span class="jabatan">${escapeHtml(b.saksiJabatan ?? "Perangkat Desa")}</span>
    </td>
    <td style="width:34%"><b>PIHAK KEDUA</b><br>Yang Menerima
      <div class="ruang"></div>
      <span class="nama">${escapeHtml(b.ketuaPenerima ?? kelompok.ketua)}</span><br>
      <span class="jabatan">Ketua Kelompok Tani ${escapeHtml(kelompok.nama)}</span>
    </td>
  </tr>
</table>
</div>

${
  b.status === "batal"
    ? `<p class="catatan-kaki" style="color:#a1231d"><b>BAST INI DIBATALKAN.</b>
       Alasan: ${escapeHtml(b.alasanBatal ?? "-")}. Nomor tidak didaur ulang dan dokumen tetap diarsipkan.</p>`
    : `<p class="catatan-kaki">Nomor BAST tidak didaur ulang. Dokumen ini dihasilkan oleh SIMBIBIT.</p>`
}
</body></html>`;
}
