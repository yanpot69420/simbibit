import { NextResponse } from "next/server";
import { db } from "@/db";
import { sql } from "drizzle-orm";

/**
 * Health check untuk Coolify.
 *
 * SENGAJA memeriksa database, bukan sekadar "proses hidup". Container yang
 * menyala tetapi tidak bisa menjangkau Postgres akan gagal di setiap halaman —
 * dan tanpa pemeriksaan ini, deploy yang rusak seperti itu tampak "berhasil".
 *
 * Tanpa autentikasi (dikecualikan di proxy.ts) karena prober Coolify tidak
 * membawa sesi. Karena itu jawabannya sengaja miskin informasi: tidak ada versi,
 * nama host, atau detail galat yang bisa dipakai orang luar untuk mengintip.
 */
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await db.execute(sql`select 1`);
    return NextResponse.json(
      { status: "sehat" },
      { status: 200, headers: { "cache-control": "no-store" } },
    );
  } catch {
    // Detail galat hanya ke log server, tidak ke pemanggil.
    console.error("Health check gagal: database tidak terjangkau.");
    return NextResponse.json(
      { status: "gagal" },
      { status: 503, headers: { "cache-control": "no-store" } },
    );
  }
}
