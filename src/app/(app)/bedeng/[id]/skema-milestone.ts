/**
 * Skema isian milestone, DIPISAH dari `actions.ts`.
 *
 * Alasannya sama dengan `master/pengaturan/kunci.ts`: modul bertanda
 * "use server" hanya boleh mengekspor fungsi async, sehingga skema di dalamnya
 * tidak bisa diekspor — dan penjagaan yang tidak bisa diekspor tidak bisa
 * diuji. Aturan wajib-per-tahap di bawah adalah satu-satunya yang menahan
 * milestone kosong menaikkan status bedeng, jadi ia justru yang paling perlu
 * uji sendiri.
 */

import { z } from "zod";
import { MAKS_JUMLAH, PESAN_MAKS, zTanggalLampau } from "@/lib/validasi";

/** Jumlah bibit: bulat, 0..batas wajar — enam digit hampir pasti salah ketik. */
const jumlah = () => z.coerce.number().int().min(0).max(MAKS_JUMLAH, PESAN_MAKS);

export const skemaMilestone = z
  .object({
    bedengId: z.coerce.number().int().positive(),
    tahap: z.enum(["semai", "kesiapan_batang_bawah", "sambung", "monitoring", "seleksi"]),
    tanggalAktivitas: zTanggalLampau("Tanggal aktivitas"),
    nomorForm: z.string().trim().optional(),
    catatan: z.string().trim().optional(),

    // Kolom spesifik tahap (semua opsional; divalidasi per tahap di bawah).
    jumlahMasuk: jumlah().optional(),
    mediaTanam: z.string().trim().optional(),
    tinggiRataRata: z.coerce.number().optional(),
    diameterRataRata: z.coerce.number().optional(),
    jumlahSiap: jumlah().optional(),
    jumlahBelumSiap: jumlah().optional(),
    tanggalMulaiSambung: zTanggalLampau("Tanggal mulai sambung").optional(),
    klonEntresId: z.coerce.number().int().optional(),
    asalEntres: z.string().trim().optional(),
    nomorSertifikatEntres: z.string().trim().optional(),
    jumlahDisambung: jumlah().optional(),
    sisaTidakDisambung: jumlah().optional(),
    alasanSisa: z.string().trim().optional(),
    metode: z.string().trim().optional(),
    petugasId: z.coerce.number().int().optional(),
    jumlahBerhasil: jumlah().optional(),
    jumlahGagal: jumlah().optional(),
    penyebabKegagalan: z.string().trim().optional(),
    jumlahLayak: jumlah().optional(),
    jumlahPerluPerawatan: jumlah().optional(),
    jumlahReject: jumlah().optional(),
    alasanReject: z.string().trim().optional(),
    bpsbTanggal: zTanggalLampau("Tanggal BPSB").optional(),
    bpsbPetugas: z.string().trim().optional(),
    bpsbNomorLabel: z.string().trim().optional(),
    bpsbJumlahLolos: jumlah().optional(),
  })
  .refine(
    (d) => !d.tanggalMulaiSambung || d.tanggalMulaiSambung <= d.tanggalAktivitas,
    { message: "Tanggal mulai sambung tidak boleh setelah tanggal aktivitas", path: ["tanggalMulaiSambung"] },
  )
  /*
   * Isian wajib per tahap — DITEGAKKAN DI SERVER.
   *
   * Sebelumnya seluruh kolom tahap ditandai `.optional()` dengan janji
   * "divalidasi per tahap di bawah", tetapi validasinya tidak pernah ada; satu-
   * satunya penjaga adalah atribut `required` di form klien. Server action bisa
   * dipanggil tanpa melewati form itu, dan milestone sambung tanpa satu pun
   * angka tetap tersimpan SEKALIGUS menaikkan status bedeng menjadi
   * "tersambung" — bedeng tampak tersambung dengan isi kosong, dan komposisi
   * tidak bertambah apa-apa karena kolom angkanya null.
   *
   * Kolom yang diwajibkan di sini persis kolom yang dibaca `hitungKeluar()`
   * dan `komposisi-bedeng.ts` untuk tahap bersangkutan. Selebihnya tetap
   * opsional: memaksa tinggi rata-rata atau nomor sertifikat akan memblokir
   * operator atas data yang memang belum tentu ia pegang (PRD §7.2).
   */
  .superRefine((d, ctx) => {
    const wajib = (kosong: boolean, path: string, label: string) => {
      if (kosong) {
        ctx.addIssue({ code: "custom", path: [path], message: `${label} wajib diisi.` });
      }
    };
    switch (d.tahap) {
      case "semai":
        wajib(d.jumlahMasuk == null, "jumlahMasuk", "Jumlah disemai");
        break;
      case "kesiapan_batang_bawah":
        wajib(d.jumlahSiap == null, "jumlahSiap", "Jumlah siap sambung");
        break;
      case "sambung":
        wajib(d.jumlahDisambung == null, "jumlahDisambung", "Jumlah disambung");
        // Klon entres menentukan ketertelusuran BAST; tanpa ia, catatan sambung
        // tidak bisa dipertanggungjawabkan ke kelompok tani penerima.
        wajib(d.klonEntresId == null, "klonEntresId", "Klon entres");
        break;
      case "monitoring":
        wajib(d.jumlahBerhasil == null, "jumlahBerhasil", "Jumlah berhasil");
        break;
      case "seleksi":
        wajib(d.jumlahLayak == null, "jumlahLayak", "Jumlah layak salur");
        break;
    }
  });


/** Ambil semua nilai number opsional dari FormData menjadi objek mentah. */
export function ambilIsianMilestone(formData: FormData) {
  const g = (k: string) => {
    const v = formData.get(k);
    return v === null || v === "" ? undefined : v;
  };
  return {
    bedengId: g("bedengId"),
    tahap: g("tahap"),
    tanggalAktivitas: g("tanggalAktivitas"),
    nomorForm: g("nomorForm"),
    catatan: g("catatan"),
    jumlahMasuk: g("jumlahMasuk"),
    mediaTanam: g("mediaTanam"),
    tinggiRataRata: g("tinggiRataRata"),
    diameterRataRata: g("diameterRataRata"),
    jumlahSiap: g("jumlahSiap"),
    jumlahBelumSiap: g("jumlahBelumSiap"),
    tanggalMulaiSambung: g("tanggalMulaiSambung"),
    klonEntresId: g("klonEntresId"),
    asalEntres: g("asalEntres"),
    nomorSertifikatEntres: g("nomorSertifikatEntres"),
    jumlahDisambung: g("jumlahDisambung"),
    sisaTidakDisambung: g("sisaTidakDisambung"),
    alasanSisa: g("alasanSisa"),
    metode: g("metode"),
    petugasId: g("petugasId"),
    jumlahBerhasil: g("jumlahBerhasil"),
    jumlahGagal: g("jumlahGagal"),
    penyebabKegagalan: g("penyebabKegagalan"),
    jumlahLayak: g("jumlahLayak"),
    jumlahPerluPerawatan: g("jumlahPerluPerawatan"),
    jumlahReject: g("jumlahReject"),
    alasanReject: g("alasanReject"),
    bpsbTanggal: g("bpsbTanggal"),
    bpsbPetugas: g("bpsbPetugas"),
    bpsbNomorLabel: g("bpsbNomorLabel"),
    bpsbJumlahLolos: g("bpsbJumlahLolos"),
  };
}

