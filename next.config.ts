import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Diperlukan agar Dockerfile bisa menyalin .next/standalone.
  output: "standalone",
  // Puppeteer tidak boleh ikut di-bundle; ia memanggil Chromium sistem saat runtime.
  serverExternalPackages: ["puppeteer", "exceljs"],
};

export default nextConfig;
