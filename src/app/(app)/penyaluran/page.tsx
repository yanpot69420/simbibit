import { wajibSesi, bisaTulis } from "@/lib/guard";
import { db } from "@/db";
import { bast, kelompokTani } from "@/db/schema";
import { count, sql } from "drizzle-orm";
import { Kartu, TautanTombol } from "@/components/ui";
import { angka } from "@/lib/utils";
import { stokSiapSalur } from "@/lib/stok";

export const metadata = { title: "Penyaluran — SIMBIBIT" };

export default async function Penyaluran() {
  const sesi = await wajibSesi();
  const bolehTulis = bisaTulis(sesi);

  const [[statBast], [statKt], stok, [target]] = await Promise.all([
    db
      .select({
        terbit: sql<number>`count(*) filter (where ${bast.status} = 'terbit')::int`,
        tersalur: sql<number>`coalesce(sum(${bast.totalJumlah}) filter (where ${bast.status} = 'terbit'), 0)::int`,
        draft: sql<number>`count(*) filter (where ${bast.status} = 'draft')::int`,
      })
      .from(bast),
    db.select({ n: count() }).from(kelompokTani),
    stokSiapSalur(),
    db.execute(sql`select nilai from pengaturan where kunci = 'target_salur_kontrak'`),
  ]);

  const targetKontrak = Number(
    (target as unknown as { nilai?: string }[])[0]?.nilai ?? 0,
  );

  return (
    <div className="space-y-4">
      <h1 className="text-base font-semibold">Penyaluran</h1>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Angka judul="Bibit tersalur" nilai={statBast?.tersalur ?? 0} catatan={`${statBast?.terbit ?? 0} BAST terbit`} />
        <Angka
          judul="Target kontrak"
          nilai={targetKontrak}
          catatan={
            targetKontrak > 0
              ? `${(((statBast?.tersalur ?? 0) / targetKontrak) * 100).toFixed(1)}% tercapai`
              : "belum diatur"
          }
        />
        <Angka
          judul="Stok siap salur"
          nilai={stok.tersedia ?? 0}
          catatan={stok.tersedia === null ? "menunggu data seleksi" : "tersedia"}
          samar={stok.tersedia === null}
        />
        <Angka judul="Kelompok tani" nilai={statKt?.n ?? 0} catatan={`${statBast?.draft ?? 0} BAST draft`} />
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <Kartu judul="Berita Acara Serah Terima">
          <p className="mb-3 text-xs text-redup">
            Buat, terbitkan, batalkan, dan cetak BAST untuk serah terima bibit ke kelompok tani.
          </p>
          <div className="flex gap-2">
            <TautanTombol href="/penyaluran/bast" varian="biasa">Daftar BAST</TautanTombol>
            {bolehTulis && (
              <TautanTombol href="/penyaluran/bast/baru" varian="utama">+ BAST baru</TautanTombol>
            )}
          </div>
        </Kartu>

        <Kartu judul="Trip pengiriman">
          <p className="mb-3 text-xs text-redup">
            Satu trip untuk satu kelompok tani. Cetak surat jalan per trip.
          </p>
          <div className="flex gap-2">
            <TautanTombol href="/penyaluran/trip" varian="biasa">Daftar trip</TautanTombol>
            {bolehTulis && (
              <TautanTombol href="/penyaluran/trip/baru" varian="utama">+ Trip baru</TautanTombol>
            )}
          </div>
        </Kartu>
      </div>
    </div>
  );
}

function Angka({
  judul, nilai, catatan, samar,
}: {
  judul: string; nilai: number; catatan?: string; samar?: boolean;
}) {
  return (
    <div className="rounded-lg border border-garis bg-kertas px-4 py-3">
      <div className="text-xs text-redup">{judul}</div>
      <div className={`tabular mt-0.5 text-xl font-semibold ${samar ? "text-redup" : ""}`}>
        {samar ? "—" : angka(nilai)}
      </div>
      {catatan && <div className="mt-0.5 text-xs text-redup">{catatan}</div>}
    </div>
  );
}
