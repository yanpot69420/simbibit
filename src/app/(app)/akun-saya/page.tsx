/**
 * Akun saya — satu-satunya layar yang bisa dibuka SEMUA peran, termasuk
 * pemeriksa. Layar Akun di Master data tetap milik admin dan tetap menjadi
 * jalur pemulihan bila seseorang lupa sandinya.
 */

import { wajibSesi } from "@/lib/guard";
import { Kartu, Lencana, Pesan, JudulHalaman } from "@/components/ui";
import { FormGantiSandi } from "./form";

export const metadata = { title: "Akun saya — SIMBIBIT" };

const LABEL_PERAN: Record<string, { teks: string; nada: "netral" | "baik" | "ingat" }> = {
  admin: { teks: "Admin teknis", nada: "ingat" },
  operator: { teks: "Operator", nada: "baik" },
  viewer: { teks: "Pemeriksa", nada: "netral" },
};

export default async function HalamanAkunSaya() {
  const sesi = await wajibSesi();
  const p = LABEL_PERAN[sesi.peran] ?? { teks: sesi.peran, nada: "netral" as const };

  return (
    <div className="padat space-y-4">
      <JudulHalaman
        judul="Akun saya"
        ket="Ganti sandi Anda sendiri. Tidak perlu meminta bantuan admin."
      />

      <Kartu judul="Identitas">
        <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-[8rem_1fr]">
          <dt className="text-xs text-redup">Nama pengguna</dt>
          <dd className="font-medium">{sesi.username}</dd>
          <dt className="text-xs text-redup">Nama lengkap</dt>
          <dd>{sesi.nama}</dd>
          <dt className="text-xs text-redup">Peran</dt>
          <dd>
            <Lencana nada={p.nada}>
              {p.teks}
              {sesi.instansi ? ` · ${sesi.instansi.toUpperCase()}` : ""}
            </Lencana>
          </dd>
        </dl>
        <p className="mt-3 text-xs text-samar">
          Nama pengguna dan peran hanya bisa diubah admin teknis lewat Master
          data → Akun.
        </p>
      </Kartu>

      <Kartu judul="Ganti sandi">
        <FormGantiSandi />
      </Kartu>

      <Pesan nada="ingat">
        <b>Mengganti sandi tidak memutus sesi di perangkat lain.</b> Sesi berupa
        token bertanda tangan yang berlaku maksimal 12 jam dan tidak ditengok ke
        database di tiap permintaan. Jadi bila Anda mengganti sandi karena
        menduga akun dipakai orang lain, sesi orang itu masih hidup sampai
        tokennya kedaluwarsa. Bila akses harus putus <b>seketika</b>, minta admin
        mengganti <code>AUTH_SECRET</code> lalu deploy ulang — seluruh sesi semua
        orang langsung batal.
      </Pesan>
    </div>
  );
}
