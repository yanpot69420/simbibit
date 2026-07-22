import { wajibBisaTulis } from "@/lib/guard";
import { db } from "@/db";
import { auditLog, users } from "@/db/schema";
import { desc, eq } from "drizzle-orm";
import { Kartu, Kosong, Lencana, Tabel, Td, Th, TautanTombol } from "@/components/ui";

export const metadata = { title: "Audit log — SIMBIBIT" };

const NADA: Record<string, "netral" | "utama" | "bahaya" | "ingat"> = {
  buat: "utama", ubah: "netral", hapus: "bahaya", koreksi: "ingat",
  login: "netral", logout: "netral", cetak: "netral", ekspor: "netral", impor: "utama",
};

export default async function AuditLogPage() {
  /**
   * Audit log dibatasi admin & operator — TIDAK untuk pemeriksa.
   *
   * PRD §5.2 menyebutnya "audit log internal", dan isinya memang bersifat
   * operasional: nama penginput, waktu login/logout, tiap tindakan siapa.
   * Menampilkannya ke pihak luar berarti memantau jam kerja operator tanpa
   * menambah nilai pemeriksaan.
   *
   * Kebutuhan sah pemeriksa — melihat setiap koreksi beserta alasannya dan
   * selisih yang belum dijelaskan — sudah dilayani penuh oleh Laporan
   * Rekonsiliasi, yang tetap terbuka untuk mereka.
   */
  await wajibBisaTulis();

  const baris = await db
    .select({
      id: auditLog.id,
      aksi: auditLog.aksi,
      tabel: auditLog.tabel,
      ringkasan: auditLog.ringkasan,
      waktu: auditLog.createdAt,
      oleh: users.nama,
    })
    .from(auditLog)
    .leftJoin(users, eq(users.id, auditLog.userId))
    .orderBy(desc(auditLog.createdAt))
    .limit(300);

  return (
    <div className="space-y-4">
      <div>
        <TautanTombol href="/laporan" varian="halus" className="mb-1 text-xs">← Laporan</TautanTombol>
        <h1 className="text-base font-semibold">Audit log</h1>
        <p className="text-xs text-redup">
          300 peristiwa terakhir. Operator selalu tercatat sebagai penginput,
          meski tidak muncul di laporan resmi.
        </p>
      </div>

      <Kartu>
        {baris.length === 0 ? (
          <Kosong>Belum ada aktivitas tercatat.</Kosong>
        ) : (
          <Tabel>
            <thead>
              <tr>
                <Th>Waktu</Th>
                <Th>Aksi</Th>
                <Th>Ringkasan</Th>
                <Th>Oleh</Th>
              </tr>
            </thead>
            <tbody>
              {baris.map((b) => (
                <tr key={b.id}>
                  <Td className="whitespace-nowrap text-redup">
                    {b.waktu.toLocaleString("id-ID", { dateStyle: "short", timeStyle: "short" })}
                  </Td>
                  <Td><Lencana nada={NADA[b.aksi] ?? "netral"}>{b.aksi}</Lencana></Td>
                  <Td>{b.ringkasan ?? b.tabel ?? "—"}</Td>
                  <Td className="text-redup">{b.oleh ?? "—"}</Td>
                </tr>
              ))}
            </tbody>
          </Tabel>
        )}
      </Kartu>
    </div>
  );
}
