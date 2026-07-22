/**
 * Penyimpanan foto dokumentasi di object storage S3-compatible.
 *
 * Produksi memakai Cloudflare R2 (lihat Runbook §Object storage); pengembangan
 * lokal memakai MinIO dari docker-compose. Keduanya dibicarakan lewat protokol
 * S3 yang sama, jadi kode ini tidak peduli penyedianya — cukup 4 variabel env.
 *
 * Bucket sengaja privat: berkas tidak pernah diakses langsung dari internet,
 * melainkan dialirkan lewat route /foto/[...kunci] yang memeriksa sesi. Yang
 * disimpan di kolom `foto_urls` adalah KUNCI objek (mis. "catatan/12/xxx.jpg"),
 * bukan URL penuh — supaya pindah penyedia tidak perlu migrasi data.
 */

import "server-only";
import {
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { MAKS_FOTO, MAKS_UKURAN, TIPE_BOLEH } from "./foto-batas";

/** Kunci objek yang kita terbitkan sendiri: huruf/angka/garis/titik, tanpa "..". */
const POLA_KUNCI = /^[a-z0-9/_-]+\.(jpg|png|webp)$/;

export function fotoAktif(): boolean {
  return Boolean(
    process.env.S3_ENDPOINT &&
      process.env.S3_BUCKET &&
      process.env.S3_ACCESS_KEY_ID &&
      process.env.S3_SECRET_ACCESS_KEY,
  );
}

let klien: S3Client | null = null;

function s3(): S3Client {
  if (!klien) {
    klien = new S3Client({
      endpoint: process.env.S3_ENDPOINT,
      region: process.env.S3_REGION || "auto",
      credentials: {
        accessKeyId: process.env.S3_ACCESS_KEY_ID!,
        secretAccessKey: process.env.S3_SECRET_ACCESS_KEY!,
      },
      // MinIO tidak paham virtual-host style; R2 menerima keduanya.
      forcePathStyle: true,
    });
  }
  return klien;
}

/**
 * Ambil berkas foto dari FormData (field "foto"), validasi, lalu unggah.
 * Mengembalikan daftar kunci objek untuk disimpan di `foto_urls`.
 * Melempar Error berpesan Indonesia bila ada berkas yang tidak sah.
 */
export async function unggahFotoDariForm(
  formData: FormData,
  awalan: string,
): Promise<string[]> {
  const berkas = formData
    .getAll("foto")
    .filter((f): f is File => f instanceof File && f.size > 0);
  if (berkas.length === 0) return [];

  if (!fotoAktif()) {
    throw new Error("Penyimpanan foto belum dikonfigurasi (variabel S3_*).");
  }
  if (berkas.length > MAKS_FOTO) {
    throw new Error(`Maksimal ${MAKS_FOTO} foto per catatan.`);
  }

  const unggahan: { kunci: string; buf: Uint8Array; tipe: string }[] = [];
  for (const f of berkas) {
    const ext = TIPE_BOLEH[f.type];
    if (!ext) {
      throw new Error(
        `Berkas "${f.name}" bukan JPEG/PNG/WebP. Format lain (mis. HEIC) belum didukung.`,
      );
    }
    if (f.size > MAKS_UKURAN) {
      throw new Error(
        `Berkas "${f.name}" melebihi ${Math.round(MAKS_UKURAN / 1024 / 1024)} MB.`,
      );
    }
    const acak = crypto.randomUUID().slice(0, 8);
    unggahan.push({
      kunci: `${awalan}/${Date.now()}-${acak}.${ext}`,
      buf: new Uint8Array(await f.arrayBuffer()),
      tipe: f.type,
    });
  }

  // Unggah setelah semua tervalidasi, agar tidak ada unggahan setengah jalan
  // karena berkas ke-3 ternyata ditolak.
  for (const u of unggahan) {
    await s3().send(
      new PutObjectCommand({
        Bucket: process.env.S3_BUCKET,
        Key: u.kunci,
        Body: u.buf,
        ContentType: u.tipe,
      }),
    );
  }
  return unggahan.map((u) => u.kunci);
}

/** Alirkan satu objek foto; null bila kunci tidak sah atau objek tidak ada. */
export async function bacaFoto(kunci: string): Promise<{
  body: ReadableStream;
  tipe: string;
  ukuran: number | undefined;
} | null> {
  if (!fotoAktif() || !POLA_KUNCI.test(kunci)) return null;
  try {
    const res = await s3().send(
      new GetObjectCommand({ Bucket: process.env.S3_BUCKET, Key: kunci }),
    );
    if (!res.Body) return null;
    return {
      body: res.Body.transformToWebStream(),
      tipe: res.ContentType ?? "image/jpeg",
      ukuran: res.ContentLength,
    };
  } catch {
    return null;
  }
}
