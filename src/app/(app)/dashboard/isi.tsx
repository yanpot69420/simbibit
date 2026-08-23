/**
 * Isi beranda: ringkasan KPI di atas, rincian yang lebih berat di bawahnya.
 *
 * Dipecah dua BUKAN karena tata letak, melainkan karena waktu muat. Beranda
 * dibuka puluhan kali sehari; `RingkasanKpi` dirender langsung supaya bagian
 * atas layar tampil secepat sebelumnya, sedangkan `RincianKpi` dialirkan lewat
 * Suspense sehingga tabel klon, komposisi per blok, success rate, dan realisasi
 * menyusul tanpa menahan apa pun.
 *
 * Dulu keduanya satu komponen ber-prop `ringkas`, dan beranda memakai versi
 * ringkasnya. Yang tidak disadari: prop itu hanya menyembunyikan RENDER —
 * keenam agregatnya tetap dijalankan seluruhnya, jadi beranda sudah membayar
 * penuh tanpa menampilkan hasilnya. Sekarang tiap bagian mengambil persis apa
 * yang dipakainya.
 */

import { cache } from "react";
import { corong, successRate, survivalRate, realisasi, proyeksi } from "@/lib/kpi";
import { komposisiPersemaian, rekapKlonPersemaian } from "@/lib/komposisi-bedeng";
import { KEADAAN, KET_KEADAAN, LABEL_KEADAAN } from "@/lib/keadaan-bedeng";
import { BarKomposisi, TitikKeadaan } from "@/components/komposisi";
import { Kartu, Tabel, Td, Th, Tr, Lencana } from "@/components/ui";
import { Statistik, CorongProduksi, fpersen, nadaCapaian } from "@/components/kpi-ui";
import { angka, angkaRingkas, tanggalPanjang } from "@/lib/utils";

/*
 * Agregat yang dipakai KEDUA bagian diingat selama satu permintaan.
 *
 * `cache` dari React menyatukan pemanggilan yang identik di dalam satu render,
 * jadi memecah komponen tidak berarti menghitung ulang. Ini BUKAN cache
 * antar-permintaan: angka dashboard memang harus baru tiap kali dibuka.
 */
const suksesRate = cache(successRate);
const realisasiKontrak = cache(realisasi);
const komposisi = cache(komposisiPersemaian);

export async function RingkasanKpi() {
  const [c, sr, sv, real, komp] = await Promise.all([
    corong(),
    suksesRate(),
    survivalRate(),
    realisasiKontrak(),
    komposisi(),
  ]);
  const proy = await proyeksi(c.siapSalur + c.tersalur);

  const totalKomposisi = KEADAAN.reduce((s, k) => s + komp.keadaan[k], 0);
  const keadaanTerisi = KEADAAN.filter((k) => komp.keadaan[k] > 0);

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

      {/*
        SATU kartu, dua ukuran yang disandingkan.
        Sebelumnya corong dan komposisi berdiri sebagai dua kartu bertahap yang
        bersebelahan — dan karena keduanya memakai label yang sama untuk angka
        yang berselisih lima belas kali lipat ("Siap sambung" 721 rb kumulatif
        vs 47 rb yang masih menunggu), keduanya terbaca sebagai satu widget
        yang berulang. Disatukan begini, selisihnya berhenti jadi kebingungan
        dan mulai jadi informasi.
      */}
      <Kartu
        judul="Corong produksi"
        ket="Dua cara menghitung yang keduanya perlu: “pernah dicapai” angka produksi kumulatif yang dilaporkan, “masih di sini” isi persemaian hari ini yang menentukan pekerjaan pekan depan."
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
        <div className="space-y-4">
          {/*
            Bar komposisi berdiri di ATAS corong karena ia gambaran yang utuh:
            tiga keadaan — semai, belum siap sambung, perlu perawatan — tidak
            punya baris di corong sama sekali, dan semai justru ember terbesar
            (1,2 juta dari 1,87 juta). Tanpa bar ini, menggabungkan kedua kartu
            akan menghilangkan dua pertiga isi persemaian dari layar.
          */}
          {totalKomposisi > 0 && (
            <div className="space-y-2">
              <BarKomposisi keadaan={komp.keadaan} tinggi="h-3" />
              {/*
                Legenda berketerangan, bukan chip sebaris.
                Beranda kini SATU halaman — di sinilah orang datang untuk
                membaca angkanya, dan "Perlu perawatan 4.438" tanpa kalimat
                "lolos seleksi dengan catatan, belum boleh disalurkan"
                menuntut pembacanya sudah hafal artinya.
              */}
                <ul className="grid gap-x-6 sm:grid-cols-2">
                  {keadaanTerisi.map((k) => (
                    <li key={k} className="flex items-baseline gap-2 py-1">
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
                        {angka(komp.keadaan[k])}
                      </span>
                      <span className="tabular w-11 shrink-0 text-right text-xs text-redup">
                        {Math.round((komp.keadaan[k] / totalKomposisi) * 100)}%
                      </span>
                    </li>
                  ))}
                </ul>
            </div>
          )}

          <CorongProduksi
            data={c}
            sekarang={{
              populasi: komp.hidup,
              siapSambung: komp.keadaan.siap_sambung,
              disambung: komp.keadaan.tersambung,
              berhasil: komp.keadaan.lolos_monitoring,
              lolosSeleksi: komp.keadaan.siap_salur,
            }}
            proyeksi={{
              proyeksiCapaian: proy.proyeksiCapaian,
              target: proy.target,
              tersambungProyeksi: proy.tersambungProyeksi,
            }}
          />

          <p className="text-xs text-samar">
            {angka(komp.bedengBercatatan)} bedeng bercatatan
            {komp.bedengTanpaCatatan > 0 && (
              <>
                {" · "}
                {angka(komp.bedengTanpaCatatan)} belum punya catatan sehingga tidak
                ikut terhitung — belum diketahui, bukan nol (PRD §9)
              </>
            )}
            {komp.bedengJanggal > 0 && (
              <>
                {" · "}
                <b className="text-bahaya">
                  {komp.bedengJanggal} bedeng berangka janggal
                </b>
              </>
            )}
            .
          </p>
        </div>
      </Kartu>
    </>
  );
}

export async function RincianKpi() {
  const [sr, sv, real, komp, klon] = await Promise.all([
    suksesRate(),
    survivalRate(),
    realisasiKontrak(),
    komposisi(),
    rekapKlonPersemaian(),
  ]);

  const klonBerisi = klon.filter((k) => k.klon !== null);
  const totalDisambung = klon.reduce((s, k) => s + k.disambung, 0);
  const selisihMetode =
    sr.agregatTertimbang !== null && sr.rataRataPersen !== null
      ? sr.agregatTertimbang - sr.rataRataPersen
      : null;

  return (
    <>
      <div>
        {/*
          Rekap ini memakai SELURUH catatan sambung, termasuk bedeng yang belum
          dimonitor. Tabel success rate di bawah menjoin sambung dengan
          monitoring, jadi selama penyambungan masih berjalan sebagian besar
          bedeng belum muncul di sana sama sekali.
        */}
        <Kartu
          judul="Penyambungan per klon entres"
          ket="Seluruh catatan tahap sambung, termasuk bedeng yang belum dimonitor."
          aksi={
            klonBerisi.length > 0 ? (
              <Lencana nada="netral">{angkaRingkas(totalDisambung)} disambung</Lencana>
            ) : undefined
          }
          padat
        >
          {klon.length === 0 ? (
            <div className="p-[var(--kartu-p)]">
              <p className="text-sm text-samar italic">Belum ada catatan sambung.</p>
            </div>
          ) : (
            <Tabel responsif>
              <thead>
                <tr>
                  <Th>Klon entres</Th>
                  <Th className="text-right">Bedeng</Th>
                  <Th className="text-right">Disambung</Th>
                  <Th className="text-right">Porsi</Th>
                  <Th>Rentang tanggal</Th>
                </tr>
              </thead>
              <tbody>
                {klon.map((k) => (
                  <Tr key={k.klon ?? "(tanpa klon)"}>
                    <Td label="Klon entres" className="font-medium">
                      {k.klon ?? (
                        <span className="text-samar italic">belum dicatat</span>
                      )}
                    </Td>
                    <Td label="Bedeng" className="tabular text-right">
                      {angka(k.bedeng)}
                    </Td>
                    <Td label="Disambung" className="tabular text-right">
                      {angka(k.disambung)}
                    </Td>
                    <Td label="Porsi" className="tabular text-right">
                      {fpersen(
                        totalDisambung ? (k.disambung / totalDisambung) * 100 : null,
                      )}
                    </Td>
                    <Td label="Rentang tanggal" className="whitespace-nowrap text-redup">
                      {k.tanggalAwal === null
                        ? "—"
                        : k.tanggalAwal === k.tanggalAkhir
                          ? tanggalPanjang(k.tanggalAwal)
                          : `${tanggalPanjang(k.tanggalAwal)} – ${tanggalPanjang(k.tanggalAkhir!)}`}
                    </Td>
                  </Tr>
                ))}
              </tbody>
            </Tabel>
          )}
        </Kartu>
      </div>

          {/* Komposisi dipecah per blok: agregat se-persemaian menyembunyikan
              blok yang tertinggal jauh di belakang blok lain. */}
          <Kartu
            judul="Komposisi per blok"
            ket="Pecahan kartu di atas. Bar memakai skala yang sama, jadi bentuknya bisa dibandingkan antar blok."
            padat
          >
            <Tabel responsif>
              <thead>
                <tr>
                  <Th>Blok</Th>
                  <Th className="text-right">Bedeng</Th>
                  <Th className="text-right">Bibit hidup</Th>
                  <Th>Komposisi</Th>
                  <Th>Terbanyak</Th>
                </tr>
              </thead>
              <tbody>
                {komp.perBlok.map((b) => {
                  const jml = KEADAAN.reduce((s, k) => s + b.keadaan[k], 0);
                  const teratas = KEADAAN.filter((k) => b.keadaan[k] > 0)
                    .map((k) => [k, b.keadaan[k]] as const)
                    .sort((x, y) => y[1] - x[1]);
                  return (
                    <Tr key={b.kode}>
                      <Td label="Blok" className="font-medium">
                        {b.kode}
                        {b.tanpaCatatan > 0 && (
                          <span className="block text-[11px] text-samar">
                            {b.tanpaCatatan} bedeng tanpa catatan
                          </span>
                        )}
                      </Td>
                      <Td label="Bedeng" className="tabular text-right">
                        {angka(b.bedeng)}
                      </Td>
                      <Td label="Bibit hidup" className="tabular text-right font-medium">
                        {jml === 0 ? <span className="text-samar">—</span> : angka(b.hidup)}
                      </Td>
                      <Td label="Komposisi" className="min-w-[160px]">
                        <BarKomposisi keadaan={jml === 0 ? null : b.keadaan} />
                      </Td>
                      <Td label="Terbanyak" className="text-redup">
                        {teratas.length === 0
                          ? "—"
                          : teratas
                              .slice(0, 2)
                              .map(([k, n]) => `${LABEL_KEADAAN[k]} ${angkaRingkas(n)}`)
                              .join(" · ")}
                      </Td>
                    </Tr>
                  );
                })}
              </tbody>
            </Tabel>
          </Kartu>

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
  );
}

/**
 * Kerangka selagi rincian dialirkan. Tingginya sengaja mendekati isi
 * sebenarnya supaya halaman tidak melompat saat bagian itu tiba.
 */
export function KerangkaRincian() {
  return (
    <div className="space-y-4" aria-hidden>
      {[0, 1].map((i) => (
        <div
          key={i}
          className="h-48 animate-pulse rounded-lg border border-garis bg-latar"
        />
      ))}
      <p className="sr-only">Memuat rincian KPI…</p>
    </div>
  );
}
