import "server-only";
import ExcelJS from "exceljs";
import { MAKS_JUMLAH, alasanTanggalTidakSah } from "@/lib/validasi";

/**
 * Import milestone historis secara massal.
 *
 * Berbeda dari import baseline yang menaruh SATU potret per bedeng dan
 * menimpanya tiap kali dijalankan, berkas ini MENAMBAH catatan tahap. Ia ada
 * karena membangun riwayat 302 bedeng lewat form per-bedeng berarti ratusan
 * entri manual untuk pekerjaan yang bentuknya sama persis — persis beban yang
 * PRD §1.1 minta dihindari untuk operator tunggal.
 *
 * Kuncinya (bedeng, tahap, tanggal): mencatat dua milestone sejenis pada
 * bedeng dan hari yang sama tidak punya arti di lapangan, jadi baris berulang
 * MEMPERBARUI catatan yang sudah ada alih-alih menggandakannya. Dengan begitu
 * berkas yang sama boleh diunggah dua kali tanpa merusak apa pun.
 */

/** Tahap yang boleh diisi lewat berkas ini. `distribusi` tidak: ia lahir dari BAST. */
export const TAHAP_MASSAL = [
  "semai",
  "kesiapan_batang_bawah",
  "sambung",
  "monitoring",
  "seleksi",
] as const;

export type TahapMassal = (typeof TAHAP_MASSAL)[number];

/**
 * Arti kolom "Jumlah" dan "Jumlah 2" per tahap. Satu pasang kolom dipakai
 * bersama semua tahap supaya berkasnya tetap bisa diisi dengan salin-tempel
 * dari rekap lapangan; artinya ditentukan kolom Tahap di baris yang sama.
 */
export const ARTI_JUMLAH: Record<TahapMassal, { utama: string; kedua: string | null }> = {
  semai: { utama: "Jumlah disemai", kedua: null },
  kesiapan_batang_bawah: { utama: "Jumlah siap sambung", kedua: "Jumlah belum siap" },
  sambung: { utama: "Jumlah disambung", kedua: "Sisa tidak disambung" },
  monitoring: { utama: "Jumlah berhasil", kedua: "Jumlah gagal" },
  seleksi: { utama: "Jumlah layak salur", kedua: "Jumlah reject" },
};

export const KOLOM_MILESTONE = [
  { kunci: "blok", judul: "Blok", lebar: 8 },
  { kunci: "nomor", judul: "No. Bedeng", lebar: 12 },
  { kunci: "tahap", judul: "Tahap", lebar: 22 },
  { kunci: "tanggal", judul: "Tanggal (YYYY-MM-DD)", lebar: 22 },
  { kunci: "jumlah", judul: "Jumlah", lebar: 12 },
  { kunci: "jumlah2", judul: "Jumlah 2 (gagal/sisa)", lebar: 20 },
  { kunci: "klon", judul: "Klon Entres (tahap sambung)", lebar: 26 },
  { kunci: "nomorForm", judul: "Nomor Form", lebar: 18 },
  { kunci: "catatan", judul: "Catatan", lebar: 28 },
] as const;

export async function bangunTemplateMilestone(): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "SIMBIBIT";
  const ws = wb.addWorksheet("Milestone");

  ws.columns = KOLOM_MILESTONE.map((k) => ({ header: k.judul, key: k.kunci, width: k.lebar }));
  ws.getRow(1).font = { bold: true };
  ws.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE5E5E5" } };

  // Contoh satu baris per tahap, dimiringkan agar jelas bukan data asli.
  const contoh: Record<string, string | number>[] = [
    { blok: "A", nomor: "01", tahap: "kesiapan_batang_bawah", tanggal: "2026-05-20", jumlah: 6800, jumlah2: 200 },
    { blok: "A", nomor: "01", tahap: "sambung", tanggal: "2026-06-01", jumlah: 6600, jumlah2: 200, klon: "MCC 02" },
    { blok: "A", nomor: "01", tahap: "monitoring", tanggal: "2026-06-18", jumlah: 6100, jumlah2: 500 },
  ];
  contoh.forEach((c) => {
    const r = ws.addRow(c);
    r.font = { italic: true, color: { argb: "FF888888" } };
  });
  ws.views = [{ state: "frozen", ySplit: 1 }];

  const ref = wb.addWorksheet("Acuan");
  ref.getColumn(1).width = 26;
  ref.getColumn(2).width = 26;
  ref.getColumn(3).width = 26;
  ref.addRow(["Tahap", "Arti kolom Jumlah", "Arti kolom Jumlah 2"]).font = { bold: true };
  TAHAP_MASSAL.forEach((t) =>
    ref.addRow([t, ARTI_JUMLAH[t].utama, ARTI_JUMLAH[t].kedua ?? "(tidak dipakai)"]),
  );
  ref.addRow([]);
  ref.addRow(["Klon Entres hanya dibaca untuk tahap sambung."]);
  ref.addRow(["Satu bedeng boleh punya banyak baris, asal tahap atau tanggalnya berbeda."]);
  ref.addRow(["Mengunggah berkas yang sama dua kali TIDAK menggandakan data:"]);
  ref.addRow(["baris dengan bedeng + tahap + tanggal yang sama akan diperbarui."]);
  ref.addRow([]);
  ref.addRow(["Berkas ini MENAMBAH riwayat; ia tidak menghapus catatan yang sudah ada."]);

  return Buffer.from(await wb.xlsx.writeBuffer());
}

export type BarisMilestone = {
  baris: number;
  blok: string;
  nomor: string;
  tahap: TahapMassal;
  tanggal: string;
  jumlah: number | null;
  jumlah2: number | null;
  klon: string | null;
  nomorForm: string | null;
  catatan: string | null;
};

export type HasilParseMilestone = {
  valid: BarisMilestone[];
  galat: { baris: number; pesan: string }[];
};

function tanggalDari(v: unknown): string | null {
  if (v === null || v === undefined || v === "") return null;
  // Sama alasannya dengan excel/baseline.ts: ExcelJS memberi sel tanggal
  // sebagai tengah malam UTC, jadi membacanya lokal justru menggesernya.
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  const s = String(v).trim();
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : null;
}

function angkaDari(s: string): number | null | "galat" {
  if (!s) return null;
  const n = Number(s.replace(/[.,\s]/g, ""));
  if (!Number.isFinite(n) || n < 0 || n > MAKS_JUMLAH) return "galat";
  return Math.trunc(n);
}

export async function parseMilestone(buffer: Buffer): Promise<HasilParseMilestone> {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer as unknown as ArrayBuffer);
  const ws = wb.getWorksheet("Milestone") ?? wb.worksheets[0];

  const valid: BarisMilestone[] = [];
  const galat: { baris: number; pesan: string }[] = [];
  if (!ws) return { valid, galat: [{ baris: 0, pesan: "Sheet tidak ditemukan." }] };

  ws.eachRow((row, n) => {
    if (n === 1) return;
    const sel = (i: number) => row.getCell(i).value;
    const teks = (i: number) => {
      const v = sel(i);
      return v === null || v === undefined ? "" : String(v).trim();
    };

    const blok = teks(1).toUpperCase();
    const nomor = teks(2);
    if (!blok && !nomor) return; // baris kosong

    const tahap = teks(3).toLowerCase();
    const tanggal = tanggalDari(sel(4));

    if (!blok) return void galat.push({ baris: n, pesan: "Blok kosong." });
    if (!nomor) return void galat.push({ baris: n, pesan: "No. bedeng kosong." });
    if (!TAHAP_MASSAL.includes(tahap as TahapMassal)) {
      return void galat.push({ baris: n, pesan: `Tahap "${teks(3)}" tidak dikenal.` });
    }
    if (!tanggal) {
      return void galat.push({ baris: n, pesan: "Tanggal kosong atau bukan YYYY-MM-DD." });
    }
    /*
     * Pola saja tidak cukup. Sel bertipe teks bisa berisi "2026-02-31" yang
     * lolos regex lalu ditolak Postgres di tengah proses tulis, dan tanggal di
     * masa depan lolos sepenuhnya. Pemeriksanya sama persis dengan yang dipakai
     * form (`lib/validasi.ts`), jadi kedua jalur menolak hal yang sama.
     */
    const alasan = alasanTanggalTidakSah(tanggal);
    if (alasan) {
      return void galat.push({ baris: n, pesan: `Tanggal ${tanggal} ${alasan}.` });
    }

    const j1 = angkaDari(teks(5));
    const j2 = angkaDari(teks(6));
    if (j1 === "galat" || j2 === "galat") {
      return void galat.push({
        baris: n,
        pesan: `Jumlah tidak sah — harus 0..${MAKS_JUMLAH.toLocaleString("id-ID")}.`,
      });
    }
    if (j1 === null) {
      return void galat.push({
        baris: n,
        pesan: `Kolom Jumlah wajib diisi (${ARTI_JUMLAH[tahap as TahapMassal].utama}).`,
      });
    }

    valid.push({
      baris: n,
      blok,
      nomor: nomor.padStart(2, "0"),
      tahap: tahap as TahapMassal,
      tanggal,
      jumlah: j1,
      jumlah2: j2,
      klon: teks(7) || null,
      nomorForm: teks(8) || null,
      catatan: teks(9) || null,
    });
  });

  return { valid, galat };
}
