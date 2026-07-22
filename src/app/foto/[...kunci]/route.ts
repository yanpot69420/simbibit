import { NextResponse } from "next/server";
import { wajibSesi } from "@/lib/guard";
import { bacaFoto } from "@/lib/foto";

/**
 * Sajikan foto dokumentasi dari object storage.
 * Bucket privat; route inilah satu-satunya pintu, dan ia menuntut sesi.
 */
export async function GET(
  _request: Request,
  // params asinkron sejak Next 16.
  { params }: { params: Promise<{ kunci: string[] }> },
) {
  await wajibSesi();
  const { kunci } = await params;

  const foto = await bacaFoto(kunci.join("/"));
  if (!foto) return new NextResponse("Foto tidak ditemukan", { status: 404 });

  return new NextResponse(foto.body, {
    headers: {
      "content-type": foto.tipe,
      ...(foto.ukuran ? { "content-length": String(foto.ukuran) } : {}),
      // Kunci objek unik selamanya, jadi boleh di-cache lama oleh browser.
      "cache-control": "private, max-age=31536000, immutable",
    },
  });
}
