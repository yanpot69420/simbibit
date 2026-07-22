/**
 * Layar Pengaturan — angka yang menggerakkan KPI dan proyeksi corong.
 *
 * Sebelumnya nilai-nilai ini hanya bisa diubah lewat SQL, padahal PRD §17
 * justru menandainya sebagai BELUM FINAL: target salur "perlu dibicarakan
 * dengan PPK", dan laju sambung "perlu diverifikasi — pengaruhnya besar".
 * Jadi angka yang paling pasti berubah adalah yang paling sulit diubah.
 */

import { wajibPeran } from "@/lib/guard";
import { db } from "@/db";
import { pengaturan } from "@/db/schema";
import { asc } from "drizzle-orm";
import { Kartu, JudulHalaman, Pesan } from "@/components/ui";
import { FormPengaturan } from "./form";

export const metadata = { title: "Pengaturan — SIMBIBIT" };

export default async function HalamanPengaturan() {
  await wajibPeran("admin", "operator");

  const rows = await db.select().from(pengaturan).orderBy(asc(pengaturan.kunci));
  const nilai = Object.fromEntries(
    rows.map((r) => [r.kunci, { nilai: r.nilai, keterangan: r.keterangan }]),
  );

  return (
    <div className="padat space-y-4">
      <JudulHalaman
        kembali={{ href: "/master", label: "Master data" }}
        judul="Pengaturan"
        ket="Angka acuan yang dipakai seluruh KPI, laporan, dan proyeksi corong."
      />

      <Pesan nada="ingat">
        Mengubah nilai di sini <b>mengubah angka yang dilaporkan ke PPK</b> — terutama
        target salur (penyebut realisasi) dan laju sambung (dasar proyeksi corong).
        Setiap perubahan tercatat permanen di audit log beserta nilai lamanya.
        Laporan mingguan yang sudah dicetak <b>tidak ikut berubah</b>, karena angkanya
        sudah dibekukan sebagai snapshot.
      </Pesan>

      <Kartu judul="Nilai acuan">
        <FormPengaturan nilai={nilai} />
      </Kartu>
    </div>
  );
}
