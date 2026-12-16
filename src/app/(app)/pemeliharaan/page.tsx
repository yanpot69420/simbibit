import { wajibBisaTulis } from "@/lib/guard";
import { db } from "@/db";
import { bedeng, blok, kematianBibit, logPemeliharaan } from "@/db/schema";
import { and, asc, desc, eq } from "drizzle-orm";
import { Kartu, Kosong, Pesan, Tabel, Td, Th, TautanTombol } from "@/components/ui";
import { angka, hariIni, labelBlok, tanggalPanjang } from "@/lib/utils";
import {
  kurvaSurvivalPerBlok,
  penyebabKematianBlok,
  targetSurvival,
} from "@/lib/survival-bedeng";
import { PanelSurvivalBlok } from "@/components/panel-survival-blok";
import { BatangPenyebab } from "@/components/batang-penyebab";
import { LogForm } from "./log-form";
import { GridKematian } from "./grid-kematian";

export const metadata = { title: "Pemeliharaan — SIMBIBIT" };

const KEGIATAN_LABEL: [keyof typeof logPemeliharaan.$inferSelect, string][] = [
  ["siram", "Siram"], ["pupuk", "Pupuk"], ["penyiangan", "Penyiangan"],
  ["hama", "Hama"], ["pemangkasan", "Pangkas"],
];

export default async function Pemeliharaan({
  searchParams,
}: {
  searchParams: Promise<{ blok?: string }>;
}) {
  await wajibBisaTulis();
  const { blok: kodeBlok } = await searchParams;

  // Blok nonaktif tidak ditawarkan: layar ini murni permukaan input harian.
  // Datanya tidak hilang — blok tinggal diaktifkan lagi dari Master data.
  const blokList = await db
    .select()
    .from(blok)
    .where(eq(blok.aktif, true))
    .orderBy(asc(blok.urutan), asc(blok.kode));
  const blokDiminta = blokList.find((b) => b.kode === kodeBlok);
  const blokAktif = blokDiminta ?? blokList[0] ?? null;
  // Kode dari URL yang tidak cocok (salah ketik, blok dinonaktifkan) dulu
  // diam-diam jatuh ke blok pertama — operator bisa mencatat ke blok yang
  // salah tanpa sadar. Sekarang pengalihannya disebut terang-terangan.
  const blokTakDikenal = kodeBlok && !blokDiminta ? String(kodeBlok) : null;

  if (!blokAktif) {
    return (
      <div className="space-y-4">
        <h1 className="text-base font-semibold">Pemeliharaan</h1>
        <Pesan nada="ingat">
          Belum ada blok aktif. Tambahkan atau aktifkan kembali lewat Master
          data → Blok.
        </Pesan>
      </div>
    );
  }

  const [bedengList, logTerakhir, kematianTerakhir, kurvaBlok, penyebab, target] = await Promise.all([
    db
      .select({ id: bedeng.id, nomor: bedeng.nomor })
      .from(bedeng)
      // Bedeng nonaktif tidak lagi ditawarkan untuk input baru.
      .where(and(eq(bedeng.blokId, blokAktif.id), eq(bedeng.aktif, true)))
      .orderBy(asc(bedeng.nomor)),
    db
      .select()
      .from(logPemeliharaan)
      .where(eq(logPemeliharaan.blokId, blokAktif.id))
      .orderBy(desc(logPemeliharaan.tanggalAktivitas))
      .limit(7),
    db
      .select({
        tanggal: kematianBibit.tanggalAktivitas,
        jumlah: kematianBibit.jumlah,
        penyebab: kematianBibit.penyebab,
        nomor: bedeng.nomor,
      })
      .from(kematianBibit)
      .innerJoin(bedeng, eq(bedeng.id, kematianBibit.bedengId))
      .where(eq(bedeng.blokId, blokAktif.id))
      .orderBy(desc(kematianBibit.tanggalAktivitas))
      .limit(10),
    kurvaSurvivalPerBlok(),
    penyebabKematianBlok(blokAktif.id),
    targetSurvival(),
  ]);

  const opsiBedeng = bedengList.map((b) => ({
    id: b.id,
    label: `${blokAktif.kode}-${b.nomor}`,
  }));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-base font-semibold">
            Pemeliharaan — {labelBlok(blokAktif.kode, blokAktif.nama)}
          </h1>
          <p className="text-xs text-redup">
            Kegiatan dicatat per blok dan tanggal, kematian per bedeng dan tanggal.
            Kematian historis memengaruhi perhitungan sesuai tanggal aktivitas;
            penanda rekonsiliasi lama tidak dihitung ulang otomatis.
          </p>
        </div>
        <TautanTombol href="/pemeliharaan/import" varian="biasa">
          Impor riwayat
        </TautanTombol>
      </div>

      <div className="flex flex-wrap gap-1">
        {blokList.map((b) => (
          <TautanTombol
            key={b.id}
            href={`/pemeliharaan?blok=${b.kode}`}
            varian={b.id === blokAktif.id ? "utama" : "biasa"}
            className="px-2.5 py-1 text-xs"
          >
            {labelBlok(b.kode, b.nama)}
          </TautanTombol>
        ))}
      </div>

      {blokTakDikenal && blokAktif && (
        <Pesan nada="ingat">
          Blok &ldquo;{blokTakDikenal}&rdquo; tidak ditemukan atau sedang nonaktif —
          yang ditampilkan {labelBlok(blokAktif.kode, blokAktif.nama)}. Pastikan blok
          yang dipilih sudah benar sebelum mencatat.
        </Pesan>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <Kartu judul="Log kegiatan harian (Bagian A)">
          <LogForm blokId={blokAktif.id} />
          {logTerakhir.length > 0 && (
            <div className="mt-4 border-t border-garis pt-3">
              <p className="mb-2 text-xs font-medium text-redup">Log terakhir</p>
              <Tabel>
                <thead>
                  <tr>
                    <Th>Tanggal</Th>
                    <Th>Kegiatan</Th>
                  </tr>
                </thead>
                <tbody>
                  {logTerakhir.map((l) => (
                    <tr key={l.id}>
                      <Td className="text-redup">{tanggalPanjang(l.tanggalAktivitas)}</Td>
                      <Td>
                        {KEGIATAN_LABEL.filter(([k]) => l[k]).map(([, lab]) => lab).join(", ") || "—"}
                      </Td>
                    </tr>
                  ))}
                </tbody>
              </Tabel>
            </div>
          )}
        </Kartu>

        <Kartu judul="Kematian bibit (Bagian B)">
          <GridKematian blokId={blokAktif.id} bedengList={opsiBedeng} />
        </Kartu>
      </div>

      {/*
        Grafik ditaruh SESUDAH form: layar ini permukaan input harian, dan
        operator yang datang untuk mencatat tidak boleh harus menggulir
        melewati grafik dulu.
      */}
      {kurvaBlok.length > 0 && (
        <Kartu
          judul="Survival per blok"
          ket="Bibit hidup ÷ jumlah disemai sejak semai. Klik panel untuk membuka blok itu di halaman ini."
        >
          <PanelSurvivalBlok
            seri={kurvaBlok.map((k) => ({
              kode: k.kode,
              label: labelBlok(k.kode, k.nama),
              href: `/pemeliharaan?blok=${encodeURIComponent(k.kode)}`,
              disemai: k.disemai,
              tanggalSemai: k.tanggalSemai,
              langkah: k.langkah,
            }))}
            aktif={blokAktif.kode}
            sampai={hariIni()}
            target={target}
          />
        </Kartu>
      )}

      <Kartu
        judul={`Penyebab kematian — ${labelBlok(blokAktif.kode, blokAktif.nama)}`}
        ket="Seluruh kematian tercatat di blok ini, terbesar di atas. Penanganan per penyebab ada di Laporan → Rekap kerja (pemeliharaan)."
      >
        {penyebab.length === 0 ? (
          <Kosong>Belum ada kematian tercatat.</Kosong>
        ) : (
          <BatangPenyebab data={penyebab} />
        )}
      </Kartu>

      <Kartu judul="Kematian terakhir di blok ini">
        {kematianTerakhir.length === 0 ? (
          <Kosong>Belum ada kematian tercatat.</Kosong>
        ) : (
          <Tabel>
            <thead>
              <tr>
                <Th>Tanggal</Th>
                <Th>Bedeng</Th>
                <Th className="text-right">Jumlah</Th>
                <Th>Penyebab</Th>
              </tr>
            </thead>
            <tbody>
              {kematianTerakhir.map((k, i) => (
                <tr key={i}>
                  <Td className="text-redup">{tanggalPanjang(k.tanggal)}</Td>
                  <Td>{blokAktif.kode}-{k.nomor}</Td>
                  <Td className="tabular text-right">{angka(k.jumlah)}</Td>
                  <Td className="text-redup">{k.penyebab ?? "—"}</Td>
                </tr>
              ))}
            </tbody>
          </Tabel>
        )}
      </Kartu>
    </div>
  );
}
