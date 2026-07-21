/**
 * Dashboard pemeriksa (#13) — SATU dashboard baca-saja dengan dua bagian
 * berlabel jelas (PRD §5.3, keputusan R6):
 *
 *   A. Realisasi & Kontrak      → fokus PPK / Kementerian
 *   B. Mutu & Ketertelusuran    → fokus BPSB
 *
 * Dipilih satu halaman, bukan dua dashboard terpisah: pemeriksa datang
 * sesekali, dan dua layar berarti dua kali beban rawat. Urutan bagian
 * mengikuti instansi akun yang login sehingga yang relevan tampil lebih dulu.
 */

import { wajibSesi } from "@/lib/guard";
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
import { Kartu, Kosong, Lencana, Tabel, Td, Th } from "@/components/ui";
import { Statistik, CorongProduksi, fpersen } from "@/components/kpi-ui";
import { angka, tanggalPanjang } from "@/lib/utils";

export const metadata = { title: "Dashboard pemeriksa — SIMBIBIT" };

export default async function DashboardPemeriksa() {
  const sesi = await wajibSesi();

  const [c, sr, sv, real] = await Promise.all([
    corong(),
    successRate(),
    survivalRate(),
    realisasi(),
  ]);
  const proy = await proyeksi(c.siapSalur + c.tersalur);

  /* --- rekap BAST sah per kelompok (bukti serah terima fisik) --- */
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

  /* --- asal benih per Delivery Order (hulu rantai audit) --- */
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

  /* --- catatan pemeriksaan / sertifikasi BPSB (dicatat pada Seleksi) --- */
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
    .limit(50);

  const totalBpsbLolos = pemeriksaanBpsb.reduce((s, p) => s + (p.lolos ?? 0), 0);
  const bpsbDuluan = sesi.instansi === "bpsb";

  /* ---------------------------------------------------------------- */

  const bagianRealisasi = (
    <Kartu
      key="realisasi"
      judul="A. Realisasi & Kontrak"
      aksi={
        <Lencana nada={sesi.instansi === "ppk" ? "utama" : "netral"}>
          Fokus PPK / Kementerian
        </Lencana>
      }
    >
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Statistik
          label="Realisasi penyaluran"
          nilai={fpersen(real.persen)}
          nada="utama"
          ket={`${angka(real.tersalur)} dari target ${angka(real.target)}`}
        />
        <Statistik
          label="Proyeksi capaian s.d. Des 2026"
          nilai={`±${angka(proy.proyeksiCapaian)}`}
          nada={proy.selisihTarget < 0 ? "ingat" : "utama"}
          ket={`${fpersen(proy.target ? (proy.proyeksiCapaian / proy.target) * 100 : null)} dari target`}
        />
        <Statistik
          label="BAST sah diterbitkan"
          nilai={angka(daftarBast.length)}
          ket={`${angka(c.tersalur)} bibit diserahterimakan`}
        />
        <Statistik
          label="Stok siap salur"
          nilai={angka(c.siapSalur)}
          ket="lolos seleksi belum teralokasi"
        />
      </div>

      <div className="mt-4 rounded border border-ingat/30 bg-ingat-terang px-3 py-2 text-xs">
        <b className="text-ingat">Selisih terhadap target kontrak:</b>{" "}
        {proy.selisihTarget < 0 ? "−" : "+"}
        {angka(Math.abs(proy.selisihTarget))} bibit. Dasar hitung (Lampiran B):{" "}
        {angka(proy.kapasitasSambungMinggu)}/minggu × {proy.jendelaMinggu} minggu × yield{" "}
        {fpersen(proy.yieldPersen)} + stok siap salur. Pembatas capaian adalah kapasitas
        penyambungan, bukan armada.
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <div>
          <p className="mb-2 text-xs font-medium text-redup">Realisasi per kabupaten</p>
          <Tabel>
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
                <tr key={k.kabupaten}>
                  <Td className="font-medium">{k.label}</Td>
                  <Td className="tabular text-right">{angka(k.target)}</Td>
                  <Td className="tabular text-right">{angka(k.tersalur)}</Td>
                  <Td className="tabular text-right">
                    {k.tersalur === 0 ? (
                      <span className="text-bahaya">belum tersalur</span>
                    ) : (
                      fpersen(k.target ? (k.tersalur / k.target) * 100 : null)
                    )}
                  </Td>
                </tr>
              ))}
              <tr className="border-t border-garis font-semibold">
                <Td>Total</Td>
                <Td className="tabular text-right">{angka(real.target)}</Td>
                <Td className="tabular text-right">{angka(real.tersalur)}</Td>
                <Td className="tabular text-right text-utama">{fpersen(real.persen)}</Td>
              </tr>
            </tbody>
          </Tabel>
        </div>

        <div>
          <p className="mb-2 text-xs font-medium text-redup">
            Rekap BAST sah ({daftarBast.length})
          </p>
          {daftarBast.length === 0 ? (
            <Kosong>Belum ada BAST terbit.</Kosong>
          ) : (
            <Tabel>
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
                  <tr key={b.nomor}>
                    <Td className="font-medium">{b.nomor}</Td>
                    <Td className="text-redup">{tanggalPanjang(b.tanggal)}</Td>
                    <Td>
                      {b.kelompok}
                      <span className="block text-xs text-redup">
                        {labelKabupaten(b.kabupaten)} · {b.ketua}
                      </span>
                    </Td>
                    <Td className="tabular text-right">{angka(b.total)}</Td>
                  </tr>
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
      aksi={
        <Lencana nada={sesi.instansi === "bpsb" ? "utama" : "netral"}>Fokus BPSB</Lencana>
      }
    >
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Statistik
          label="Success rate sambung (tertimbang)"
          nilai={fpersen(sr.agregatTertimbang)}
          nada="utama"
          ket={`Σ ${angka(sr.berhasil)} ÷ ${angka(sr.disambung)}`}
        />
        <Statistik
          label="Survival rate (batch ber-form)"
          nilai={fpersen(sv.persen)}
          ket={`${sv.batchTerhitung} batch terhitung`}
        />
        <Statistik
          label="Batch baseline"
          nilai={angka(sv.takTersedia)}
          ket={
            <span className="italic">
              survival tidak tersedia — jumlah semai tak diketahui
            </span>
          }
        />
        <Statistik
          label="Bibit lolos label BPSB"
          nilai={angka(totalBpsbLolos)}
          ket={`${pemeriksaanBpsb.length} catatan pemeriksaan`}
        />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <div>
          <p className="mb-2 text-xs font-medium text-redup">Success rate per klon entres</p>
          <Tabel>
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
                <tr><Td colSpan={4} className="text-redup">Belum ada data monitoring.</Td></tr>
              ) : (
                sr.perKlon.map((k) => (
                  <tr key={k.klon}>
                    <Td className="font-medium">{k.klon}</Td>
                    <Td className="tabular text-right">{angka(k.disambung)}</Td>
                    <Td className="tabular text-right">{angka(k.berhasil)}</Td>
                    <Td className="tabular text-right font-semibold">{fpersen(k.persen)}</Td>
                  </tr>
                ))
              )}
            </tbody>
          </Tabel>
          <p className="mt-2 text-xs text-redup">
            Success rate agregat dihitung tertimbang (Σ berhasil ÷ Σ disambung), bukan
            rata-rata persentase antar bedeng.
          </p>
        </div>

        <div>
          <p className="mb-2 text-xs font-medium text-redup">Corong produksi</p>
          <CorongProduksi data={c} />
        </div>
      </div>

      <div className="mt-4">
        <p className="mb-2 text-xs font-medium text-redup">
          Asal benih per Delivery Order — hulu rantai audit
        </p>
        <Tabel>
          <thead>
            <tr>
              <Th>No. DO</Th>
              <Th>Tanggal terima</Th>
              <Th>Pemasok</Th>
              <Th>Varietas</Th>
              <Th className="text-right">Pesan</Th>
              <Th className="text-right">Refraksi</Th>
              <Th className="text-right">Diterima</Th>
              <Th>Sumber</Th>
            </tr>
          </thead>
          <tbody>
            {daftarDO.length === 0 ? (
              <tr><Td colSpan={8} className="text-redup">Belum ada data penerimaan benih.</Td></tr>
            ) : (
              daftarDO.map((d) => (
                <tr key={d.nomorDO}>
                  <Td className="font-medium">{d.nomorDO}</Td>
                  <Td className="text-redup">{tanggalPanjang(d.tanggal)}</Td>
                  <Td>{d.pemasok ?? "—"}</Td>
                  <Td>{d.varietas ?? "—"}</Td>
                  <Td className="tabular text-right">{angka(d.pesan)}</Td>
                  <Td className="tabular text-right">{angka(d.refraksi)}</Td>
                  <Td className="tabular text-right font-medium">{angka(d.diterima)}</Td>
                  <Td>
                    <Lencana nada={d.sumber === "baseline" ? "ingat" : "netral"}>
                      {d.sumber}
                    </Lencana>
                  </Td>
                </tr>
              ))
            )}
          </tbody>
        </Tabel>
        <p className="mt-2 text-xs text-redup">
          Jumlah disemai dihitung dari butir <b>diterima</b> (termasuk refraksi), bukan dari
          jumlah pesanan.
        </p>
      </div>

      <div className="mt-4">
        <p className="mb-2 text-xs font-medium text-redup">
          Catatan pemeriksaan &amp; sertifikasi BPSB ({pemeriksaanBpsb.length})
        </p>
        {pemeriksaanBpsb.length === 0 ? (
          <Kosong>Belum ada catatan pemeriksaan BPSB.</Kosong>
        ) : (
          <Tabel>
            <thead>
              <tr>
                <Th>Tanggal</Th>
                <Th>Bedeng</Th>
                <Th>Petugas</Th>
                <Th>No. label</Th>
                <Th className="text-right">Jumlah lolos</Th>
              </tr>
            </thead>
            <tbody>
              {pemeriksaanBpsb.map((p, i) => (
                <tr key={`${p.label}-${i}`}>
                  <Td className="text-redup">{tanggalPanjang(p.tanggal)}</Td>
                  <Td className="font-medium">{p.kodeBlok}-{p.nomorBedeng}</Td>
                  <Td>{p.petugas ?? "—"}</Td>
                  <Td className="tabular">{p.label ?? "—"}</Td>
                  <Td className="tabular text-right">{angka(p.lolos)}</Td>
                </tr>
              ))}
            </tbody>
          </Tabel>
        )}
      </div>
    </Kartu>
  );

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-base font-semibold">Dashboard pemeriksa</h1>
        <p className="text-xs text-redup">
          Baca-saja. Satu halaman dengan dua bagian: <b>Realisasi &amp; Kontrak</b> untuk
          PPK/Kementerian dan <b>Mutu &amp; Ketertelusuran</b> untuk BPSB.
          {sesi.instansi && (
            <> Bagian yang relevan untuk instansi Anda ({sesi.instansi.toUpperCase()}) ditampilkan lebih dulu.</>
          )}
        </p>
      </div>

      {sesi.peran === "viewer" && (
        <div className="rounded border border-garis bg-latar px-3 py-2 text-xs text-redup">
          Akun Anda berperan <b>pemeriksa</b>: seluruh angka di bawah dapat dilihat, tetapi
          tidak ada tombol yang mengubah data.
        </div>
      )}

      {bpsbDuluan ? [bagianMutu, bagianRealisasi] : [bagianRealisasi, bagianMutu]}

      <p className="text-xs text-redup">
        Klaim audit trail penuh berlaku sejak go-live 1 Agustus 2026. Data{" "}
        <i>baseline</i> (produksi sebelum sistem ada, tanpa form bertanda tangan) ditandai
        terpisah dan tidak dicampur dengan data ber-form.
      </p>
    </div>
  );
}
