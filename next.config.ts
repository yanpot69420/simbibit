import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Diperlukan agar Dockerfile bisa menyalin .next/standalone.
  output: "standalone",
  // Puppeteer tidak boleh ikut di-bundle; ia memanggil Chromium sistem saat runtime.
  serverExternalPackages: ["puppeteer", "exceljs"],
  experimental: {
    serverActions: {
      // Bawaan 1 MB terlalu kecil untuk unggah foto milestone:
      // maksimal 6 foto × 5 MB (lihat src/lib/foto.ts) + isian form.
      bodySizeLimit: "32mb",
    },
  },
};

export default nextConfig;
