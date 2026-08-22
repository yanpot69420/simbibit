"use client";

import { useActionState, useState } from "react";
import { AreaTeks, Pesan, Tombol } from "@/components/ui";
import { useAksiKabar } from "@/components/kabar";
import { useAlihkan } from "@/components/alihkan";
import {
  batalkanBast,
  hapusDraftBast,
  terbitkanBast,
  type HasilAksiBast,
} from "../actions";
import { angka } from "@/lib/utils";

const awal: HasilAksiBast = {};

/** Ringkasan angka yang menentukan boleh-tidaknya BAST diterbitkan. */
export type RingkasStok = {
  nomor: string;
  kelompok: string;
  total: number;
  /** Stok siap salur di luar BAST ini; null berarti belum ada data seleksi. */
  tersedia: number | null;
};

/**
 * Hanya GALAT yang tinggal di sini. Alasannya panjang dan menuntun — mis.
 * "kurang 1.200 bibit; catat dulu milestone Seleksi" — dan tidak boleh hilang
 * sendiri selagi dibaca. Kabar berhasil naik ke snackbar bersama Undo.
 */
function PesanHasil({ hasil }: { hasil: HasilAksiBast }) {
  return (
    <>
      {hasil.galat && <Pesan nada="bahaya">{hasil.galat}</Pesan>}
    </>
  );
}

/**
 * Konfirmasi penerbitan BAST.
 *
 * Sengaja BUKAN `confirm()` bawaan browser, dan bukan pula tombol polos
 * seperti sebelumnya. Menerbitkan BAST adalah tindakan paling berkonsekuensi
 * di sistem ini: ia menjadi dokumen serah terima resmi, ikut dihitung sebagai
 * realisasi penyaluran yang dilaporkan ke PPK, dan tidak bisa ditarik kembali —
 * hanya dibatalkan, dengan alasan yang tersimpan permanen dan nomor yang tidak
 * pernah dipakai ulang.
 *
 * Karena itu konfirmasinya menampilkan ANGKA yang menentukan, bukan sekadar
 * bertanya "yakin?". Dialog kosong hanya melatih refleks menekan OK; angka
 * yang terbaca memberi operator kesempatan sungguhan untuk menyadari
 * kekeliruan sebelum dokumennya terbit.
 */
function KonfirmasiTerbit({
  id,
  info,
  onBatal,
}: {
  id: number;
  info: RingkasStok;
  onBatal: () => void;
}) {
  const [hasil, aksi, kirim] = useActionState(
    useAksiKabar(terbitkanBast, { galatInline: true }),
    awal,
  );

  const cukup = info.tersedia === null || info.total <= info.tersedia;
  const sisa = info.tersedia === null ? null : info.tersedia - info.total;

  return (
    <form action={aksi} className="space-y-3 rounded border border-garis p-3">
      <input type="hidden" name="id" value={id} />

      <p className="text-sm">
        Terbitkan <b>{info.nomor}</b> untuk <b>{info.kelompok}</b>?
      </p>

      <dl className="grid grid-cols-[170px_1fr] gap-y-1 text-sm">
        <dt className="text-redup">Jumlah diserahkan</dt>
        <dd className="tabular font-medium">{angka(info.total)} bibit</dd>
        <dt className="text-redup">Stok siap salur</dt>
        <dd className="tabular">
          {info.tersedia === null ? (
            <span className="text-samar italic">belum diketahui</span>
          ) : (
            `${angka(info.tersedia)} bibit`
          )}
        </dd>
        {sisa !== null && (
          <>
            <dt className="text-redup">Sisa setelah terbit</dt>
            <dd className={`tabular ${sisa < 0 ? "font-semibold text-bahaya" : ""}`}>
              {angka(sisa)} bibit
            </dd>
          </>
        )}
      </dl>

      {info.tersedia === null && (
        <Pesan nada="ingat">
          Belum ada satu pun catatan Seleksi, jadi stok siap salur belum bisa
          dihitung dan penerbitan tidak bisa diperiksa terhadapnya. Pastikan
          jumlah di atas benar-benar ada di lapangan.
        </Pesan>
      )}

      {!cukup && (
        <Pesan nada="bahaya">
          Jumlah ini melebihi stok siap salur. Penerbitan akan <b>ditolak</b> —
          bibit yang tidak ada tidak boleh diserahterimakan (PRD §7.2).
        </Pesan>
      )}

      <p className="text-xs text-redup">
        Setelah terbit, BAST tidak bisa ditarik kembali. Yang tersedia hanyalah
        pembatalan, yang menyimpan dokumennya dengan status batal beserta
        alasannya; nomornya tidak pernah dipakai ulang.
      </p>

      <PesanHasil hasil={hasil} />

      <div className="flex flex-wrap gap-2">
        <Tombol varian="utama" type="submit" disabled={kirim || !cukup}>
          {kirim ? "Menerbitkan…" : "Konfirmasi terbitkan"}
        </Tombol>
        <Tombol varian="halus" type="button" onClick={onBatal} disabled={kirim}>
          Kembali
        </Tombol>
      </div>
    </form>
  );
}

/** Form pembatalan — dipakai baik oleh draft maupun BAST yang sudah terbit. */
function FormBatal({ id, sudahTerbit }: { id: number; sudahTerbit: boolean }) {
  const [hasil, aksi, kirim] = useActionState(
    useAksiKabar(batalkanBast, { galatInline: true }),
    awal,
  );

  return (
    <form action={aksi} className="space-y-2 rounded border border-garis p-3">
      <input type="hidden" name="id" value={id} />
      {sudahTerbit ? (
        <Pesan nada="ingat">
          BAST ini sudah terbit. Pembatalan tetap menyimpan dokumen dengan status
          batal.
        </Pesan>
      ) : (
        <p className="text-xs text-redup">
          Pembatalan tidak menghapus dokumen; statusnya menjadi &ldquo;batal&rdquo;
          dan nomornya tidak didaur ulang.
        </p>
      )}
      <AreaTeks
        name="alasan"
        rows={2}
        required
        placeholder="Alasan pembatalan (wajib)"
        className="font-sans"
      />
      <PesanHasil hasil={hasil} />
      <Tombol varian="bahaya" type="submit" disabled={kirim}>
        {kirim ? "Membatalkan…" : "Konfirmasi pembatalan"}
      </Tombol>
    </form>
  );
}

function FormHapusDraft({ id }: { id: number }) {
  const [hasil, aksi, kirim] = useActionState(
    useAksiKabar(hapusDraftBast, { galatInline: true }),
    awal,
  );
  useAlihkan(hasil.alihkanKe);
  return (
    <form
      action={aksi}
      onSubmit={(e) => {
        if (!confirm("Hapus draft ini? Nomornya akan dilewati dan tidak dipakai ulang.")) {
          e.preventDefault();
        }
      }}
    >
      <input type="hidden" name="id" value={id} />
      <Tombol varian="halus" type="submit" className="text-bahaya" disabled={kirim}>
        {kirim ? "Menghapus…" : "Hapus draft"}
      </Tombol>
      <PesanHasil hasil={hasil} />
    </form>
  );
}

/** Tombol aksi untuk BAST draft: terbitkan, batalkan (dengan alasan), hapus. */
export function AksiDraft({ id, info }: { id: number; info: RingkasStok }) {
  const [mode, setMode] = useState<"tutup" | "terbit" | "batal">("tutup");

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <Tombol
          varian="utama"
          type="button"
          onClick={() => setMode((m) => (m === "terbit" ? "tutup" : "terbit"))}
        >
          Terbitkan
        </Tombol>
        <Tombol
          varian="biasa"
          type="button"
          onClick={() => setMode((m) => (m === "batal" ? "tutup" : "batal"))}
        >
          Batalkan
        </Tombol>
        <FormHapusDraft id={id} />
      </div>

      {mode === "terbit" && (
        <KonfirmasiTerbit id={id} info={info} onBatal={() => setMode("tutup")} />
      )}
      {mode === "batal" && <FormBatal id={id} sudahTerbit={false} />}
    </div>
  );
}

/** BAST yang sudah terbit hanya bisa dibatalkan (retur setelah serah terima tidak ada). */
export function AksiTerbit({ id }: { id: number }) {
  const [modeBatal, setModeBatal] = useState(false);
  return (
    <div className="space-y-3">
      <Tombol varian="biasa" type="button" onClick={() => setModeBatal((v) => !v)}>
        Batalkan BAST
      </Tombol>
      {modeBatal && <FormBatal id={id} sudahTerbit />}
    </div>
  );
}
