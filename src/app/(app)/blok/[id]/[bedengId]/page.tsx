/**
 * Detail satu bedeng — cerminan digital Kartu Riwayat Bedeng (F-A).
 *
 * Tata letak: di layar lebar, kolom KIRI untuk mengisi (milestone, mutasi) dan
 * kolom KANAN untuk riwayat. Sebelumnya semuanya satu kolom sempit sehingga
 * operator harus menggulir bolak-balik antara form dan riwayat yang sedang
 * ia salin dari kartu fisik.
 *
 * Seluruh data di halaman ini berasal dari skema yang sudah ada — tidak ada
 * kolom baru: asal DO lewat batch -> penerimaan_benih, kematian lewat
 * kematian_bibit.bedeng_id, populasi dihitung dari milestone + kematian + mutasi.
 */

import { notFound, redirect } from "next/navigation";
import { wajibSesi, bisaTulis } from "@/lib/guard";
import { db } from "@/db";
import {
  batch,
  bedeng,
  blok,
  catatanTahap,
  kematianBibit,
  masterPersonel,
  masterVarietas,
  penerimaanBenih,
  perpindahanBibit,
} from "@/db/schema";
import { and, asc, desc, eq, isNull, ne, or } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import {
  Kartu,
  Kosong,
  Lencana,
  Tabel,
  Td,
  Th,
  Tr,
  TautanTombol,
  JudulHalaman,
  Pesan,
} from "@/components/ui";
import { ubahAktifBedeng } from "../../actions";
import { FormAksi } from "@/components/form-aksi";
import { angka, hariIni, labelBlok, tanggalPanjang } from "@/lib/utils";
import { riwayatSurvivalBedeng, targetSurvival } from "@/lib/survival-bedeng";
import { persenSatu, persenSurvival, labelBatas } from "@/lib/survival";
import { KurvaSurvival } from "@/components/kurva-survival";
import { komposisiBedeng, rekapKlonSambung } from "@/lib/komposisi-bedeng";
import { KEADAAN, LABEL_KEADAAN, KET_KEADAAN } from "@/lib/keadaan-bedeng";
import { BarKomposisi, TitikKeadaan } from "@/components/komposisi";
import { fotoAktif } from "@/lib/foto";
import { MilestoneForm } from "./milestone-form";
import { KoreksiKontrol } from "./koreksi-ui";
import { MutasiForm } from "./mutasi-ui";
import { GantiKlonKontrol } from "./klon-ui";
import { idSah } from "@/lib/validasi";

const TAHAP_BERIKUT: Record<string, "semai" | "kesiapan_batang_bawah" | "sambung" | "monitoring" | "seleksi"> = {
  kosong: "semai",
  semai: "kesiapan_batang_bawah",
  pemeliharaan_awal: "kesiapan_batang_bawah",
  siap_sambung: "sambung",
  tersambung: "monitoring",
  pemeliharaan_pasca: "monitoring",
  seleksi: "seleksi",
  siap_salur: "seleksi",
  tersalur: "seleksi",
};

const LABEL_STATUS: Record<string, string> = {
  kosong: "Kosong", semai: "Semai", pemeliharaan_awal: "Pemeliharaan awal",
  siap_sambung: "Siap sambung", tersambung: "Tersambung",
  pemeliharaan_pasca: "Pemeliharaan pasca", seleksi: "Seleksi",
  siap_salur: "Siap salur", tersalur: "Tersalur",
};
const LABEL_TAHAP: Record<string, string> = {
  semai: "Semai", kesiapan_batang_bawah: "Kesiapan batang bawah", sambung: "Sambung",
  monitoring: "Monitoring", seleksi: "Seleksi", distribusi: "Distribusi",
};

export default async function DetailBedeng({
  params,
}: {
  params: Promise<{ id: string; bedengId: string }>;
}) {
  const sesi = await wajibSesi();
  const { id, bedengId: bedengParam } = await params;
  const bedengId = idSah(bedengParam);
  if (bedengId === null) notFound();

  const [row] = await db
    .select({
      bedeng,
      kodeBlok: blok.kode,
      namaBlok: blok.nama,
      klon: masterVarietas.nama,
    })
    .from(bedeng)
    .innerJoin(blok, eq(blok.id, bedeng.blokId))
    .leftJoin(masterVarietas, eq(masterVarietas.id, bedeng.klonEntresId))
    .where(eq(bedeng.id, bedengId))
    .limit(1);
  if (!row) notFound();

  /*
   * Ruas blok pada URL DIPERIKSA, dan bila keliru dialihkan — bukan 404.
   *
   * Sejak detail bedeng bersarang di bawah bloknya, id blok ikut tertulis di
   * alamat dan karenanya bisa tidak cocok: tautan lama yang ditebak sendiri,
   * bedeng yang dipindah ke blok lain, atau alamat yang disunting tangan.
   * Bedengnya sungguh ada; yang keliru cuma jalannya, jadi menolaknya dengan
   * 404 akan berbohong tentang apa yang salah.
   */
  if (Number(id) !== row.bedeng.blokId) {
    redirect(`/blok/${row.bedeng.blokId}/${bedengId}`);
  }

  const b = row.bedeng;
  const bolehTulis = bisaTulis(sesi);
  const s3Siap = fotoAktif();

  const riwayat = await db
    .select()
    .from(catatanTahap)
    .where(eq(catatanTahap.bedengId, bedengId))
    .orderBy(asc(catatanTahap.tanggalAktivitas), asc(catatanTahap.id));

  /* --- ketertelusuran hulu: batch -> Delivery Order asal --- */
  const [asal] = await db
    .select({
      kodeBatch: batch.kode,
      jumlahAwal: batch.jumlahAwal,
      tanggalSemai: batch.tanggalSemai,
      sumberBatch: batch.sumberData,
      nomorDO: penerimaanBenih.nomorDO,
      tanggalDO: penerimaanBenih.tanggalTerima,
      pemasok: penerimaanBenih.pemasok,
    })
    .from(batch)
    .leftJoin(penerimaanBenih, eq(penerimaanBenih.id, batch.penerimaanBenihId))
    .where(eq(batch.bedengAwalId, bedengId))
    .limit(1);

  /* --- riwayat kematian: penjelas penyusutan antar milestone --- */
  const kematian = await db
    .select({
      id: kematianBibit.id,
      tanggal: kematianBibit.tanggalAktivitas,
      jumlah: kematianBibit.jumlah,
      penyebab: kematianBibit.penyebab,
      sumber: kematianBibit.sumberData,
    })
    .from(kematianBibit)
    .where(eq(kematianBibit.bedengId, bedengId))
    .orderBy(desc(kematianBibit.tanggalAktivitas));
  const totalKematian = kematian.reduce((s, k) => s + k.jumlah, 0);

  // Satu panggilan dipakai bersama: angka populasi di kartu identitas, rincian
  // komposisi, dan batas jumlah pada form mutasi — supaya ketiganya tidak bisa
  // berselisih.
  const [komposisi, rekapKlon, riwayatSurvival, target] = await Promise.all([
    komposisiBedeng(bedengId),
    rekapKlonSambung(bedengId),
    riwayatSurvivalBedeng(bedengId),
    targetSurvival(),
  ]);
  const populasi = komposisi.hidup;
  const jumlahEmber = komposisi.keadaan
    ? KEADAAN.reduce((s, k) => s + komposisi.keadaan![k], 0)
    : 0;
  const klonBerisi = rekapKlon.filter((r) => r.klon !== null);
  const jumlahCatatanSambung = rekapKlon.reduce((s, r) => s + r.catatan, 0);

  /* --- mutasi masuk/keluar --- */
  const bAsal = alias(bedeng, "b_asal");
  const blokAsal = alias(blok, "blok_asal");
  const bTujuan = alias(bedeng, "b_tujuan");
  const blokTujuan = alias(blok, "blok_tujuan");

  const mutasi = await db
    .select({
      id: perpindahanBibit.id,
      tanggal: perpindahanBibit.tanggal,
      jumlah: perpindahanBibit.jumlah,
      alasan: perpindahanBibit.alasan,
      nomorForm: perpindahanBibit.nomorForm,
      asalId: perpindahanBibit.bedengAsalId,
      asalBlokId: bAsal.blokId,
      asalKode: blokAsal.kode,
      asalNomor: bAsal.nomor,
      tujuanId: perpindahanBibit.bedengTujuanId,
      tujuanBlokId: bTujuan.blokId,
      tujuanKode: blokTujuan.kode,
      tujuanNomor: bTujuan.nomor,
    })
    .from(perpindahanBibit)
    .innerJoin(bAsal, eq(bAsal.id, perpindahanBibit.bedengAsalId))
    .innerJoin(blokAsal, eq(blokAsal.id, bAsal.blokId))
    .innerJoin(bTujuan, eq(bTujuan.id, perpindahanBibit.bedengTujuanId))
    .innerJoin(blokTujuan, eq(blokTujuan.id, bTujuan.blokId))
    .where(
      or(
        eq(perpindahanBibit.bedengAsalId, bedengId),
        eq(perpindahanBibit.bedengTujuanId, bedengId),
      ),
    )
    .orderBy(desc(perpindahanBibit.tanggal), desc(perpindahanBibit.id));

  const [varietasList, petugasList, tujuanRows] = bolehTulis
    ? await Promise.all([
        db
          .select({ id: masterVarietas.id, nama: masterVarietas.nama, tipe: masterVarietas.tipe })
          .from(masterVarietas)
          .orderBy(asc(masterVarietas.nama)),
        db
          .select({ id: masterPersonel.id, nama: masterPersonel.nama })
          .from(masterPersonel)
          .where(eq(masterPersonel.jabatan, "petugas_sambung"))
          .orderBy(asc(masterPersonel.nama)),
        db
          .select({ id: bedeng.id, nomor: bedeng.nomor, kode: blok.kode, klon: masterVarietas.nama })
          .from(bedeng)
          .innerJoin(blok, eq(blok.id, bedeng.blokId))
          .leftJoin(masterVarietas, eq(masterVarietas.id, bedeng.klonEntresId))
          .where(
            and(
              ne(bedeng.id, bedengId),
              eq(bedeng.aktif, true),
              // Bedeng di blok nonaktif tidak ditawarkan sebagai tujuan mutasi,
              // sejalan dengan pilihan input lain. Tidak mengubah apa pun pada
              // data sekarang — seluruh blok bawaan aktif.
              eq(blok.aktif, true),
              b.klonEntresId === null
                ? undefined
                : or(isNull(bedeng.klonEntresId), eq(bedeng.klonEntresId, b.klonEntresId)),
            ),
          )
          .orderBy(asc(blok.urutan), asc(blok.kode), asc(bedeng.nomor)),
      ])
    : [[], [], []];
  // Catatan sambung hanya menerima klon entres; batang bawah (mis. F1 Hybrida)
  // hanya ditawarkan sebagai varietas bedeng seedling di kontrol ganti klon.
  const entresList = varietasList
    .filter((v) => v.tipe === "entres")
    .map(({ id, nama }) => ({ id, nama }));

  const tujuanList = tujuanRows.map((t) => ({
    id: t.id,
    label: `${t.kode}-${t.nomor}`,
    klon: t.klon,
  }));

  /* ---------------------------------------------------------------- */

  // Galeri foto dokumentasi: dikumpulkan dari foto_urls tiap catatan tahap.
  const fotoSemua = riwayat.flatMap((r) =>
    (r.fotoUrls ?? []).map((kunci) => ({
      kunci,
      tahap: r.tahap,
      tanggal: r.tanggalAktivitas,
    })),
  );
  // Sembunyikan kartu bila tak ada foto DAN operator memang tak bisa menambah
  // (viewer, atau storage belum dikonfigurasi) — jangan pajang kartu kosong.
  const kartuFoto = (fotoSemua.length > 0 || (bolehTulis && s3Siap)) && (
    <Kartu
      judul={`Foto dokumentasi (${fotoSemua.length})`}
      ket="Berbasis sampel — diunggah lewat form milestone."
    >
      {fotoSemua.length === 0 ? (
        <Kosong>Belum ada foto untuk bedeng ini.</Kosong>
      ) : (
        <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
          {fotoSemua.map((f) => (
            <li key={f.kunci}>
              <a
                href={`/foto/${f.kunci}`}
                target="_blank"
                rel="noreferrer"
                className="block"
              >
                {/* eslint-disable-next-line @next/next/no-img-element -- foto dari route bersesi; optimizer next/image tidak membawa cookie */}
                <img
                  src={`/foto/${f.kunci}`}
                  alt={`Foto ${LABEL_TAHAP[f.tahap]} ${tanggalPanjang(f.tanggal)}`}
                  loading="lazy"
                  className="aspect-square w-full rounded border border-garis object-cover"
                />
              </a>
              <p className="mt-1 text-[11px] leading-tight text-samar">
                {LABEL_TAHAP[f.tahap]} · {tanggalPanjang(f.tanggal)}
              </p>
            </li>
          ))}
        </ul>
      )}
    </Kartu>
  );

  /*
   * Komposisi: satu bedeng bisa berisi beberapa keadaan sekaligus. Kartu ini
   * ada karena `bedeng.status` hanya sanggup menyebut SATU keadaan, sehingga
   * bedeng yang baru sebagian disambung tetap dilabeli "Tersambung" seolah
   * seluruh isinya sudah jadi.
   */
  const emberTerisi = komposisi.keadaan
    ? KEADAAN.filter((k) => komposisi.keadaan![k] > 0)
    : [];

  const kartuKomposisi = (
    <Kartu
      judul="Komposisi bedeng"
      ket="Berapa bibit yang SEKARANG berada di tiap keadaan. Dihitung dari riwayat tahap, bukan dari label status."
    >
      {komposisi.keadaan === null ? (
        <Kosong>
          Belum ada catatan tahap untuk bedeng ini, jadi komposisinya belum diketahui.
        </Kosong>
      ) : (
        <div className="space-y-3">
          <BarKomposisi keadaan={komposisi.keadaan} tinggi="h-3" />

          {emberTerisi.length === 0 ? (
            <p className="text-sm text-samar italic">
              Seluruh keadaan bernilai nol — tidak ada bibit yang tercatat tersisa.
            </p>
          ) : (
            <ul className="divide-y divide-garis">
              {emberTerisi.map((k) => (
                <li key={k} className="flex items-baseline gap-2 py-1.5">
                  <span className="mt-1.5 self-start">
                    <TitikKeadaan keadaan={k} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="text-sm">{LABEL_KEADAAN[k]}</span>
                    <span className="block text-[11px] leading-tight text-samar">
                      {KET_KEADAAN[k]}
                    </span>
                  </span>
                  <span className="tabular shrink-0 text-sm font-medium">
                    {angka(komposisi.keadaan![k])}
                  </span>
                  <span className="tabular w-11 shrink-0 text-right text-xs text-redup">
                    {jumlahEmber > 0
                      ? `${Math.round((komposisi.keadaan![k] / jumlahEmber) * 100)}%`
                      : "—"}
                  </span>
                </li>
              ))}
            </ul>
          )}

          {/* Neraca: dari jumlah keadaan menuju populasi terkini. */}
          <dl className="space-y-1 border-t border-garis pt-2 text-sm">
            <NeracaBaris k="Jumlah seluruh keadaan" v={jumlahEmber} />
            {komposisi.susut.kematianAntara > 0 && (
              <NeracaBaris
                k="Kematian antar-catatan yang belum tercermin"
                v={-komposisi.susut.kematianAntara}
              />
            )}
            {komposisi.susut.kematian > 0 && (
              <NeracaBaris
                k="Kematian setelah catatan terakhir"
                v={-komposisi.susut.kematian}
              />
            )}
            {komposisi.susut.mutasiBersih !== 0 && (
              <NeracaBaris
                k={
                  komposisi.susut.mutasiBersih > 0
                    ? "Mutasi keluar bersih"
                    : "Mutasi masuk bersih"
                }
                v={-komposisi.susut.mutasiBersih}
              />
            )}
            <div className="flex items-baseline justify-between border-t border-garis pt-1">
              <dt className="font-medium">Populasi terkini</dt>
              <dd className="tabular font-semibold">{angka(populasi)}</dd>
            </div>
          </dl>

          {(komposisi.susut.gagalSambung > 0 ||
            komposisi.susut.reject > 0 ||
            komposisi.susut.kematianTerserap > 0 ||
            komposisi.tersalur > 0) && (
            <dl className="space-y-1 border-t border-garis pt-2 text-xs text-redup">
              <p className="text-[11px] text-samar">
                Sudah keluar dari populasi hidup — ditampilkan agar jumlah awalnya
                tetap bisa ditelusuri.
              </p>
              {komposisi.susut.gagalSambung > 0 && (
                <NeracaBaris k="Gagal sambung (monitoring)" v={komposisi.susut.gagalSambung} />
              )}
              {komposisi.susut.reject > 0 && (
                <NeracaBaris k="Reject (seleksi)" v={komposisi.susut.reject} />
              )}
              {komposisi.susut.kematianTerserap > 0 && (
                <NeracaBaris
                  k="Kematian antar-catatan (sudah tercermin)"
                  v={komposisi.susut.kematianTerserap}
                />
              )}
              {komposisi.tersalur > 0 && (
                <NeracaBaris k="Sudah tersalur lewat BAST" v={komposisi.tersalur} />
              )}
            </dl>
          )}

          {komposisi.janggal.length > 0 && (
            <Pesan nada="bahaya">
              <b>Angka tidak konsisten.</b> Bagian yang minus dijepit ke nol supaya
              proporsinya tetap terbaca, tetapi selisihnya tidak dibuang:
              <ul className="mt-1 list-disc space-y-0.5 pl-4">
                {komposisi.janggal.map((j) => (
                  <li key={j}>{j}</li>
                ))}
              </ul>
            </Pesan>
          )}
        </div>
      )}
    </Kartu>
  );

  const kartuKlon = (
    <Kartu
      judul="Rekap klon entres"
      ket="Dikelompokkan dari catatan tahap sambung — bukan dari satu kolom klon di bedeng."
      aksi={
        klonBerisi.length > 1 ? (
          <Lencana nada="bahaya">{klonBerisi.length} klon</Lencana>
        ) : undefined
      }
      padat
    >
      {rekapKlon.length === 0 ? (
        <div className="p-[var(--kartu-p)]">
          <Kosong>Belum ada catatan sambung untuk bedeng ini.</Kosong>
        </div>
      ) : (
        <>
          <Tabel responsif>
            <thead>
              <tr>
                <Th>Klon entres</Th>
                <Th className="text-right">Jumlah disambung</Th>
                <Th>Rentang tanggal</Th>
                <Th className="text-right">Catatan</Th>
              </tr>
            </thead>
            <tbody>
              {rekapKlon.map((r) => (
                <Tr key={r.klon ?? "(kosong)"}>
                  <Td label="Klon entres">
                    {r.klon ?? (
                      <span className="text-samar italic">belum dicatat</span>
                    )}
                  </Td>
                  <Td label="Jumlah disambung" className="tabular text-right font-medium">
                    {angka(r.jumlah)}
                  </Td>
                  <Td label="Rentang tanggal" className="whitespace-nowrap text-redup">
                    {r.tanggalAwal === r.tanggalAkhir
                      ? tanggalPanjang(r.tanggalAwal)
                      : `${tanggalPanjang(r.tanggalAwal)} – ${tanggalPanjang(r.tanggalAkhir)}`}
                  </Td>
                  <Td label="Catatan" className="tabular text-right text-redup">
                    {r.catatan}
                  </Td>
                </Tr>
              ))}
            </tbody>
          </Tabel>
          {klonBerisi.length > 1 && (
            <div className="p-[var(--kartu-p)] pt-0">
              <Pesan nada="bahaya">
                Bedeng ini tercatat disambung dengan <b>{klonBerisi.length} klon entres
                berbeda</b>. PRD menetapkan satu bedeng hanya boleh memakai satu klon
                agar ketertelusuran BAST tidak kabur. Periksa catatan sambungnya.
              </Pesan>
            </div>
          )}
        </>
      )}
      {/* Jalur perbaikan yang menggantikan celah lama pada form sambung: klon
          masih bisa diubah, hanya kini menuntut alasan dan meninggalkan jejak. */}
      {bolehTulis && (
        <GantiKlonKontrol
          bedengId={bedengId}
          klonSekarang={row.klon}
          varietasList={varietasList}
          catatanSambung={jumlahCatatanSambung}
        />
      )}
    </Kartu>
  );

  const kartuRiwayatTahap = (
    <Kartu judul={`Riwayat tahap (${riwayat.length})`} padat>
      {riwayat.length === 0 ? (
        <div className="p-[var(--kartu-p)]">
          <Kosong>Belum ada catatan tahap untuk bedeng ini.</Kosong>
        </div>
      ) : (
        <Tabel responsif>
          <thead>
            <tr>
              <Th>Tanggal</Th>
              <Th>Tahap</Th>
              <Th className="text-right">Masuk</Th>
              <Th className="text-right">Berhasil/Layak</Th>
              <Th>Sumber</Th>
              {bolehTulis && <Th>Koreksi</Th>}
            </tr>
          </thead>
          <tbody>
            {riwayat.map((r) => (
              <Tr
                key={r.id}
                className={r.selisihBelumDijelaskan ? "bg-ingat-terang/40" : ""}
              >
                <Td label="Tanggal" className="whitespace-nowrap text-redup">
                  {tanggalPanjang(r.tanggalAktivitas)}
                </Td>
                <Td label="Tahap">
                  {LABEL_TAHAP[r.tahap]}
                  {r.selisihBelumDijelaskan && (
                    <Lencana nada="bahaya" className="ml-1.5">selisih</Lencana>
                  )}
                </Td>
                <Td label="Masuk" className="tabular text-right">
                  {r.jumlahMasuk !== null ? angka(r.jumlahMasuk) : "—"}
                </Td>
                <Td label="Berhasil/Layak" className="tabular text-right">
                  {angka(r.jumlahBerhasil ?? r.jumlahLayak ?? null)}
                </Td>
                <Td label="Sumber">
                  <Lencana nada={r.sumberData === "baseline" ? "ingat" : "netral"}>
                    {r.sumberData}
                  </Lencana>
                </Td>
                {bolehTulis && (
                  <Td label="Koreksi" className="min-w-[220px]">
                    <KoreksiKontrol catatanId={r.id} adaSelisih={r.selisihBelumDijelaskan} />
                  </Td>
                )}
              </Tr>
            ))}
          </tbody>
        </Tabel>
      )}
    </Kartu>
  );

  const kartuMutasi = (
    <Kartu judul={`Riwayat mutasi (${mutasi.length})`} padat>
      {mutasi.length === 0 ? (
        <div className="p-[var(--kartu-p)]">
          <Kosong>Belum ada perpindahan bibit yang menyangkut bedeng ini.</Kosong>
        </div>
      ) : (
        <Tabel responsif>
          <thead>
            <tr>
              <Th>Tanggal</Th>
              <Th>Arah</Th>
              <Th>Bedeng lawan</Th>
              <Th className="text-right">Jumlah</Th>
              <Th>Alasan</Th>
            </tr>
          </thead>
          <tbody>
            {mutasi.map((m) => {
              const keluar = m.asalId === bedengId;
              const lawanId = keluar ? m.tujuanId : m.asalId;
              // Jalur detail bedeng bersarang, jadi id bloknya ikut diambil
              // kueri di atas — bukan dicari lagi saat merender.
              const lawanBlokId = keluar ? m.tujuanBlokId : m.asalBlokId;
              const lawan = keluar
                ? `${m.tujuanKode}-${m.tujuanNomor}`
                : `${m.asalKode}-${m.asalNomor}`;
              return (
                <Tr key={m.id}>
                  <Td label="Tanggal" className="whitespace-nowrap text-redup">
                    {tanggalPanjang(m.tanggal)}
                  </Td>
                  <Td label="Arah">
                    <Lencana nada={keluar ? "bahaya" : "baik"}>
                      {keluar ? "keluar" : "masuk"}
                    </Lencana>
                  </Td>
                  <Td label="Bedeng lawan">
                    <TautanTombol
                      href={`/blok/${lawanBlokId}/${lawanId}`}
                      varian="halus"
                      className="p-0 text-xs underline"
                    >
                      {lawan}
                    </TautanTombol>
                  </Td>
                  <Td label="Jumlah" className="tabular text-right font-medium">
                    {keluar ? "−" : "+"}
                    {angka(m.jumlah)}
                  </Td>
                  <Td label="Alasan" className="text-redup">
                    {m.alasan ?? "—"}
                  </Td>
                </Tr>
              );
            })}
          </tbody>
        </Tabel>
      )}
    </Kartu>
  );

  /*
   * Kurva populasi: hanya bila jumlah disemai DAN tanggal semainya diketahui.
   * Tanpa salah satunya titik awal kurva harus dikarang, dan kartu Identitas
   * sudah menjelaskan kenapa survival tidak dihitung (PRD §9).
   */
  const rs = riwayatSurvival;
  const survivalBedeng = persenSurvival(rs.disemai, totalKematian);
  const kartuSurvival = rs.disemai !== null && rs.disemai > 0 && rs.tanggalSemai && (
    <Kartu
      judul="Kurva populasi"
      ket={
        `Bibit hidup sejak disemai ${tanggalPanjang(rs.tanggalSemai)}; tiap titik satu kejadian ` +
        "kematian. Penyaluran dan seleksi yang ditolak tidak menurunkan garis."
      }
      aksi={
        survivalBedeng !== null ? (
          <Lencana nada={survivalBedeng < target ? "bahaya" : "baik"}>
            survival {persenSatu(survivalBedeng)}%
            {survivalBedeng < target ? ` · di bawah target ${labelBatas(target)}%` : ""}
          </Lencana>
        ) : undefined
      }
    >
      <KurvaSurvival
        data={{
          disemai: rs.disemai,
          tanggalSemai: rs.tanggalSemai,
          sampai: hariIni(),
          kematian: rs.kematian,
          tonggak: rs.tonggak,
          target,
        }}
      />
    </Kartu>
  );

  const kartuKematian = (
    <Kartu
      judul={`Riwayat kematian (${kematian.length})`}
      ket="Menjelaskan penyusutan jumlah antar milestone."
      aksi={
        totalKematian > 0 ? (
          <Lencana nada="bahaya">{angka(totalKematian)} bibit</Lencana>
        ) : (
          <Lencana nada="baik">nihil</Lencana>
        )
      }
      padat
    >
      {kematian.length === 0 ? (
        <div className="p-[var(--kartu-p)]">
          <Kosong>Belum ada kematian tercatat untuk bedeng ini.</Kosong>
        </div>
      ) : (
        <Tabel responsif>
          <thead>
            <tr>
              <Th>Tanggal</Th>
              <Th className="text-right">Jumlah</Th>
              <Th>Penyebab</Th>
              <Th>Sumber</Th>
            </tr>
          </thead>
          <tbody>
            {kematian.map((k) => (
              <Tr key={k.id}>
                <Td label="Tanggal" className="whitespace-nowrap text-redup">
                  {tanggalPanjang(k.tanggal)}
                </Td>
                <Td label="Jumlah" className="tabular text-right font-medium">
                  {angka(k.jumlah)}
                </Td>
                <Td label="Penyebab" className="text-redup">
                  {k.penyebab ?? "—"}
                </Td>
                <Td label="Sumber">
                  <Lencana nada={k.sumber === "baseline" ? "ingat" : "netral"}>
                    {k.sumber}
                  </Lencana>
                </Td>
              </Tr>
            ))}
          </tbody>
        </Tabel>
      )}
    </Kartu>
  );

  return (
    <div className="padat space-y-4">
      <JudulHalaman
        kembali={{
          href: `/blok/${b.blokId}`,
          label: labelBlok(row.kodeBlok, row.namaBlok),
        }}
        judul={
          <>
            Bedeng {row.kodeBlok}-{b.nomor}
            <Lencana nada="netral">{b.nomorKartu}</Lencana>
            <Lencana nada={b.status === "siap_salur" || b.status === "tersalur" ? "baik" : "netral"}>
              {LABEL_STATUS[b.status]}
            </Lencana>
            {!b.aktif && <Lencana nada="ingat">nonaktif</Lencana>}
          </>
        }
        aksi={
          bolehTulis ? (
            <FormAksi
              action={ubahAktifBedeng}
              nilai={{ id: bedengId, aktif: String(!b.aktif) }}
              label={b.aktif ? "Nonaktifkan bedeng" : "Aktifkan kembali"}
              varian={b.aktif ? "biasa" : "utama"}
              kelasTombol="text-xs"
            />
          ) : undefined
        }
      />

      {!b.aktif && (
        <Pesan nada="ingat">
          Bedeng ini <b>nonaktif</b>: ia tidak muncul di daftar maupun pilihan input.
          Riwayat dan angka yang sudah tercatat tetap dihitung di laporan — produksinya
          sungguh terjadi.
        </Pesan>
      )}

      {/* Identitas + ketertelusuran hulu */}
      <Kartu judul="Identitas & asal benih">
        <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2 xl:grid-cols-4">
          <Baris k="Populasi terkini">
            {populasi === null ? (
              <span className="text-samar italic">belum diketahui</span>
            ) : (
              <b className="tabular">{angka(populasi)}</b>
            )}
          </Baris>
          <Baris k="Klon / varietas">{row.klon ?? "—"}</Baris>
          <Baris k="Tanggal sambung">
            {b.tanggalSambungSelesai ? tanggalPanjang(b.tanggalSambungSelesai) : "—"}
          </Baris>
          <Baris k="Jumlah disemai">
            {asal?.jumlahAwal != null ? (
              <span className="tabular">{angka(asal.jumlahAwal)}</span>
            ) : (
              <span className="text-samar italic">tidak diketahui (baseline)</span>
            )}
          </Baris>
          <Baris k="Batch">{asal?.kodeBatch ?? "—"}</Baris>
          <Baris k="DO asal">{asal?.nomorDO ?? "—"}</Baris>
          <Baris k="Pemasok">{asal?.pemasok ?? "—"}</Baris>
          <Baris k="Sumber data">
            {asal ? (
              <Lencana nada={asal.sumberBatch === "baseline" ? "ingat" : "netral"}>
                {asal.sumberBatch}
              </Lencana>
            ) : (
              "—"
            )}
          </Baris>
        </dl>
        {asal?.jumlahAwal == null && (
          <p className="mt-2 text-xs text-samar">
            Survival rate tidak dihitung untuk bedeng ini karena jumlah awal disemai
            tidak diketahui — angka tidak dikarang (PRD §9).
          </p>
        )}
      </Kartu>

      {kartuSurvival}

      {/* Isi bedeng lebih dulu, baru form: pertanyaan pertama operator saat
          membuka halaman ini adalah "isinya apa", bukan "apa yang mau saya isi". */}
      <div className="grid items-start gap-4 xl:grid-cols-2">
        {kartuKomposisi}
        {kartuKlon}
      </div>

      {bolehTulis ? (
        // Layar lebar: kiri mengisi, kanan riwayat — operator bisa menyalin dari
        // kartu fisik sambil melihat riwayatnya tanpa menggulir bolak-balik.
        <div className="grid items-start gap-4 xl:grid-cols-2">
          <div className="space-y-4">
            <Kartu judul="Catat milestone">
              <MilestoneForm
                bedengId={bedengId}
                entresList={entresList}
                petugasList={petugasList}
                tahapDefault={TAHAP_BERIKUT[b.status] ?? "semai"}
                klonBedengId={b.klonEntresId}
                fotoAktif={s3Siap}
              />
            </Kartu>
            <MutasiForm
              bedengAsalId={bedengId}
              tujuanList={tujuanList}
              populasi={populasi}
            />
          </div>
          <div className="space-y-4">
            {kartuRiwayatTahap}
            {kartuFoto}
            {kartuMutasi}
            {kartuKematian}
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {kartuRiwayatTahap}
          {kartuFoto}
          {kartuMutasi}
          {kartuKematian}
        </div>
      )}
    </div>
  );
}

/**
 * Satu baris neraca "label ...... angka". Nilai negatif ditulis dengan tanda
 * minus eksplisit supaya arah perubahannya terbaca tanpa membaca labelnya.
 */
function NeracaBaris({ k, v }: { k: string; v: number }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <dt className="text-redup">{k}</dt>
      <dd className="tabular whitespace-nowrap">
        {v < 0 ? `−${angka(Math.abs(v))}` : angka(v)}
      </dd>
    </div>
  );
}

function Baris({ k, children }: { k: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-redup">{k}</dt>
      <dd className="mt-0.5">{children}</dd>
    </div>
  );
}
