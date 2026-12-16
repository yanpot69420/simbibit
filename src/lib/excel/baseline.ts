import "server-only";
import ExcelJS from "exceljs";
import { MAKS_JUMLAH, alasanTanggalTidakSah } from "@/lib/validasi";

/**
 * Kolom template import baseline bedeng. Urutan menentukan urutan kolom Excel.
 *
 * Kolom TANGGAL dibaca menurut STATUS baris itu, bukan selalu sebagai tanggal
 * sambung. Baris pra-sambung (semai, pemeliharaan awal, siap sambung) memberi
 * tanggal SEMAI; baris tersambung ke atas memberi tanggal SAMBUNG SELESAI.
 * Satu kolom cukup karena tiap tahap hanya punya satu tanggal yang relevan,
 * dan statusnya ada di baris yang sama sehingga artinya tidak pernah ambigu.
 *
 * Sebelumnya kolom ini selalu ditulis ke `bedeng.tanggalSambungSelesai`, jadi
 * mengimpor data semai menandai ratusan bedeng "sudah selesai disambung" pada
 * tanggal semainya — salah di layar, dan menyesatkan begitu statusnya benar-
 * benar naik ke tersambung, karena jendela monitoring H+14 dihitung dari sana.
 */
export const KOLOM_BASELINE = [
  { kunci: "blok", judul: "Blok", contoh: "A", lebar: 8 },
  { kunci: "nomor", judul: "No. Bedeng", contoh: "01", lebar: 12 },
  { kunci: "klon", judul: "Klon Entres", contoh: "MCC 02", lebar: 16 },
  { kunci: "status", judul: "Status", contoh: "tersambung", lebar: 20 },
  { kunci: "jumlah", judul: "Jumlah Bibit", contoh: 6600, lebar: 14 },
  { kunci: "tanggal", judul: "Tanggal (YYYY-MM-DD)", contoh: "2026-08-10", lebar: 22 },
] as const;

/**
 * Penanda kepemilikan baris `catatan_tahap` yang ditulis import baseline.
 *
 * Tinggal di sini, bukan di actions.ts, karena modul bertanda "use server"
 * hanya boleh mengekspor fungsi async — konstanta yang diekspor dari sana
 * tidak pernah sampai ke pemakainya. Alasan yang sama dengan
 * `master/pengaturan/kunci.ts`.
 *
 * Gunanya: penghapusan saat import baseline diulang hanya menyentuh potret
 * milik fitur itu, bukan riwayat yang ditulis Import riwayat milestone.
 * Kolom `nomorForm` kosong pada potret baseline (tidak ada form kertasnya),
 * jadi memakainya tidak menutupi informasi apa pun.
 */
export const PENANDA_IMPORT_BASELINE = "(import baseline)";

/**
 * Catatan yang SELALU ditulis import baseline pada potretnya, sejak sebelum
 * penanda `nomorForm` ada.
 *
 * Dipakai untuk mengenali BARIS WARISAN: potret yang ditulis versi lama
 * ber-`nomorForm` kosong, sehingga penghapusan yang hanya mencari penanda akan
 * melewatinya — dan import ulang menumpuk alih-alih menimpa. Teks ini tidak
 * dipakai penulis lain, jadi ia penanda yang cukup untuk baris lama.
 */
export const CATATAN_IMPORT_BASELINE =
  "Entri baseline (produksi berjalan sebelum sistem).";

export const STATUS_VALID = [
  "kosong", "semai", "pemeliharaan_awal", "siap_sambung",
  "tersambung", "pemeliharaan_pasca", "seleksi", "siap_salur", "tersalur",
] as const;

export type StatusBedeng = (typeof STATUS_VALID)[number];

/** Buat workbook template dengan header, contoh satu baris, dan sheet acuan status. */
export async function bangunTemplate(): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "SIMBIBIT";
  const ws = wb.addWorksheet("Baseline Bedeng");

  ws.columns = KOLOM_BASELINE.map((k) => ({
    header: k.judul,
    key: k.kunci,
    width: k.lebar,
  }));
  ws.getRow(1).font = { bold: true };
  ws.getRow(1).fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FFE5E5E5" },
  };

  // Satu baris contoh, ditandai agar operator tahu itu bukan data asli.
  ws.addRow({
    blok: "A", nomor: "01", klon: "MCC 02",
    status: "tersambung", jumlah: 6600, tanggal: "2026-08-10",
  });
  ws.getRow(2).font = { italic: true, color: { argb: "FF888888" } };

  const ref = wb.addWorksheet("Acuan Status");
  ref.addRow(["Nilai status yang valid:"]);
  STATUS_VALID.forEach((s) => ref.addRow([s]));
  ref.addRow([]);
  ref.addRow([]);
  ref.addRow(["Kolom Klon Entres: isi klon entres untuk bedeng yang disambung. Untuk bedeng"]);
  ref.addRow(["SEEDLING (tidak disambung) isi varietas batang bawahnya, mis. F1 Hybrida."]);
  ref.addRow([]);
  ref.addRow(["Arti kolom Tanggal mengikuti Status baris itu:"]);
  ref.addRow(["  kosong / semai / pemeliharaan_awal / siap_sambung  ->  tanggal SEMAI"]);
  ref.addRow(["  tersambung / pemeliharaan_pasca / seleksi / siap_salur / tersalur  ->  tanggal SAMBUNG selesai"]);
  ref.addRow([]);
  ref.addRow(["Baris berstatus semai yang tanggal & jumlahnya diisi akan mengisi jumlah"]);
  ref.addRow(["awal semai pada batch, sehingga Survival Rate bedeng itu bisa dihitung."]);
  ref.addRow(["Status pra-sambung LAIN (pemeliharaan_awal, siap_sambung) hanya mengisi"]);
  ref.addRow(["tanggal semai: jumlahnya di sana adalah populasi saat ini, bukan jumlah"]);
  ref.addRow(["yang dulu disemai, sehingga memakainya membuat Survival Rate palsu 100%."]);
  ref.addRow([]);
  ref.addRow(["Catatan: baris contoh (miring) boleh dihapus. Klon & tanggal boleh dikosongkan."]);

  const buf = await wb.xlsx.writeBuffer();
  return Buffer.from(buf);
}

export type BarisBaseline = {
  baris: number;
  blok: string;
  nomor: string;
  klon: string | null;
  status: string;
  jumlah: number | null;
  tanggal: string | null;
};

export type HasilParse = {
  valid: BarisBaseline[];
  galat: { baris: number; pesan: string }[];
};

function normalTanggal(v: unknown): string | null {
  if (v === null || v === undefined || v === "") return null;
  // Di SINI toISOString memang yang benar, berbeda dari tempat lain di kode
  // ini: ExcelJS mengembalikan sel bertipe tanggal sebagai tengah malam UTC,
  // jadi membacanya sebagai waktu setempat justru menggeser tanggalnya.
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  const s = String(v).trim();
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : null;
}

/** Baca dan validasi format tiap baris. Pencocokan ke DB dilakukan pemanggil. */
export async function parseBaseline(buffer: Buffer): Promise<HasilParse> {
  const wb = new ExcelJS.Workbook();
  // Cast melalui unknown: definisi Buffer @types/node dan yang diharapkan
  // ExcelJS berbeda struktur (maxByteLength dll), tetapi setara saat runtime.
  await wb.xlsx.load(buffer as unknown as ArrayBuffer);
  const ws = wb.getWorksheet("Baseline Bedeng") ?? wb.worksheets[0];

  const valid: BarisBaseline[] = [];
  const galat: { baris: number; pesan: string }[] = [];
  if (!ws) return { valid, galat: [{ baris: 0, pesan: "Sheet tidak ditemukan." }] };

  ws.eachRow((row, nomorBaris) => {
    if (nomorBaris === 1) return; // header

    const sel = (i: number) => row.getCell(i).value;
    const teks = (i: number) => {
      const v = sel(i);
      return v === null || v === undefined ? "" : String(v).trim();
    };

    const blokKode = teks(1).toUpperCase();
    const nomor = teks(2);
    // Lewati baris yang benar-benar kosong.
    if (!blokKode && !nomor) return;

    const klon = teks(3) || null;
    const status = teks(4).toLowerCase();
    const jumlahRaw = teks(5);
    const tanggalMentah = teks(6);
    const tanggal = normalTanggal(sel(6));

    if (!blokKode) return void galat.push({ baris: nomorBaris, pesan: "Blok kosong." });
    if (!nomor) return void galat.push({ baris: nomorBaris, pesan: "No. bedeng kosong." });
    if (status && !STATUS_VALID.includes(status as StatusBedeng)) {
      return void galat.push({ baris: nomorBaris, pesan: `Status "${status}" tidak dikenal.` });
    }
    /*
     * Tanggal boleh kosong, tetapi tanggal yang DIISI wajib sah. Dulu sel teks
     * seperti "10/08/2026" atau "2026-02-31" dibuang diam-diam (menjadi null)
     * tanpa galat, lalu saat commit catatannya dicap dengan tanggal HARI INI —
     * riwayat semai bergeser berbulan-bulan tanpa ada yang tahu.
     */
    if (tanggalMentah) {
      const alasan = tanggal === null ? "bukan format YYYY-MM-DD" : alasanTanggalTidakSah(tanggal);
      if (alasan) {
        return void galat.push({ baris: nomorBaris, pesan: `Tanggal "${tanggalMentah}" ${alasan}.` });
      }
    }
    let jumlah: number | null = null;
    if (jumlahRaw) {
      const n = Number(jumlahRaw.replace(/[.,\s]/g, ""));
      if (!Number.isFinite(n) || n < 0) {
        return void galat.push({ baris: nomorBaris, pesan: `Jumlah "${jumlahRaw}" bukan angka sah.` });
      }
      if (n > MAKS_JUMLAH) {
        return void galat.push({
          baris: nomorBaris,
          pesan: `Jumlah "${jumlahRaw}" melebihi batas wajar (${MAKS_JUMLAH.toLocaleString("id-ID")}).`,
        });
      }
      jumlah = Math.trunc(n);
    }

    valid.push({
      baris: nomorBaris,
      blok: blokKode,
      nomor: nomor.padStart(2, "0"),
      klon,
      status: status || "kosong",
      jumlah,
      tanggal,
    });
  });

  return { valid, galat };
}
