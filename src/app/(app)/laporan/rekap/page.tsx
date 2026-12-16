import { wajibSesi } from '@/lib/guard';
import { FilterRekapTidakSah, opsiDokumenRekap, parseFilterRekap, susunRekapKerja, type DataRekapKerja } from '@/lib/rekap-kerja';
import { TampilanRekap } from './tampilan';

export const metadata = { title: 'Rekap kerja — SIMBIBIT' };
export const dynamic = 'force-dynamic';

export default async function RekapKerja({ searchParams }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await wajibSesi();
  const sp = await searchParams;
  const q = new URLSearchParams();
  // Pertahankan duplikat supaya parser menolak, bukan diam-diam mengambil nilai pertama.
  for (const [key, value] of Object.entries(sp)) {
    if (Array.isArray(value)) for (const item of value) q.append(key, item);
    else if (value !== undefined) q.append(key, value);
  }
  let data: DataRekapKerja;
  try {
    const filter = parseFilterRekap(q);
    data = await susunRekapKerja(filter);
  } catch (error) {
    if (!(error instanceof FilterRekapTidakSah)) throw error;
    // Tidak ada fallback "semua blok"/periode lain saat filter salah.
    return <div className="space-y-3"><h1 className="text-lg font-semibold">Filter rekap tidak sah</h1>
      <p role="alert" className="text-bahaya">{error.message}</p>
      <a href="/laporan/rekap" className="underline">Atur ulang filter rekap</a>
    </div>;
  }
  return <TampilanRekap data={data} opsi={opsiDokumenRekap(q)} />;
}
