import 'server-only';
import { db } from '@/db';
import { auditLog } from '@/db/schema';
import type { Sesi } from '@/lib/auth';
import { FilterRekapTidakSah, opsiDokumenRekap, parseFilterRekap, susunRekapKerja } from '@/lib/rekap-kerja';
import { judulRekap, rekapKerjaKeHtml } from '@/lib/dokumen/rekap-kerja';
import { htmlKePdf } from '@/lib/pdf';

/** Sesi diperiksa route sebelum masuk sini. Executor injectable untuk uji PostgreSQL nyata. */
export async function layaniCetakRekap(request: Request, sesi: Sesi, koneksi: typeof db = db) {
  const url = new URL(request.url);
  const headers = { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' };
  try {
    const f = parseFilterRekap(url.searchParams);
    const opsi = opsiDokumenRekap(url.searchParams);
    const d = await susunRekapKerja(f, koneksi);
    const html = rekapKerjaKeHtml(d, opsi);
    if (url.searchParams.get('html') === '1') return new Response(html, { headers: {
      ...headers, 'content-type': 'text/html; charset=utf-8',
      'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'self'",
    } });
    const pdf = await htmlKePdf(html, { landscape: true, margin: '10mm', footer: `${judulRekap(f.jenis)} — LAPORAN KERJA — TIDAK TERKUNCI` });
    // Audit setelah render sukses, untuk seluruh peran. Tidak pernah menyentuh snapshot.
    await koneksi.insert(auditLog).values({ aksi: 'cetak', tabel: 'rekap_kerja', userId: sesi.userId,
      ringkasan: `Cetak rekap ${f.jenis} ${f.mulai}–${f.selesai}, blok ${f.blok ?? 'semua'}${opsi.lampiran ? ', dengan lampiran' : ''} (laporan kerja tidak terkunci)`,
      detail: { filter: f, lampiran: opsi.lampiran, dibuatPada: d.dibuatPada, terkunci: false } });
    return new Response(Buffer.from(pdf), { headers: { ...headers, 'content-type': 'application/pdf',
      'content-disposition': `inline; filename="Rekap-${f.jenis}-${f.mulai}-${f.selesai}${f.blok ? `-${f.blok}` : ''}.pdf"` } });
  } catch (error) {
    if (error instanceof FilterRekapTidakSah) return new Response(error.message, { status: 400,
      headers: { ...headers, 'content-type': 'text/plain; charset=utf-8' } });
    throw error;
  }
}
