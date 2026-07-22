/**
 * Pemuat variabel lingkungan untuk skrip operasional.
 *
 * Sengaja TIDAK memakai `dotenv`: paket itu devDependency, sehingga tidak ikut
 * ke image produksi. Skrip yang bergantung padanya hanya jalan di laptop
 * pengembang — persis kegagalan yang membuat migrasi tidak bisa dijalankan di
 * server. Node 20.12+ sudah punya `process.loadEnvFile` bawaan.
 *
 * Di Coolify variabel sudah ada di environment, sehingga berkas .env tidak ada
 * dan itu bukan galat.
 */
export function muatEnv() {
  for (const berkas of [".env.local", ".env"]) {
    try {
      process.loadEnvFile(berkas);
    } catch {
      // Berkas tidak ada — normal di produksi.
    }
  }
}

/** Ambil DATABASE_URL atau hentikan dengan pesan yang jelas. */
export function urlDatabase() {
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.error("GAGAL: DATABASE_URL belum diisi.");
    process.exit(1);
  }
  return url;
}

/** Host database, untuk ditampilkan agar operator sadar sedang menyasar mana. */
export function hostDari(url) {
  try {
    return new URL(url).hostname;
  } catch {
    return "(tak terbaca)";
  }
}
