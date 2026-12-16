/**
 * Isi dashboard pemeriksa — dua bagian berlabel jelas (PRD §5.3, keputusan R6):
 *   A. Realisasi & Kontrak   → fokus PPK / Kementerian
 *   B. Mutu & Ketertelusuran → fokus BPSB
 *
 * Dipisah dari halamannya supaya BERANDA akun pemeriksa bisa menampilkan isi
 * yang sama tanpa menyalin — pemeriksa mendarat langsung di tujuannya.
 * Urutan bagian mengikuti instansi akun yang login.
 *
 * Di atas kedua bagian ada PITA STATUS DATA: tanggal data, input lapangan
 * terakhir, dan porsi catatan baseline. Itu hal pertama yang ditanyakan
 * auditor — angka sebagus apa pun tak berarti tanpa tahu umur dan asalnya.
 *
 *   A menjawab "apakah kontrak tercapai tepat waktu" dengan Kurva S
 *     (rencana vs realisasi kumulatif) — bahasa laporan kemajuan yang sudah
 *     dikenal PPK.
 *   B menjawab "bisakah bibit ditelusuri" dengan rantai ketertelusuran;
 *     mata rantai yang kosong ditandai di tempatnya.
 */

import { db } from "@/db";
import {
  bast,
  bedeng,
  blok,
  catatanTahap,
  kelompokTani,
  masterVarietas,
  penerimaanBenih,
} from "@/db/schema";
import { and, desc, eq, isNotNull } from "drizzle-orm";
import { corong, successRate, survivalRate, realisasi, proyeksi, labelKabupaten } from "@/lib/kpi";
import Link from "next/link";
import { CalendarDays, Clock, Info } from "lucide-react";
import { Kartu, Kosong, Lencana, Tabel, Td, Th, Tr } from "@/components/ui";
import { dasarHitungProyeksi } from "@/lib/proyeksi-teks";
import { Statistik, fpersen, nadaCapaian, type Nada } from "@/components/kpi-ui";
import { angka, angkaRingkas, hariIni, labelBlok, selisihHari, tanggalPanjang } from "@/lib/utils";
import { kurvaSalur, statusData, tenggatKontrak } from "@/lib/beranda";
import { KurvaSalur } from "@/components/kurva-salur";
import { RantaiTelusur, type MataRantai } from "@/components/rantai-telusur";
import { rasioLolosSeleksi, survivalPerBedeng, targetSurvival } from "@/lib/survival-bedeng";
import { SebaranSurvival, type KelompokSebaran } from "@/components/sebaran-survival";
import { labelBatas, persenSatu } from "@/lib/survival";

export async function IsiPemeriksa({ instansi }: { instansi?: string | null }) {
  const [c, sr, sv, real, proy, survivalBedeng, target, lolos, daftarBlok] = await Promise.all([
    corong(),
    successRate(),
    survivalRate(),
    realisasi(),
    proyeksi(),
    survivalPerBedeng(),
    targetSurvival(),
    rasioLolosSeleksi(),
    db.select({ kode: blok.kode, nama: blok.nama }).from(blok),
  ]);

  const hari = hariIni();
  const tenggat = await tenggatKontrak(hari, {
    target: real.target,
    tersalur: c.tersalur,
  });
  const [kurva, status] = await Promise.all([kurvaSalur(tenggat), statusData()]);

  /*
   * Sebaran survival: bedeng yang jumlah disemainya diketahui, dikelompokkan
   * per blok dalam urutan blok. Bedeng nonaktif tetap ikut — produksinya
   * sungguh terjadi dan tetap dihitung di Survival rate di atasnya.
   */
  const namaBlok = new Map(daftarBlok.map((b) => [b.kode, b.nama]));
  const kelompokSebaran: KelompokSebaran[] = [];
  for (const s of survivalBedeng.values()) {
    if (s.persen === null) continue;
    let k = kelompokSebaran.at(-1);
    if (!k || k.kode !== s.kodeBlok) {
      k = {
        kode: s.kodeBlok,
        label: labelBlok(s.kodeBlok, namaBlok.get(s.kodeBlok) ?? null),
        titik: [],
      };
      kelompokSebaran.push(k);
    }
    k.titik.push({
      label: `${s.kodeBlok}-${s.nomor}`,
      persen: s.persen,
      hidup: s.hidup!,
      disemai: s.disemai!,
    });
  }
  const bedengDiBawah = kelompokSebaran
    .flatMap((k) => k.titik)
    .filter((t) => t.persen < target)
    .sort((a, b) => a.persen - b.persen);

  const daftarBast = await db
    .select({
      nomor: bast.nomor,
      tanggal: bast.tanggal,
      total: bast.totalJumlah,
      kelompok: kelompokTani.nama,
      kabupaten: kelompokTani.kabupaten,
      ketua: bast.ketuaPenerima,
    })
    .from(bast)
    .innerJoin(kelompokTani, eq(kelompokTani.id, bast.kelompokTaniId))
    .where(eq(bast.status, "terbit"))
    .orderBy(desc(bast.tanggal));

  const daftarDO = await db
    .select({
      nomorDO: penerimaanBenih.nomorDO,
      tanggal: penerimaanBenih.tanggalTerima,
      pemasok: penerimaanBenih.pemasok,
      pesan: penerimaanBenih.jumlahPesan,
      refraksi: penerimaanBenih.refraksi,
      diterima: penerimaanBenih.jumlahDiterima,
      sumber: penerimaanBenih.sumberData,
      varietas: masterVarietas.nama,
    })
    .from(penerimaanBenih)
    .leftJoin(masterVarietas, eq(masterVarietas.id, penerimaanBenih.varietasId))
    .orderBy(desc(penerimaanBenih.tanggalTerima));

  const pemeriksaanBpsb = await db
    .select({
      tanggal: catatanTahap.bpsbTanggal,
      petugas: catatanTahap.bpsbPetugas,
      label: catatanTahap.bpsbNomorLabel,
      lolos: catatanTahap.bpsbJumlahLolos,
      nomorBedeng: bedeng.nomor,
      kodeBlok: blok.kode,
    })
    .from(catatanTahap)
    .innerJoin(bedeng, eq(bedeng.id, catatanTahap.bedengId))
    .innerJoin(blok, eq(blok.id, bedeng.blokId))
    .where(and(eq(catatanTahap.tahap, "seleksi"), isNotNull(catatanTahap.bpsbTanggal)))
    .orderBy(desc(catatanTahap.bpsbTanggal))
    .limit(200);

  /**
   * Dikelompokkan per tanggal+petugas. Satu kunjungan BPSB mencakup puluhan
   * bedeng, sehingga baris datar mengulang tanggal dan nama petugas berpuluh
   * kali dan menenggelamkan kolom yang justru berbeda.
   */
  const grupBpsb = new Map<
    string,
    {
      tanggal: string;
      petugas: string | null;
      baris: typeof pemeriksaanBpsb;
      total: number;
    }
  >();
  for (const p of pemeriksaanBpsb) {
    const kunci = `${p.tanggal}|${p.petugas ?? ""}`;
    const g = grupBpsb.get(kunci) ?? {
      tanggal: p.tanggal!,
      petugas: p.petugas,
      baris: [] as typeof pemeriksaanBpsb,
      total: 0,
    };
    g.baris.push(p);
    g.total += p.lolos ?? 0;
    grupBpsb.set(kunci, g);
  }
  const kunjungan = [...grupBpsb.values()];
  const totalBpsbLolos = kunjungan.reduce((s, g) => s + g.total, 0);
  const totalDiterima = daftarDO.reduce((s, d) => s + (d.diterima ?? 0), 0);

  /* Deviasi terhadap rencana garis lurus: hijau bila tidak tertinggal,
     kuning bila tertinggal kurang dari 10% target, merah selebihnya. */
  const nadaDeviasi: Nada =
    tenggat.deviasi >= 0 ? "baik" : -tenggat.deviasi <= tenggat.target * 0.1 ? "ingat" : "bahaya";

  /* Rantai ketertelusuran. "kosong" hanya bila tahap SESUDAHNYA sudah
     berisi — itulah titik jejak terputus; nol di ujung rantai yang memang
     belum dicapai adalah "belum". */
  const rantai: MataRantai[] = [
    daftarDO.length > 0
      ? {
          label: "Benih diterima",
          nilai: angkaRingkas(totalDiterima),
          ket: `${angka(daftarDO.length)} Delivery Order`,
          keadaan: "ada",
        }
      : {
          label: "Benih diterima",
          nilai: "0 DO",
          ket: c.populasi > 0 ? "belum dicatat" : "belum ada",
          keadaan: c.populasi > 0 ? "kosong" : "belum",
        },
    {
      label: "Populasi awal",
      nilai: angkaRingkas(c.populasi),
      ket: "semai atau batang bawah",
      keadaan: c.populasi > 0 ? "ada" : "belum",
    },
    {
      label: "Disambung",
      nilai: angkaRingkas(c.disambung),
      ket: sr.perKlon.length > 0 || c.disambung > 0 ? "per klon entres" : "belum ada",
      keadaan: c.disambung > 0 ? "ada" : "belum",
    },
    sr.disambung > 0
      ? {
          label: "Monitoring",
          nilai: angkaRingkas(sr.berhasil),
          ket: "berhasil sambung",
          keadaan: "ada",
        }
      : {
          label: "Monitoring",
          nilai: "0",
          ket: c.disambung > 0 ? "H+14–21 belum dicatat" : "belum ada",
          keadaan: c.disambung > 0 ? "kosong" : "belum",
        },
    {
      label: "Lolos seleksi",
      nilai: angkaRingkas(c.lolosSeleksi),
      ket: "bibit layak salur",
      keadaan: c.lolosSeleksi > 0 ? "ada" : "belum",
    },
    totalBpsbLolos > 0
      ? {
          label: "Label BPSB",
          nilai: angkaRingkas(totalBpsbLolos),
          ket: `${kunjungan.length} kunjungan`,
          keadaan: "ada",
        }
      : {
          label: "Label BPSB",
          nilai: "0",
          ket: c.lolosSeleksi > 0 ? "belum dicatat" : "belum ada",
          keadaan: c.lolosSeleksi > 0 ? "kosong" : "belum",
        },
    {
      label: "Tersalur (BAST)",
      nilai: angkaRingkas(c.tersalur),
      ket: c.tersalur > 0 ? `${angka(daftarBast.length)} BAST sah` : "belum ada BAST",
      keadaan: c.tersalur > 0 ? "ada" : "belum",
    },
  ];

  const pitaData = (
    <div
      role="note"
      aria-label="Status data"
      className="flex flex-wrap items-center gap-x-5 gap-y-1.5 rounded-lg border border-garis bg-kertas px-3 py-2 text-xs text-redup"
    >
      <span className="inline-flex items-center gap-1.5">
        <CalendarDays className="size-3.5" aria-hidden />
        Data per <b className="font-medium text-tinta">{tanggalPanjang(hari)}</b>
      </span>
      <span className="inline-flex items-center gap-1.5">
        <Clock className="size-3.5" aria-hidden />
        {status.inputTerakhir ? (
          <>
            Input lapangan terakhir{" "}
            <b className="font-medium text-tinta">{tanggalPanjang(status.inputTerakhir)}</b>
            {selisihHari(status.inputTerakhir, hari) > 0 &&
              ` · ${selisihHari(status.inputTerakhir, hari)} hari lalu`}
          </>
        ) : (
          "Belum ada input lapangan"
        )}
      </span>
      <span
        className={
          status.catatanBaseline > 0
            ? "inline-flex items-center gap-1.5 text-ingat"
            : "inline-flex items-center gap-1.5"
        }
      >
        <Info className="size-3.5" aria-hidden />
        {angka(status.catatanForm)} catatan ber-form · {angka(status.catatanBaseline)} catatan
        baseline (rekonstruksi tanpa form asli)
      </span>
      <Link href="/laporan" className="font-medium text-utama hover:underline sm:ml-auto">
        Laporan &amp; unduhan PDF →
      </Link>
    </div>
  );

  const bagianRealisasi = (
    <Kartu
      key="realisasi"
      judul="A. Realisasi & Kontrak"
      ket="Realisasi penyaluran terhadap target kontrak, proyeksi capaian, dan rekap serah terima."
      aksi={
        <Lencana nada={instansi === "ppk" ? "utama" : "netral"}>Fokus PPK / Kementerian</Lencana>
      }
    >
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <Statistik
          label="Realisasi penyaluran"
          nilai={fpersen(real.persen)}
          nada={nadaCapaian(real.persen)}
          ket={`${angkaRingkas(c.tersalur)} dari target ${angkaRingkas(real.target)} · ${angka(daftarBast.length)} BAST`}
        />
        <Statistik
          label="Deviasi thd rencana"
          nilai={`${tenggat.deviasi < 0 ? "−" : tenggat.deviasi > 0 ? "+" : ""}${angkaRingkas(Math.abs(tenggat.deviasi))}`}
          nada={nadaDeviasi}
          ket={`rencana s.d. hari ini ${angkaRingkas(tenggat.rencanaKini)}`}
        />
        <Statistik
          label="Sisa waktu"
          nilai={tenggat.lewat ? "lewat batas" : `${tenggat.sisaHari} hari`}
          nada={tenggat.lewat && tenggat.sisa > 0 ? "bahaya" : "netral"}
          ket={
            tenggat.lajuPerlu === null
              ? `batas ${tanggalPanjang(tenggat.batas)}`
              : `batas ${tanggalPanjang(tenggat.batas)} · perlu ${angkaRingkas(tenggat.lajuPerlu)}/hari`
          }
        />
        <Statistik
          label="Proyeksi s.d. Des 2026"
          nilai={angkaRingkas(proy.proyeksiCapaian)}
          nada={nadaCapaian(proy.target ? (proy.proyeksiCapaian / proy.target) * 100 : null)}
          ket={`${fpersen(proy.target ? (proy.proyeksiCapaian / proy.target) * 100 : null)} dari target`}
        />
        <Statistik
          label="Stok siap salur"
          nilai={angkaRingkas(c.siapSalur)}
          ket={
            tenggat.sisa > 0 && c.siapSalur >= tenggat.sisa
              ? "cukup untuk sisa target"
              : "lolos seleksi belum teralokasi"
          }
        />
      </div>

      <div className="mt-5">
        <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-redup">
          Kurva S penyaluran
        </h3>
        <p className="mb-2 text-xs text-samar">
          Garis putus-putus: rencana garis lurus dari {tanggalPanjang(tenggat.mulai)} ke target pada{" "}
          {tanggalPanjang(tenggat.batas)} (Master data → Pengaturan). Garis hijau: realisasi
          kumulatif BAST sah. Arahkan kursor ke grafik untuk angka per tanggal.
        </p>
        <KurvaSalur data={kurva} />
      </div>

      <div className="mt-4 rounded-md border border-ingat/25 bg-ingat-terang px-3 py-2 text-xs leading-relaxed">
        <b className="text-ingat">Selisih terhadap target kontrak:</b>{" "}
        {proy.selisihTarget < 0 ? "−" : "+"}
        {angka(Math.abs(proy.selisihTarget))} bibit. {dasarHitungProyeksi(proy)}.
      </div>

      <div className="mt-5 grid gap-5 xl:grid-cols-2">
        <div>
          <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-redup">
            Realisasi per kabupaten
          </h3>
          {real.perKabupaten.length === 0 ? (
            <Kosong>Target per kabupaten belum ada: master kelompok tani masih kosong.</Kosong>
          ) : (
            <Tabel responsif>
              <thead>
                <tr>
                  <Th>Kabupaten</Th>
                  <Th className="text-right">Target</Th>
                  <Th className="text-right">Tersalur</Th>
                  <Th className="text-right">Realisasi</Th>
                </tr>
              </thead>
              <tbody>
                {real.perKabupaten.map((k) => (
                  <Tr key={k.kabupaten}>
                    <Td label="Kabupaten" className="font-medium">
                      {k.label}
                    </Td>
                    <Td label="Target" className="tabular text-right">
                      {angka(k.target)}
                    </Td>
                    <Td label="Tersalur" className="tabular text-right">
                      {angka(k.tersalur)}
                    </Td>
                    <Td label="Realisasi" className="tabular text-right">
                      {k.tersalur === 0 ? (
                        <Lencana nada="bahaya">belum tersalur</Lencana>
                      ) : (
                        fpersen(k.target ? (k.tersalur / k.target) * 100 : null)
                      )}
                    </Td>
                  </Tr>
                ))}
                <Tr className="border-t-2 border-garis bg-latar/50 font-semibold">
                  <Td label="Kabupaten">Total</Td>
                  <Td label="Target" className="tabular text-right">
                    {angka(real.target)}
                  </Td>
                  <Td label="Tersalur" className="tabular text-right">
                    {angka(real.tersalur)}
                  </Td>
                  <Td label="Realisasi" className="tabular text-right">
                    {fpersen(real.persen)}
                  </Td>
                </Tr>
              </tbody>
            </Tabel>
          )}
        </div>

        <div>
          <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-redup">
            Rekap BAST sah ({daftarBast.length})
          </h3>
          {daftarBast.length === 0 ? (
            <Kosong>Belum ada BAST terbit.</Kosong>
          ) : (
            <Tabel responsif>
              <thead>
                <tr>
                  <Th>Nomor</Th>
                  <Th>Tanggal</Th>
                  <Th>Kelompok tani</Th>
                  <Th className="text-right">Jumlah</Th>
                </tr>
              </thead>
              <tbody>
                {daftarBast.map((b) => (
                  <Tr key={b.nomor}>
                    <Td label="Nomor" className="font-medium">
                      {b.nomor}
                    </Td>
                    <Td label="Tanggal" className="whitespace-nowrap text-redup">
                      {tanggalPanjang(b.tanggal)}
                    </Td>
                    <Td label="Kelompok tani">
                      {b.kelompok}
                      <span className="block text-xs text-samar">
                        {labelKabupaten(b.kabupaten)} · {b.ketua}
                      </span>
                    </Td>
                    <Td label="Jumlah" className="tabular text-right font-medium">
                      {angka(b.total)}
                    </Td>
                  </Tr>
                ))}
              </tbody>
            </Tabel>
          )}
        </div>
      </div>
    </Kartu>
  );

  const bagianMutu = (
    <Kartu
      key="mutu"
      judul="B. Mutu & Ketertelusuran"
      ket="Rantai dari benih sampai petani, keberhasilan sambung per klon, dan catatan sertifikasi BPSB."
      aksi={<Lencana nada={instansi === "bpsb" ? "utama" : "netral"}>Fokus BPSB</Lencana>}
    >
      <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-redup">
        Rantai ketertelusuran
      </h3>
      <p className="mb-2 text-xs text-samar">
        Mata rantai berlatar kuning belum punya catatan padahal tahap sesudahnya sudah berisi: di
        titik itu jejak bibit terputus. Kotak bergaris putus-putus memang belum dicapai.
      </p>
      <RantaiTelusur rantai={rantai} />

      <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <Statistik
          label="Success rate sambung"
          nilai={fpersen(sr.agregatTertimbang)}
          nada={nadaCapaian(sr.agregatTertimbang, { baik: 80, ingat: 70 })}
          takTersedia={sr.agregatTertimbang === null}
          ket={
            sr.agregatTertimbang === null
              ? "butuh catatan monitoring sambung"
              : `tertimbang · Σ ${angkaRingkas(sr.berhasil)} ÷ ${angkaRingkas(sr.disambung)}`
          }
        />
        {/*
          Bukan success rate: kematian sesudah sambung dan bibit yang ditolak
          seleksi ikut menurunkannya. Namanya sengaja berbeda supaya tidak
          dibaca sebagai keberhasilan sambung.
        */}
        <Statistik
          label="Rasio lolos seleksi"
          nilai={fpersen(lolos.persen)}
          takTersedia={lolos.persen === null}
          ket={
            lolos.persen === null
              ? "belum ada bedeng dengan catatan sambung dan seleksi"
              : `layak ÷ disambung · ${angka(lolos.bedeng)} bedeng · termasuk kematian sesudah sambung`
          }
        />
        <Statistik
          label="Survival rate"
          nilai={fpersen(sv.persen)}
          // Diwarnai terhadap target survival di Pengaturan — sama dengan beranda
          // dan peta bedeng — bukan ambang tetap 95/85 yang tak tercatat di mana pun.
          nada={sv.persen === null ? "netral" : sv.persen >= target ? "baik" : "bahaya"}
          ket={`target ${labelBatas(target)}% · ${sv.batchTerhitung} batch terhitung`}
        />
        <Statistik
          label="Batch baseline"
          nilai={angka(sv.takTersedia)}
          ket="survival tidak tersedia — jumlah semai tak diketahui"
        />
        <Statistik
          label="Bibit lolos label BPSB"
          nilai={angkaRingkas(totalBpsbLolos)}
          ket={`${kunjungan.length} kunjungan pemeriksaan`}
        />
      </div>

      {kelompokSebaran.length > 0 && (
        <div className="mt-5">
          <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-redup">
            Sebaran survival per bedeng
          </h3>
          <p className="mb-2 text-xs text-samar">
            Satu titik satu bedeng (hidup ÷ disemai); garis hitam pendek = median blok. Titik merah
            berada di bawah target {labelBatas(target)}
            %.
          </p>
          <SebaranSurvival kelompok={kelompokSebaran} target={target} />
          <p className="mt-2 text-xs text-redup">
            {bedengDiBawah.length === 0 ? (
              <>Semua bedeng mencapai target {labelBatas(target)}%.</>
            ) : (
              <>
                <b className="font-semibold text-bahaya">{angka(bedengDiBawah.length)} bedeng</b> di
                bawah target:{" "}
                {bedengDiBawah
                  .slice(0, 20)
                  .map((t) => `${t.label} (${persenSatu(t.persen)}%)`)
                  .join(", ")}
                {bedengDiBawah.length > 20 && ` dan ${angka(bedengDiBawah.length - 20)} lainnya`}.
              </>
            )}
          </p>
        </div>
      )}

      <div className="mt-5">
        <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-redup">
          Success rate per klon entres
        </h3>
        {sr.perKlon.length === 0 ? (
          <Kosong>
            Belum ada catatan monitoring sambung H+14–21, sehingga success rate per klon belum bisa
            dihitung.
          </Kosong>
        ) : (
          <>
            <Tabel responsif>
              <thead>
                <tr>
                  <Th>Klon</Th>
                  <Th className="text-right">Disambung</Th>
                  <Th className="text-right">Berhasil</Th>
                  <Th className="text-right">Rate</Th>
                </tr>
              </thead>
              <tbody>
                {sr.perKlon.map((k) => (
                  <Tr key={k.klon}>
                    <Td label="Klon" className="font-medium">
                      {k.klon}
                    </Td>
                    <Td label="Disambung" className="tabular text-right">
                      {angka(k.disambung)}
                    </Td>
                    <Td label="Berhasil" className="tabular text-right">
                      {angka(k.berhasil)}
                    </Td>
                    <Td label="Rate" className="tabular text-right font-semibold">
                      {fpersen(k.persen)}
                    </Td>
                  </Tr>
                ))}
              </tbody>
            </Tabel>
            <p className="mt-2 text-xs text-samar">
              Success rate agregat dihitung tertimbang (Σ berhasil ÷ Σ disambung), bukan rata-rata
              persentase antar bedeng.
            </p>
          </>
        )}
      </div>

      <div className="mt-5">
        <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-redup">
          Asal benih per Delivery Order — hulu rantai audit
        </h3>
        {daftarDO.length === 0 ? (
          <Kosong>
            Belum ada data penerimaan benih. Jumlah disemai nantinya dihitung dari butir diterima
            (termasuk refraksi), bukan dari jumlah pesanan.
          </Kosong>
        ) : (
          <>
            <Tabel responsif>
              <thead>
                <tr>
                  <Th>No. DO</Th>
                  <Th>Diterima</Th>
                  <Th>Pemasok</Th>
                  <Th>Varietas</Th>
                  <Th className="text-right">Pesan</Th>
                  <Th className="text-right">Refraksi</Th>
                  <Th className="text-right">Butir diterima</Th>
                  <Th>Sumber</Th>
                </tr>
              </thead>
              <tbody>
                {daftarDO.map((d) => (
                  <Tr key={d.nomorDO}>
                    <Td label="No. DO" className="font-medium whitespace-nowrap">
                      {d.nomorDO}
                    </Td>
                    <Td label="Diterima" className="whitespace-nowrap text-redup">
                      {tanggalPanjang(d.tanggal)}
                    </Td>
                    <Td label="Pemasok">{d.pemasok ?? "—"}</Td>
                    <Td label="Varietas" className="whitespace-nowrap">
                      {d.varietas ?? "—"}
                    </Td>
                    <Td label="Pesan" className="tabular text-right">
                      {angka(d.pesan)}
                    </Td>
                    <Td label="Refraksi" className="tabular text-right">
                      {angka(d.refraksi)}
                    </Td>
                    <Td label="Butir diterima" className="tabular text-right font-medium">
                      {angka(d.diterima)}
                    </Td>
                    <Td label="Sumber">
                      <Lencana nada={d.sumber === "baseline" ? "ingat" : "netral"}>
                        {d.sumber}
                      </Lencana>
                    </Td>
                  </Tr>
                ))}
              </tbody>
            </Tabel>
            <p className="mt-2 text-xs text-samar">
              Jumlah disemai dihitung dari butir <b>diterima</b> (termasuk refraksi), bukan dari
              jumlah pesanan.
            </p>
          </>
        )}
      </div>

      <div className="mt-5">
        <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-redup">
          Catatan pemeriksaan &amp; sertifikasi BPSB
        </h3>
        {kunjungan.length === 0 ? (
          <Kosong>Belum ada catatan pemeriksaan BPSB.</Kosong>
        ) : (
          <div className="space-y-4">
            {kunjungan.map((g) => (
              <div
                key={`${g.tanggal}-${g.petugas}`}
                className="overflow-hidden rounded-lg border border-garis"
              >
                <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-garis bg-latar/70 px-3 py-2">
                  <div>
                    <span className="text-sm font-medium">{tanggalPanjang(g.tanggal)}</span>
                    <span className="ml-2 text-xs text-redup">{g.petugas ?? "—"}</span>
                  </div>
                  <div className="text-xs text-redup">
                    {g.baris.length} bedeng ·{" "}
                    <span className="tabular font-medium text-tinta">{angka(g.total)}</span> lolos
                  </div>
                </div>
                <Tabel responsif>
                  <thead>
                    <tr>
                      <Th>Bedeng</Th>
                      <Th>No. label</Th>
                      <Th className="text-right">Jumlah lolos</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {g.baris.map((p, i) => (
                      <Tr key={`${p.label}-${i}`}>
                        <Td label="Bedeng" className="font-medium">
                          {p.kodeBlok}-{p.nomorBedeng}
                        </Td>
                        <Td label="No. label" className="tabular text-redup">
                          {p.label ?? "—"}
                        </Td>
                        <Td label="Jumlah lolos" className="tabular text-right">
                          {angka(p.lolos)}
                        </Td>
                      </Tr>
                    ))}
                  </tbody>
                </Tabel>
              </div>
            ))}
          </div>
        )}
      </div>
    </Kartu>
  );

  return (
    <>
      {pitaData}
      {instansi === "bpsb" ? [bagianMutu, bagianRealisasi] : [bagianRealisasi, bagianMutu]}

      {/* Catatan kaki ikut di sini, bukan disalin di tiap halaman pemakai,
          supaya tidak bisa tertinggal saat salah satunya diubah. */}
      <p className="text-xs text-samar">
        Klaim audit trail penuh berlaku sejak go-live 1 Agustus 2026. Data <i>baseline</i> (produksi
        sebelum sistem ada, tanpa form bertanda tangan) ditandai terpisah dan tidak dicampur dengan
        data ber-form.
      </p>
    </>
  );
}
