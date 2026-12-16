import type { DataRekapKerja, OpsiDokumenRekap } from '@/lib/rekap-kerja';
import { hariIniRekap } from '@/lib/rekap-kerja';
import { rekapKerjaKeHtml } from '@/lib/dokumen/rekap-kerja';

export function TampilanRekap({ data, opsi = { lampiran: false } }: { data: DataRekapKerja; opsi?: OpsiDokumenRekap }) {
  const f = data.filter;
  const q = new URLSearchParams({ jenis: f.jenis, mulai: f.mulai, selesai: f.selesai });
  if (f.blok !== null) q.set('blok', f.blok);
  if (opsi.lampiran) q.set('lampiran', '1');
  const cetak = `/laporan/rekap/cetak?${q}`;
  const input = 'rounded border border-garis bg-panel px-3 py-2 text-sm';
  return <div className="space-y-4">
    <a className="text-sm underline" href="/laporan">← Laporan</a>
    <div><h1 className="text-lg font-semibold">Rekap kerja</h1>
      <p className="text-sm font-semibold">LAPORAN KERJA — TIDAK TERKUNCI</p>
      <p className="text-sm text-redup">Angka live mengikuti tanggal aktivitas. Input atau koreksi historis dapat mengubah cetak ulang. Tidak membuat nomor resmi atau snapshot.</p>
    </div>
    <form action="/laporan/rekap" method="get" className="flex flex-wrap items-end gap-3 rounded border border-garis bg-panel p-4">
      <label className="grid gap-1 text-sm">Jenis rekap<select className={input} name="jenis" defaultValue={f.jenis}>
        <option value="produksi">Produksi</option><option value="pemeliharaan">Pemeliharaan</option>
      </select></label>
      <label className="grid gap-1 text-sm">Tanggal mulai<input className={input} name="mulai" type="date" required defaultValue={f.mulai} max={hariIniRekap()} /></label>
      <label className="grid gap-1 text-sm">Tanggal selesai / cutoff<input className={input} name="selesai" type="date" required defaultValue={f.selesai} max={hariIniRekap()} /></label>
      <label className="grid gap-1 text-sm">Blok<select className={input} name="blok" defaultValue={f.blok ?? ''}>
        <option value="">Semua blok</option>{data.daftarBlok.map(b => <option key={b.id} value={b.kode}>{b.kode}{b.nama ? ` — ${b.nama}` : ''}</option>)}
      </select></label>
      <label className="flex items-center gap-2 self-center text-sm"><input type="checkbox" name="lampiran" value="1" defaultChecked={opsi.lampiran} />Sertakan lampiran rincian</label>
      <button className="rounded bg-utama px-4 py-2 text-sm font-semibold text-white" type="submit">Tampilkan pratinjau</button>
    </form>
    <div className="flex flex-wrap gap-3 text-sm">
      {/* Bukan Next Link: prefetch PDF dapat menulis audit tanpa tindakan cetak pengguna. */}
      <a className="rounded border border-garis px-4 py-2 font-semibold" href={cetak} target="_blank" rel="noopener noreferrer">Cetak PDF A4 landscape</a>
      <a className="rounded border border-garis px-4 py-2" href={`${cetak}&html=1`} target="_blank" rel="noopener noreferrer">Pratinjau HTML cetak</a>
    </div>
    <p className="text-xs text-redup">Pratinjau tidak menyimpan apa pun. PDF mencatat audit cetak, bukan penguncian. Semai/sambung dalam periode terpisah dari kumulatif dan stok sampai cutoff; hari tanpa catatan pemeliharaan belum diketahui. Tanpa lampiran, PDF hanya memuat ringkasan dan rincian per klon/kalender; baris harian, kematian per bedeng dan catatan sumber masuk lampiran.</p>
    <iframe title={`Pratinjau rekap ${f.jenis}`} sandbox="" srcDoc={rekapKerjaKeHtml(data, opsi)} className="h-[75vh] min-h-[540px] w-full rounded border border-garis bg-white" />
  </div>;
}
