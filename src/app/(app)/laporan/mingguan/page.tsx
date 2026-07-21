import { wajibSesi } from "@/lib/guard";
import { bisaTulis } from "@/lib/guard";
import {
  bacaSnapshot,
  daftarSnapshot,
  nomorLaporanMingguan,
  pekanBerjalan,
  susunDataLaporan,
} from "@/lib/laporan-mingguan";
import { hariIni, tambahHari, tanggalPanjang } from "@/lib/utils";
import {
  Kartu,
  Lencana,
  Tabel,
  Td,
  Th,
  TautanTombol,
  Isian,
  Bidang,
  Tombol,
  Kosong,
} from "@/components/ui";
import { PratinjauLaporan } from "./pratinjau";

export const metadata = { title: "Laporan mingguan — SIMBIBIT" };

export default async function LaporanMingguan({
  searchParams,
}: {
  searchParams: Promise<{ mulai?: string; selesai?: string }>;
}) {
  const sesi = await wajibSesi();
  const sp = await searchParams;

  const def = pekanBerjalan(hariIni());
  const iso = /^\d{4}-\d{2}-\d{2}$/;
  const mulai = sp.mulai && iso.test(sp.mulai) ? sp.mulai : def.mulai;
  const selesai = sp.selesai && iso.test(sp.selesai) ? sp.selesai : def.selesai;
  const kueri = `mulai=${mulai}&selesai=${selesai}`;

  const nomor = nomorLaporanMingguan(selesai);
  const beku = await bacaSnapshot(selesai);
  const terkunci = beku !== null;
  const data = beku ?? (await susunDataLaporan(mulai, selesai));
  const snapshots = await daftarSnapshot();

  // Preset pekan lalu (relatif ke periode dipilih).
  const laluMulai = tambahHari(mulai, -7);
  const laluSelesai = tambahHari(selesai, -7);
  const bolehTulis = bisaTulis(sesi);

  return (
    <div className="space-y-4">
      <div>
        <TautanTombol href="/laporan" varian="halus" className="mb-1 text-xs">← Laporan</TautanTombol>
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-base font-semibold">Laporan mingguan</h1>
          <Lencana nada="netral">{nomor}</Lencana>
          {terkunci ? (
            <Lencana nada="utama">snapshot terkunci</Lencana>
          ) : (
            <Lencana nada="ingat">belum terkunci · angka live</Lencana>
          )}
        </div>
        <p className="text-xs text-redup">
          Cutoff berdasarkan tanggal aktivitas. Saat dicetak, angka pekan ini{" "}
          <b>dibekukan</b> agar laporan yang sudah diserahkan tidak berubah oleh data
          bertanggal mundur.
        </p>
      </div>

      {/* Pemilih periode */}
      <Kartu judul="Periode">
        <form className="flex flex-wrap items-end gap-3" method="get">
          <Bidang label="Mulai" className="w-40">
            <Isian type="date" name="mulai" defaultValue={mulai} />
          </Bidang>
          <Bidang label="Selesai (cutoff)" className="w-40">
            <Isian type="date" name="selesai" defaultValue={selesai} />
          </Bidang>
          <Tombol varian="biasa" type="submit">Tampilkan</Tombol>
          <div className="flex gap-2">
            <TautanTombol
              href={`/laporan/mingguan?mulai=${def.mulai}&selesai=${def.selesai}`}
              varian="halus"
              className="text-xs"
            >
              Pekan ini
            </TautanTombol>
            <TautanTombol
              href={`/laporan/mingguan?mulai=${laluMulai}&selesai=${laluSelesai}`}
              varian="halus"
              className="text-xs"
            >
              Geser −1 pekan
            </TautanTombol>
          </div>
        </form>

        <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-garis pt-3">
          <span className="text-xs text-redup">
            {tanggalPanjang(mulai)} – {tanggalPanjang(selesai)}
          </span>
          <div className="ml-auto flex flex-wrap gap-2">
            <TautanTombol
              href={`/laporan/mingguan/cetak?${kueri}&html=1`}
              target="_blank"
              varian="halus"
              className="text-xs"
            >
              Pratinjau cetak
            </TautanTombol>
            <TautanTombol
              href={`/laporan/mingguan/cetak?${kueri}`}
              target="_blank"
              varian="utama"
            >
              {terkunci || !bolehTulis ? "Cetak PDF" : "Cetak PDF & kunci"}
            </TautanTombol>
            <TautanTombol href={`/laporan/mingguan/excel?${kueri}`} varian="biasa">
              Export Excel
            </TautanTombol>
          </div>
        </div>
        {!terkunci && bolehTulis && (
          <p className="mt-2 text-xs text-ingat">
            Periode ini belum pernah dicetak. Mencetak PDF/Excel akan mengunci angkanya.
          </p>
        )}
      </Kartu>

      <PratinjauLaporan data={data} />

      {/* Riwayat snapshot */}
      <Kartu judul={`Riwayat laporan terkunci (${snapshots.length})`}>
        {snapshots.length === 0 ? (
          <Kosong>Belum ada laporan yang dikunci.</Kosong>
        ) : (
          <Tabel>
            <thead>
              <tr>
                <Th>Nomor</Th>
                <Th>Periode</Th>
                <Th>Cutoff</Th>
                <Th>Dicetak</Th>
                <Th></Th>
              </tr>
            </thead>
            <tbody>
              {snapshots.map((s) => (
                <tr key={s.id}>
                  <Td className="font-medium">{s.nomor}</Td>
                  <Td className="text-redup">
                    {tanggalPanjang(s.periodeMulai)} – {tanggalPanjang(s.periodeSelesai)}
                  </Td>
                  <Td className="text-redup">{tanggalPanjang(s.cutoff)}</Td>
                  <Td className="text-redup">
                    {tanggalPanjang(s.dicetakPada.toISOString().slice(0, 10))}
                  </Td>
                  <Td>
                    <div className="flex gap-1">
                      <TautanTombol
                        href={`/laporan/mingguan?mulai=${s.periodeMulai}&selesai=${s.periodeSelesai}`}
                        varian="halus"
                        className="text-xs"
                      >
                        Buka
                      </TautanTombol>
                      <TautanTombol
                        href={`/laporan/mingguan/cetak?mulai=${s.periodeMulai}&selesai=${s.periodeSelesai}`}
                        target="_blank"
                        varian="halus"
                        className="text-xs"
                      >
                        PDF
                      </TautanTombol>
                    </div>
                  </Td>
                </tr>
              ))}
            </tbody>
          </Tabel>
        )}
      </Kartu>
    </div>
  );
}
