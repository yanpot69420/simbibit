import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Diperlukan agar Dockerfile bisa menyalin .next/standalone.
  output: "standalone",
  // Puppeteer tidak boleh ikut di-bundle; ia memanggil Chromium sistem saat
  // runtime. drizzle-orm + postgres dieksternalkan supaya resolusi runtime-nya
  // lewat node_modules — Dockerfile menimpa keduanya dengan paket UTUH dari
  // stage deps karena tracer standalone hanya menyalin berkas yang di-import
  // aplikasi (migrator yang dibutuhkan scripts/migrate.mjs tidak ikut).
  serverExternalPackages: ["puppeteer", "exceljs", "drizzle-orm", "postgres"],
  // Aplikasi tidak memakai next/image (foto disajikan lewat route /foto yang
  // bersesi). Matikan optimizer agar endpoint publik /_next/image beserta
  // sharp/libvips (CVE terbuka) tidak menjadi permukaan serangan menganggur.
  images: { unoptimized: true },
  experimental: {
    serverActions: {
      // Bawaan 1 MB terlalu kecil untuk unggah foto milestone:
      // maksimal 6 foto × 5 MB (lihat src/lib/foto.ts) + isian form.
      bodySizeLimit: "32mb",
    },
  },
};

export default nextConfig;
