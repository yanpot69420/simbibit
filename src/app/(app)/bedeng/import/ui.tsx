"use client";

import { useActionState, useState } from "react";
import {
  pratinjauImport, commitImport,
  type HasilPratinjau, type HasilCommit, type BarisPratinjau,
} from "./actions";
import { Kartu, Kosong, Lencana, Pesan, Tabel, Td, Th, Tombol } from "@/components/ui";
import { useAksiKabar } from "@/components/kabar";
import { angka } from "@/lib/utils";

const awalP: HasilPratinjau = {};
const awalC: HasilCommit = {};

export function ImportUI() {
  const [pratinjau, aksiPratinjau, sedangParse] = useActionState(pratinjauImport, awalP);
  const [namaBerkas, setNamaBerkas] = useState("");
  /*
   * Penghitung unggahan; alasannya sama persis dengan import riwayat
   * milestone. Hasil commit tinggal di komponen anak yang di-key dengan angka
   * ini, sehingga memeriksa berkas berikutnya membuang pesan sukses berkas
   * sebelumnya — tanpa itu kartu pratinjau berkas KEDUA hanya berisi pesan
   * sukses yang lama, tanpa tabel dan tanpa tombol Simpan.
   */
  const [siklus, setSiklus] = useState(0);

  return (
    <div className="space-y-4">
      <Kartu judul="1 · Unggah berkas">
        <form
          action={(fd: FormData) => {
            setSiklus((n) => n + 1);
            aksiPratinjau(fd);
          }}
          className="space-y-3"
        >
          <p className="text-xs text-redup">
            Unduh{" "}
            {/* Tautan unduhan berkas (route GET), bukan navigasi halaman. */}
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
            <a href="/bedeng/import/template" className="underline">template Excel</a>,
            isi sesuai papan bedeng, lalu unggah di sini. Data ditandai sebagai{" "}
            <b>baseline</b> — produksi yang sudah berjalan sebelum sistem ada.
          </p>
          <input
            type="file"
            name="berkas"
            accept=".xlsx"
            required
            onChange={(e) => setNamaBerkas(e.target.files?.[0]?.name ?? "")}
            className="block w-full text-sm file:mr-3 file:rounded file:border file:border-garis file:bg-latar file:px-3 file:py-1.5 file:text-sm"
          />
          <Tombol varian="utama" type="submit" disabled={sedangParse}>
            {sedangParse ? "Membaca…" : "Pratinjau"}
          </Tombol>
          {pratinjau.galat && <Pesan nada="bahaya">{pratinjau.galat}</Pesan>}
        </form>
      </Kartu>

      {pratinjau.ringkas && (
        <KartuPratinjau key={siklus} pratinjau={pratinjau} namaBerkas={namaBerkas} />
      )}
    </div>
  );
}

/** Kartu pratinjau + commit. Dipisah supaya bisa di-key — lihat `siklus`. */
function KartuPratinjau({
  pratinjau,
  namaBerkas,
}: {
  pratinjau: HasilPratinjau;
  namaBerkas: string;
}) {
  const [commit, aksiCommit, sedangCommit] = useActionState(
    useAksiKabar(commitImport, { galatInline: true }),
    awalC,
  );
  const barisCocok = (pratinjau.baris ?? []).filter((b) => b.cocok);
  const ringkas = pratinjau.ringkas;
  if (!ringkas) return null;

  return (
    <Kartu
      judul="2 · Pratinjau"
      aksi={
        <span className="text-xs text-redup">
          {namaBerkas} · {ringkas.cocok} cocok
          {ringkas.baru > 0 && `, ${ringkas.baru} baru`}
          {ringkas.formatSalah > 0 && `, ${ringkas.formatSalah} format salah`}
        </span>
      }
    >
      {commit.sukses ? (
        <Pesan nada="utama">{commit.sukses}</Pesan>
      ) : (
        <>
          <p className="mb-3 text-xs text-redup">
            Belum ada yang disimpan. Periksa dulu, lalu tekan simpan. Import bisa
            diulang berkali-kali tanpa menggandakan data.
          </p>

          {/* Pembuatan bedeng baru ditonjolkan: menambah bedeng mengubah
              struktur lapangan, dan satu salah ketik di Excel tidak boleh
              lolos diam-diam bersama baris yang sekadar diperbarui. */}
          {(ringkas.baru ?? 0) > 0 && (
            <Pesan nada="ingat" className="mb-3">
              <b>{ringkas.baru} bedeng akan DIBUAT BARU</b> karena belum ada
              di master. Periksa baris bertanda <i>akan dibuat baru</i> di bawah — bila
              ada salah ketik nomor bedeng di berkas Excel, ia akan menjadi bedeng yang
              tidak pernah ada di lapangan.
            </Pesan>
          )}

          {(pratinjau.baris ?? []).length === 0 ? (
            <Kosong>Tidak ada baris terbaca.</Kosong>
          ) : (
            <div className="max-h-96 overflow-y-auto">
              <Tabel>
                <thead className="sticky top-0 bg-kertas">
                  <tr>
                    <Th>Baris</Th>
                    <Th>Bedeng</Th>
                    <Th>Klon</Th>
                    <Th>Status</Th>
                    <Th className="text-right">Jumlah</Th>
                    <Th>Keterangan</Th>
                  </tr>
                </thead>
                <tbody>
                  {(pratinjau.baris ?? []).map((b, i) => (
                    <BarisPreview key={i} b={b} />
                  ))}
                </tbody>
              </Tabel>
            </div>
          )}

          {barisCocok.length > 0 && (
            <form action={aksiCommit} className="mt-4">
              <input type="hidden" name="baris" value={JSON.stringify(barisCocok)} />
              <Tombol varian="utama" type="submit" disabled={sedangCommit}>
                {sedangCommit ? "Menyimpan…" : `Simpan ${barisCocok.length} bedeng`}
              </Tombol>
              {commit.galat && <Pesan nada="bahaya" className="mt-2">{commit.galat}</Pesan>}
            </form>
          )}
        </>
      )}
    </Kartu>
  );
}

function BarisPreview({ b }: { b: BarisPratinjau }) {
  return (
    <tr
      className={
        !b.cocok ? "bg-bahaya-terang/40" : b.baru ? "bg-ingat-terang/50" : ""
      }
    >
      <Td className="text-redup">{b.baris}</Td>
      <Td className="font-medium">{b.blok && b.nomor ? `${b.blok}-${b.nomor}` : "—"}</Td>
      <Td>{b.klon ?? "—"}</Td>
      <Td>{b.status || "—"}</Td>
      <Td className="tabular text-right">{b.jumlah !== null ? angka(b.jumlah) : "—"}</Td>
      <Td>
        {!b.cocok ? (
          <Lencana nada="bahaya">{b.peringatan ?? "dilewati"}</Lencana>
        ) : b.baru ? (
          <Lencana nada="ingat">akan dibuat baru</Lencana>
        ) : b.peringatan ? (
          <Lencana nada="ingat">{b.peringatan}</Lencana>
        ) : (
          <Lencana nada="utama">akan disimpan</Lencana>
        )}
      </Td>
    </tr>
  );
}
