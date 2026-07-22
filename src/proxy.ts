/**
 * Proxy — sejak Next.js 16 menggantikan konvensi `middleware`.
 *
 * Perannya hanya pemeriksaan OPTIMISTIS: ada cookie sesi atau tidak, supaya
 * pengunjung yang belum masuk tidak melihat kerangka halaman berkedip sebelum
 * dialihkan. Otorisasi sungguhan (peran, kepemilikan data) dikerjakan di
 * `src/lib/guard.ts` pada setiap page dan server action.
 */

import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

const NAMA_COOKIE = "simbibit_sesi";

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const punyaCookie = request.cookies.has(NAMA_COOKIE);

  // Health check harus terjangkau tanpa sesi: prober Coolify tidak membawa
  // cookie, dan bila dialihkan ke /login ia akan selalu menerima 307 sehingga
  // container yang database-nya mati tetap dianggap sehat.
  if (pathname === "/sehat") return NextResponse.next();

  if (pathname === "/login") {
    if (punyaCookie) {
      return NextResponse.redirect(new URL("/", request.url));
    }
    return NextResponse.next();
  }

  if (!punyaCookie) {
    const url = new URL("/login", request.url);
    // Simpan tujuan asal agar pengguna kembali ke sana setelah masuk.
    if (pathname !== "/") url.searchParams.set("lanjut", pathname);
    return NextResponse.redirect(url);
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    /*
     * Semua rute kecuali aset statis dan berkas publik.
     * Rute cetak PDF sengaja ikut dilindungi.
     */
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
