import { wajibSesi } from "@/lib/guard";
import { db } from "@/db";
import { catatanTahap, koreksi } from "@/db/schema";
import { count, eq } from "drizzle-orm";
import { Kartu, Lencana, TautanTombol } from "@/components/ui";
import { angka } from "@/lib/utils";

export const metadata = { title: "Laporan — SIMBIBIT" };

export default async function Laporan() {
  const sesi = await wajibSesi();

  const [[selisih], [jmlKoreksi]] = await Promise.all([
    db.select({ n: count() }).from(catatanTahap).where(eq(catatanTahap.selisihBelumDijelaskan, true)),
    db.select({ n: count() }).from(koreksi),
  ]);

  const KARTU = [
    {
      href: "/laporan/rekap",
      judul: "Rekap kerja",
      ket: "Rekap produksi dan pemeliharaan untuk periode serta blok pilihan. Laporan kerja tidak terkunci; pratinjau dan PDF.",
      lencana: { nada: "netral" as const, teks: "Laporan kerja · PDF" },
    },
    {
      href: "/laporan/mingguan",
      judul: "Laporan mingguan",
      ket: "Rekap produksi & penyaluran per minggu dengan snapshot terkunci. Cutoff tanggal aktivitas. PDF & Excel.",
      lencana: { nada: "utama" as const, teks: "PDF · Excel" },
    },
    {
      href: "/laporan/rekonsiliasi",
      judul: "Laporan rekonsiliasi",
      ket: "Seluruh koreksi dan selisih yang belum dijelaskan. Dibaca Manager sebagai kontrol integritas.",
      lencana: selisih.n > 0 ? { nada: "bahaya" as const, teks: `${selisih.n} selisih` } : { nada: "utama" as const, teks: "bersih" },
    },
    // Audit log bersifat internal (PRD §5.2) — tidak ditawarkan ke pemeriksa.
    // Kebutuhan mereka dilayani Laporan Rekonsiliasi di atas.
    ...(sesi.peran === "viewer"
      ? []
      : [
          {
            href: "/laporan/audit",
            judul: "Audit log",
            ket: "Jejak seluruh perubahan data, login, dan pencetakan. Internal.",
            lencana: { nada: "netral" as const, teks: `${angka(jmlKoreksi.n)} koreksi` },
          },
        ]),
  ];

  return (
    <div className="space-y-4">
      <h1 className="text-base font-semibold">Laporan</h1>
      {sesi.peran === "viewer" && (
        <p className="text-xs text-redup">
          Akses baca-saja. Anda dapat melihat laporan tetapi tidak mengubah data.
        </p>
      )}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {KARTU.map((k) => (
          <Kartu key={k.href} judul={k.judul}>
            <p className="mb-3 min-h-[3rem] text-xs text-redup">{k.ket}</p>
            <div className="flex items-center justify-between">
              <Lencana nada={k.lencana.nada}>{k.lencana.teks}</Lencana>
              <TautanTombol href={k.href} varian="biasa">Buka</TautanTombol>
            </div>
          </Kartu>
        ))}
      </div>
    </div>
  );
}
