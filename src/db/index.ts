import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

/**
 * Koneksi database, dibuat SAAT PERTAMA DIPAKAI — bukan saat modul diimpor.
 *
 * Dulu berkas ini memeriksa `DATABASE_URL` dan membuka koneksi di lingkup
 * modul, sehingga sekadar meng-`import` sudah bisa melempar. Itu mematahkan
 * `next build`: pada tahap "Collecting page data" Next mengimpor setiap modul
 * halaman untuk membaca konfigurasinya, dan hampir semua halaman aplikasi ini
 * menarik `db`. Di mesin pengembang hal itu tidak terlihat karena `.env.local`
 * selalu ada; di Coolify berkas env TIDAK ikut ter-clone dari git, jadi build
 * mati dengan pesan yang bahkan tidak sempat tercetak di log:
 *
 *   Collecting page data using 1 worker ...
 *   Error: Failed to collect configuration for /penyaluran/bast/[id]
 *     [cause]: Error: DATABASE_URL belum diisi.
 *
 * Membangun aplikasi memang TIDAK butuh kredensial database — yang butuh
 * hanyalah menjalankannya. Dengan penundaan ini, build berhasil tanpa rahasia
 * apa pun, sementara galat yang sama tetap muncul jelas pada permintaan
 * pertama bila variabelnya memang lupa diisi saat runtime.
 */
const globalForDb = globalThis as unknown as {
  sqlClient?: ReturnType<typeof postgres>;
};

type KlienDrizzle = ReturnType<typeof buatDb>;

function buatDb() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error(
      "DATABASE_URL belum diisi. Salin .env.example menjadi .env.local lalu isi nilainya.",
    );
  }

  /*
   * Koneksi ditahan di globalThis supaya hot reload saat pengembangan tidak
   * membuka koneksi baru setiap kali berkas berubah sampai Postgres kehabisan
   * slot.
   */
  const client = globalForDb.sqlClient ?? postgres(connectionString, { max: 10 });
  if (process.env.NODE_ENV !== "production") {
    globalForDb.sqlClient = client;
  }

  return drizzle(client, { schema });
}

let tersimpan: KlienDrizzle | undefined;

function dapatkanDb(): KlienDrizzle {
  tersimpan ??= buatDb();
  return tersimpan;
}

/**
 * Proksi tipis, supaya seluruh pemanggil tetap menulis `db.select(...)` seperti
 * biasa dan tidak ada satu pun berkas lain yang perlu diubah. Metode diikat ke
 * instans aslinya karena drizzle bergantung pada `this`.
 */
export const db = new Proxy({} as KlienDrizzle, {
  get(_sasaran, kunci, penerima) {
    const nyata = dapatkanDb();
    const nilai = Reflect.get(nyata as object, kunci, penerima);
    return typeof nilai === "function" ? nilai.bind(nyata) : nilai;
  },
  has(_sasaran, kunci) {
    return Reflect.has(dapatkanDb() as object, kunci);
  },
});

export { schema };
