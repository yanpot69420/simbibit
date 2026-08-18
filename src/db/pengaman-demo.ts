/**
 * Pengaman bersama untuk skrip yang menulis DATA KARANGAN ke database.
 *
 * Peringatan di komentar bukan pengaman. Sekali produksi dan staging berdiri
 * berdampingan, dua terminal terlihat sama dan satu salah ketik cukup untuk
 * menaruh BAST karangan berstatus "terbit" di antara dokumen sungguhan — dan
 * BAST terbit ikut terhitung sebagai realisasi penyaluran di laporan ke PPK.
 * Karena itu skrip demo menolak jalan kecuali izinnya diberikan secara sadar.
 *
 * Dua lapis, sengaja:
 *  1. `NODE_ENV=production` menolak tanpa jalan keluar apa pun.
 *  2. Host non-lokal menolak kecuali disetujui terpisah — salah sasaran yang
 *     paling mungkin adalah DATABASE_URL yang masih menunjuk server produksi.
 */

type OpsiIzin = {
  /** Judul yang tampil pada kotak penolakan. */
  judul: string;
  /** Apa yang akan dilakukan skrip ini bila diteruskan. */
  bahaya: string;
  /** Nama variabel lingkungan pemberi izin, mis. `IZINKAN_SEED_DEMO`. */
  envIzin: string;
  /** Perintah lengkap yang harus diketik pengguna, ditampilkan apa adanya. */
  perintah: string;
};

const HOST_LOKAL = ["localhost", "127.0.0.1", "::1", "db", "simbibit-db"];

export function periksaIzinDemo(url: string, opsi: OpsiIzin): void {
  const tolak = (pesan: string): never => {
    const garis = "═".repeat(54);
    console.error(`\n╔${garis}╗`);
    console.error(`║  DIBATALKAN — ${opsi.judul}`);
    console.error(`╚${garis}╝`);
    console.error(pesan + "\n");
    process.exit(1);
  };

  if (process.env.NODE_ENV === "production") {
    tolak(
      "NODE_ENV=production.\n" +
        `${opsi.bahaya}\n` +
        "Skrip ini tidak boleh menyentuh produksi dalam keadaan apa pun.",
    );
  }

  if (process.env[opsi.envIzin] !== "ya") {
    tolak(
      `Izin belum diberikan.\n\n${opsi.bahaya}\n\n` +
        "Bila ini memang database pengembangan/staging, jalankan:\n" +
        `  ${opsi.perintah}`,
    );
  }

  const host = (() => {
    try {
      return new URL(url).hostname;
    } catch {
      return "";
    }
  })();

  const envRemote = `${opsi.envIzin}_REMOTE`;
  if (!HOST_LOKAL.includes(host) && process.env[envRemote] !== "ya") {
    tolak(
      `Database yang dituju BUKAN lokal (host: ${host}).\n` +
        "Ini biasanya tanda DATABASE_URL menunjuk ke server produksi.\n\n" +
        "Bila host itu memang staging dan Anda yakin, tambahkan:\n" +
        `  ${envRemote}=ya`,
    );
  }

  console.log(`Izin diberikan. Target: ${host || "(host tak terbaca)"}`);
}
