import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "SIMBIBIT — Persemaian Kakao Sambung Pucuk",
  description:
    "Sistem Informasi Manajemen Persemaian Benih Kakao Sambung Pucuk",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="id" className="h-full antialiased">
      <body className="min-h-full">{children}</body>
    </html>
  );
}
