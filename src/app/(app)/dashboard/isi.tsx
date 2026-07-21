/**
 * Isi Dashboard KPI, dipisah dari halamannya supaya BERANDA bisa memakainya
 * ulang tanpa menyalin. Satu salinan berarti satu tempat yang perlu diperbaiki
 * bila perhitungan atau tata letaknya berubah — beban rawat ganda persis yang
 * dihindari PRD saat memutuskan satu dashboard pemeriksa saja.
 *
 * `ringkas` dipakai di beranda operator: hanya kartu KPI + corong, tanpa tabel
 * rincian, agar daftar tunggakan tidak terdorong jauh ke bawah layar.
 */

import { corong, successRate, survivalRate, realisasi, proyeksi } from "@/lib/kpi";
import { Kartu, Tabel, Td, Th, Tr, Lencana } from "@/components/ui";
import { Statistik, CorongProduksi, fpersen, nadaCapaian } from "@/components/kpi-ui";
import { angka, angkaRingkas } from "@/lib/utils";

export async function IsiDashboard({ ringkas = false }: { ringkas?: boolean }) {
  const [c, sr, sv, real] = await Promise.all([
    corong(),
    successRate(),
    survivalRate(),
    realisasi(),
  ]);
  const proy = await proyeksi(c.siapSalur + c.tersalur);

  const selisihMetode =
    sr.agregatTertimbang !== null && sr.rataRataPersen !== null
      ? sr.agregatTertimbang - sr.rataRataPersen
      : null;

  return (
    <>
      {/* KPI utama — nada mengikuti capaian, bukan posisi kartu. */}
      <div className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-4">
        <Statistik
          label="Realisasi penyaluran"
          nilai={fpersen(real.persen)}
          nada={nadaCapaian(real.persen)}
          ket={`${angkaRingkas(real.tersalur)} dari target ${angkaRingkas(real.target)}`}
        />
        <Statistik
          label="Success rate sambung"
          nilai={fpersen(sr.agregatTertimbang)}
          nada={nadaCapaian(sr.agregatTertimbang, { baik: 80, ingat: 70 })}
          ket={`tertimbang · Σ ${angkaRingkas(sr.berhasil)} ÷ ${angkaRingkas(sr.disambung)}`}
        />
        <Statistik
          label="Survival rate"
          nilai={fpersen(sv.persen)}
          nada={nadaCapaian(sv.persen, { baik: 95, ingat: 85 })}
          ket={`${sv.batchTerhitung} batch ber-form · ${sv.takTersedia} baseline N/A`}
        />
        <Statistik
          label="Stok siap salur"
          nilai={angkaRingkas(c.siapSalur)}
          ket="lolos seleksi belum teralokasi"
        />
      </div>

      <Kartu
        judul="Corong produksi & proyeksi capaian"
        // Tanpa `ket`: kotak proyeksi di dalam CorongProduksi sudah menyebut
        // pembatasnya, dan sebelumnya kalimat itu muncul dua kali berturut-turut
        // dalam satu kartu.
        aksi={
          proy.selisihTarget < 0 ? (
            <Lencana nada="bahaya">
              −{angkaRingkas(Math.abs(proy.selisihTarget))} dari target
            </Lencana>
          ) : (
            <Lencana nada="baik">memenuhi target</Lencana>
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
      </Kartu>

      {ringkas ? null : (
        <>
          <div className="grid gap-4 xl:grid-cols-2">
            <Kartu
              judul="Success rate per klon entres"
              ket={
                selisihMetode !== null && Math.abs(selisihMetode) >= 0.05 ? (
                  <>
                    Angka resmi <b>tertimbang</b>; rata-rata persen antar bedeng{" "}
                    {fpersen(sr.rataRataPersen)} — berbeda{" "}
                    {Math.abs(selisihMetode).toFixed(1).replace(".", ",")} poin karena
                    bedeng besar berbobot lebih.
                  </>
                ) : (
                  "Σ berhasil ÷ Σ disambung (tertimbang)."
                )
              }
              padat
            >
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
                  <Tr className="border-t-2 border-garis bg-latar/50">
                    <Td label="Klon" className="font-semibold">
                      Agregat (tertimbang)
                    </Td>
                    <Td label="Disambung" className="tabular text-right">
                      {angka(sr.disambung)}
                    </Td>
                    <Td label="Berhasil" className="tabular text-right">
                      {angka(sr.berhasil)}
                    </Td>
                    <Td label="Rate" className="tabular text-right font-semibold text-utama">
                      {fpersen(sr.agregatTertimbang)}
                    </Td>
                  </Tr>
                </tbody>
              </Tabel>
            </Kartu>

            <Kartu judul="Realisasi penyaluran per kabupaten" padat>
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
                  {real.perKabupaten.map((k) => {
                    const pct = k.target ? (k.tersalur / k.target) * 100 : null;
                    return (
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
                            <span className="font-medium">{fpersen(pct)}</span>
                          )}
                        </Td>
                      </Tr>
                    );
                  })}
                  <Tr className="border-t-2 border-garis bg-latar/50 font-semibold">
                    <Td label="Kabupaten">Total</Td>
                    <Td label="Target" className="tabular text-right">
                      {angka(real.target)}
                    </Td>
                    <Td label="Tersalur" className="tabular text-right">
                      {angka(real.tersalur)}
                    </Td>
                    <Td label="Realisasi" className="tabular text-right text-bahaya">
                      {fpersen(real.persen)}
                    </Td>
                  </Tr>
                </tbody>
              </Tabel>
            </Kartu>
          </div>

          <Kartu
            judul="Realisasi per kelompok tani"
            ket="Baris bertanda merah punya target tetapi belum menerima BAST sah — perlu dijadwalkan."
            aksi={
              <Lencana nada="ingat">
                {real.perKelompok.filter((k) => k.tersalur === 0).length} belum menerima
              </Lencana>
            }
            padat
          >
            <Tabel responsif>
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
                  const kosong = k.tersalur === 0;
                  return (
                    <Tr
                      key={`${k.nama}-${k.kabupaten}`}
                      className={kosong ? "bg-bahaya-terang/40" : ""}
                    >
                      <Td label="Kelompok tani" className="font-medium">
                        {k.nama}
                      </Td>
                      <Td label="Kabupaten" className="text-redup">
                        {k.label}
                      </Td>
                      <Td label="Target" className="tabular text-right">
                        {angka(k.target)}
                      </Td>
                      <Td label="Tersalur" className="tabular text-right">
                        {angka(k.tersalur)}
                      </Td>
                      <Td label="Realisasi" className="tabular text-right">
                        {kosong ? (
                          <span className="font-medium text-bahaya">0%</span>
                        ) : (
                          fpersen(pct)
                        )}
                      </Td>
                    </Tr>
                  );
                })}
              </tbody>
            </Tabel>
          </Kartu>

          <p className="text-xs text-samar">
            Survival rate hanya dihitung untuk {sv.batchTerhitung} batch ber-form yang
            jumlah semainya diketahui. {sv.takTersedia} batch baseline ditandai{" "}
            <i>tidak tersedia</i>, bukan diisi angka karangan (PRD §9).
          </p>
        </>
      )}
    </>
  );
}
