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
    /*
     * Cookie yang ADA belum tentu cookie yang BERLAKU: tanda tangannya bisa
     * tidak sah setelah AUTH_SECRET dirotasi (prosedur darurat di Runbook §2),
     * tokennya bisa kedaluwarsa, atau akunnya dinonaktifkan admin. Dalam semua
     * keadaan itu `guard.ts` menolak sesi lalu mengalihkan ke sini sambil
     * menyalakan penanda `?sesi=habis`.
     *
     * Tanpa pengecualian di bawah, cookie basi membuat /login memantul ke /
     * dan / memantul balik ke /login — gelung tak berujung yang justru terpicu
     * oleh prosedur pemulihan yang dianjurkan Runbook. Cookie-nya sekalian
     * dibuang di sini supaya keadaan itu tidak bertahan ke permintaan
     * berikutnya; proxy tidak bisa memeriksa keabsahannya, tetapi guard sudah
     * memastikannya tidak berlaku sebelum mengalihkan ke sini.
     */
    if (request.nextUrl.searchParams.has("sesi")) {
      const jawab = NextResponse.next();
      if (punyaCookie) jawab.cookies.delete(NAMA_COOKIE);
      return jawab;
    }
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
