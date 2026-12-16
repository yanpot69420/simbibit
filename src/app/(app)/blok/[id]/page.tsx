/**
 * Satu blok: ringkasannya di atas, daftar bedeng di bawah.
 *
 * Sebelumnya memilih blok hanya menukar tampilan `/blok` di tempat, sehingga
 * satu blok tidak punya alamat sendiri — tidak bisa ditandai, dikirim ke orang
 * lain, atau dibuka dari riwayat peramban. Sekarang punya.
 *
 * Ringkasannya menjawab satu pertanyaan yang tidak dijawab daftar bedeng:
 * "apa yang perlu dikerjakan di blok ini". Karena itu isinya populasi, sebaran
 * tujuh keadaan, klon entres yang dipakai, dan jumlah bedeng yang menunggu
 * tindakan — bukan sekadar berapa banyak bedengnya.
 *
 * Menambah dan menghapus bedeng TIDAK di sini; itu perubahan struktur, dan
 * tempatnya tetap Master data → Blok → Kelola. Tautannya ada di kanan atas.
 */

import { notFound } from "next/navigation";
import { wajibSesi, bisaTulis } from "@/lib/guard";
import { db } from "@/db";
import { bedeng, blok, masterVarietas } from "@/db/schema";
import { asc, eq } from "drizzle-orm";
import { JudulHalaman, Kartu, Lencana, TautanTombol } from "@/components/ui";
import { BarKomposisi, LegendaKeadaan } from "@/components/komposisi";
import { KEADAAN, type Keadaan } from "@/lib/keadaan-bedeng";
import { ringkasSemuaBedeng, ringkasKosong } from "@/lib/ringkas-bedeng";
import { angka, labelBlok } from "@/lib/utils";
import { TabelBedeng, type BarisBedeng, type InfoBlok } from "../tabel";
import { idSah } from "@/lib/validasi";

/**
 * Judul tab menyebut bloknya. Delapan halaman berjudul sama membuat pemilihan
 * tab dan riwayat peramban tidak bisa dibedakan satu sama lain.
 */
export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const blokId = idSah((await params).id);
  if (blokId === null) return { title: "Blok — SIMBIBIT" };
  const [bl] = await db
    .select({ kode: blok.kode, nama: blok.nama })
    .from(blok)
    .where(eq(blok.id, blokId))
    .limit(1);
  return { title: bl ? `Blok ${bl.kode} — SIMBIBIT` : "Blok — SIMBIBIT" };
}

const nolKeadaan = () =>
  Object.fromEntries(KEADAAN.map((k) => [k, 0])) as Record<Keadaan, number>;

export default async function DetailBlok({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const sesi = await wajibSesi();
  const { id } = await params;
  const blokId = idSah(id);
  if (blokId === null) notFound();

  const [bl] = await db
    .select({ id: blok.id, kode: blok.kode, nama: blok.nama, aktif: blok.aktif })
    .from(blok)
    .where(eq(blok.id, blokId))
    .limit(1);
  if (!bl) notFound();

  /*
   * Hanya bedeng blok INI yang dikirim ke peramban. Halaman daftar mengirim
   * seluruh 289 baris karena pencariannya memang lintas blok; di sini tidak
   * ada gunanya, dan muatannya menyusut sesuai isi blok.
   */
  const daftar = await db
    .select({
      id: bedeng.id,
      nomor: bedeng.nomor,
      nomorKartu: bedeng.nomorKartu,
      status: bedeng.status,
      klon: masterVarietas.nama,
      tanggalSambung: bedeng.tanggalSambungSelesai,
      aktif: bedeng.aktif,
    })
    .from(bedeng)
    .leftJoin(masterVarietas, eq(masterVarietas.id, bedeng.klonEntresId))
    .where(eq(bedeng.blokId, blokId))
    .orderBy(asc(bedeng.nomor));

  /*
   * Keadaan per bedeng tetap diambil lewat kueri himpunan yang sama dengan
   * halaman daftar, bukan versi khusus satu blok. Sengaja: `komposisiBedeng`
   * dan `komposisiSemuaBedeng` WAJIB menjawab sama (uji paritas di
   * scripts/uji-komposisi-bedeng.ts), dan menambah jalur ketiga yang menghitung
   * hal yang sama berarti menambah satu lagi yang bisa menyimpang.
   */
  const ringkas = await ringkasSemuaBedeng();

  const baris: BarisBedeng[] = daftar.map((b) => {
    const r = ringkas.get(b.id) ?? ringkasKosong();
    return {
      id: b.id,
      label: `${bl.kode}-${b.nomor}`,
      nomorKartu: b.nomorKartu,
      klon: b.klon,
      status: b.status,
      kodeBlok: bl.kode,
      blokId: bl.id,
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

  /* ---------------------------- ringkasan ---------------------------- */

  const aktif = baris.filter((b) => b.aktif);
  const keadaan = nolKeadaan();
  const klon = new Map<string, number>();
  let populasi = 0;
  let tanpaAngka = 0;
  let perluTindakan = 0;
  let mendesak = 0;

  for (const b of aktif) {
    if (b.populasi === null) tanpaAngka += 1;
    else populasi += b.populasi;
    if (b.keadaan) for (const k of KEADAAN) keadaan[k] += b.keadaan[k];
    if (b.klon) klon.set(b.klon, (klon.get(b.klon) ?? 0) + 1);
    if (b.adaSelisih || b.jatuhTempoMonitoring) perluTindakan += 1;
    if (b.lewatJendela) mendesak += 1;
  }

  const adaIsi = KEADAAN.some((k) => keadaan[k] > 0);
  const jumlahNonaktif = baris.length - aktif.length;
  const infoBlok: InfoBlok[] = [
    { id: bl.id, kode: bl.kode, nama: bl.nama, aktif: bl.aktif },
  ];

  return (
    <div className="padat space-y-4">
      <JudulHalaman
        kembali={{ href: "/blok", label: "Blok" }}
        judul={
          <>
            {labelBlok(bl.kode, bl.nama)}
            {!bl.aktif && <Lencana nada="netral">nonaktif</Lencana>}
          </>
        }
        ket={
          `${angka(aktif.length)} bedeng aktif` +
          (jumlahNonaktif > 0 ? ` · ${angka(jumlahNonaktif)} nonaktif` : "")
        }
        aksi={
          bisaTulis(sesi) ? (
            <TautanTombol href={`/master/blok/${bl.id}`} varian="biasa">
              Kelola struktur
            </TautanTombol>
          ) : undefined
        }
      />

      <Kartu judul="Ringkasan blok">
        <div className="grid gap-5 sm:grid-cols-[minmax(0,1fr)_minmax(0,18rem)]">
          <div className="min-w-0 space-y-3">
            <div>
              <p className="text-xs text-redup">Populasi hidup</p>
              <p className="tabular text-2xl font-semibold tracking-tight">
                {adaIsi || populasi > 0 ? angka(populasi) : "belum diketahui"}
              </p>
              {/*
                Penyebut yang tidak utuh disebut, bukan disembunyikan: populasi
                blok yang sebagian bedengnya belum punya catatan bukan angka
                yang boleh dibaca sebagai total (PRD §9).
              */}
              {tanpaAngka > 0 && (
                <p className="mt-1 text-xs text-ingat">
                  {angka(tanpaAngka)} bedeng belum punya catatan tahap, jadi
                  angkanya belum utuh.
                </p>
              )}
            </div>

            {adaIsi && <BarKomposisi keadaan={keadaan} tinggi="h-2.5" />}

            <div className="flex flex-wrap gap-x-6 gap-y-1 text-xs">
              <span className="text-redup">
                Klon / varietas:{" "}
                <b className="font-medium text-tinta">
                  {klon.size === 0
                    ? "belum ada"
                    : [...klon.entries()]
                        .sort((a, b) => b[1] - a[1])
                        .map(([n, j]) => `${n} (${j} bedeng)`)
                        .join(" · ")}
                </b>
              </span>
            </div>

            {/*
              Tunggakan ditaruh di ringkasan, bukan hanya sebagai penanda pada
              baris tabel. Menemukannya dengan memindai puluhan baris adalah
              pekerjaan yang tidak perlu ada.
            */}
            {perluTindakan > 0 ? (
              <p className="text-xs">
                <Lencana nada={mendesak > 0 ? "bahaya" : "ingat"}>
                  {angka(perluTindakan)} bedeng menunggu tindakan
                </Lencana>{" "}
                <span className="text-redup">
                  selisih belum dijelaskan atau monitoring jatuh tempo
                  {mendesak > 0 && ` — ${angka(mendesak)} sudah lewat jendela H+21`}
                </span>
              </p>
            ) : (
              <p className="text-xs text-redup">
                Tidak ada bedeng yang menunggu tindakan di blok ini.
              </p>
            )}
          </div>

          {adaIsi ? (
            <LegendaKeadaan keadaan={keadaan} />
          ) : (
            <p className="text-xs text-samar">
              Belum ada catatan tahap di blok ini, jadi sebaran keadaannya belum
              bisa dihitung.
            </p>
          )}
        </div>
      </Kartu>

      <TabelBedeng
        baris={baris}
        infoBlok={infoBlok}
        blokAwal={bl.kode}
        bolehTulis={bisaTulis(sesi)}
        satuBlok
      />
    </div>
  );
}
