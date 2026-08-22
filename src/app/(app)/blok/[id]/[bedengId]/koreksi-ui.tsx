"use client";

import { useActionState, useState } from "react";
import { koreksiAngka, jelaskanSelisih, type HasilKoreksi } from "./koreksi-actions";
import { AreaTeks, Bidang, Isian, Pesan, Pilihan, Tombol } from "@/components/ui";
import { useAksiKabar } from "@/components/kabar";

const awal: HasilKoreksi = {};

const KOLOM: { nilai: string; label: string }[] = [
  { nilai: "jumlahMasuk", label: "Jumlah masuk" },
  { nilai: "jumlahDisambung", label: "Jumlah disambung" },
  { nilai: "jumlahBerhasil", label: "Jumlah berhasil" },
  { nilai: "jumlahLayak", label: "Jumlah layak" },
  { nilai: "jumlahMatiGagal", label: "Jumlah mati/gagal" },
];

export function KoreksiKontrol({
  catatanId,
  adaSelisih,
}: {
  catatanId: number;
  adaSelisih: boolean;
}) {
  const [mode, setMode] = useState<"tutup" | "koreksi" | "jelaskan">("tutup");
  const [hasilK, aksiK, kirimK] = useActionState(
    useAksiKabar(koreksiAngka, { galatInline: true }),
    awal,
  );
  const [hasilJ, aksiJ, kirimJ] = useActionState(
    useAksiKabar(jelaskanSelisih, { galatInline: true }),
    awal,
  );

  /*
   * Panelnya MENUTUP setelah berhasil, tidak lagi berubah menjadi pesan.
   * Kabarnya sudah muncul di snackbar bersama tombol Urungkan, dan sel yang
   * berubah jadi kalimat menghilangkan tombol Koreksi berikutnya sampai
   * halaman dimuat ulang.
   */
  const selesai = Boolean(hasilK.sukses || hasilJ.sukses);
  const modeTampil = selesai ? "tutup" : mode;

  return (
    <div className="space-y-2">
      <div className="flex gap-2">
        <Tombol varian="halus" className="text-xs" type="button"
          onClick={() => setMode((m) => (m === "koreksi" ? "tutup" : "koreksi"))}>
          Koreksi angka
        </Tombol>
        {adaSelisih && (
          <Tombol varian="halus" className="text-xs text-ingat" type="button"
            onClick={() => setMode((m) => (m === "jelaskan" ? "tutup" : "jelaskan"))}>
            Jelaskan selisih
          </Tombol>
        )}
      </div>

      {modeTampil === "koreksi" && (
        <form action={aksiK} className="space-y-2 rounded border border-garis p-2">
          <input type="hidden" name="catatanId" value={catatanId} />
          <div className="grid grid-cols-2 gap-2">
            <Bidang label="Kolom">
              <Pilihan name="kolom" defaultValue="jumlahMasuk" className="py-1">
                {KOLOM.map((k) => <option key={k.nilai} value={k.nilai}>{k.label}</option>)}
              </Pilihan>
            </Bidang>
            <Bidang label="Nilai baru">
              <Isian name="nilaiBaru" type="number" min={0} required className="py-1" />
            </Bidang>
          </div>
          <Bidang label="Alasan" wajib>
            <AreaTeks name="alasan" rows={2} required className="font-sans" />
          </Bidang>
          {hasilK.galat && <Pesan nada="bahaya" className="text-xs">{hasilK.galat}</Pesan>}
          <Tombol varian="utama" type="submit" className="text-xs" disabled={kirimK}>
            {kirimK ? "Menyimpan…" : "Simpan koreksi"}
          </Tombol>
        </form>
      )}

      {modeTampil === "jelaskan" && (
        <form action={aksiJ} className="space-y-2 rounded border border-garis p-2">
          <input type="hidden" name="catatanId" value={catatanId} />
          <p className="text-xs text-redup">
            Mengakui selisih tanpa mengubah angka (mis. form hilang, salah hitung lapangan).
            Penjelasan tercatat permanen.
          </p>
          <Bidang label="Alasan" wajib>
            <AreaTeks name="alasan" rows={2} required className="font-sans" />
          </Bidang>
          {hasilJ.galat && <Pesan nada="bahaya" className="text-xs">{hasilJ.galat}</Pesan>}
          <Tombol varian="utama" type="submit" className="text-xs" disabled={kirimJ}>
            {kirimJ ? "Menyimpan…" : "Simpan penjelasan"}
          </Tombol>
        </form>
      )}
    </div>
  );
}
