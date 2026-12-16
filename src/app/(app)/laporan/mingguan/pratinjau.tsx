/**
 * Pratinjau laporan mingguan di layar — cerminan isi PDF, agar operator
 * memeriksa angkanya sebelum mencetak & mengunci snapshot.
 */

import { Kartu, Tabel, Td, Th, Lencana } from "@/components/ui";
import { Statistik, CorongProduksi, fpersen, nadaCapaian } from "@/components/kpi-ui";
import { angka, angkaRingkas, tanggalPanjang } from "@/lib/utils";
import { BarKomposisi, TitikKeadaan } from "@/components/komposisi";
import { KEADAAN, LABEL_KEADAAN } from "@/lib/keadaan-bedeng";
import type { DataLaporan } from "@/lib/laporan-mingguan";

export function PratinjauLaporan({ data: d }: { data: DataLaporan }) {
  const { corong: c, successRate: sr, survival: sv, realisasi: real, proyeksi: proy, aktivitas: akt } = d;

  /*
   * `komposisi` dan `klonSambung` bisa TIDAK ADA: snapshot yang dikunci sebelum
   * kedua bagian ini dibuat tersimpan tanpa keduanya, dan cetak ulang membaca
   * JSON beku apa adanya (PRD §9.2). Ketiadaannya ditulis terus terang, bukan
   * dirender sebagai nol yang terbaca "persemaian kosong".
   */
  const komp = d.komposisi;
  const totalKomp = komp ? KEADAAN.reduce((t, k) => t + komp.keadaan[k], 0) : 0;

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

        <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div>
            <p className="mb-2 text-xs font-medium text-redup">Corong produksi (aktual s.d. cutoff)</p>
            <CorongProduksi data={c} />
          </div>
          <div>
            <p className="mb-1 text-xs font-medium text-redup">
              Komposisi bibit per {tanggalPanjang(d.cutoff)}
            </p>
            {!komp ? (
              <p className="text-xs text-samar italic">
                Tidak tersedia untuk laporan ini — snapshot dikunci sebelum bagian ini
                ada, dan angka beku tidak dihitung ulang.
              </p>
            ) : (
              <>
                <p className="mb-2 text-[11px] leading-tight text-samar">
                  Corong di sebelah kumulatif: berapa yang <b>pernah</b> melewati tiap
                  tahap. Ini menyebut di mana bibitnya <b>berada</b> pada tanggal cutoff.
                </p>
                <BarKomposisi keadaan={komp.keadaan} tinggi="h-3" />
                <ul className="mt-2 divide-y divide-garis">
                  {KEADAAN.filter((k) => komp.keadaan[k] > 0).map((k) => (
                    <li key={k} className="flex items-center gap-2 py-1">
                      <TitikKeadaan keadaan={k} />
                      <span className="flex-1 text-xs">{LABEL_KEADAAN[k]}</span>
                      <span className="tabular text-xs font-medium">
                        {angka(komp.keadaan[k])}
                      </span>
                      <span className="tabular w-10 text-right text-[11px] text-redup">
                        {totalKomp
                          ? `${Math.round((komp.keadaan[k] / totalKomp) * 100)}%`
                          : "—"}
                      </span>
                    </li>
                  ))}
                </ul>
                <dl className="mt-2 space-y-0.5 border-t border-garis pt-1.5 text-xs">
                  <div className="flex justify-between gap-3">
                    <dt className="text-redup">Jumlah seluruh keadaan</dt>
                    <dd className="tabular">{angka(totalKomp)}</dd>
                  </div>
                  {totalKomp - (komp.hidup ?? 0) !== 0 && (
                    <div className="flex justify-between gap-3">
                      <dt className="text-redup">
                        Kematian &amp; mutasi setelah catatan terakhir
                      </dt>
                      <dd className="tabular">
                        &minus;{angka(totalKomp - komp.hidup)}
                      </dd>
                    </div>
                  )}
                  <div className="flex justify-between gap-3 font-medium">
                    <dt>Bibit hidup</dt>
                    <dd className="tabular">{angka(komp.hidup)}</dd>
                  </div>
                </dl>
                <p className="mt-1 text-[11px] leading-tight text-samar">
                  {angka(komp.bedengBercatatan)} bedeng bercatatan ·{" "}
                  {angka(komp.bedengTanpaCatatan)} belum punya catatan ·{" "}
                  {angka(komp.bedengCampur)} berisi lebih dari satu keadaan. Kematian
                  dan mutasi tidak dapat ditempatkan pada tahap tertentu karena
                  kematian tidak menyimpan tahap.
                </p>
              </>
            )}
          </div>
        </div>

        {/* `grid-cols-1` (= minmax(0, 1fr)), bukan kolom implisit `auto`: kolom
            auto ikut melebar sebesar tabel klon di dalamnya, sehingga di layar
            360 px seluruh halaman melebar ke 573 px dan bisa digeser ke samping. */}
        <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div>
            <p className="mb-1 text-xs font-medium text-redup">
              Penyambungan per klon entres
            </p>
            <p className="mb-2 text-[11px] leading-tight text-samar">
              Seluruh catatan sambung, termasuk bedeng yang belum dimonitor.
            </p>
            {!d.klonSambung ? (
              <p className="text-xs text-samar italic">Tidak tersedia untuk laporan ini.</p>
            ) : (
              <Tabel>
                <thead>
                  <tr>
                    <Th>Klon</Th>
                    <Th className="text-right">Bedeng</Th>
                    <Th className="text-right">Disambung</Th>
                    <Th>Rentang tanggal</Th>
                  </tr>
                </thead>
                <tbody>
                  {d.klonSambung.length === 0 ? (
                    <tr><Td colSpan={4} className="text-redup">Belum ada catatan sambung.</Td></tr>
                  ) : (
                    d.klonSambung.map((k) => (
                      <tr key={k.klon ?? "(belum dicatat)"}>
                        <Td>{k.klon ?? <span className="text-samar italic">belum dicatat</span>}</Td>
                        <Td className="tabular text-right">{angka(k.bedeng)}</Td>
                        <Td className="tabular text-right">{angka(k.disambung)}</Td>
                        <Td className="whitespace-nowrap text-redup">
                          {k.tanggalAwal
                            ? k.tanggalAkhir && k.tanggalAkhir !== k.tanggalAwal
                              ? `${tanggalPanjang(k.tanggalAwal)} – ${tanggalPanjang(k.tanggalAkhir)}`
                              : tanggalPanjang(k.tanggalAwal)
                            : "—"}
                        </Td>
                      </tr>
                    ))
                  )}
                </tbody>
              </Tabel>
            )}
          </div>
          <div>
            <p className="mb-1 text-xs font-medium text-redup">Success rate per klon entres</p>
            <p className="mb-2 text-[11px] leading-tight text-samar">
              Hanya bedeng yang sudah dimonitor — angkanya lebih kecil daripada tabel di
              sebelah selama penyambungan masih berjalan.
            </p>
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
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Kartu judul="Proyeksi capaian">
          <div className="space-y-1.5 text-sm">
            {proy.tetap ? (
              <Baris k="Dasar" v="Angka tetap (Pengaturan)" />
            ) : (
              <>
                <Baris k="Kapasitas sambung / minggu" v={`${angka(proy.kapasitasSambungMinggu)} bibit`} />
                <Baris k="Jendela penyambungan" v={`${proy.jendelaMinggu} minggu`} />
                <Baris k="Proyeksi tersambung" v={`${angka(proy.tersambungProyeksi)} bibit`} />
                <Baris k={`× yield ${fpersen(proy.yieldPersen ?? null)} + stok siap salur`} v="" />
              </>
            )}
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
            {proy.tetap
              ? "Proyeksi adalah angka tetap yang ditetapkan manajemen di Master data → Pengaturan."
              : "Pembatas capaian adalah kapasitas penyambungan, bukan armada (Lampiran B §19.4)."}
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
