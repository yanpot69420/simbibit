/**
 * Isi dashboard pemeriksa — dua bagian berlabel jelas (PRD §5.3, keputusan R6):
 *   A. Realisasi & Kontrak   → fokus PPK / Kementerian
 *   B. Mutu & Ketertelusuran → fokus BPSB
 *
 * Dipisah dari halamannya supaya BERANDA akun pemeriksa bisa menampilkan isi
 * yang sama tanpa menyalin — pemeriksa mendarat langsung di tujuannya.
 * Urutan bagian mengikuti instansi akun yang login.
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
import {
  corong,
  successRate,
  survivalRate,
  realisasi,
  proyeksi,
  labelKabupaten,
} from "@/lib/kpi";
import { Kartu, Kosong, Lencana, Tabel, Td, Th, Tr } from "@/components/ui";
import { dasarHitungProyeksi } from "@/lib/proyeksi-teks";
import { Statistik, CorongProduksi, fpersen, nadaCapaian } from "@/components/kpi-ui";
import { angka, angkaRingkas, labelBlok, tanggalPanjang } from "@/lib/utils";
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
      k = { kode: s.kodeBlok, label: labelBlok(s.kodeBlok, namaBlok.get(s.kodeBlok) ?? null), titik: [] };
      kelompokSebaran.push(k);
    }
    k.titik.push({ label: `${s.kodeBlok}-${s.nomor}`, persen: s.persen, hidup: s.hidup!, disemai: s.disemai! });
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
    { tanggal: string; petugas: string | null; baris: typeof pemeriksaanBpsb; total: number }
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

  const bagianRealisasi = (
    <Kartu
      key="realisasi"
      judul="A. Realisasi & Kontrak"
      ket="Realisasi penyaluran terhadap target kontrak, proyeksi capaian, dan rekap serah terima."
      aksi={
        <Lencana nada={instansi === "ppk" ? "utama" : "netral"}>
          Fokus PPK / Kementerian
        </Lencana>
      }
    >
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Statistik
          label="Realisasi penyaluran"
          nilai={fpersen(real.persen)}
          nada={nadaCapaian(real.persen)}
          ket={`${angkaRingkas(real.tersalur)} dari target ${angkaRingkas(real.target)}`}
        />
        <Statistik
          label="Proyeksi s.d. Des 2026"
          nilai={angkaRingkas(proy.proyeksiCapaian)}
          nada={nadaCapaian(proy.target ? (proy.proyeksiCapaian / proy.target) * 100 : null)}
          ket={`${fpersen(proy.target ? (proy.proyeksiCapaian / proy.target) * 100 : null)} dari target`}
        />
        <Statistik
          label="BAST sah diterbitkan"
          nilai={angka(daftarBast.length)}
          ket={`${angkaRingkas(c.tersalur)} bibit diserahterimakan`}
        />
        <Statistik
          label="Stok siap salur"
          nilai={angkaRingkas(c.siapSalur)}
          ket="lolos seleksi belum teralokasi"
        />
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
      ket="Keberhasilan sambung per klon, asal benih per Delivery Order, dan catatan sertifikasi BPSB."
      aksi={<Lencana nada={instansi === "bpsb" ? "utama" : "netral"}>Fokus BPSB</Lencana>}
    >
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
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
          nada={nadaCapaian(sv.persen, { baik: 95, ingat: 85 })}
          ket={`${sv.batchTerhitung} batch ber-form terhitung`}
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
            Satu titik satu bedeng (hidup ÷ disemai); garis hitam pendek = median blok. Titik
            merah berada di bawah target {labelBatas(target)}%.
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

      <div className="mt-5 grid gap-5 xl:grid-cols-2">
        <div>
          <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-redup">
            Success rate per klon entres
          </h3>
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
              {sr.perKlon.length === 0 ? (
                <tr>
                  <Td colSpan={4} className="text-samar">
                    Belum ada data monitoring.
                  </Td>
                </tr>
              ) : (
                sr.perKlon.map((k) => (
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
                ))
              )}
            </tbody>
          </Tabel>
          <p className="mt-2 text-xs text-samar">
            Success rate agregat dihitung tertimbang (Σ berhasil ÷ Σ disambung), bukan
            rata-rata persentase antar bedeng.
          </p>
        </div>

        <div>
          <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-redup">
            Corong produksi
          </h3>
          <CorongProduksi data={c} />
        </div>
      </div>

      <div className="mt-5">
        <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-redup">
          Asal benih per Delivery Order — hulu rantai audit
        </h3>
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
            {daftarDO.length === 0 ? (
              <tr>
                <Td colSpan={8} className="text-samar">
                  Belum ada data penerimaan benih.
                </Td>
              </tr>
            ) : (
              daftarDO.map((d) => (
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
              ))
            )}
          </tbody>
        </Tabel>
        <p className="mt-2 text-xs text-samar">
          Jumlah disemai dihitung dari butir <b>diterima</b> (termasuk refraksi), bukan
          dari jumlah pesanan.
        </p>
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
                    <span className="tabular font-medium text-tinta">{angka(g.total)}</span>{" "}
                    lolos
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
      {instansi === "bpsb" ? [bagianMutu, bagianRealisasi] : [bagianRealisasi, bagianMutu]}

      {/* Catatan kaki ikut di sini, bukan disalin di tiap halaman pemakai,
          supaya tidak bisa tertinggal saat salah satunya diubah. */}
      <p className="text-xs text-samar">
        Klaim audit trail penuh berlaku sejak go-live 1 Agustus 2026. Data <i>baseline</i>{" "}
        (produksi sebelum sistem ada, tanpa form bertanda tangan) ditandai terpisah dan
        tidak dicampur dengan data ber-form.
      </p>
    </>
  );
}
