/**
 * Dashboard KPI + corong proyeksi (#12).
 * Tampilan LIVE (tanpa cutoff) untuk operator/admin: success rate agregat
 * & per klon, survival rate, realisasi penyaluran, dan corong dengan proyeksi
 * capaian (PRD §9, §9.1).
 */

import { wajibSesi } from "@/lib/guard";
import {
  corong,
  successRate,
  survivalRate,
  realisasi,
  proyeksi,
} from "@/lib/kpi";
import { Kartu, Tabel, Td, Th, Lencana, TautanTombol } from "@/components/ui";
import { Statistik, CorongProduksi, fpersen } from "@/components/kpi-ui";
import { angka } from "@/lib/utils";

export const metadata = { title: "Dashboard — SIMBIBIT" };

export default async function Dashboard() {
  await wajibSesi();

  const [c, sr, sv, real] = await Promise.all([
    corong(),
    successRate(),
    survivalRate(),
    realisasi(),
  ]);
  const proy = await proyeksi(c.siapSalur + c.tersalur);

  // Kesenjangan tertimbang vs rata-rata persen — ditonjolkan karena inilah
  // yang membedakan angka resmi dari intuisi (PRD §9).
  const selisihMetode =
    sr.agregatTertimbang !== null && sr.rataRataPersen !== null
      ? sr.agregatTertimbang - sr.rataRataPersen
      : null;

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-base font-semibold">Dashboard KPI</h1>
        <p className="text-xs text-redup">
          Angka langsung (tanpa cutoff). Untuk laporan resmi ber-snapshot, gunakan{" "}
          <a className="text-utama underline" href="/laporan/mingguan">Laporan mingguan</a>.
        </p>
      </div>

      {/* KPI utama */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Statistik
          label="Realisasi penyaluran"
          nilai={fpersen(real.persen)}
          nada="utama"
          ket={`${angka(real.tersalur)} / target ${angka(real.target)}`}
        />
        <Statistik
          label="Success rate sambung (tertimbang)"
          nilai={fpersen(sr.agregatTertimbang)}
          nada="utama"
          ket={`Σ ${angka(sr.berhasil)} berhasil ÷ ${angka(sr.disambung)} disambung`}
        />
        <Statistik
          label="Survival rate (batch ber-form)"
          nilai={fpersen(sv.persen)}
          ket={`${sv.batchTerhitung} batch · ${sv.takTersedia} baseline N/A`}
        />
        <Statistik
          label="Stok siap salur"
          nilai={angka(c.siapSalur)}
          ket="lolos seleksi belum teralokasi"
        />
      </div>

      {/* Corong + proyeksi */}
      <Kartu
        judul="Corong produksi & proyeksi capaian"
        aksi={
          proy.selisihTarget < 0 ? (
            <Lencana nada="bahaya">
              −{angka(Math.abs(proy.selisihTarget))} dari target
            </Lencana>
          ) : (
            <Lencana nada="utama">memenuhi target</Lencana>
          )
        }
      >
        <CorongProduksi
          data={c}
          proyeksi={{
            proyeksiCapaian: proy.proyeksiCapaian,
            target: proy.target,
            tersambungProyeksi: proy.tersambungProyeksi,
          }}
        />
        <p className="mt-3 text-xs text-redup">
          Proyeksi (Lampiran B): {angka(proy.kapasitasSambungMinggu)}/minggu ×{" "}
          {proy.jendelaMinggu} minggu × yield {fpersen(proy.yieldPersen)} + stok siap salur ={" "}
          ±{angka(proy.proyeksiCapaian)}. Selisih terhadap target{" "}
          <b className={proy.selisihTarget < 0 ? "text-bahaya" : "text-utama"}>
            {proy.selisihTarget < 0 ? "−" : "+"}
            {angka(Math.abs(proy.selisihTarget))}
          </b>
          . Pembatas: kapasitas penyambungan, bukan armada.
        </p>
      </Kartu>

      <div className="grid gap-4 lg:grid-cols-2">
        {/* Success rate per klon + metode */}
        <Kartu judul="Success rate per klon entres">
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
              <tr className="border-t border-garis">
                <Td className="font-semibold">Agregat (tertimbang)</Td>
                <Td className="tabular text-right">{angka(sr.disambung)}</Td>
                <Td className="tabular text-right">{angka(sr.berhasil)}</Td>
                <Td className="tabular text-right font-semibold text-utama">
                  {fpersen(sr.agregatTertimbang)}
                </Td>
              </tr>
            </tbody>
          </Tabel>
          <p className="mt-2 text-xs text-redup">
            Angka resmi <b>tertimbang</b> ({fpersen(sr.agregatTertimbang)}). Rata-rata
            persen antar bedeng {fpersen(sr.rataRataPersen)}
            {selisihMetode !== null && Math.abs(selisihMetode) >= 0.05 && (
              <>
                {" "}— berbeda {Math.abs(selisihMetode).toFixed(1).replace(".", ",")} poin
                karena bedeng besar berbobot lebih. Rata-rata persen bisa menyesatkan.
              </>
            )}
          </p>
        </Kartu>

        {/* Realisasi per kabupaten */}
        <Kartu judul="Realisasi penyaluran per kabupaten">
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
              {real.perKabupaten.map((k) => {
                const pct = k.target ? (k.tersalur / k.target) * 100 : null;
                return (
                  <tr key={k.kabupaten}>
                    <Td className="font-medium">{k.label}</Td>
                    <Td className="tabular text-right">{angka(k.target)}</Td>
                    <Td className="tabular text-right">{angka(k.tersalur)}</Td>
                    <Td className="tabular text-right">
                      {k.tersalur === 0 ? (
                        <Lencana nada="bahaya">belum tersalur</Lencana>
                      ) : (
                        <span className="font-medium">{fpersen(pct)}</span>
                      )}
                    </Td>
                  </tr>
                );
              })}
              <tr className="border-t border-garis font-semibold">
                <Td>Total</Td>
                <Td className="tabular text-right">{angka(real.target)}</Td>
                <Td className="tabular text-right">{angka(real.tersalur)}</Td>
                <Td className="tabular text-right text-utama">{fpersen(real.persen)}</Td>
              </tr>
            </tbody>
          </Tabel>
        </Kartu>
      </div>

      {/* Realisasi per kelompok tani */}
      <Kartu
        judul="Realisasi per kelompok tani"
        aksi={
          <span className="text-xs text-redup">
            {real.perKelompok.filter((k) => k.tersalur === 0).length} kelompok belum menerima
          </span>
        }
      >
        <Tabel>
          <thead>
            <tr>
              <Th>Kelompok tani</Th>
              <Th>Kabupaten</Th>
              <Th className="text-right">Target alokasi</Th>
              <Th className="text-right">Tersalur</Th>
              <Th className="text-right">Realisasi</Th>
            </tr>
          </thead>
          <tbody>
            {real.perKelompok.map((k) => {
              const pct = k.target ? (k.tersalur / k.target) * 100 : null;
              return (
                <tr key={`${k.nama}-${k.kabupaten}`} className={k.tersalur === 0 ? "bg-bahaya-terang/30" : ""}>
                  <Td className="font-medium">{k.nama}</Td>
                  <Td className="text-redup">{k.label}</Td>
                  <Td className="tabular text-right">{angka(k.target)}</Td>
                  <Td className="tabular text-right">{angka(k.tersalur)}</Td>
                  <Td className="tabular text-right">
                    {k.tersalur === 0 ? <span className="text-bahaya">0%</span> : fpersen(pct)}
                  </Td>
                </tr>
              );
            })}
          </tbody>
        </Tabel>
        <p className="mt-2 text-xs text-redup">
          Kelompok dengan latar merah punya target tetapi belum menerima BAST sah — perlu
          dijadwalkan. Kelompok tani baru dapat ditambah kapan saja di{" "}
          <TautanTombol href="/master/kelompok-tani" varian="halus" className="p-0 text-xs underline">
            Master
          </TautanTombol>.
        </p>
      </Kartu>

      <p className="text-xs text-redup">
        Survival rate hanya dihitung untuk {sv.batchTerhitung} batch ber-form (jumlah semai
        diketahui). {sv.takTersedia} batch baseline ditandai <i>tidak tersedia</i>, bukan diisi
        angka karangan (PRD §9).
      </p>
    </div>
  );
}
