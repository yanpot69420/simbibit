/**
 * Uji periode & nomor laporan mingguan — tanpa database.
 *
 *   npx tsx --conditions=react-server scripts/uji-periode-laporan.ts
 *
 * Yang dijaga di sini: satu pekan ISO hanya boleh punya SATU periode laporan.
 * Sebelum `periodeLaporan` ada, pemilih tanggal di layar menerima rentang bebas
 * sementara kunci snapshot cuma nomor pekan, sehingga 10–12 Agustus dan
 * 10–16 Agustus menabrak kunci `LM-2026-W33` yang sama — yang kedua menerima
 * angka beku milik yang pertama. Uji ini gagal bila jalur itu terbuka lagi.
 */
// Modul laporan mengimpor `db`, yang menuntut DATABASE_URL ada saat dimuat.
// Tidak ada kueri yang dijalankan di sini — koneksinya lazy.
import "dotenv/config";
import {
  nomorLaporanMingguan,
  periodeLaporan,
} from "../src/lib/laporan-mingguan";

let gagal = 0;
function periksa(nama: string, syarat: boolean, detail = "") {
  if (syarat) {
    console.log(`  ok   ${nama}`);
  } else {
    gagal++;
    console.log(`  GAGAL ${nama}${detail ? ` — ${detail}` : ""}`);
  }
}

function tambahHari(iso: string, n: number): string {
  const d = new Date(iso + "T00:00:00");
  d.setDate(d.getDate() + n);
  const p = (x: number) => String(x).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

function main() {
  console.log("1. Setiap hari dalam satu pekan menghasilkan periode yang sama");
  // 2026-08-10 adalah hari Senin.
  const senin = "2026-08-10";
  const acuan = periodeLaporan(senin);
  periksa(
    `Senin ${senin} -> ${acuan.mulai}..${acuan.selesai}`,
    acuan.mulai === "2026-08-10" && acuan.selesai === "2026-08-16",
    `${acuan.mulai}..${acuan.selesai}`,
  );
  for (let i = 1; i < 7; i++) {
    const hari = tambahHari(senin, i);
    const p = periodeLaporan(hari);
    periksa(
      `${hari} dijepit ke pekan yang sama`,
      p.mulai === acuan.mulai && p.selesai === acuan.selesai,
      `${p.mulai}..${p.selesai}`,
    );
  }

  console.log("\n2. Nomor pekan dan periode selalu sepasang");
  // Inti bug lama: nomor sama, periode berbeda. Setelah dijepit, nomor yang
  // sama WAJIB berarti periode yang sama.
  const nomorAcuan = nomorLaporanMingguan(acuan.selesai);
  for (let i = 0; i < 7; i++) {
    const hari = tambahHari(senin, i);
    const p = periodeLaporan(hari);
    const n = nomorLaporanMingguan(p.selesai);
    periksa(
      `${hari} -> ${n} dengan periode ${p.mulai}..${p.selesai}`,
      n === nomorAcuan && p.selesai === acuan.selesai,
      `${n} / ${p.mulai}..${p.selesai}`,
    );
  }

  console.log("\n3. Pekan berbeda tetap bernomor berbeda");
  const pekanLalu = periodeLaporan(tambahHari(senin, -7));
  const pekanDepan = periodeLaporan(tambahHari(senin, 7));
  periksa(
    "pekan lalu != pekan ini",
    nomorLaporanMingguan(pekanLalu.selesai) !== nomorAcuan,
  );
  periksa(
    "pekan depan != pekan ini",
    nomorLaporanMingguan(pekanDepan.selesai) !== nomorAcuan,
  );
  periksa(
    "pekan lalu bersambung dengan pekan ini",
    tambahHari(pekanLalu.selesai, 1) === acuan.mulai,
    `${pekanLalu.selesai} + 1 hari != ${acuan.mulai}`,
  );

  console.log("\n4. Batas tahun (pekan ISO melintasi Desember–Januari)");
  // 2026-12-31 jatuh hari Kamis; pekannya membentang ke 2027-01-03.
  const akhirTahun = periodeLaporan("2026-12-31");
  const awalTahun = periodeLaporan("2027-01-01");
  periksa(
    "31 Des 2026 dan 1 Jan 2027 satu pekan yang sama",
    akhirTahun.mulai === awalTahun.mulai &&
      akhirTahun.selesai === awalTahun.selesai,
    `${akhirTahun.mulai}..${akhirTahun.selesai} vs ${awalTahun.mulai}..${awalTahun.selesai}`,
  );
  periksa(
    "keduanya bernomor sama",
    nomorLaporanMingguan(akhirTahun.selesai) ===
      nomorLaporanMingguan(awalTahun.selesai),
    `${nomorLaporanMingguan(akhirTahun.selesai)} vs ${nomorLaporanMingguan(awalTahun.selesai)}`,
  );

  console.log("\n5. Masukan tidak sah jatuh ke pekan berjalan, bukan galat");
  const kosong = periodeLaporan();
  periksa("tanpa argumen menghasilkan periode", Boolean(kosong.mulai && kosong.selesai));
  periksa(
    "string ngawur diperlakukan sama dengan tanpa argumen",
    periodeLaporan("bukan-tanggal").mulai === kosong.mulai,
  );
  periksa("null diperlakukan sama", periodeLaporan(null).mulai === kosong.mulai);

  console.log(
    `\n${gagal === 0 ? "SEMUA LULUS" : `${gagal} PERIKSAAN GAGAL`}`,
  );
  if (gagal > 0) process.exitCode = 1;
}

main();
