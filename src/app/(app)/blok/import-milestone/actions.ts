"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import { batch, bedeng, blok, catatanTahap, masterVarietas } from "@/db/schema";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { sesiUntukAksi } from "@/lib/guard";
import { catatDenganUrung, perekam } from "@/lib/urung";
import type { TokenUrung } from "@/lib/hasil-aksi";
import { MAKS_JUMLAH } from "@/lib/validasi";
import {
  bolehMajuTanggalSambung,
  hitungKeluar,
  hitungRekonsiliasi,
  STATUS_SETELAH,
  TAHAP_TERCAPAI,
  TAHAP_URUT,
  type Pelaksana,
} from "@/lib/milestone";
import {
  parseMilestone,
  TAHAP_MASSAL,
  type BarisMilestone,
  type TahapMassal,
} from "@/lib/excel/milestone-massal";

export type BarisPratinjauMs = BarisMilestone & {
  cocok: boolean;
  bedengId?: number;
  klonId?: number | null;
  /** Sudah ada catatan bedeng+tahap+tanggal yang sama -> akan diperbarui. */
  menimpa?: boolean;
  peringatan?: string;
};

export type HasilPratinjauMs = {
  galat?: string;
  baris?: BarisPratinjauMs[];
  ringkas?: { total: number; baru: number; menimpa: number; ditolak: number };
};

/** Tahap 1: baca berkas, cocokkan ke database, TANPA menulis apa pun. */
export async function pratinjauMilestone(
  _prev: HasilPratinjauMs,
  formData: FormData,
): Promise<HasilPratinjauMs> {
  try {
    await sesiUntukAksi();
  } catch (e) {
    return { galat: (e as Error).message };
  }

  const file = formData.get("berkas");
  if (!(file instanceof File) || file.size === 0) {
    return { galat: "Pilih berkas Excel terlebih dahulu." };
  }
  if (file.size > 5_000_000) return { galat: "Berkas terlalu besar (maks 5 MB)." };

  let parsed;
  try {
    parsed = await parseMilestone(Buffer.from(await file.arrayBuffer()));
  } catch {
    return { galat: "Berkas tidak bisa dibaca. Pastikan .xlsx dan sesuai template." };
  }

  const [varietasRows, bedengRows, adaRows] = await Promise.all([
    db.select().from(masterVarietas).where(eq(masterVarietas.tipe, "entres")),
    db
      .select({
        id: bedeng.id,
        nomor: bedeng.nomor,
        kodeBlok: blok.kode,
        aktif: bedeng.aktif,
        klonEntresId: bedeng.klonEntresId,
      })
      .from(bedeng)
      .innerJoin(blok, eq(blok.id, bedeng.blokId)),
    db
      .select({
        bedengId: catatanTahap.bedengId,
        tahap: catatanTahap.tahap,
        tanggal: catatanTahap.tanggalAktivitas,
      })
      .from(catatanTahap),
  ]);

  const petaBedeng = new Map(bedengRows.map((b) => [`${b.kodeBlok}-${b.nomor}`, b]));
  const petaKlon = new Map(varietasRows.map((v) => [v.nama.toLowerCase(), v.id]));
  const namaKlon = new Map(varietasRows.map((v) => [v.id, v.nama]));
  const sudahAda = new Set(adaRows.map((r) => `${r.bedengId}|${r.tahap}|${r.tanggal}`));

  const baris: BarisPratinjauMs[] = parsed.valid.map((r) => {
    const bd = petaBedeng.get(`${r.blok}-${r.nomor}`);
    const klonId = r.klon ? petaKlon.get(r.klon.toLowerCase()) ?? null : null;

    /*
     * Bedeng TIDAK dibuat otomatis di sini, berbeda dari import baseline.
     * Berkas ini mengisi riwayat bedeng yang sudah dikenal; melahirkan bedeng
     * baru dari satu salah ketik nomor pada berkas riwayat jauh lebih sulit
     * disadari daripada pada berkas struktur.
     */
    if (!bd) {
      return {
        ...r,
        cocok: false,
        klonId,
        peringatan: `Bedeng ${r.blok}-${r.nomor} tidak ada — baris dilewati.`,
      };
    }
    if (!bd.aktif) {
      return {
        ...r,
        cocok: false,
        bedengId: bd.id,
        klonId,
        peringatan: "Bedeng nonaktif — riwayatnya dibekukan.",
      };
    }

    /*
     * Invariant keras: satu bedeng satu klon entres (PRD §7.1, keputusan A4).
     *
     * Aturan yang sama sudah ditegakkan mutasi dan form sambung. Jalur import
     * dulu MENIMPA `bedeng.klonEntresId` tanpa membandingkan, sehingga satu
     * klon keliru di satu baris Excel mengubah identitas bedeng tanpa alasan
     * dan tanpa jejak di tabel koreksi. Aturan yang hanya berlaku di sebagian
     * jalur bukan invariant, melainkan kebiasaan.
     */
    if (
      r.tahap === "sambung" &&
      klonId !== null &&
      bd.klonEntresId !== null &&
      klonId !== bd.klonEntresId
    ) {
      return {
        ...r,
        cocok: false,
        bedengId: bd.id,
        klonId,
        peringatan:
          `Bedeng ini berklon ${namaKlon.get(bd.klonEntresId) ?? "(tidak dikenal)"}, ` +
          `berkas menyebut ${r.klon}. Satu bedeng hanya boleh satu klon entres — ` +
          `betulkan berkasnya, atau ubah klon bedeng lewat "Ganti klon entres" di halaman bedeng.`,
      };
    }

    const menimpa = sudahAda.has(`${bd.id}|${r.tahap}|${r.tanggal}`);
    const peringatan = menimpa
      ? "Sudah ada catatan tahap & tanggal ini — akan DIPERBARUI."
      : r.tahap === "sambung" && r.klon && klonId === null
        ? `Klon "${r.klon}" tidak dikenal — akan dikosongkan.`
        : undefined;

    return { ...r, cocok: true, bedengId: bd.id, klonId, menimpa, peringatan };
  });

  for (const g of parsed.galat) {
    baris.push({
      baris: g.baris,
      blok: "",
      nomor: "",
      tahap: "semai",
      tanggal: "",
      jumlah: null,
      jumlah2: null,
      klon: null,
      nomorForm: null,
      catatan: null,
      cocok: false,
      peringatan: g.pesan,
    });
  }
  baris.sort((a, b) => a.baris - b.baris);

  const cocok = baris.filter((b) => b.cocok);
  return {
    baris,
    ringkas: {
      total: baris.length,
      baru: cocok.filter((b) => !b.menimpa).length,
      menimpa: cocok.filter((b) => b.menimpa).length,
      ditolak: baris.length - cocok.length,
    },
  };
}

export type HasilCommitMs = {
  galat?: string;
  sukses?: string;
  peringatan?: string;
  urung?: TokenUrung;
};

const barisCommit = z.object({
  blok: z.string().trim().regex(/^[A-Z0-9]{1,8}$/),
  nomor: z.string().trim().regex(/^\d{1,4}$/),
  tahap: z.enum(TAHAP_MASSAL),
  tanggal: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  jumlah: z.number().int().min(0).max(MAKS_JUMLAH),
  jumlah2: z.number().int().min(0).max(MAKS_JUMLAH).nullable(),
  klon: z.string().nullable(),
  nomorForm: z.string().nullable(),
  catatan: z.string().nullable(),
  bedengId: z.number().int().positive(),
  klonId: z.number().int().positive().nullable().optional(),
});

/** Kolom jumlah yang diisi tiap tahap — cerminan `hitungKeluar` di lib/milestone. */
function kolomJumlah(tahap: TahapMassal, j1: number, j2: number | null) {
  switch (tahap) {
    case "semai":
      return { jumlahMasuk: j1 };
    case "kesiapan_batang_bawah":
      return { jumlahMasuk: j1, jumlahSiap: j1, jumlahBelumSiap: j2 ?? undefined };
    case "sambung":
      return { jumlahDisambung: j1, sisaTidakDisambung: j2 ?? undefined };
    case "monitoring":
      return { jumlahBerhasil: j1, jumlahGagal: j2 ?? undefined };
    case "seleksi":
      return { jumlahLayak: j1, jumlahReject: j2 ?? undefined };
  }
}

/**
 * Tahap 2: tulis riwayat. MENAMBAH, tidak menghapus apa pun.
 *
 * Baris yang bedeng+tahap+tanggalnya sudah ada DIPERBARUI, bukan disisipkan
 * lagi — sehingga berkas yang sama boleh diunggah dua kali tanpa menggandakan
 * riwayat. Status bedeng hanya dinaikkan, tidak pernah diturunkan: berkas
 * riwayat berisi tahap-tahap lama, dan mengurutkannya terbalik tidak boleh
 * membuat bedeng yang sudah siap salur kembali jadi semai.
 */
export async function commitMilestone(
  _prev: HasilCommitMs,
  formData: FormData,
): Promise<HasilCommitMs> {
  let sesi;
  try {
    sesi = await sesiUntukAksi();
  } catch (e) {
    return { galat: (e as Error).message };
  }

  let mentah: BarisPratinjauMs[];
  try {
    mentah = JSON.parse(String(formData.get("baris") ?? "[]"));
  } catch {
    return { galat: "Data pratinjau tidak terbaca. Ulangi unggah." };
  }
  if (!Array.isArray(mentah)) return { galat: "Data pratinjau tidak terbaca." };

  const divalidasi = z.array(barisCommit).safeParse(mentah.filter((b) => b?.cocok));
  if (!divalidasi.success) {
    return { galat: "Data pratinjau rusak atau kadaluarsa. Ulangi dari langkah unggah." };
  }
  const rows = divalidasi.data;
  if (rows.length === 0) return { galat: "Tidak ada baris yang bisa disimpan." };

  // Cocokkan ulang rujukan ke database — id dari klien bisa basi.
  const [adaBedeng, adaKlon] = await Promise.all([
    db
      .select({ id: bedeng.id })
      .from(bedeng)
      .where(inArray(bedeng.id, [...new Set(rows.map((r) => r.bedengId))])),
    db
      .select({ id: masterVarietas.id })
      .from(masterVarietas)
      .where(eq(masterVarietas.tipe, "entres")),
  ]);
  const setBedeng = new Set(adaBedeng.map((r) => r.id));
  const setKlon = new Set(adaKlon.map((r) => r.id));
  if (rows.some((r) => !setBedeng.has(r.bedengId) || (r.klonId && !setKlon.has(r.klonId)))) {
    return { galat: "Pratinjau tidak lagi cocok dengan database. Ulangi dari langkah unggah." };
  }

  /*
   * Invariant klon diperiksa ULANG di sini, bukan cukup di pratinjau.
   * Isi pratinjau datang dari klien dan bisa disunting sebelum dikirim balik;
   * penjagaan yang hanya hidup di sana bukan penjagaan.
   */
  const klonBedeng = await db
    .select({ id: bedeng.id, klonEntresId: bedeng.klonEntresId })
    .from(bedeng)
    .where(inArray(bedeng.id, [...new Set(rows.map((r) => r.bedengId))]));
  const petaKlonBedeng = new Map(klonBedeng.map((b) => [b.id, b.klonEntresId]));
  const bentrok = rows.filter(
    (r) =>
      r.tahap === "sambung" &&
      r.klonId != null &&
      petaKlonBedeng.get(r.bedengId) != null &&
      petaKlonBedeng.get(r.bedengId) !== r.klonId,
  );
  if (bentrok.length > 0) {
    const daftar = [...new Set(bentrok.map((b) => `${b.blok}-${b.nomor}`))].join(", ");
    return {
      galat:
        `Ditolak: ${bentrok.length} baris memakai klon entres yang berbeda dari klon ` +
        `bedengnya (${daftar}). Satu bedeng hanya boleh berisi satu klon entres ` +
        `(PRD §7.1). Ulangi dari langkah unggah setelah berkasnya dibetulkan.`,
    };
  }

  /*
   * Potret diambil SEBELUM transaksi dibuka dan dibaca lagi SESUDAH ia
   * di-commit. Keduanya lewat `db` biasa, bukan `tx`: yang perlu direkam
   * adalah keadaan yang benar-benar terlihat sebelum dan sesudah, bukan
   * keadaan sementara di dalam transaksi.
   *
   * Lingkupnya per bedeng yang tersentuh. Berkas 252 baris menyentuh ratusan
   * bedeng dan potretnya bisa melewati batas; bila itu terjadi undo tidak
   * ditawarkan dan alasannya disebut di layar.
   */
  const bedengTerlibat = [...new Set(rows.map((r) => r.bedengId))];
  const daftarBedeng = sql`(${sql.join(
    bedengTerlibat.map((i) => sql`${i}`),
    sql`, `,
  )})`;
  const rekam = perekam(`Import riwayat milestone ${rows.length} baris`, [
    "/blok",
    "/blok/[id]",
    "/blok/[id]/[bedengId]",
    "/dashboard",
    "/laporan/rekonsiliasi",
  ])
    .lingkup("bedeng", sql`id in ${daftarBedeng}`)
    .lingkup("batch", sql`bedeng_awal_id in ${daftarBedeng}`)
    .lingkup("catatan_tahap", sql`bedeng_id in ${daftarBedeng}`);
  await rekam.awal();

  /*
   * Diurutkan menurut tahap lalu tanggal supaya status bedeng berakhir pada
   * tahap TERTINGGI di berkas, berapa pun urutan barisnya di Excel.
   */
  const urut = [...rows].sort(
    (a, b) =>
      TAHAP_URUT.indexOf(a.tahap) - TAHAP_URUT.indexOf(b.tahap) ||
      a.tanggal.localeCompare(b.tanggal),
  );

  let ditulis = 0;
  let diperbarui = 0;
  let berselisih = 0;
  const statusAkhir = new Map<number, string>();
  const sambungAkhir = new Map<number, string>();
  /** Bedeng yang tersentuh; dipakai audit dan pesan hasil setelah transaksi. */
  let idBedeng: number[] = [];
  /** Baris yang ditulis, untuk dihitung rekonsiliasinya setelah semua masuk. */
  const tersentuh: {
    id: number;
    bedengId: number;
    tahap: TahapMassal;
    tanggal: string;
    masuk: number | null;
  }[] = [];

  /*
   * SATU TRANSAKSI untuk seluruh berkas.
   *
   * Sebelumnya tiap baris ditulis sendiri-sendiri, sehingga kegagalan di baris
   * ke-200 meninggalkan 199 baris pertama sudah tersimpan — berkas 222 baris
   * bisa berhenti separuh jalan tanpa ada yang tahu di mana batasnya, dan
   * mengulang unggahnya menimpa sebagian sambil menambah sisanya. Dengan
   * transaksi, berkas masuk seluruhnya atau tidak sama sekali.
   */
  await db.transaction(async (tx) => {
  for (const r of urut) {
    // Batch penampung; dibuat sekali per bedeng bila belum ada.
    let [bt] = await tx
      .select()
      .from(batch)
      .where(eq(batch.bedengAwalId, r.bedengId))
      .orderBy(asc(batch.id))
      .limit(1);
    if (!bt) {
      [bt] = await tx
        .insert(batch)
        .values({
          kode: `BL-${r.blok}${r.nomor}`,
          bedengAwalId: r.bedengId,
          jumlahAwal: r.tahap === "semai" ? r.jumlah : null,
          tanggalSemai: r.tahap === "semai" ? r.tanggal : null,
          sumberData: "baseline",
        })
        .returning();
    } else if (r.tahap === "semai" && bt.jumlahAwal === null) {
      await tx
        .update(batch)
        .set({ jumlahAwal: r.jumlah, tanggalSemai: r.tanggal })
        .where(eq(batch.id, bt.id));
    }

    /*
     * Populasi yang MASUK ke tahap ini — bahan rekonsiliasi.
     *
     * Template massal hanya punya kolom "Jumlah" dan "Jumlah 2", dan artinya
     * berpasangan: yang lanjut dan yang tertinggal. Jumlah keduanya adalah
     * populasi yang dinilai pada tahap itu — disambung + sisa, berhasil +
     * gagal, layak + reject. Untuk semai dan kesiapan, "Jumlah" sudah berarti
     * populasinya sendiri.
     *
     * Angka ini TIDAK disimpan ke kolom `jumlahMasuk`. Menyimpannya akan
     * mengubah `corong()` di kpi.ts, yang mengambil milestone paling awal
     * ber-`jumlah_masuk` sebagai populasi — bedeng baseline yang masuk sistem
     * langsung di tahap sambung tiba-tiba akan ikut terhitung. Ia hanya dipakai
     * untuk menghitung selisih.
     */
    const masukRekon =
      r.tahap === "semai" || r.tahap === "kesiapan_batang_bawah"
        ? r.jumlah
        : r.jumlah + (r.jumlah2 ?? 0);

    const angka = kolomJumlah(r.tahap, r.jumlah, r.jumlah2);
    const isi = {
      ...angka,
      jumlahKeluar: hitungKeluar(r.tahap, {
        jumlahMasuk: "jumlahMasuk" in angka ? angka.jumlahMasuk : null,
        jumlahDisambung: "jumlahDisambung" in angka ? angka.jumlahDisambung : null,
        jumlahBerhasil: "jumlahBerhasil" in angka ? angka.jumlahBerhasil : null,
        jumlahLayak: "jumlahLayak" in angka ? angka.jumlahLayak : null,
      }),
      klonEntresId: r.tahap === "sambung" ? r.klonId ?? null : undefined,
      nomorForm: r.nomorForm ?? undefined,
      catatan: r.catatan ?? undefined,
    };

    const [ada] = await tx
      .select({ id: catatanTahap.id })
      .from(catatanTahap)
      .where(
        and(
          eq(catatanTahap.bedengId, r.bedengId),
          eq(catatanTahap.tahap, r.tahap),
          eq(catatanTahap.tanggalAktivitas, r.tanggal),
        ),
      )
      .limit(1);

    let idCatatan: number;
    if (ada) {
      await tx.update(catatanTahap).set(isi).where(eq(catatanTahap.id, ada.id));
      idCatatan = ada.id;
      diperbarui++;
    } else {
      const [baru] = await tx
        .insert(catatanTahap)
        .values({
          bedengId: r.bedengId,
          batchId: bt.id,
          tahap: r.tahap,
          tanggalAktivitas: r.tanggal,
          sumberData: "baseline",
          createdBy: sesi.userId,
          ...isi,
        })
        .returning({ id: catatanTahap.id });
      idCatatan = baru.id;
      ditulis++;
    }
    tersentuh.push({
      id: idCatatan,
      bedengId: r.bedengId,
      tahap: r.tahap,
      tanggal: r.tanggal,
      masuk: masukRekon,
    });

    statusAkhir.set(r.bedengId, STATUS_SETELAH[r.tahap]);
    if (r.tahap === "sambung") {
      /*
       * Klon hanya DIISI bila bedeng belum berklon. Menggantinya dengan yang
       * berbeda sudah ditolak di awal fungsi ini; jalur sahnya adalah aksi
       * "Ganti klon entres" yang menuntut alasan dan tercatat permanen.
       */
      if (r.klonId && petaKlonBedeng.get(r.bedengId) == null) {
        await tx
          .update(bedeng)
          .set({ klonEntresId: r.klonId })
          .where(eq(bedeng.id, r.bedengId));
        petaKlonBedeng.set(r.bedengId, r.klonId);
      }
      const kini = sambungAkhir.get(r.bedengId);
      if (!kini || r.tanggal > kini) sambungAkhir.set(r.bedengId, r.tanggal);
    }
  }

  /*
   * Status DAN tanggal sambung hanya boleh MAJU.
   *
   * Berkas riwayat berisi tahap-tahap lama, jadi keduanya rawan mundur.
   * Untuk status, mengurutkan berkas terbalik tidak boleh membuat bedeng yang
   * sudah siap salur kembali jadi semai. Untuk tanggal, mengimpor catatan
   * sambung yang lebih tua tidak boleh menggeser `tanggalSambungSelesai` ke
   * belakang — jendela monitoring H+14..H+21 dihitung dari kolom itu, sehingga
   * tanggal yang mundur memunculkan tunggakan palsu untuk bedeng yang sudah
   * selesai dimonitor.
   */
    idBedeng = [...new Set([...statusAkhir.keys(), ...sambungAkhir.keys()])];
  const posisi = await tx
    .select({
      id: bedeng.id,
      status: bedeng.status,
      tanggalSambungSelesai: bedeng.tanggalSambungSelesai,
    })
    .from(bedeng)
    .where(inArray(bedeng.id, idBedeng));

  for (const b of posisi) {
    const patch: Partial<typeof bedeng.$inferInsert> = {};

    const statusBaru = statusAkhir.get(b.id);
    if (
      statusBaru &&
      (TAHAP_TERCAPAI[statusBaru] ?? -1) > (TAHAP_TERCAPAI[b.status] ?? -1)
    ) {
      patch.status = statusBaru as typeof bedeng.$inferInsert.status;
    }

    const sambungBaru = sambungAkhir.get(b.id);
    if (sambungBaru && bolehMajuTanggalSambung(b.tanggalSambungSelesai, sambungBaru)) {
      patch.tanggalSambungSelesai = sambungBaru;
    }

    if (Object.keys(patch).length > 0) {
      await tx.update(bedeng).set(patch).where(eq(bedeng.id, b.id));
    }
  }

    /*
     * REKONSILIASI, dihitung setelah seluruh baris masuk.
     *
     * Sebelum ini import sama sekali tidak menghitungnya: `selisihBelumDijelaskan`
     * tidak pernah diset, sehingga baris hasil import tidak pernah muncul di
     * Daftar tunggakan maupun Laporan rekonsiliasi. Import karenanya menjadi
     * pintu belakang yang melewati seluruh kontrol integritas yang ditegakkan
     * form — "monitoring berhasil 50.000" pada bedeng yang hanya 5.000
     * disambung masuk tanpa satu pun tanda.
     *
     * Dihitung SETELAH semua tulis, bukan per baris saat menulis: satu berkas
     * bisa memuat beberapa tahap untuk bedeng yang sama, dan tahap berikutnya
     * hanya bisa dibandingkan bila tahap sebelumnya sudah ada di tabel.
     * Pembacaannya lewat `tx` yang sama — dari luar transaksi, baris yang belum
     * di-commit tidak terlihat dan hasilnya akan menghitung keadaan lama.
     */
    for (const t of tersentuh) {
      const rekon = await hitungRekonsiliasi(
        t.bedengId,
        t.tahap,
        t.masuk,
        t.tanggal,
        tx as Pelaksana,
      );
      if (!rekon.seimbang) berselisih++;
      await tx
        .update(catatanTahap)
        .set({ selisihBelumDijelaskan: !rekon.seimbang })
        .where(eq(catatanTahap.id, t.id));
    }
  });

  await rekam.akhir();
  const urung = await catatDenganUrung(
    sesi,
    "impor",
    "catatan_tahap",
    null,
    `Import riwayat milestone: ${ditulis} catatan baru, ${diperbarui} diperbarui, ` +
      `${idBedeng.length} bedeng terpengaruh, ${berselisih} baris berselisih`,
    rekam,
  );
  revalidatePath("/blok");
  revalidatePath("/blok/[id]", "page");

  const catatanUrung = urung
    ? undefined
    : "Berkas ini terlalu besar untuk direkam, jadi tidak bisa diurungkan sekali tekan.";

  return {
    urung,
    sukses:
      `${ditulis} catatan baru ditulis` +
      (diperbarui > 0 ? `, ${diperbarui} catatan diperbarui` : "") +
      `, menyentuh ${idBedeng.length} bedeng.`,
    /*
     * Selisih disebut di layar, bukan hanya ditandai di database. Berkas ratusan
     * baris yang seluruhnya "berhasil" padahal separuhnya tidak balance akan
     * dianggap beres oleh operator kalau angkanya tidak pernah muncul.
     */
    peringatan:
      [
        berselisih > 0
          ? `${berselisih} baris jumlahnya tidak balance dengan tahap sebelumnya dan ` +
            `ditandai selisih. Data tetap tersimpan (PRD §7.2) — periksa di Laporan ` +
            `rekonsiliasi atau lewat Daftar tunggakan.`
          : undefined,
        catatanUrung,
      ]
        .filter(Boolean)
        .join(" ") || undefined,
  };
}
