/**
 * Pratinjau laporan mingguan di layar — cerminan isi PDF, agar operator
 * memeriksa angkanya sebelum mencetak & mengunci snapshot.
 */

import { Kartu, Tabel, Td, Th, Lencana } from "@/components/ui";
import { Statistik, CorongProduksi, fpersen, nadaCapaian } from "@/components/kpi-ui";
import { angka, angkaRingkas, tanggalPanjang } from "@/lib/utils";
import type { DataLaporan } from "@/lib/laporan-mingguan";

export function PratinjauLaporan({ data: d }: { data: DataLaporan }) {
  const { corong: c, successRate: sr, survival: sv, realisasi: real, proyeksi: proy, aktivitas: akt } = d;

  return (
    <div className="lapang space-y-4">
      {/* Bagian A */}
      <Kartu judul="A. Realisasi & Kontrak" aksi={<Lencana nada="netral">PPK / Kementerian</Lencana>}>
        <div className="grid gap-3 sm:grid-cols-3">
          <Statistik
            label="Realisasi penyaluran"
            nilai={fpersen(real.persen)}
            nada={nadaCapaian(real.persen)}
            ket={`${angkaRingkas(real.tersalur)} dari target ${angkaRingkas(real.target)} bibit`}
          />
          <Statistik
            label="Tersalur pekan ini"
            nilai={angka(akt.bastJumlah)}
            ket={`${angka(akt.bastTerbit)} BAST terbit`}
          />
          <Statistik
            label="Stok siap salur"
            nilai={angka(c.siapSalur)}
            ket="lolos seleksi belum teralokasi"
          />
        </div>

        <div className="mt-4">
          <Tabel>
            <thead>
              <tr>
                <Th>Kabupaten</Th>
                <Th className="text-right">Target alokasi</Th>
                <Th className="text-right">Tersalur (BAST sah)</Th>
                <Th className="text-right">Realisasi</Th>
              </tr>
            </thead>
            <tbody>
              {real.perKabupaten.map((k) => (
                <tr key={k.kabupaten}>
                  <Td>{k.label}</Td>
                  <Td className="tabular text-right">{angka(k.target)}</Td>
                  <Td className="tabular text-right">{angka(k.tersalur)}</Td>
                  <Td className="tabular text-right">
                    {k.tersalur === 0 ? (
                      <span className="text-bahaya">0%</span>
                    ) : (
                      fpersen(k.target ? (k.tersalur / k.target) * 100 : null)
                    )}
                  </Td>
                </tr>
              ))}
              <tr className="font-semibold">
                <Td>Total</Td>
                <Td className="tabular text-right">{angka(real.target)}</Td>
                <Td className="tabular text-right">{angka(real.tersalur)}</Td>
                <Td className="tabular text-right">{fpersen(real.persen)}</Td>
              </tr>
            </tbody>
          </Tabel>
        </div>
      </Kartu>

      {/* Bagian B */}
      <Kartu judul="B. Mutu & Ketertelusuran" aksi={<Lencana nada="netral">BPSB</Lencana>}>
        <div className="grid gap-3 sm:grid-cols-2">
          <Statistik
            label="Success rate sambung (tertimbang)"
            nilai={fpersen(sr.agregatTertimbang)}
            nada={nadaCapaian(sr.agregatTertimbang, { baik: 80, ingat: 70 })}
            ket={
              <>
                Σ berhasil {angka(sr.berhasil)} ÷ Σ disambung {angka(sr.disambung)}.{" "}
                Rata-rata antar bedeng {fpersen(sr.rataRataPersen)} —{" "}
                <span className="text-tinta">angka resmi adalah yang tertimbang.</span>
              </>
            }
          />
          <Statistik
            label="Survival rate (batch ber-form)"
            nilai={fpersen(sv.persen)}
            ket={
              <>
                {sv.batchTerhitung} batch terhitung ·{" "}
                <span className="italic text-redup">{sv.takTersedia} batch baseline tidak tersedia</span>
              </>
            }
          />
        </div>

        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          <div>
            <p className="mb-2 text-xs font-medium text-redup">Corong produksi (aktual s.d. cutoff)</p>
            <CorongProduksi data={c} />
          </div>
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
                      <Td>{k.klon}</Td>
                      <Td className="tabular text-right">{angka(k.disambung)}</Td>
                      <Td className="tabular text-right">{angka(k.berhasil)}</Td>
                      <Td className="tabular text-right font-medium">{fpersen(k.persen)}</Td>
                    </tr>
                  ))
                )}
              </tbody>
            </Tabel>
          </div>
        </div>
      </Kartu>

      {/* Proyeksi + aktivitas + integritas */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Kartu judul="Proyeksi capaian (Lampiran B)">
          <div className="space-y-1.5 text-sm">
            <Baris k="Kapasitas sambung / minggu" v={`${angka(proy.kapasitasSambungMinggu)} bibit`} />
            <Baris k="Jendela penyambungan" v={`${proy.jendelaMinggu} minggu`} />
            <Baris k="Proyeksi tersambung" v={`${angka(proy.tersambungProyeksi)} bibit`} />
            <Baris k={`× yield ${fpersen(proy.yieldPersen)} + stok siap salur`} v="" />
            <div className="my-1 border-t border-garis" />
            <Baris k="Proyeksi capaian s.d. Des 2026" v={`±${angka(proy.proyeksiCapaian)}`} tebal />
            <Baris k="Target kontrak" v={angka(proy.target)} />
            <Baris
              k="Selisih terhadap target"
              v={`${proy.selisihTarget < 0 ? "−" : "+"}${angka(Math.abs(proy.selisihTarget))}`}
              nada={proy.selisihTarget < 0 ? "bahaya" : "utama"}
            />
          </div>
          <p className="mt-2 text-xs text-redup">
            Pembatas capaian adalah kapasitas penyambungan, bukan armada (Lampiran B §19.4).
          </p>
        </Kartu>

        <Kartu judul="Aktivitas pekan ini & integritas">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <Mini label="Disambung" nilai={akt.disambung} />
            <Mini label="Berhasil dimonitor" nilai={akt.berhasil} />
            <Mini label="Lolos seleksi" nilai={akt.lolosSeleksi} />
            <Mini label="Kematian tercatat" nilai={akt.kematian} />
            <Mini label="Bibit tersalur" nilai={akt.bastJumlah} />
            <Mini label="BAST terbit" nilai={akt.bastTerbit} />
          </div>
          <div className="mt-3 rounded border border-garis bg-latar px-3 py-2 text-xs">
            <b>Integritas:</b>{" "}
            {d.integritas.selisih === 0 ? (
              <span className="text-utama">tidak ada selisih menggantung</span>
            ) : (
              <span className="text-bahaya">{d.integritas.selisih} selisih belum dijelaskan</span>
            )}{" "}
            · {d.integritas.koreksi} koreksi resmi. Rincian pada{" "}
            <a className="text-utama underline" href="/laporan/rekonsiliasi">Laporan Rekonsiliasi</a>.
          </div>
        </Kartu>
      </div>

      <p className="text-xs text-redup">
        Angka dihitung s.d. tanggal aktivitas {tanggalPanjang(d.cutoff)}. Survival rate hanya
        untuk batch ber-form sejak go-live; batch baseline ditandai tidak tersedia, bukan
        diisi angka.
      </p>
    </div>
  );
}

function Baris({ k, v, tebal, nada }: { k: string; v: string; tebal?: boolean; nada?: "utama" | "bahaya" }) {
  const warna = nada === "bahaya" ? "text-bahaya" : nada === "utama" ? "text-utama" : "";
  return (
    <div className="flex items-baseline justify-between gap-2">
      <span className="text-redup">{k}</span>
      <span className={`tabular ${tebal ? "font-semibold" : ""} ${warna}`}>{v}</span>
    </div>
  );
}

function Mini({ label, nilai }: { label: string; nilai: number }) {
  return (
    <div className="rounded border border-garis bg-kertas px-2.5 py-2">
      <div className="text-[11px] text-redup">{label}</div>
      <div className="tabular text-base font-semibold">{angka(nilai)}</div>
    </div>
  );
}
