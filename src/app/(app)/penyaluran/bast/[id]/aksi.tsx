"use client";

import { useState } from "react";
import { AreaTeks, Pesan, Tombol } from "@/components/ui";
import { batalkanBast, hapusDraftBast, terbitkanBast } from "../actions";

/** Tombol aksi untuk BAST draft: terbitkan, batalkan (dengan alasan), hapus. */
export function AksiDraft({ id }: { id: number }) {
  const [modeBatal, setModeBatal] = useState(false);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <form action={terbitkanBast}>
          <input type="hidden" name="id" value={id} />
          <Tombol varian="utama" type="submit">Terbitkan</Tombol>
        </form>
        <Tombol varian="biasa" type="button" onClick={() => setModeBatal((v) => !v)}>
          Batalkan
        </Tombol>
        <form
          action={hapusDraftBast}
          onSubmit={(e) => {
            if (!confirm("Hapus draft ini? Nomornya akan dilewati dan tidak dipakai ulang.")) {
              e.preventDefault();
            }
          }}
        >
          <input type="hidden" name="id" value={id} />
          <Tombol varian="halus" type="submit" className="text-bahaya">Hapus draft</Tombol>
        </form>
      </div>

      {modeBatal && (
        <form action={batalkanBast} className="space-y-2 rounded border border-garis p-3">
          <input type="hidden" name="id" value={id} />
          <p className="text-xs text-redup">
            Pembatalan tidak menghapus dokumen; statusnya menjadi &ldquo;batal&rdquo; dan
            nomornya tidak didaur ulang.
          </p>
          <AreaTeks name="alasan" rows={2} required placeholder="Alasan pembatalan (wajib)" className="font-sans" />
          <Tombol varian="bahaya" type="submit">Konfirmasi pembatalan</Tombol>
        </form>
      )}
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
      {modeBatal && (
        <form action={batalkanBast} className="space-y-2 rounded border border-garis p-3">
          <input type="hidden" name="id" value={id} />
          <Pesan nada="ingat">
            BAST ini sudah terbit. Pembatalan tetap menyimpan dokumen dengan status batal.
          </Pesan>
          <AreaTeks name="alasan" rows={2} required placeholder="Alasan pembatalan (wajib)" className="font-sans" />
          <Tombol varian="bahaya" type="submit">Konfirmasi pembatalan</Tombol>
        </form>
      )}
    </div>
  );
}
