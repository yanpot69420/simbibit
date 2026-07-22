"use client";

/**
 * Input foto dengan kompresi di browser (PRD §10.4): foto kamera HP 5–10 MB
 * dipadatkan jadi ±300 KB sebelum terkirim — hemat kuota operator di sinyal
 * kebun. Berkas terkompresi disuntikkan kembali ke <input type="file"> lewat
 * DataTransfer, sehingga form tetap terkirim sebagai FormData biasa ke server
 * action tanpa jalur unggah terpisah.
 */

import { useRef, useState } from "react";
import { MAKS_FOTO, MAKS_UKURAN, TIPE_BOLEH } from "@/lib/foto-batas";

const SISI_MAKS = 1600;
const KUALITAS = 0.8;

type Pratinjau = { url: string; nama: string; ukuran: number };

/** Padatkan satu berkas gambar; null bila browser tak bisa membacanya (mis. HEIC). */
async function kompres(f: File): Promise<File | null> {
  try {
    const bmp = await createImageBitmap(f);
    const skala = Math.min(1, SISI_MAKS / Math.max(bmp.width, bmp.height));
    const kanvas = document.createElement("canvas");
    kanvas.width = Math.max(1, Math.round(bmp.width * skala));
    kanvas.height = Math.max(1, Math.round(bmp.height * skala));
    kanvas.getContext("2d")!.drawImage(bmp, 0, 0, kanvas.width, kanvas.height);
    bmp.close();
    const blob = await new Promise<Blob | null>((res) =>
      kanvas.toBlob(res, "image/jpeg", KUALITAS),
    );
    if (!blob) return null;
    const nama = f.name.replace(/\.\w+$/, "") + ".jpg";
    return new File([blob], nama, { type: "image/jpeg" });
  } catch {
    return null;
  }
}

function kb(n: number) {
  return n < 1024 * 1024
    ? `${Math.max(1, Math.round(n / 1024))} KB`
    : `${(n / 1024 / 1024).toFixed(1)} MB`;
}

export function IsianFoto({ name = "foto" }: { name?: string }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [daftar, setDaftar] = useState<File[]>([]);
  const [pratinjau, setPratinjau] = useState<Pratinjau[]>([]);
  const [sibuk, setSibuk] = useState(false);
  const [pesan, setPesan] = useState<string | null>(null);

  function tulisKeInput(files: File[]) {
    const dt = new DataTransfer();
    for (const f of files) dt.items.add(f);
    if (inputRef.current) inputRef.current.files = dt.files;
  }

  async function tambah(e: React.ChangeEvent<HTMLInputElement>) {
    const dipilih = Array.from(e.target.files ?? []);
    if (dipilih.length === 0) return;
    setSibuk(true);
    setPesan(null);

    const hasil = [...daftar];
    const dilewati: string[] = [];
    for (const f of dipilih) {
      if (hasil.length >= MAKS_FOTO) {
        dilewati.push(`${f.name} (melebihi batas ${MAKS_FOTO} foto)`);
        continue;
      }
      // Padatkan; bila gagal dibaca, pakai asli asal tipenya didukung server.
      const padat =
        (await kompres(f)) ??
        (TIPE_BOLEH[f.type] && f.size <= MAKS_UKURAN ? f : null);
      if (!padat || padat.size > MAKS_UKURAN) {
        dilewati.push(`${f.name} (format tak didukung atau terlalu besar)`);
        continue;
      }
      hasil.push(padat);
    }

    tulisKeInput(hasil);
    setDaftar(hasil);
    for (const p of pratinjau) URL.revokeObjectURL(p.url);
    setPratinjau(
      hasil.map((f) => ({ url: URL.createObjectURL(f), nama: f.name, ukuran: f.size })),
    );
    if (dilewati.length > 0) setPesan(`Dilewati: ${dilewati.join(", ")}.`);
    setSibuk(false);
  }

  function hapus(i: number) {
    const hasil = daftar.filter((_, j) => j !== i);
    URL.revokeObjectURL(pratinjau[i].url);
    tulisKeInput(hasil);
    setDaftar(hasil);
    setPratinjau(pratinjau.filter((_, j) => j !== i));
  }

  const totalUkuran = daftar.reduce((s, f) => s + f.size, 0);

  return (
    <div className="space-y-2">
      <input
        ref={inputRef}
        type="file"
        name={name}
        accept="image/*"
        multiple
        onChange={tambah}
        className="block w-full text-sm text-redup file:mr-3 file:rounded file:border file:border-garis file:bg-kertas file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-tinta hover:file:bg-netral-terang"
      />
      {sibuk && <p className="text-xs text-samar">Memadatkan foto…</p>}
      {pesan && <p className="text-xs text-bahaya">{pesan}</p>}
      {pratinjau.length > 0 && (
        <>
          <ul className="flex flex-wrap gap-2">
            {pratinjau.map((p, i) => (
              <li key={p.url} className="relative">
                {/* eslint-disable-next-line @next/next/no-img-element -- pratinjau lokal (blob:), bukan aset yang bisa dioptimalkan Next */}
                <img
                  src={p.url}
                  alt={p.nama}
                  className="h-16 w-16 rounded border border-garis object-cover"
                />
                <button
                  type="button"
                  onClick={() => hapus(i)}
                  aria-label={`Hapus ${p.nama}`}
                  className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full border border-garis bg-kertas text-xs leading-none text-redup hover:text-bahaya"
                >
                  ×
                </button>
              </li>
            ))}
          </ul>
          <p className="text-xs text-samar">
            {pratinjau.length} foto · {kb(totalUkuran)} setelah dipadatkan
          </p>
        </>
      )}
    </div>
  );
}
