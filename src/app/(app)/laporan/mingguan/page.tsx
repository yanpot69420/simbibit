import { wajibSesi } from "@/lib/guard";
import { bisaTulis } from "@/lib/guard";
import {
  bacaSnapshot,
  daftarSnapshot,
  nomorLaporanMingguan,
  periodeLaporan,
  susunDataLaporan,
} from "@/lib/laporan-mingguan";
import { tambahHari, tanggalPanjang } from "@/lib/utils";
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
import { BukaKunciLaporan } from "./buka-kunci";

export const metadata = { title: "Laporan mingguan — SIMBIBIT" };

export default async function LaporanMingguan({
  searchParams,
}: {
  searchParams: Promise<{ selesai?: string }>;
}) {
  const sesi = await wajibSesi();
  const sp = await searchParams;

  // Periode selalu pekan utuh: satu pekan = satu snapshot (lihat periodeLaporan).
  const def = periodeLaporan();
  const { mulai, selesai } = periodeLaporan(sp.selesai);
  const kueri = `selesai=${selesai}`;

  const nomor = nomorLaporanMingguan(selesai);
  const beku = await bacaSnapshot(selesai);
  const terkunci = beku !== null;
  const data = beku ?? (await susunDataLaporan(mulai, selesai));
  const snapshots = await daftarSnapshot();

  // Periode yang DITAMPILKAN mengikuti isi snapshot bila sudah terkunci —
  // angka beku membawa periodenya sendiri, dan menempelkan label periode dari
  // URL di atas angka milik periode lain persis kekeliruan yang dihindari.
  const labelMulai = beku?.periodeMulai ?? mulai;
  const labelSelesai = beku?.periodeSelesai ?? selesai;

  const laluSelesai = tambahHari(selesai, -7); // preset pekan sebelumnya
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
          <Bidang
            label="Cutoff"
            className="w-40"
            hint="Tanggal mana pun; periode mengikuti pekan yang memuatnya."
          >
            <Isian type="date" name="selesai" defaultValue={selesai} />
          </Bidang>
          <Tombol varian="biasa" type="submit">Tampilkan</Tombol>
          <div className="flex gap-2">
            <TautanTombol
              href={`/laporan/mingguan?selesai=${def.selesai}`}
              varian="halus"
              className="text-xs"
            >
              Pekan ini
            </TautanTombol>
            <TautanTombol
              href={`/laporan/mingguan?selesai=${laluSelesai}`}
              varian="halus"
              className="text-xs"
            >
              Geser −1 pekan
            </TautanTombol>
          </div>
        </form>

        <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-garis pt-3">
          <span className="text-xs text-redup">
            {tanggalPanjang(labelMulai)} – {tanggalPanjang(labelSelesai)}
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
            Periode ini belum pernah dicetak. Mencetak PDF/Excel akan mengunci
            angkanya. <b>Pratinjau cetak tidak mengunci</b> — pakai itu bila hanya
            ingin melihat tata letaknya.
          </p>
        )}
      </Kartu>

      <PratinjauLaporan data={data} />

      {terkunci && sesi.peran === "admin" && (
        <BukaKunciLaporan selesai={selesai} nomor={nomor} />
      )}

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
                    {tanggalPanjang(s.dicetakPada)}
                  </Td>
                  <Td>
                    <div className="flex gap-1">
                      <TautanTombol
                        href={`/laporan/mingguan?selesai=${s.periodeSelesai}`}
                        varian="halus"
                        className="text-xs"
                      >
                        Buka
                      </TautanTombol>
                      <TautanTombol
                        href={`/laporan/mingguan/cetak?selesai=${s.periodeSelesai}`}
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
