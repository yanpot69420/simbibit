/**
 * Layar Akun — admin saja (PRD §5.1).
 *
 * Sebelumnya akun hanya bisa dikelola lewat SQL, padahal §5.3 menyebut
 * pemeriksa "bisa memeriksa kapan saja": begitu PPK mengirim pejabat lain
 * atau seorang pemeriksa berganti, tidak ada cara menambah atau mencabut
 * akses tanpa menyentuh database langsung.
 */

import { wajibPeran } from "@/lib/guard";
import { db } from "@/db";
import { users } from "@/db/schema";
import { asc } from "drizzle-orm";
import {
  Kartu,
  Lencana,
  Tabel,
  Td,
  Th,
  Tr,
  Tombol,
  JudulHalaman,
  Pesan,
} from "@/components/ui";
import { tanggalPanjang } from "@/lib/utils";
import { ubahAktifAkun } from "./actions";
import { FormAksi } from "@/components/form-aksi";
import { TambahAkunForm, ResetSandiKontrol } from "./form";

export const metadata = { title: "Akun — SIMBIBIT" };

const LABEL_PERAN: Record<string, { teks: string; nada: "netral" | "baik" | "ingat" }> = {
  admin: { teks: "Admin teknis", nada: "ingat" },
  operator: { teks: "Operator", nada: "baik" },
  viewer: { teks: "Pemeriksa", nada: "netral" },
};

export default async function HalamanAkun() {
  const sesi = await wajibPeran("admin");
  const daftar = await db.select().from(users).orderBy(asc(users.id));

  return (
    <div className="padat space-y-4">
      <JudulHalaman
        kembali={{ href: "/master", label: "Master data" }}
        judul="Akun pengguna"
        ket="Kelola akun operator dan pemeriksa. Hanya admin teknis yang bisa membuka halaman ini."
      />

      <Pesan nada="ingat">
        <b>Menonaktifkan akun langsung memutus aksesnya.</b> Peran dan status
        aktif dibaca ulang dari database di setiap permintaan, jadi akun yang
        dinonaktifkan terlempar ke halaman masuk pada klik berikutnya — tidak
        perlu menunggu sesinya kedaluwarsa.
        <br />
        <b>Reset sandi berbeda:</b> ia tidak memutus sesi yang sudah berjalan,
        karena sesi tidak menyimpan sandi. Bila sandi diganti justru karena
        diduga bocor, nonaktifkan dulu akunnya, reset sandinya, lalu aktifkan
        kembali — itu memutus sesi lama. Untuk memutus <b>seluruh</b> sesi
        sekaligus, ganti <code>AUTH_SECRET</code> lalu deploy ulang.
        <br />
        Akun tidak bisa dihapus: audit log merujuknya, dan jejak siapa mencetak
        laporan harus tetap terbaca.
      </Pesan>

      <TambahAkunForm />

      <Kartu judul={`Daftar akun (${daftar.length})`} padat>
        <Tabel responsif>
          <thead>
            <tr>
              <Th>Nama pengguna</Th>
              <Th>Nama lengkap</Th>
              <Th>Peran</Th>
              <Th>Dibuat</Th>
              <Th>Status</Th>
              <Th>Sandi</Th>
            </tr>
          </thead>
          <tbody>
            {daftar.map((u) => {
              const p = LABEL_PERAN[u.peran];
              const diriSendiri = u.id === sesi.userId;
              return (
                <Tr key={u.id} className={u.aktif ? "" : "text-samar"}>
                  <Td label="Nama pengguna" className="font-medium">
                    {u.username}
                    {diriSendiri && (
                      <span className="ml-1.5 text-xs text-samar">(Anda)</span>
                    )}
                  </Td>
                  <Td label="Nama lengkap">{u.nama}</Td>
                  <Td label="Peran">
                    <Lencana nada={p.nada}>
                      {p.teks}
                      {u.instansi ? ` · ${u.instansi.toUpperCase()}` : ""}
                    </Lencana>
                  </Td>
                  <Td label="Dibuat" className="whitespace-nowrap text-redup">
                    {tanggalPanjang(u.createdAt)}
                  </Td>
                  <Td label="Status">
                    <div className="flex items-center gap-2">
                      <Lencana nada={u.aktif ? "baik" : "netral"}>
                        {u.aktif ? "aktif" : "nonaktif"}
                      </Lencana>
                      {/* Admin tidak boleh mengunci dirinya sendiri: tidak ada
                          jalur pemulihan lewat aplikasi. */}
                      {!diriSendiri && (
                        <FormAksi action={ubahAktifAkun}>
                          <input type="hidden" name="id" value={u.id} />
                          <input type="hidden" name="aktif" value={String(!u.aktif)} />
                          <Tombol varian="halus" type="submit" className="text-xs">
                            {u.aktif ? "Nonaktifkan" : "Aktifkan"}
                          </Tombol>
                        </FormAksi>
                      )}
                    </div>
                  </Td>
                  <Td label="Sandi">
                    <ResetSandiKontrol id={u.id} username={u.username} />
                  </Td>
                </Tr>
              );
            })}
          </tbody>
        </Tabel>
      </Kartu>
    </div>
  );
}
