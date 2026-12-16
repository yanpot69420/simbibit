/** Server uji manual: hanya database sandbox loopback yang sudah disiapkan. */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import postgres from "postgres";

process.loadEnvFile(".env.local");
const url = new URL(process.env.DATABASE_URL);
assert.equal(url.hostname, "127.0.0.1", "Sandbox hanya boleh memakai PostgreSQL lokal");
assert.equal(url.port, "5433");
url.pathname = "/simbibit_uji_fitur_manual";
const sql = postgres(url.toString(), { max: 1 });
try {
  const [r] = await sql`select current_database() nama`;
  assert.equal(r.nama, "simbibit_uji_fitur_manual");
} finally { await sql.end(); }
console.log("SANDBOX UJI MANUAL — salinan data, bukan database dev utama. Buka http://localhost:3001");
const child = spawn("npm", ["run", "start", "--", "--hostname", "127.0.0.1", "--port", "3001"], {
  env: { ...process.env, DATABASE_URL: url.toString(), LINGKUNGAN: "pengembangan", NEXT_TELEMETRY_DISABLED: "1" },
  stdio: "inherit",
});
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => child.kill(signal));
child.once("error", () => { console.error("Server sandbox tidak dapat dijalankan."); process.exitCode = 1; });
child.once("exit", (code, signal) => process.exit(code ?? (signal ? 1 : 0)));
