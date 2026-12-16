"use client";

import { useState, useTransition } from "react";
import { Kartu, Tombol } from "@/components/ui";
import { pratinjauPemeliharaan, commitPemeliharaan, type HasilImporPemeliharaan } from "./actions";

export function ImporPemeliharaanUI() {
  const [berkas, setBerkas] = useState<File | null>(null);
  const [sumber, setSumber] = useState("");
  const [konfirmasi, setKonfirmasi] = useState(false);
  const [hasil, setHasil] = useState<HasilImporPemeliharaan>({});
  const [sibuk, mulai] = useTransition();
  const p = hasil.pratinjau;
  function reset() { setHasil({}); setKonfirmasi(false); }
  function kirim(simpan: boolean) {
    const fd = new FormData();
    if (berkas) fd.set("berkas", berkas);
    fd.set("sumberData", sumber);
    if (konfirmasi) fd.set("konfirmasiDampak", "on");
    mulai(async () => {
      try { setHasil(await (simpan ? commitPemeliharaan : pratinjauPemeliharaan)({}, fd)); }
      catch { setHasil({ galat: "Permintaan gagal. Muat ulang lalu pratinjau ulang; kiriman identik tidak menggandakan riwayat." }); }
      setKonfirmasi(false);
    });
  }
  return <div className="space-y-4">
    <Kartu judul="Unggah dan pratinjau">
      <form className="space-y-3 text-xs" onSubmit={e => { e.preventDefault(); kirim(false); }}>
        <label className="block">Sumber data
          <select name="sumberData" required value={sumber} disabled={sibuk} onChange={e => { setSumber(e.target.value); reset(); }} className="mt-1 block w-full rounded border border-garis bg-white p-2 text-tinta">
            <option value="">Pilih sesuai bukti — wajib</option>
            <option value="baseline">Baseline — rekonstruksi tanpa form asli</option>
            <option value="form">Form — catatan asli</option>
          </select>
        </label>
        <label className="block">Berkas Excel (.xlsx, maksimal 5 MB)
          <input type="file" name="berkas" accept=".xlsx" required disabled={sibuk} onChange={e => { setBerkas(e.target.files?.[0] ?? null); reset(); }} className="mt-1 block w-full rounded border border-garis p-2" />
        </label>
        <Tombol type="submit" disabled={sibuk || !berkas || !sumber}>{sibuk ? "Memproses…" : "Pratinjau"}</Tombol>
      </form>
    </Kartu>
    <div aria-live="polite">
      {hasil.galat && <p role="alert" className="rounded border border-red-300 bg-red-50 p-3 text-xs text-red-800">{hasil.galat}</p>}
      {hasil.sukses && <p className="rounded border border-green-300 bg-green-50 p-3 text-xs text-green-900">{hasil.sukses}{hasil.auditId ? ` Audit #${hasil.auditId}.` : ""}</p>}
    </div>
    {p && <Kartu judul={hasil.sukses ? "Ringkasan impor tersimpan" : "Pratinjau — belum disimpan"}>
      <p className="mb-3 text-xs">{p.ringkas.total} baris: <b>{p.ringkas.baru} baru</b>, {p.ringkas.dilewati} identik/dilewati, <b>{p.ringkas.ditolak} ditolak</b>. Sumber: {sumber}.</p>
      {!!p.ringkas.ditolak && <p role="alert" className="mb-3 text-xs text-red-700">Seluruh impor diblokir. Perbaiki semua baris ditolak lalu pratinjau ulang; tidak ada penimpaan otomatis.</p>}
      <ul className="mb-3 list-disc space-y-1 pl-4 text-xs text-amber-900">{p.peringatan.map((w, i) => <li key={i}>{w}</li>)}</ul>
      <h3 className="mb-2 text-xs font-semibold">Dampak kematian baru: {p.dampak.totalKematianBaru} bibit (tidak termasuk yang dilewati)</h3>
      {!!p.dampak.perBedengTanggal.length && <div className="mb-4 max-h-64 overflow-auto"><table className="w-full text-left text-xs"><thead><tr><th>Blok</th><th>Bedeng</th><th>Tanggal aktivitas</th><th>Jumlah mati baru</th></tr></thead><tbody>
        {p.dampak.perBedengTanggal.map((r, i) => <tr key={i} className="border-t border-garis"><td>{r.blok}</td><td>{r.nomor}</td><td>{r.tanggal}</td><td>{r.jumlah}</td></tr>)}
      </tbody></table></div>}
      <div className="max-h-96 overflow-auto"><table className="w-full text-left text-xs"><thead><tr><th>Sheet/baris</th><th>Blok/bedeng</th><th>Tanggal</th><th>Status</th><th>Penjelasan</th></tr></thead><tbody>
        {p.baris.map((r, i) => <tr key={i} className="border-t border-garis align-top"><td className="py-2">{r.sheet} #{r.baris}</td><td>{r.blok}{r.nomor ? ` / ${r.nomor}` : ""}</td><td>{r.tanggal}</td><td>{r.status}</td><td>{r.pesan}</td></tr>)}
      </tbody></table></div>
      {!hasil.sukses && <div className="mt-4 space-y-3 text-xs">
        <label className="flex items-start gap-2"><input type="checkbox" name="konfirmasiDampak" checked={konfirmasi} disabled={sibuk || !!p.ringkas.ditolak} onChange={e => setKonfirmasi(e.target.checked)} />Saya memeriksa sumber, konflik, dan dampak kematian bertanggal. Saya memahami perlunya review rekonsiliasi terpisah dan tidak ada Urungkan impor.</label>
        <Tombol type="button" disabled={sibuk || !!p.ringkas.ditolak || !konfirmasi} onClick={() => kirim(true)}>Simpan riwayat</Tombol>
      </div>}
    </Kartu>}
  </div>;
}
