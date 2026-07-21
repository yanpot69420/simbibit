/**
 * Dashboard pemeriksa (#13). Isinya ada di ./isi.tsx supaya beranda akun
 * pemeriksa bisa menampilkan hal yang sama tanpa menyalin.
 *
 * Rute ini tetap dipertahankan walau pemeriksa kini mendarat langsung di
 * beranda: operator kadang perlu melihat "apa yang dilihat pemeriksa"
 * menjelang kunjungan, dan tautan yang terlanjur dibagikan tidak mati.
 *
 * Kepadatan LAPANG: pemeriksa membaca sesekali, sering di tablet.
 */

import { wajibSesi } from "@/lib/guard";
import { Lencana, JudulHalaman } from "@/components/ui";
import { IsiPemeriksa } from "./isi";

export const metadata = { title: "Dashboard pemeriksa — SIMBIBIT" };

export default async function DashboardPemeriksa() {
  const sesi = await wajibSesi();

  return (
    <div className="lapang space-y-5">
      <JudulHalaman
        judul="Dashboard pemeriksa"
        ket={
          <>
            Baca-saja. Satu halaman, dua bagian: <b>Realisasi &amp; Kontrak</b> untuk
            PPK/Kementerian dan <b>Mutu &amp; Ketertelusuran</b> untuk BPSB.
            {sesi.instansi && (
              <> Bagian untuk instansi Anda ({sesi.instansi.toUpperCase()}) tampil lebih dulu.</>
            )}
          </>
        }
        aksi={
          sesi.peran === "viewer" ? <Lencana nada="ingat">akses baca-saja</Lencana> : undefined
        }
      />

      <IsiPemeriksa instansi={sesi.instansi} />

      <p className="text-xs text-samar">
        Klaim audit trail penuh berlaku sejak go-live 1 Agustus 2026. Data <i>baseline</i>{" "}
        (produksi sebelum sistem ada, tanpa form bertanda tangan) ditandai terpisah dan
        tidak dicampur dengan data ber-form.
      </p>
    </div>
  );
}
