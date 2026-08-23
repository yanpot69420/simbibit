import { wajibSesi } from "@/lib/guard";
import { db } from "@/db";
import { bedeng, blok, catatanTahap, koreksi, users } from "@/db/schema";
import { desc, eq } from "drizzle-orm";
import { Kartu, Kosong, Lencana, Tabel, Td, Th, TautanTombol } from "@/components/ui";
import { angka, tanggalPanjang } from "@/lib/utils";
import { LABEL_TAHAP } from "@/lib/milestone";

export const metadata = { title: "Laporan rekonsiliasi — SIMBIBIT" };

export default async function LaporanRekonsiliasi() {
  await wajibSesi();

  const selisih = await db
    .select({
      id: catatanTahap.id,
      bedengId: catatanTahap.bedengId,
      blokId: bedeng.blokId,
      tahap: catatanTahap.tahap,
      tanggal: catatanTahap.tanggalAktivitas,
      masuk: catatanTahap.jumlahMasuk,
      keluar: catatanTahap.jumlahKeluar,
      nomor: bedeng.nomor,
      kodeBlok: blok.kode,
    })
    .from(catatanTahap)
    .innerJoin(bedeng, eq(bedeng.id, catatanTahap.bedengId))
    .innerJoin(blok, eq(blok.id, bedeng.blokId))
    .where(eq(catatanTahap.selisihBelumDijelaskan, true))
    .orderBy(desc(catatanTahap.tanggalAktivitas));

  const daftarKoreksi = await db
    .select({
      id: koreksi.id,
      tabel: koreksi.tabel,
      recordId: koreksi.recordId,
      kolom: koreksi.kolom,
      nilaiLama: koreksi.nilaiLama,
      nilaiBaru: koreksi.nilaiBaru,
      alasan: koreksi.alasan,
      waktu: koreksi.createdAt,
      oleh: users.nama,
    })
    .from(koreksi)
    .leftJoin(users, eq(users.id, koreksi.userId))
    .orderBy(desc(koreksi.createdAt))
    .limit(200);

  return (
    <div className="space-y-4">
      <div>
        <TautanTombol href="/laporan" varian="halus" className="mb-1 text-xs">← Laporan</TautanTombol>
        <h1 className="text-base font-semibold">Laporan rekonsiliasi</h1>
        <p className="text-xs text-redup">
          Kontrol integritas: setiap selisih dan koreksi tampil di sini dan tidak bisa
          disembunyikan. Inilah yang dibaca Manager untuk memastikan angka jujur.
        </p>
      </div>

      <Kartu
        judul="Selisih belum dijelaskan"
        aksi={
          selisih.length > 0
            ? <Lencana nada="bahaya">{selisih.length}</Lencana>
            : <Lencana nada="utama">bersih</Lencana>
        }
      >
        {selisih.length === 0 ? (
          <Kosong>Tidak ada selisih menggantung. Semua jumlah balance atau sudah dijelaskan.</Kosong>
        ) : (
          <Tabel>
            <thead>
              <tr>
                <Th>Tanggal</Th>
                <Th>Bedeng</Th>
                <Th>Tahap</Th>
                <Th className="text-right">Masuk</Th>
                <Th className="text-right">Keluar</Th>
                <Th></Th>
              </tr>
            </thead>
            <tbody>
              {selisih.map((s) => (
                <tr key={s.id} className="bg-ingat-terang/40">
                  <Td className="text-redup">{tanggalPanjang(s.tanggal)}</Td>
                  <Td className="font-medium">{s.kodeBlok}-{s.nomor}</Td>
                  <Td>{LABEL_TAHAP[s.tahap]}</Td>
                  <Td className="tabular text-right">{angka(s.masuk)}</Td>
                  <Td className="tabular text-right">{angka(s.keluar)}</Td>
                  <Td>
                    <TautanTombol href={`/blok/${s.blokId}/${s.bedengId}`} varian="halus" className="text-xs">
                      Tinjau
                    </TautanTombol>
                  </Td>
                </tr>
              ))}
            </tbody>
          </Tabel>
        )}
      </Kartu>

      <Kartu judul={`Riwayat koreksi (${daftarKoreksi.length})`}>
        {daftarKoreksi.length === 0 ? (
          <Kosong>Belum ada koreksi.</Kosong>
        ) : (
          <Tabel>
            <thead>
              <tr>
                <Th>Waktu</Th>
                <Th>Kolom</Th>
                <Th>Perubahan</Th>
                <Th>Alasan</Th>
                <Th>Oleh</Th>
              </tr>
            </thead>
            <tbody>
              {daftarKoreksi.map((k) => (
                <tr key={k.id}>
                  {/* Date diserahkan apa adanya: tanggalPanjang membacanya
                      dengan getDate/getMonth setempat. Melewatkannya lewat
                      toISOString() lebih dulu justru memaksa tanggal UTC. */}
                  <Td className="text-redup">{tanggalPanjang(k.waktu)}</Td>
                  <Td>{k.kolom}</Td>
                  <Td className="tabular">
                    {k.nilaiLama === k.nilaiBaru
                      ? <span className="text-redup">(penjelasan)</span>
                      : <>{k.nilaiLama ?? "—"} → <b>{k.nilaiBaru}</b></>}
                  </Td>
                  <Td>{k.alasan}</Td>
                  <Td className="text-redup">{k.oleh ?? "—"}</Td>
                </tr>
              ))}
            </tbody>
          </Tabel>
        )}
      </Kartu>
    </div>
  );
}
