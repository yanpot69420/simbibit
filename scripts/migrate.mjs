/**
 * Jalankan migrasi database.
 *
 *   node scripts/migrate.mjs
 *
 * Menggantikan `drizzle-kit migrate`. Alasannya penting: drizzle-kit adalah
 * devDependency dan TIDAK ikut ke image produksi (output `standalone` Next.js
 * hanya memuat dependency produksi). Perintah lama terlihat tersedia karena
 * package.json tetap mencantumkan script-nya, lalu gagal dengan
 * "drizzle-kit: not found" — tepat pada saat skema produksi harus dibuat.
 *
 * Skrip ini hanya memakai `drizzle-orm` + `postgres`, keduanya dependency
 * produksi, dan membaca folder `drizzle/` yang memang sudah disalin ke image.
 */

import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";
import { muatEnv, urlDatabase, hostDari } from "./lingkungan.mjs";

muatEnv();
const url = urlDatabase();

// max:1 — migrasi harus berurutan pada satu koneksi.
const client = postgres(url, { max: 1 });
const db = drizzle(client);

console.log(`Migrasi database di ${hostDari(url)}…`);

try {
  await migrate(db, { migrationsFolder: "drizzle" });
  console.log("Selesai. Skema sudah mutakhir.");
} catch (e) {
  console.error("\nGAGAL menjalankan migrasi:");
  console.error(e instanceof Error ? e.message : e);
  process.exitCode = 1;
} finally {
  await client.end();
}
