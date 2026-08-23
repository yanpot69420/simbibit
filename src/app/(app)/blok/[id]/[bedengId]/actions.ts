"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { batch, bedeng, catatanTahap, masterPersonel, masterVarietas } from "@/db/schema";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { sesiUntukAksi } from "@/lib/guard";
import { catatDenganUrung, perekam } from "@/lib/urung";
import type { TokenUrung } from "@/lib/hasil-aksi";
import { unggahFotoDariForm } from "@/lib/foto";
import {
  bolehMajuTanggalSambung, hitungKeluar, hitungRekonsiliasi, LABEL_TAHAP,
  STATUS_SETELAH, TAHAP_TERCAPAI, TAHAP_URUT,
} from "@/lib/milestone";
import { skemaMilestone, ambilIsianMilestone } from "./skema-milestone";
import type { Tahap } from "@/db/schema";

export type HasilMilestone = {
  galat?: string;
  sukses?: string;
  peringatan?: string;
  urung?: TokenUrung;
};

export async function simpanMilestone(
  _prev: HasilMilestone,
  formData: FormData,
): Promise<HasilMilestone> {
  let sesi;
  try {
    sesi = await sesiUntukAksi();
  } catch (e) {
    return { galat: (e as Error).message };
  }

  const parsed = skemaMilestone.safeParse(ambilIsianMilestone(formData));
  if (!parsed.success) {
    return { galat: parsed.error.issues[0]?.message ?? "Isian tidak sah" };
  }
  const d = parsed.data;
  const tahap = d.tahap as Tahap;

  const [bd] = await db.select().from(bedeng).where(eq(bedeng.id, d.bedengId)).limit(1);
  if (!bd) return { galat: "Bedeng tidak ditemukan." };
  if (!bd.aktif) {
    return {
      galat:
        "Bedeng ini nonaktif — riwayatnya dibekukan. Aktifkan kembali dahulu " +
        "(tombol di kanan atas halaman) bila bedeng ini memang dipakai lagi.",
    };
  }

  // Rujukan dropdown diverifikasi ada, supaya data basi/karangan mendapat pesan
  // yang jelas alih-alih galat foreign key mentah.
  if (d.klonEntresId) {
    const [k] = await db
      .select({ id: masterVarietas.id })
      .from(masterVarietas)
      .where(and(eq(masterVarietas.id, d.klonEntresId), eq(masterVarietas.tipe, "entres")))
      .limit(1);
    if (!k) return { galat: "Klon entres tidak dikenal. Muat ulang halaman lalu pilih lagi." };
  }
  if (d.petugasId) {
    const [p] = await db
      .select({ id: masterPersonel.id })
      .from(masterPersonel)
      .where(eq(masterPersonel.id, d.petugasId))
      .limit(1);
    if (!p) return { galat: "Petugas tidak dikenal. Muat ulang halaman lalu pilih lagi." };
  }

  /*
   * Invariant keras: satu bedeng satu klon entres (PRD §7.1, keputusan A4).
   *
   * Mutasi sudah menegakkan aturan ini dengan blokir keras, tetapi form sambung
   * dulu MENIMPA `bedeng.klonEntresId` tanpa membandingkan — sehingga salah
   * pilih pada dropdown mengubah identitas bedeng tanpa jejak dan tanpa alasan.
   * Aturan yang sama harus berlaku di kedua jalur input, kalau tidak ia bukan
   * invariant melainkan kebiasaan.
   *
   * Mengganti klon yang memang salah tercatat tetap mungkin, lewat aksi
   * `gantiKlonBedeng` yang menuntut alasan dan tersimpan di tabel koreksi.
   */
  if (
    tahap === "sambung" &&
    d.klonEntresId &&
    bd.klonEntresId !== null &&
    d.klonEntresId !== bd.klonEntresId
  ) {
    const nama = await db
      .select({ id: masterVarietas.id, nama: masterVarietas.nama })
      .from(masterVarietas)
      .where(inArray(masterVarietas.id, [d.klonEntresId, bd.klonEntresId]));
    const peta = new Map(nama.map((v) => [v.id, v.nama]));
    return {
      galat:
        `Ditolak: bedeng ini tercatat berklon ${peta.get(bd.klonEntresId) ?? "(tidak dikenal)"}, ` +
        `sedangkan Anda memilih ${peta.get(d.klonEntresId) ?? "(tidak dikenal)"}. ` +
        `Satu bedeng hanya boleh berisi satu klon entres (PRD §7.1). ` +
        `Bila klon bedeng ini memang salah tercatat, ubah lebih dahulu lewat ` +
        `"Ganti klon entres" pada kartu Rekap klon entres — di sana alasannya dicatat permanen.`,
    };
  }

  /*
   * Penjaga kiriman ganda pada (bedeng, tahap, tanggal).
   *
   * `log_pemeliharaan` dijaga unique index dan `kematian_bibit` punya penjaga
   * aplikasi, tetapi `catatan_tahap` tidak punya keduanya — indeksnya non-unik.
   * Import riwayat melakukan upsert pada kunci yang sama; form tidak, sehingga
   * dobel-klik, retry jaringan, atau tombol Back lalu kirim ulang menghasilkan
   * dua catatan identik.
   *
   * Sejak komposisi bedeng dihitung, akibatnya bukan sekadar baris berlebih:
   * tahap yang DIJUMLAH (semai, sambung, distribusi) ikut berganda sehingga
   * populasi bedeng melar tanpa ada bibit baru. Tahap penilaian (kesiapan,
   * monitoring, seleksi) kebetulan aman karena komposisi memakai catatan
   * terbaru, tetapi membedakan keduanya di layar hanya akan membingungkan —
   * jadi seluruh tahap diperlakukan sama.
   */
  const [kembar] = await db
    .select()
    .from(catatanTahap)
    .where(
      and(
        eq(catatanTahap.bedengId, d.bedengId),
        eq(catatanTahap.tahap, tahap),
        eq(catatanTahap.tanggalAktivitas, d.tanggalAktivitas),
      ),
    )
    .limit(1);
  if (kembar) {
    const angkaLama = hitungKeluar(tahap, kembar);
    return {
      galat:
        `Bedeng ini sudah punya catatan ${LABEL_TAHAP[tahap]} tanggal ${d.tanggalAktivitas}` +
        (angkaLama !== null ? ` (${angkaLama.toLocaleString("id-ID")} bibit)` : "") +
        `. Kiriman ini tampak ganda dan TIDAK disimpan — periksa Riwayat tahap di halaman ini. ` +
        `Bila angkanya yang perlu diubah, pakai tombol "Koreksi angka" pada baris tersebut; ` +
        `koreksi menuntut alasan dan tercatat permanen. Bila memang kejadian terpisah, ` +
        `isi tanggal aktivitas yang sesungguhnya.`,
    };
  }

  // Unggah foto dokumentasi (opsional) SEBELUM menulis apa pun ke database,
  // supaya gagal unggah tidak meninggalkan catatan setengah jadi.
  let fotoUrls: string[] = [];
  try {
    fotoUrls = await unggahFotoDariForm(formData, `catatan/${d.bedengId}`);
  } catch (e) {
    return { galat: (e as Error).message };
  }

  /*
   * Mulai merekam SEBELUM tulisan pertama.
   *
   * Lingkupnya seluruh catatan tahap, batch, dan baris bedeng milik bedeng
   * ini — bukan hanya baris yang akan disisipkan. Menyimpan satu milestone
   * juga menaikkan `bedeng.status`, menggeser `tanggal_sambung_selesai`, dan
   * kadang mengisi `batch.jumlah_awal`; undo yang hanya menghapus catatannya
   * akan meninggalkan bedeng berstatus "tersambung" tanpa satu pun catatan
   * sambung.
   *
   * Foto yang terlanjur terunggah TIDAK ikut dihapus saat diurungkan. Berkasnya
   * menjadi yatim di penyimpanan, dan itu disengaja: menghapus berkas jauh
   * lebih sulit dibatalkan daripada baris database, sementara berkas yatim
   * tidak merusak satu angka pun.
   */
  const rekam = perekam(`Catat ${LABEL_TAHAP[tahap]} bedeng #${d.bedengId}`, [
    "/blok",
    "/blok/[id]",
    "/blok/[id]/[bedengId]",
    "/pemeliharaan",
    "/dashboard",
  ])
    .lingkup("catatan_tahap", sql`bedeng_id = ${d.bedengId}`)
    .lingkup("batch", sql`bedeng_awal_id = ${d.bedengId}`)
    .lingkup("bedeng", sql`id = ${d.bedengId}`);
  await rekam.awal();

  // Tentukan jumlahMasuk sesuai tahap (untuk rekonsiliasi & snapshot).
  const jumlahMasuk =
    tahap === "semai" ? d.jumlahMasuk ?? null
      : tahap === "kesiapan_batang_bawah" ? d.jumlahSiap ?? d.jumlahMasuk ?? null
        : tahap === "sambung" ? d.jumlahMasuk ?? d.jumlahDisambung ?? null
          : tahap === "monitoring" ? d.jumlahMasuk ?? d.jumlahDisambung ?? null
            : d.jumlahMasuk ?? d.jumlahBerhasil ?? null;

  // Aturan sambung: siap = disambung + sisa (PRD §8.1). Peringatan lunak bila tak cocok.
  let peringatanSambung: string | undefined;
  if (tahap === "sambung" && d.jumlahMasuk != null && d.jumlahDisambung != null) {
    const sisa = d.sisaTidakDisambung ?? 0;
    if (d.jumlahDisambung + sisa !== d.jumlahMasuk) {
      peringatanSambung = `Siap sambung (${d.jumlahMasuk}) ≠ disambung (${d.jumlahDisambung}) + sisa (${sisa}).`;
    }
  }

  // Konsistensi antar kolom pada tahap lain — peringatan lunak, ikut flag selisih.
  let peringatanKonsistensi: string | undefined;
  if (tahap === "monitoring" && d.jumlahMasuk != null && d.jumlahBerhasil != null) {
    const gagal = d.jumlahGagal ?? 0;
    if (d.jumlahBerhasil + gagal !== d.jumlahMasuk) {
      peringatanKonsistensi = `Berhasil (${d.jumlahBerhasil}) + gagal (${gagal}) ≠ populasi acuan (${d.jumlahMasuk}).`;
    }
  }
  if (
    tahap === "seleksi" &&
    d.bpsbJumlahLolos != null && d.jumlahLayak != null &&
    d.bpsbJumlahLolos > d.jumlahLayak
  ) {
    peringatanKonsistensi = `Lolos BPSB (${d.bpsbJumlahLolos}) melebihi jumlah layak salur (${d.jumlahLayak}).`;
  }

  // Tahap lebih awal dari posisi bedeng = data susulan: sah untuk dicatat
  // (operator melengkapi riwayat dari kartu), tetapi status bedeng tidak boleh
  // ikut TURUN — mis. semai susulan tidak membuat bedeng siap_salur jadi semai.
  const mundur = TAHAP_URUT.indexOf(tahap) < (TAHAP_TERCAPAI[bd.status] ?? -1);
  const peringatanMundur = mundur
    ? "Tahap ini lebih awal dari posisi bedeng saat ini — dicatat sebagai data susulan; status bedeng tidak diubah."
    : undefined;

  const rekon = await hitungRekonsiliasi(d.bedengId, tahap, jumlahMasuk, d.tanggalAktivitas);
  const selisih =
    !rekon.seimbang || Boolean(peringatanSambung) || Boolean(peringatanKonsistensi);

  const jumlahKeluar = hitungKeluar(tahap, {
    jumlahMasuk,
    jumlahDisambung: d.jumlahDisambung,
    jumlahBerhasil: d.jumlahBerhasil,
    jumlahLayak: d.jumlahLayak,
  });

  /*
   * Pastikan ada batch untuk bedeng ini.
   *
   * Diurutkan `asc(id)` — bukan dibiarkan tanpa urutan. Sebuah bedeng bisa
   * punya lebih dari satu batch (mis. batch baseline `BL-A01` dari import plus
   * batch form), dan tanpa ORDER BY, batch mana yang dirujuk milestone
   * ditentukan Postgres, bukan oleh kita. Batch terlama dipilih karena ia yang
   * mewakili asal-usul bedeng itu.
   */
  let [bt] = await db
    .select()
    .from(batch)
    .where(eq(batch.bedengAwalId, d.bedengId))
    .orderBy(asc(batch.id))
    .limit(1);

  let jumlahAwalDiisi = false;
  if (!bt) {
    [bt] = await db
      .insert(batch)
      .values({
        kode: `B-${bd.id}-${Date.now().toString().slice(-6)}`,
        bedengAwalId: d.bedengId,
        tanggalSemai: tahap === "semai" ? d.tanggalAktivitas : null,
        jumlahAwal: tahap === "semai" ? jumlahMasuk : null,
        sumberData: "form",
      })
      .returning();
  } else if (tahap === "semai" && bt.jumlahAwal === null && jumlahMasuk !== null) {
    /*
     * Isi susulan jumlah awal semai.
     *
     * Batch dibuat pada milestone PERTAMA apa pun, dan hanya milestone semai
     * yang tahu jumlah awalnya. Bila urutan input tidak dimulai dari semai —
     * bedeng baseline hasil import, atau operator mencatat kesiapan batang
     * bawah lebih dulu — batch terlanjur lahir dengan `jumlahAwal` null, dan
     * pencatatan semai berikutnya tidak pernah mengisinya. Akibatnya Survival
     * Rate bedeng itu "tidak tersedia" selamanya walau angkanya sudah masuk,
     * dan KPI jadi bergantung pada urutan pengetikan operator.
     *
     * Hanya mengisi yang MASIH KOSONG. Mengubah jumlah awal yang sudah ada
     * adalah koreksi, dan koreksi punya jalurnya sendiri yang ber-alasan dan
     * tercatat permanen (PRD A1).
     */
    await db
      .update(batch)
      .set({
        jumlahAwal: jumlahMasuk,
        tanggalSemai: bt.tanggalSemai ?? d.tanggalAktivitas,
      })
      .where(eq(batch.id, bt.id));
    jumlahAwalDiisi = true;
  }

  // Supervisor otomatis dari blok bedeng.
  const [sup] = await db
    .select({ id: masterPersonel.id })
    .from(masterPersonel)
    .where(and(eq(masterPersonel.blokId, bd.blokId), eq(masterPersonel.jabatan, "supervisor")))
    .limit(1);

  const [rec] = await db
    .insert(catatanTahap)
    .values({
      bedengId: d.bedengId,
      batchId: bt.id,
      tahap,
      tanggalAktivitas: d.tanggalAktivitas,
      jumlahMasuk,
      jumlahKeluar,
      selisihBelumDijelaskan: selisih,
      mediaTanam: d.mediaTanam,
      tinggiRataRata: d.tinggiRataRata != null ? String(d.tinggiRataRata) : undefined,
      diameterRataRata: d.diameterRataRata != null ? String(d.diameterRataRata) : undefined,
      jumlahSiap: d.jumlahSiap,
      jumlahBelumSiap: d.jumlahBelumSiap,
      tanggalMulaiSambung: d.tanggalMulaiSambung || null,
      klonEntresId: d.klonEntresId ?? bd.klonEntresId ?? null,
      asalEntres: d.asalEntres,
      nomorSertifikatEntres: d.nomorSertifikatEntres,
      jumlahDisambung: d.jumlahDisambung,
      sisaTidakDisambung: d.sisaTidakDisambung,
      alasanSisa: d.alasanSisa,
      metode: d.metode,
      petugasId: d.petugasId ?? null,
      jumlahBerhasil: d.jumlahBerhasil,
      jumlahGagal: d.jumlahGagal,
      penyebabKegagalan: d.penyebabKegagalan,
      jumlahLayak: d.jumlahLayak,
      jumlahPerluPerawatan: d.jumlahPerluPerawatan,
      jumlahReject: d.jumlahReject,
      alasanReject: d.alasanReject,
      bpsbTanggal: d.bpsbTanggal || null,
      bpsbPetugas: d.bpsbPetugas,
      bpsbNomorLabel: d.bpsbNomorLabel,
      bpsbJumlahLolos: d.bpsbJumlahLolos,
      supervisorId: sup?.id ?? null,
      nomorForm: d.nomorForm,
      sumberData: "form",
      fotoUrls: fotoUrls.length > 0 ? fotoUrls : null,
      createdBy: sesi.userId,
    })
    .returning({ id: catatanTahap.id });

  // Perbarui status & identitas bedeng (klon & tanggal sambung dari milestone
  // sambung). Data susulan (mundur) tidak menyentuh status — hanya maju.
  let peringatanTanggalSambung: string | undefined;
  if (!mundur) {
    const patch: Partial<typeof bedeng.$inferInsert> = {
      status: STATUS_SETELAH[tahap] as typeof bedeng.$inferInsert.status,
    };
    if (tahap === "sambung") {
      /*
       * `tanggalSambungSelesai` hanya boleh MAJU.
       *
       * Penanda `mundur` di atas membandingkan TAHAP dengan status bedeng, dan
       * sambung pada bedeng yang sudah "tersambung" berada di tahap yang sama —
       * jadi ia tidak terdeteksi mundur dan patch ini dulu berjalan tanpa
       * syarat. Akibatnya catatan sambung susulan yang bertanggal lebih tua
       * menarik kolom ini ke belakang, dan jendela monitoring H+14..H+21
       * dihitung dari kolom itu: bedeng yang sudah selesai dimonitor kembali
       * muncul sebagai tunggakan, bertanggal beberapa bulan lalu.
       *
       * Penjaga yang sama sudah lama ada di jalur import riwayat milestone;
       * jalur form terlewat. Catatan tahapnya sendiri tetap menyimpan tanggal
       * yang sebenarnya — yang dijaga hanya kolom turunan ini, dan artinya
       * memang "tanggal selesai", yaitu yang paling akhir.
       */
      if (bolehMajuTanggalSambung(bd.tanggalSambungSelesai, d.tanggalAktivitas)) {
        patch.tanggalSambungSelesai = d.tanggalAktivitas;
      } else {
        peringatanTanggalSambung =
          `Tanggal sambung bedeng tetap ${bd.tanggalSambungSelesai} karena catatan ini lebih tua. ` +
          `Catatannya sendiri tersimpan dengan tanggal ${d.tanggalAktivitas}.`;
      }
      // Klon hanya DIISI bila bedeng belum berklon; mengganti klon yang sudah
      // ada ditolak di awal fungsi ini dan punya jalurnya sendiri.
      if (d.klonEntresId && bd.klonEntresId === null) patch.klonEntresId = d.klonEntresId;
    }
    await db.update(bedeng).set(patch).where(eq(bedeng.id, d.bedengId));
  }

  await rekam.akhir();
  const urung = await catatDenganUrung(
    sesi,
    "buat",
    "catatan_tahap",
    rec.id,
    `Catat ${tahap} bedeng #${d.bedengId}` +
      (fotoUrls.length > 0 ? ` (${fotoUrls.length} foto)` : "") +
      // Pengisian susulan jumlah awal mengubah batch, bukan hanya menambah
      // catatan — dan ia menghidupkan Survival Rate bedeng ini. Disebut di
      // audit supaya perubahan angka itu punya jejak.
      (jumlahAwalDiisi
        ? `; jumlah awal batch ${bt.kode} diisi ${jumlahMasuk} dari catatan semai ini`
        : ""),
    rekam,
  );
  /*
   * Disegarkan lewat POLA rute, bukan path harfiah.
   *
   * Sejak detail bedeng bersarang di bawah bloknya, path harfiahnya butuh id
   * blok — yang tidak diketahui aksi ini tanpa satu kueri tambahan. Pola
   * menyegarkan seluruh halaman rute itu sekaligus, jadi keduanya sama benar
   * tanpa penggandengan baru.
   */
  revalidatePath("/blok/[id]/[bedengId]", "page");
  revalidatePath("/blok/[id]", "page");

  const catatanRekon =
    !rekon.seimbang && rekon.diharapkan !== null
      ? `Selisih: jumlah masuk ${jumlahMasuk} ≠ perkiraan ${rekon.diharapkan} ` +
        `(keluar sebelumnya ${rekon.keluarSebelumnya} − kematian ${rekon.kematianAntara}` +
        (rekon.pindahBersihAntara !== 0
          ? ` − pindah bersih ${rekon.pindahBersihAntara}`
          : "") +
        `).`
      : undefined;

  const peringatan = [
    peringatanTanggalSambung,
    peringatanSambung,
    peringatanKonsistensi,
    catatanRekon,
  ]
    .filter(Boolean)
    .join(" ");
  return {
    sukses:
      `Milestone ${tahap} tersimpan.` +
      (peringatanMundur ? ` ${peringatanMundur}` : ""),
    peringatan: peringatan || undefined,
    urung,
  };
}
