"use client";

import { useActionState, useState } from "react";
import {
  pratinjauMilestone,
  commitMilestone,
  type BarisPratinjauMs,
  type HasilPratinjauMs,
  type HasilCommitMs,
} from "./actions";
import { Kartu, Kosong, Lencana, Pesan, Tabel, Td, Th, Tombol } from "@/components/ui";
import { useAksiKabar } from "@/components/kabar";
import { angka } from "@/lib/utils";

const awalP: HasilPratinjauMs = {};
const awalC: HasilCommitMs = {};

export function ImportMilestoneUI() {
  const [pratinjau, aksiPratinjau, sedangParse] = useActionState(pratinjauMilestone, awalP);
  const [namaBerkas, setNamaBerkas] = useState("");
  /*
   * Penghitung unggahan. Hasil commit tinggal di komponen ANAK yang di-key
   * dengan angka ini, sehingga menekan "Periksa berkas" lagi memasang ulang
   * anak itu dan membuang hasil commit sebelumnya.
   *
   * Tanpa itu `commit.sukses` dari berkas pertama bertahan di layar: kartu
   * pratinjau berkas KEDUA hanya menampilkan pesan sukses yang lama, tanpa
   * tabel dan tanpa tombol Simpan. Operator yang mengimpor blok satu per satu
   * — cara berkas ini memang dipakai — tidak punya jalan keluar selain
   * memuat ulang halaman, dan tidak ada apa pun di layar yang memberitahunya.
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
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="file"
              name="berkas"
              accept=".xlsx"
              required
              onChange={(e) => setNamaBerkas(e.target.files?.[0]?.name ?? "")}
              className="text-xs file:mr-3 file:rounded-md file:border file:border-garis file:bg-kertas file:px-3 file:py-1.5 file:text-xs file:text-tinta"
            />
            <Tombol varian="utama" type="submit" disabled={sedangParse}>
              {sedangParse ? "Membaca…" : "Periksa berkas"}
            </Tombol>
          </div>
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
  pratinjau: HasilPratinjauMs;
  namaBerkas: string;
}) {
  const [commit, aksiCommit, sedangCommit] = useActionState(
    useAksiKabar(commitMilestone, { galatInline: true }),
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
          {namaBerkas} · {ringkas.baru} baru
          {ringkas.menimpa > 0 && `, ${ringkas.menimpa} diperbarui`}
          {ringkas.ditolak > 0 && `, ${ringkas.ditolak} ditolak`}
        </span>
      }
    >
      {commit.sukses ? (
        <div className="space-y-2">
          <Pesan nada="baik">{commit.sukses}</Pesan>
          {/* Selisih hasil rekonsiliasi disebut di sini, bukan hanya
              ditandai di database: berkas ratusan baris yang seluruhnya
              "berhasil" padahal separuhnya tidak balance akan dianggap
              beres kalau angkanya tidak pernah muncul di layar. */}
          {commit.peringatan && <Pesan nada="ingat">{commit.peringatan}</Pesan>}
        </div>
      ) : (
        <>
          <p className="mb-3 text-xs text-redup">
            Belum ada yang disimpan. Berkas ini <b>menambah</b> riwayat — catatan
            yang sudah ada tidak dihapus. Baris yang bedeng, tahap, dan tanggalnya
            sama dengan catatan lama akan <b>diperbarui</b>, bukan digandakan.
          </p>

          {ringkas.menimpa > 0 && (
            <Pesan nada="ingat" className="mb-3">
              <b>{ringkas.menimpa} baris menimpa catatan yang sudah ada.</b>{" "}
              Itu wajar bila kamu mengunggah ulang berkas yang sama untuk membetulkan
              angka — tetapi periksa dulu bila kamu mengira semuanya baru.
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
                    <Th>Tahap</Th>
                    <Th>Tanggal</Th>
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
                {sedangCommit ? "Menyimpan…" : `Simpan ${barisCocok.length} catatan`}
              </Tombol>
              {commit.galat && <Pesan nada="bahaya" className="mt-2">{commit.galat}</Pesan>}
            </form>
          )}
        </>
      )}
    </Kartu>
  );
}

function BarisPreview({ b }: { b: BarisPratinjauMs }) {
  return (
    <tr className={!b.cocok ? "bg-bahaya-terang/40" : b.menimpa ? "bg-ingat-terang/50" : ""}>
      <Td className="text-redup">{b.baris}</Td>
      <Td className="font-medium">{b.blok && b.nomor ? `${b.blok}-${b.nomor}` : "—"}</Td>
      {/* Baris yang gagal dibaca tidak punya tahap; `semai` di sana hanya
          nilai isian dari actions.ts. */}
      <Td>{b.blok ? b.tahap : "—"}</Td>
      <Td className="whitespace-nowrap text-redup">{b.tanggal || "—"}</Td>
      <Td className="tabular text-right">{b.jumlah !== null ? angka(b.jumlah) : "—"}</Td>
      <Td>
        {!b.cocok ? (
          <Lencana nada="bahaya">{b.peringatan ?? "dilewati"}</Lencana>
        ) : b.menimpa ? (
          <Lencana nada="ingat">memperbarui catatan lama</Lencana>
        ) : b.peringatan ? (
          <Lencana nada="ingat">{b.peringatan}</Lencana>
        ) : (
          <Lencana nada="utama">akan ditambahkan</Lencana>
        )}
      </Td>
    </tr>
  );
}
