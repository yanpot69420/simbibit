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
import { survivalPerBedeng, targetSurvival } from "@/lib/survival-bedeng";
import { PetaSurvival, type KotakSurvival } from "@/components/peta-survival";
import { labelBatas, persenSatu, persenSurvival, selisihHari } from "@/lib/survival";
import {
  jadwalPerBlok,
  kematianPerBlok,
  KEGIATAN_DINILAI,
  LABEL_KEGIATAN_DINILAI,
  linimasaBlok,
} from "@/lib/ringkas-blok";
import { LinimasaBlok } from "@/components/linimasa-blok";
import { Statistik } from "@/components/kpi-ui";
import { hariIni, tanggalPanjang } from "@/lib/utils";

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
  const hari = hariIni();
  const [ringkas, survival, target, kematian, jadwal, linimasa] = await Promise.all([
    ringkasSemuaBedeng(),
    survivalPerBedeng(),
    targetSurvival(),
    kematianPerBlok(hari, 1),
    jadwalPerBlok(hari),
    linimasaBlok(blokId),
  ]);

  const baris: BarisBedeng[] = daftar.map((b) => {
    const r = ringkas.get(b.id) ?? ringkasKosong();
    const s = survival.get(b.id);
    return {
      disemai: s?.disemai ?? null,
      survival: s?.persen ?? null,
      tanggalSemai: s?.tanggalSemai ?? null,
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
    // Bedeng kosong memang tak berisi bibit — itu nol, bukan angka yang hilang.
    if (b.populasi !== null) populasi += b.populasi;
    else if (b.status !== "kosong") tanpaAngka += 1;
    if (b.keadaan) for (const k of KEADAAN) keadaan[k] += b.keadaan[k];
    if (b.klon) klon.set(b.klon, (klon.get(b.klon) ?? 0) + 1);
    if (b.adaSelisih || b.jatuhTempoMonitoring) perluTindakan += 1;
    if (b.lewatJendela) mendesak += 1;
  }

  const adaIsi = KEADAAN.some((k) => keadaan[k] > 0);
  const campuran = KEADAAN.filter((k) => keadaan[k] > 0).length > 1;
  const jumlahKosong = aktif.filter((b) => b.status === "kosong").length;
  const mati30 = kematian.perBlok.get(bl.id)?.mati30 ?? 0;
  const kematianTerakhir = linimasa.kematianTerakhir;
  const jadwalBlok = jadwal.get(bl.id) ?? null;

  /*
   * Peta survival memuat bedeng AKTIF saja, sama dengan ringkasan di atasnya.
   * Bedeng yang belum pernah disemai (tanpa batch, tanpa kematian) tidak
   * digambar sama sekali: kotak "tidak diketahui" untuknya hanya menambah
   * derau, karena memang belum ada bibit yang bisa hidup atau mati.
   */
  const kotakSurvival: KotakSurvival[] = daftar
    .filter((b) => b.aktif)
    .flatMap((b) => {
      const s = survival.get(b.id);
      if (!s || (s.disemai === null && s.mati === 0 && b.status === "kosong")) return [];
      return [{
        id: b.id,
        label: `${bl.kode}-${b.nomor}`,
        nomor: b.nomor,
        href: `/blok/${bl.id}/${b.id}`,
        disemai: s.disemai,
        mati: s.mati,
        hidup: s.hidup,
        persen: s.persen,
      }];
    });
  // Rentang warna dari seluruh persemaian, supaya warna sebanding antar blok.
  const nilaiSkala = [...survival.values()].flatMap((s) => (s.persen === null ? [] : [s.persen]));
  // Survival blok tertimbang (Σ hidup ÷ Σ disemai), bukan rata-rata persen bedeng.
  const sDiketahui = kotakSurvival.filter((k) => k.disemai !== null);
  const survivalBlok = persenSurvival(
    sDiketahui.reduce((s, k) => s + k.disemai!, 0),
    sDiketahui.reduce((s, k) => s + k.mati, 0),
  );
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

      {/*
        Angka pokok blok: berapa yang hidup, seberapa baik bertahan, berapa
        yang siap salur, dan apakah masih ada yang mati. Bar komposisi hanya
        tampil bila isinya campuran — bila semua bibit di satu keadaan, bar
        itu penuh satu warna dan tidak menambah apa pun pada angka siap salur.
      */}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Statistik
          label="Populasi hidup"
          nilai={adaIsi || populasi > 0 ? angka(populasi) : "belum diketahui"}
          takTersedia={!(adaIsi || populasi > 0)}
          ket={
            tanpaAngka > 0
              ? `${angka(tanpaAngka)} bedeng belum punya catatan tahap — angka belum utuh`
              : `${angka(aktif.length - jumlahKosong)} bedeng berisi${jumlahKosong ? ` · ${angka(jumlahKosong)} kosong` : ""}`
          }
          nada={tanpaAngka > 0 ? "ingat" : "netral"}
        />
        <Statistik
          label="Survival"
          nilai={survivalBlok === null ? "tidak tersedia" : `${persenSatu(survivalBlok)}%`}
          takTersedia={survivalBlok === null}
          nada={survivalBlok === null ? "netral" : survivalBlok < target ? "bahaya" : "baik"}
          ket={
            survivalBlok === null
              ? "jumlah disemai belum diketahui"
              : `${persenSatu(Math.abs(survivalBlok - target))} poin ${survivalBlok < target ? "di bawah" : "di atas"} target ${labelBatas(target)}%`
          }
        />
        <Statistik
          label="Siap salur"
          nilai={populasi > 0 ? `${persenSatu((keadaan.siap_salur / populasi) * 100)}%` : "—"}
          takTersedia={populasi === 0}
          ket={`${angka(keadaan.siap_salur)} bibit lolos seleksi`}
        />
        <Statistik
          label="Kematian 30 hari"
          nilai={angka(mati30)}
          nada={mati30 > 0 ? "ingat" : "netral"}
          ket={
            kematianTerakhir
              ? `terakhir tercatat ${tanggalPanjang(kematianTerakhir)}`
              : "belum ada kematian tercatat"
          }
        />
      </div>

      <Kartu judul="Keadaan blok">
        <div className="space-y-3">
          {/*
            Jadwal pemeliharaan memakai aturan rekap pemeliharaan: selang dari
            Pengaturan, "belum pernah" dihitung terlambat. Ikon + teks, bukan
            warna saja.
          */}
          {jadwalBlok && (
            <ul className="flex flex-wrap gap-2 text-xs" aria-label="Jadwal pemeliharaan">
              {KEGIATAN_DINILAI.map((g) => {
                const k = jadwalBlok.kegiatan[g];
                return (
                  <li
                    key={g}
                    className={
                      k.terlambat
                        ? "rounded-md border border-ingat/40 bg-ingat-terang px-2 py-1 text-ingat"
                        : "rounded-md border border-garis px-2 py-1 text-redup"
                    }
                  >
                    <span aria-hidden>{k.terlambat ? "⚠ " : k.selang === null ? "· " : "✓ "}</span>
                    <b className="font-medium text-tinta">{LABEL_KEGIATAN_DINILAI[g]}</b>{" "}
                    {k.jarak === null ? "belum pernah" : `${k.jarak} hr lalu`}
                    {k.selang !== null ? ` · batas ${k.selang}` : " · tidak dinilai"}
                    {k.terlambat && " · terlambat"}
                  </li>
                );
              })}
              {jadwalBlok.logTerakhir && selisihHari(jadwalBlok.logTerakhir, hari) > 1 && (
                <li className="rounded-md border border-garis px-2 py-1 text-redup">
                  <span aria-hidden>? </span>
                  Log terakhir {tanggalPanjang(jadwalBlok.logTerakhir)} ·{" "}
                  {selisihHari(jadwalBlok.logTerakhir, hari)} hari tanpa catatan
                </li>
              )}
            </ul>
          )}

          {campuran && (
            <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,18rem)]">
              <BarKomposisi keadaan={keadaan} tinggi="h-2.5" />
              <LegendaKeadaan keadaan={keadaan} />
            </div>
          )}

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
      </Kartu>

      {linimasa.tahap.length > 0 && (
        <Kartu
          judul="Perjalanan blok"
          ket="Rentang tanggal tiap tahap di blok ini, sejajar dengan kematian per bulan. Arahkan kursor ke batang untuk angkanya."
        >
          <LinimasaBlok
            data={{
              tahap: linimasa.tahap,
              kematianBulanan: linimasa.kematianBulanan,
              hariIni: hari,
              totalBedeng: aktif.length - jumlahKosong,
            }}
          />
        </Kartu>
      )}

      {kotakSurvival.length > 0 && (
        <Kartu
          judul="Survival per bedeng"
          ket="Bibit hidup ÷ jumlah disemai, dikurangi kematian tercatat. Klik kotak untuk membuka bedeng."
          aksi={
            survivalBlok !== null ? (
              <span className="text-xs text-redup">
                Blok{" "}
                <b className="tabular text-sm font-semibold text-tinta">
                  {persenSatu(survivalBlok)}%
                </b>
              </span>
            ) : undefined
          }
        >
          <PetaSurvival kotak={kotakSurvival} target={target} nilaiSkala={nilaiSkala} />
        </Kartu>
      )}

      <TabelBedeng
        baris={baris}
        infoBlok={infoBlok}
        blokAwal={bl.kode}
        bolehTulis={bisaTulis(sesi)}
        satuBlok
        target={target}
      />
    </div>
  );
}
