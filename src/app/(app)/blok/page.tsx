/**
 * Produksi → Blok. Halaman ini hanya mengambil data; pencarian dan penyaringan
 * status dikerjakan di klien oleh ./tabel.tsx.
 *
 * Memilih blok BUKAN penyaringan di klien, melainkan berpindah ke `/blok/<id>`.
 * Dulu ia hanya menukar tampilan di tempat, sehingga satu blok tidak punya
 * alamat sendiri — tidak bisa ditandai, dikirim, atau dibuka dari riwayat.
 *
 * Alasannya: 302 baris itu kecil untuk dikirim sekali, sedangkan operator yang
 * memegang kartu fisik butuh hasil SEKETIKA saat mengetik. Menyaring di server
 * berarti satu perjalanan jaringan per ketikan — pekerjaan harian yang diulang
 * puluhan kali jadi terasa berat tanpa imbalan.
 *
 * Layar depannya berupa kartu per blok, tetapi kotak pencarian tetap ada di
 * sana: melompat ke satu bedeng dari kartu fisik adalah tindakan yang paling
 * sering, dan memaksa operator memilih blok lebih dulu akan menambah satu klik
 * pada pekerjaan yang diulang puluhan kali sehari.
 *
 * Menambah dan menghapus bedeng TIDAK di sini — itu perubahan struktur, dan
 * tempatnya di Master data → Blok → Kelola.
 */

import { redirect } from "next/navigation";
import { wajibSesi, bisaTulis } from "@/lib/guard";
import { db } from "@/db";
import { bedeng, blok, masterVarietas } from "@/db/schema";
import { asc, eq } from "drizzle-orm";
import { TautanTombol, JudulHalaman } from "@/components/ui";
import { ringkasSemuaBedeng, ringkasKosong } from "@/lib/ringkas-bedeng";
import { TabelBedeng, type BarisBedeng, type DataStatusBlok, type InfoBlok } from "./tabel";
import { survivalPerBedeng, targetSurvival } from "@/lib/survival-bedeng";
import {
  jadwalPerBlok,
  kematianPerBlok,
  KEGIATAN_DINILAI,
  LABEL_KEGIATAN_DINILAI,
} from "@/lib/ringkas-blok";
import { hariIni } from "@/lib/utils";

export const metadata = { title: "Blok — SIMBIBIT" };

export default async function DaftarBlokProduksi({
  searchParams,
}: {
  searchParams: Promise<{ blok?: string }>;
}) {
  const sesi = await wajibSesi();
  const { blok: filterBlok } = await searchParams;

  const [daftar, blokList] = await Promise.all([
    db
      .select({
        id: bedeng.id,
        nomor: bedeng.nomor,
        nomorKartu: bedeng.nomorKartu,
        status: bedeng.status,
        kodeBlok: blok.kode,
        blokId: bedeng.blokId,
        klon: masterVarietas.nama,
        tanggalSambung: bedeng.tanggalSambungSelesai,
        aktif: bedeng.aktif,
      })
      .from(bedeng)
      .innerJoin(blok, eq(blok.id, bedeng.blokId))
      .leftJoin(masterVarietas, eq(masterVarietas.id, bedeng.klonEntresId))
      .orderBy(asc(blok.urutan), asc(blok.kode), asc(bedeng.nomor)),
    // Seluruh blok, termasuk yang nonaktif: bedeng di bawahnya tetap ada dan
    // datanya tetap sah, jadi ia harus tetap bisa dibuka dari layar produksi.
    db
      .select({ id: blok.id, kode: blok.kode, nama: blok.nama, aktif: blok.aktif })
      .from(blok)
      .orderBy(asc(blok.urutan), asc(blok.kode)),
  ]);

  // Keadaan tiap bedeng — populasi terkini dan penanda tindakan — diambil
  // sekali untuk seluruh bedeng, bukan per baris (lihat lib/ringkas-bedeng).
  const hari = hariIni();
  const [ringkas, survival, target, kematian, jadwal] = await Promise.all([
    ringkasSemuaBedeng(),
    survivalPerBedeng(),
    targetSurvival(),
    kematianPerBlok(hari),
    jadwalPerBlok(hari),
  ]);

  const baris: BarisBedeng[] = daftar.map((b) => {
    const r = ringkas.get(b.id) ?? ringkasKosong();
    const s = survival.get(b.id);
    return {
      disemai: s?.disemai ?? null,
      survival: s?.persen ?? null,
      tanggalSemai: s?.tanggalSemai ?? null,
      id: b.id,
      label: `${b.kodeBlok}-${b.nomor}`,
      nomorKartu: b.nomorKartu,
      klon: b.klon,
      status: b.status,
      kodeBlok: b.kodeBlok,
      blokId: b.blokId,
      tanggalSambung: b.tanggalSambung,
      aktif: b.aktif,
      populasi: r.populasi,
      keadaan: r.keadaan,
      tanggalTerakhir: r.tanggalTerakhir,
      adaSelisih: r.adaSelisih,
      jatuhTempoMonitoring: r.jatuhTempoMonitoring,
      lewatJendela: r.lewatJendela,
    };
  });

  // Hanya blok yang benar-benar punya bedeng yang muncul sebagai kartu; blok
  // kosong tidak berguna di layar produksi, tempatnya di Master data.
  const adaBedeng = new Set(baris.map((b) => b.kodeBlok));
  const infoBlok: InfoBlok[] = blokList
    .filter((b) => adaBedeng.has(b.kode))
    .map((b) => ({ id: b.id, kode: b.kode, nama: b.nama, aktif: b.aktif }));

  /*
   * Tautan lama `?blok=A` sekarang DIALIHKAN, bukan lagi dipakai sebagai
   * pilihan awal di klien. Sejak setiap blok punya halamannya sendiri, memilih
   * blok berarti berpindah alamat — membiarkan `?blok=A` menampilkan isi blok A
   * di URL `/blok` akan menyisakan dua alamat untuk satu isi yang sama.
   */
  const tujuan = filterBlok
    ? infoBlok.find((b) => b.kode === filterBlok.toUpperCase())
    : undefined;
  if (tujuan) redirect(`/blok/${tujuan.id}`);

  // Data layar depan, dikunci kode blok (lihat DataStatusBlok di ./tabel).
  const statusBlok: DataStatusBlok = { bulan: kematian.bulan, perBlok: {} };
  for (const b of infoBlok) {
    const k = kematian.perBlok.get(b.id);
    const j = jadwal.get(b.id);
    statusBlok.perBlok[b.kode] = {
      disemai: k?.disemai ?? 0,
      mati: k?.mati ?? 0,
      mati30: k?.mati30 ?? 0,
      bulanan: k?.bulanan ?? kematian.bulan.map(() => 0),
      terlambat: j
        ? KEGIATAN_DINILAI.filter((g) => j.kegiatan[g].terlambat).map((g) => ({
            label: LABEL_KEGIATAN_DINILAI[g],
            jarak: j.kegiatan[g].jarak,
          }))
        : [],
    };
  }

  return (
    <div className="padat space-y-4">
      <JudulHalaman
        judul="Blok"
        ket="Pilih blok untuk melihat bedeng di dalamnya, atau ketik nomor bedeng / nomor kartu untuk melompat langsung."
        aksi={
          bisaTulis(sesi) ? (
            <div className="flex flex-wrap gap-2">
              <TautanTombol href="/blok/import" varian="biasa">
                Import baseline
              </TautanTombol>
              <TautanTombol href="/blok/import-milestone" varian="utama">
                Import riwayat milestone
              </TautanTombol>
            </div>
          ) : undefined
        }
      />

      <TabelBedeng
        baris={baris}
        infoBlok={infoBlok}
        blokAwal={null}
        bolehTulis={bisaTulis(sesi)}
        target={target}
        statusBlok={statusBlok}
      />
    </div>
  );
}
