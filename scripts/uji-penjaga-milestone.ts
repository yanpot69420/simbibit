/**
 * Menguji isian WAJIB PER TAHAP pada skema milestone.
 *
 * Sebelum ini penjagaannya hanya atribut `required` di form klien, sementara
 * server menerima apa saja: milestone sambung tanpa satu pun angka tetap
 * tersimpan dan menaikkan status bedeng menjadi "tersambung", padahal komposisi
 * tidak bertambah karena kolom angkanya null.
 *
 * Tidak menyentuh database: seluruh uji di sini murni. `dotenv` tetap dimuat
 * karena `lib/milestone.ts` membangun klien database saat diimpor, sehingga
 * DATABASE_URL harus ADA meski tidak pernah dipakai satu kueri pun.
 *
 *   npx tsx --conditions=react-server scripts/uji-penjaga-milestone.ts
 */

import "dotenv/config";
import { skemaMilestone } from "../src/app/(app)/blok/[id]/[bedengId]/skema-milestone";
import { hariIni } from "../src/lib/utils";
import { bolehMajuTanggalSambung } from "../src/lib/milestone";

let gagal = 0;
const cek = (nama: string, benar: boolean, ket = "") => {
  console.log(`  ${benar ? "OK  " : "GAGAL"} ${nama}${ket ? " — " + ket : ""}`);
  if (!benar) gagal++;
};

const dasar = (p: Record<string, unknown>) => ({
  bedengId: "1",
  tanggalAktivitas: hariIni(),
  ...p,
});

/** Pesan galat pertama, atau null bila lolos. */
function tolak(p: Record<string, unknown>): string | null {
  const h = skemaMilestone.safeParse(dasar(p));
  return h.success ? null : (h.error.issues[0]?.message ?? "(tanpa pesan)");
}

console.log("\nA. Isian wajib per tahap");
const wajib: [string, Record<string, unknown>, string][] = [
  ["semai tanpa jumlah", { tahap: "semai" }, "Jumlah disemai"],
  ["kesiapan tanpa jumlah siap", { tahap: "kesiapan_batang_bawah" }, "Jumlah siap sambung"],
  ["sambung tanpa jumlah disambung", { tahap: "sambung", klonEntresId: "2" }, "Jumlah disambung"],
  ["sambung tanpa klon entres", { tahap: "sambung", jumlahDisambung: "100" }, "Klon entres"],
  ["monitoring tanpa jumlah berhasil", { tahap: "monitoring" }, "Jumlah berhasil"],
  ["seleksi tanpa jumlah layak", { tahap: "seleksi" }, "Jumlah layak salur"],
];
for (const [nama, isian, harus] of wajib) {
  const pesan = tolak(isian);
  cek(nama + " ditolak", pesan !== null && pesan.includes(harus), pesan ?? "MALAH LOLOS");
}

console.log("\nB. Isian lengkap tetap lolos");
const lolos: [string, Record<string, unknown>][] = [
  ["semai", { tahap: "semai", jumlahMasuk: "5000" }],
  ["kesiapan", { tahap: "kesiapan_batang_bawah", jumlahSiap: "4800" }],
  ["sambung", { tahap: "sambung", jumlahDisambung: "4700", klonEntresId: "2" }],
  ["monitoring", { tahap: "monitoring", jumlahBerhasil: "4400" }],
  ["seleksi", { tahap: "seleksi", jumlahLayak: "4200" }],
];
for (const [nama, isian] of lolos) {
  const pesan = tolak(isian);
  cek(nama + " lolos", pesan === null, pesan ?? "");
}

console.log("\nC. Nol adalah angka yang sah, bukan 'kosong'");
// Bedeng yang seluruh sambungannya gagal WAJIB bisa dicatat 0 — memaksanya
// kosong akan mendorong operator menuliskan angka karangan (PRD §7.2).
cek("monitoring berhasil = 0 lolos", tolak({ tahap: "monitoring", jumlahBerhasil: "0" }) === null);
cek("sambung disambung = 0 lolos",
  tolak({ tahap: "sambung", jumlahDisambung: "0", klonEntresId: "2" }) === null);

console.log("\nD. Penjagaan lama tidak ikut rusak");
cek(
  "tanggal masa depan ditolak",
  (tolak({ tahap: "semai", jumlahMasuk: "10", tanggalAktivitas: "2999-01-01" }) ?? "").includes(
    "masa depan",
  ),
);
cek(
  "tanggal tidak nyata ditolak",
  (tolak({ tahap: "semai", jumlahMasuk: "10", tanggalAktivitas: "2026-02-31" }) ?? "").includes(
    "nyata",
  ),
);
cek(
  "jumlah di atas batas wajar ditolak",
  (tolak({ tahap: "semai", jumlahMasuk: "999999" }) ?? "").includes("batas wajar"),
);
cek(
  "tanggal mulai sambung setelah tanggal aktivitas ditolak",
  (
    tolak({
      tahap: "sambung",
      jumlahDisambung: "10",
      klonEntresId: "2",
      tanggalMulaiSambung: hariIni(),
      tanggalAktivitas: "2026-01-01",
    }) ?? ""
  ).includes("Tanggal mulai sambung"),
);

console.log("\nE. Tanggal sambung bedeng hanya boleh maju");
/*
 * Aturan ini dipakai BERSAMA oleh jalur form dan jalur import riwayat. Ia
 * sempat ditulis dua kali dan salinan yang kedua tertinggal: import
 * menjaganya, form menimpa tanpa syarat — sehingga catatan sambung susulan
 * yang lebih tua menarik tanggal sambung ke belakang dan memunculkan
 * tunggakan monitoring palsu berbulan-bulan.
 */
cek("bedeng belum bertanggal -> boleh diisi", bolehMajuTanggalSambung(null, "2026-08-18"));
cek("tanggal lebih baru -> boleh maju", bolehMajuTanggalSambung("2026-08-18", "2026-08-25"));
cek("tanggal lebih tua -> DITAHAN", !bolehMajuTanggalSambung("2026-08-18", "2026-06-01"));
cek("tanggal sama -> DITAHAN", !bolehMajuTanggalSambung("2026-08-18", "2026-08-18"));
cek("mundur satu hari -> DITAHAN", !bolehMajuTanggalSambung("2026-08-18", "2026-08-17"));
cek("lintas tahun tetap benar", bolehMajuTanggalSambung("2026-12-31", "2027-01-01"));

console.log(gagal === 0 ? "\nSEMUA LULUS.\n" : `\n${gagal} GAGAL.\n`);
process.exit(gagal === 0 ? 0 : 1);
