/**
 * Mesin "urungkan": memotret baris SEBELUM dan SESUDAH sebuah aksi, lalu
 * mengembalikannya persis seperti semula bila diminta.
 *
 * KENAPA GENERIK, BUKAN PEMBATAL PER AKSI.
 * Aplikasi ini punya lebih dari tiga puluh aksi yang menulis, dan hampir
 * semuanya menyentuh lebih dari satu tabel. Menyimpan catatan sambung tidak
 * hanya menyisipkan satu baris: ia menaikkan `bedeng.status`, menggeser
 * `bedeng.tanggal_sambung_selesai`, kadang mengisi `batch.jumlah_awal`, dan
 * menyalakan `selisih_belum_dijelaskan` pada catatan LAIN di bedeng yang sama.
 * Pembatal yang ditulis tangan untuk tiap aksi berarti tiga puluh kesempatan
 * melupakan satu di antaranya, dan yang terlupakan tidak akan terlihat sampai
 * angkanya sudah salah di laporan.
 *
 * Karena itu yang direkam bukan "apa yang saya lakukan", melainkan LINGKUP
 * yang mungkin tersentuh — misalnya "seluruh catatan tahap milik bedeng ini".
 * Potret diambil dua kali dengan predikat yang sama, sehingga baris yang
 * disisipkan, diubah, maupun dihapus terdeteksi sendiri tanpa perlu
 * disebutkan. Pemulihannya lalu cuma satu hal: kembalikan yang sebelum.
 *
 * TIGA PENJAGA yang membuatnya boleh dipercaya:
 *  1. Daftar putih tabel dan kolom. Nama identifier tidak pernah datang dari
 *     pengguna; keduanya dicocokkan ke katalog Postgres sebelum dipakai.
 *  2. Pemeriksaan tabrakan. Saat diurungkan, keadaan sekarang dibandingkan
 *     dengan potret SESUDAH. Bila ada yang mengubahnya di sela-sela, undo
 *     DITOLAK — lebih baik gagal terang-terangan daripada menimpa pekerjaan
 *     orang lain.
 *  3. Batas ukuran. Perubahan yang terlalu besar (import ratusan baris)
 *     tidak menawarkan undo alih-alih menyimpan potret raksasa di audit log.
 *
 * Undo BUKAN penghapusan jejak. `urungkan()` di `urung-actions.ts` menulis
 * entri audit baru dan menandai entri aslinya — PRD §14 menghendaki setiap
 * perubahan data punya jejak, termasuk perubahan yang membatalkan perubahan.
 */

import "server-only";
import { db } from "@/db";
import { sql, type SQL } from "drizzle-orm";
import { catatAudit, type AksiAudit } from "./audit";
import type { Sesi } from "./auth";
import type { TokenUrung } from "./hasil-aksi";
import type { Pelaksana } from "./milestone";
import { kunciTulisPemeliharaan } from "./pemeliharaan-kunci";
import { idSah as idBarisSah } from "./validasi";

/**
 * Tabel yang boleh dipotret, DIURUTKAN dari induk ke anak.
 *
 * Urutannya bukan hiasan: saat memulihkan, penyisipan berjalan dari induk ke
 * anak dan penghapusan dari anak ke induk, supaya kunci asing tidak pernah
 * menunjuk baris yang belum ada atau sudah hilang.
 */
export const TABEL_URUNG = [
  "users",
  "pengaturan",
  "blok",
  "master_varietas",
  "master_personel",
  "armada",
  "kelompok_tani",
  "penerimaan_benih",
  "bedeng",
  "batch",
  "trip",
  "bast",
  "catatan_tahap",
  "log_pemeliharaan",
  "kematian_bibit",
  "perpindahan_bibit",
  "trip_muatan",
  "alokasi_bast",
  "koreksi",
  "laporan_snapshot",
] as const;

export type TabelUrung = (typeof TABEL_URUNG)[number];

const PERINGKAT = new Map(TABEL_URUNG.map((t, i) => [t, i]));

/**
 * Kolom pengenal baris tiap tabel. Hampir semua tabel memakai `id` serial;
 * `pengaturan` satu-satunya yang berkunci teks (`kunci`, mis. "proyeksi_capaian")
 * dan tidak punya kolom `id` sama sekali.
 *
 * Dulu mesin ini selalu memotret `t.id`, sehingga SETIAP simpan pengaturan
 * gagal dengan "column t.id does not exist" — halaman Pengaturan praktis tidak
 * bisa dipakai. Nama kolom di sini konstanta kode, tidak pernah dari pengguna.
 */
const KOLOM_KUNCI: Partial<Record<TabelUrung, string>> = {
  pengaturan: "kunci",
};

const kolomKunci = (t: TabelUrung) => KOLOM_KUNCI[t] ?? "id";

/** Tabel berkunci serial butuh id bulat; tabel berkunci teks butuh string. */
const idPotretSah = (t: TabelUrung, id: unknown): boolean =>
  kolomKunci(t) === "id" ? Number.isInteger(id) : typeof id === "string" && id.length > 0;

/**
 * Batas jumlah baris yang disimpan sebagai potret.
 *
 * Import riwayat milestone menyentuh ratusan bedeng sekaligus; potretnya bisa
 * ratusan ribu karakter dan akan menggemukkan audit log yang justru harus
 * ringan dibaca. Di atas batas ini undo tidak ditawarkan sama sekali — lebih
 * jujur daripada menawarkan tombol yang lalu gagal.
 */
export const BATAS_BARIS_POTRET = 3000;

export type Potret = {
  tabel: TabelUrung;
  /** Nilai kolom kunci baris (lihat KOLOM_KUNCI): angka untuk `id`, teks untuk `kunci`. */
  id: number | string;
  /** Isi baris sebagai jsonb; `null` berarti baris itu belum/tidak ada. */
  baris: Record<string, unknown> | null;
};

export type Perubahan = {
  versi: 1;
  /** Kalimat pendek untuk snackbar, mis. "Hapus personel Andi". */
  label: string;
  /** Path yang harus disegarkan setelah undo — sama dengan yang disegarkan aksi. */
  jalur: string[];
  sebelum: Potret[];
  sesudah: Potret[];
};

/**
 * Kolom yang TIDAK IKUT dipotret.
 *
 * Potret disimpan di `audit_log.detail`, dan audit log dibaca Manager serta
 * ikut terbawa dalam setiap cadangan database. Hash kata sandi tidak punya
 * urusan di sana: menyalinnya ke tabel kedua memperluas tempat ia bisa bocor
 * tanpa menambah satu pun manfaat.
 *
 * Akibatnya "reset sandi" tidak bisa diurungkan — dan memang tidak
 * ditawarkan Undo-nya. Lebih baik satu tombol yang absen daripada satu tombol
 * yang mengaku memulihkan sandi lama padahal tidak.
 */
const KOLOM_RAHASIA: Partial<Record<TabelUrung, string[]>> = {
  users: ["password_hash"],
};

type Lingkup = { tabel: TabelUrung; where: SQL };

const kunci = (t: string, id: number | string) => `${t}#${id}`;

async function ambil(
  pelaksana: Pelaksana,
  lingkup: Lingkup[],
): Promise<Potret[]> {
  const hasil: Potret[] = [];
  for (const l of lingkup) {
    const kol = kolomKunci(l.tabel);
    const rows = (await pelaksana.execute(
      sql`select t.${sql.raw(`"${kol}"`)}::text id, to_jsonb(t.*) baris from ${sql.raw(`"${l.tabel}"`)} t where ${l.where}`,
    )) as unknown as { id: string; baris: Record<string, unknown> }[];
    const rahasia = KOLOM_RAHASIA[l.tabel];
    for (const r of rows) {
      const baris = { ...r.baris };
      for (const k of rahasia ?? []) delete baris[k];
      hasil.push({ tabel: l.tabel, id: kol === "id" ? Number(r.id) : String(r.id), baris });
    }
  }
  return hasil;
}

/**
 * Perekam satu aksi.
 *
 * Pemakaiannya sengaja cuma tiga baris di sisi aksi:
 *
 *   const rekam = perekam("Hapus personel Andi", ["/master/personel"]);
 *   rekam.lingkup("master_personel", sql`id = ${id}`);
 *   await rekam.awal();
 *   ... tulis perubahan ...
 *   await rekam.akhir();
 *   return { sukses: "...", urung: await rekam.simpan(sesi, "hapus", "master_personel", id) };
 *
 * Predikat lingkup HARUS bisa dinilai sebelum maupun sesudah perubahan.
 * Untuk baris baru yang idnya belum ada, pakai predikat yang lebih luas —
 * `blok_id = X` untuk bedeng, atau seluruh tabel untuk tabel master yang
 * isinya hanya puluhan baris.
 */
export class Perekam {
  private readonly daftar: Lingkup[] = [];
  private sebelum: Potret[] = [];
  private sesudah: Potret[] = [];
  private terlaluBesar = false;
  private sudahAwal = false;

  constructor(
    readonly label: string,
    readonly jalur: string[],
  ) {}

  lingkup(tabel: TabelUrung, where: SQL): this {
    this.daftar.push({ tabel, where });
    return this;
  }

  async awal(pelaksana: Pelaksana = db): Promise<void> {
    this.sebelum = await ambil(pelaksana, this.daftar);
    this.sudahAwal = true;
    if (this.sebelum.length > BATAS_BARIS_POTRET) this.terlaluBesar = true;
  }

  /**
   * @throws bila `awal()` tidak pernah dipanggil.
   *
   * Potret awal yang KOSONG dan potret awal yang TIDAK PERNAH DIAMBIL
   * menghasilkan larik yang sama persis, tetapi artinya berlawanan: yang
   * pertama berarti "belum ada baris", yang kedua berarti kita tidak tahu.
   * Tanpa penjagaan ini, satu pemanggil yang lupa memanggil `awal()` akan
   * menghasilkan rekaman yang menyatakan seluruh baris dalam lingkupnya baru
   * lahir — dan menekan Urungkan akan MENGHAPUS semuanya, misalnya seluruh
   * catatan tahap satu bedeng. Lebih baik gagal saat aksinya berjalan.
   */
  async akhir(pelaksana: Pelaksana = db): Promise<void> {
    if (!this.sudahAwal) {
      throw new Error(
        "Perekam.akhir() dipanggil tanpa Perekam.awal() — potret sebelum tidak ada.",
      );
    }
    if (this.terlaluBesar) return;
    this.sesudah = await ambil(pelaksana, this.daftar);
    if (this.sesudah.length > BATAS_BARIS_POTRET) this.terlaluBesar = true;
  }

  /**
   * Perubahan yang benar-benar terjadi, atau `null` bila tidak ada yang
   * berubah maupun bila potretnya melebihi batas.
   *
   * Baris yang tidak berubah DIBUANG dari keduanya. Aksi yang menyentuh satu
   * baris di bedeng berisi tiga puluh catatan tidak perlu menyimpan dua puluh
   * sembilan salinan yang sama persis.
   */
  perubahan(): Perubahan | null {
    if (this.terlaluBesar) return null;

    const petaSebelum = new Map(this.sebelum.map((p) => [kunci(p.tabel, p.id), p]));
    const petaSesudah = new Map(this.sesudah.map((p) => [kunci(p.tabel, p.id), p]));
    const semua = new Set([...petaSebelum.keys(), ...petaSesudah.keys()]);

    const sebelum: Potret[] = [];
    const sesudah: Potret[] = [];
    for (const k of semua) {
      const a = petaSebelum.get(k);
      const b = petaSesudah.get(k);
      if (JSON.stringify(a?.baris ?? null) === JSON.stringify(b?.baris ?? null)) continue;
      const contoh = (a ?? b)!;
      sebelum.push(a ?? { tabel: contoh.tabel, id: contoh.id, baris: null });
      sesudah.push(b ?? { tabel: contoh.tabel, id: contoh.id, baris: null });
    }

    if (sebelum.length === 0) return null;
    return { versi: 1, label: this.label, jalur: this.jalur, sebelum, sesudah };
  }
}

export function perekam(label: string, jalur: string[]): Perekam {
  return new Perekam(label, jalur);
}

/* -------------------------------------------------------------------- */
/* Pemulihan                                                             */
/* -------------------------------------------------------------------- */

/** Kolom sah tiap tabel, dibaca dari katalog — bukan dari isi audit log. */
async function kolomTabel(pelaksana: Pelaksana, tabel: TabelUrung): Promise<Set<string>> {
  const rows = (await pelaksana.execute(sql`
    select column_name from information_schema.columns
    where table_schema = 'public' and table_name = ${tabel}
  `)) as unknown as { column_name: string }[];
  return new Set(rows.map((r) => r.column_name));
}

export class TabrakanUrung extends Error {}

/**
 * Mengembalikan keadaan ke potret `sebelum`.
 *
 * Dijalankan dalam SATU transaksi: pemulihan yang berhenti separuh jalan
 * meninggalkan keadaan yang bukan sebelum maupun sesudah, dan itu lebih buruk
 * daripada tidak mengurungkan sama sekali.
 */
export async function pulihkan(p: Perubahan): Promise<void> {
  if (p.versi !== 1) throw new Error("Bentuk rekaman perubahan tidak dikenal.");

  const sah = (t: string): t is TabelUrung =>
    (TABEL_URUNG as readonly string[]).includes(t);
  for (const x of [...p.sebelum, ...p.sesudah]) {
    if (!sah(x.tabel)) throw new Error(`Tabel "${x.tabel}" tidak boleh dipulihkan.`);
    if (!idPotretSah(x.tabel, x.id)) throw new Error("Id baris tidak sah.");
  }

  await db.transaction(async (tx) => {
    // Undo pemeliharaan ikut protokol writer manual/impor. Jangan sampai undo
    // log lama menghapus kematian yang baru ditautkan melalui ON DELETE CASCADE.
    const tabelPemeliharaan = new Set(["log_pemeliharaan", "kematian_bibit"]);
    if ([...p.sebelum, ...p.sesudah].some(s => tabelPemeliharaan.has(s.tabel))) {
      await kunciTulisPemeliharaan(tx);
      const logDihapus = p.sebelum.filter(s => s.tabel === "log_pemeliharaan" && s.baris === null).map(s => Number(s.id));
      if (logDihapus.length) {
        const anakIkutDihapus = new Set(p.sebelum.filter(s => s.tabel === "kematian_bibit" && s.baris === null).map(s => Number(s.id)));
        const anak = (await tx.execute(sql`select id from kematian_bibit where log_pemeliharaan_id in (${sql.join(logDihapus.map(id => sql`${id}`), sql`, `)})`)) as unknown as { id: number }[];
        if (anak.some(a => !anakIkutDihapus.has(a.id))) {
          throw new TabrakanUrung("Log sudah dipakai catatan kematian baru; tidak dapat diurungkan tanpa menghapus riwayat terkait. Gunakan alur koreksi.");
        }
      }
    }
    /*
     * PEMERIKSAAN TABRAKAN.
     *
     * Undo hanya sah bila dunia belum bergerak sejak aksinya. Bila operator
     * lain sudah menyunting baris yang sama, memulihkan potret lama akan
     * menghapus pekerjaannya tanpa dia tahu. Lebih baik menolak.
     */
    for (const s of p.sesudah) {
      const [kini] = (await tx.execute(
        sql`select to_jsonb(t.*) baris from ${sql.raw(`"${s.tabel}"`)} t where t.${sql.raw(`"${kolomKunci(s.tabel)}"`)} = ${s.id}`,
      )) as unknown as { baris: Record<string, unknown> }[];

      /*
       * Kolom rahasia dibuang dari baris hidup SEBELUM dibandingkan.
       *
       * Potret tidak pernah memuatnya (lihat KOLOM_RAHASIA), sedangkan
       * `to_jsonb(t.*)` selalu memuat seluruh kolom. Tanpa penyamaan ini,
       * tiap baris `users` selalu terlihat "sudah berubah" dan undo apa pun
       * yang menyentuh tabel itu ditolak tanpa ada yang benar-benar berubah.
       */
      let sekarang: Record<string, unknown> | null = null;
      if (kini?.baris) {
        sekarang = { ...kini.baris };
        for (const k of KOLOM_RAHASIA[s.tabel] ?? []) delete sekarang[k];
      }

      if (JSON.stringify(sekarang) !== JSON.stringify(s.baris)) {
        throw new TabrakanUrung(
          "Data sudah berubah lagi setelah aksi ini, jadi tidak bisa diurungkan " +
            "tanpa menimpa perubahan yang lebih baru. Betulkan lewat form atau Koreksi angka.",
        );
      }
    }

    const naik = [...p.sebelum].sort(
      (a, b) => PERINGKAT.get(a.tabel)! - PERINGKAT.get(b.tabel)!,
    );

    // Anak ke induk: baris yang harus hilang dibuang lebih dulu.
    for (const s of [...naik].reverse()) {
      if (s.baris === null) {
        await tx.execute(
          sql`delete from ${sql.raw(`"${s.tabel}"`)} where ${sql.raw(`"${kolomKunci(s.tabel)}"`)} = ${s.id}`,
        );
      }
    }

    // Induk ke anak: baris yang harus ada dikembalikan.
    const tersentuh = new Set<TabelUrung>();
    const katalog = new Map<TabelUrung, Set<string>>();
    for (const s of naik) {
      if (s.baris === null) continue;
      tersentuh.add(s.tabel);

      // Katalog kolom hanya bergantung pada NAMA tabel, jadi diingat sekali
      // per tabel. Sebelumnya satu kueri information_schema per baris:
      // pemulihan mendekati batas 3.000 baris berarti ribuan kueri tambahan
      // di dalam transaksi yang sedang memegang kunci baris.
      let kolomSah = katalog.get(s.tabel);
      if (!kolomSah) {
        kolomSah = await kolomTabel(tx as Pelaksana, s.tabel);
        katalog.set(s.tabel, kolomSah);
      }
      const kolom = Object.keys(s.baris).filter((c) => kolomSah.has(c));
      if (kolom.length === 0) throw new Error(`Potret ${s.tabel} tidak punya kolom sah.`);

      const json = JSON.stringify(s.baris);
      const [ada] = (await tx.execute(
        sql`select 1 x from ${sql.raw(`"${s.tabel}"`)} where ${sql.raw(`"${kolomKunci(s.tabel)}"`)} = ${s.id}`,
      )) as unknown as { x: number }[];

      if (ada) {
        const set = kolom.map((c) => `"${c}" = r."${c}"`).join(", ");
        await tx.execute(sql`
          update ${sql.raw(`"${s.tabel}"`)} x
          set ${sql.raw(set)}
          from jsonb_populate_record(null::${sql.raw(`"${s.tabel}"`)}, ${json}::jsonb) r
          where x.${sql.raw(`"${kolomKunci(s.tabel)}"`)} = ${s.id}
        `);
      } else {
        /*
         * MENYISIPKAN baris pada tabel yang punya kolom rahasia ditolak.
         *
         * Potretnya sengaja tidak memuat kolom itu, jadi `jsonb_populate_record`
         * akan mengisinya NULL — baris `users` yang kembali tanpa hash sandi.
         * Bila kolomnya NOT NULL, yang muncul galat Postgres mentah di tengah
         * transaksi; bila suatu saat dilonggarkan, yang lahir adalah akun tanpa
         * sandi. Keduanya lebih buruk daripada menolak dengan kalimat yang
         * menjelaskan sebabnya. Memperbarui baris yang MASIH ADA tetap boleh:
         * kolom rahasianya tidak ikut disentuh.
         */
        if ((KOLOM_RAHASIA[s.tabel] ?? []).length > 0) {
          throw new TabrakanUrung(
            `Baris pada tabel "${s.tabel}" tidak bisa dikembalikan karena ` +
              `sebagian kolomnya sengaja tidak direkam. Pulihkan lewat jalur ` +
              `khusus tabel itu.`,
          );
        }
        await tx.execute(sql`
          insert into ${sql.raw(`"${s.tabel}"`)}
          select * from jsonb_populate_record(null::${sql.raw(`"${s.tabel}"`)}, ${json}::jsonb)
        `);
      }
    }

    /*
     * Urutan serial disetel ulang setelah penyisipan ber-id eksplisit.
     * Tanpa ini, `nextval` masih menunjuk angka yang sudah terpakai dan
     * penyimpanan BERIKUTNYA gagal dengan galat kunci ganda — jauh dari
     * tempat kejadian dan hampir mustahil ditelusuri.
     */
    for (const t of tersentuh) {
      // Tabel berkunci teks tidak punya urutan serial untuk disetel.
      if (kolomKunci(t) !== "id") continue;
      await tx.execute(sql`
        select setval(
          pg_get_serial_sequence(${t}, 'id'),
          greatest((select coalesce(max(id), 1) from ${sql.raw(`"${t}"`)}), 1)
        )
      `);
    }
  });
}

/* -------------------------------------------------------------------- */
/* Jembatan ke audit log                                                 */
/* -------------------------------------------------------------------- */

/**
 * Menulis entri audit SEKALIGUS menyimpan rupa-sebelum di kolom `detail`,
 * lalu mengembalikan token untuk tombol Undo di snackbar.
 *
 * Mengembalikan `undefined` bila tidak ada yang berubah atau perubahannya
 * terlalu besar untuk dipotret. Snackbar lalu tampil tanpa tombol Undo —
 * bukan dengan tombol yang menipu.
 */
export async function catatDenganUrung(
  sesi: Sesi,
  aksi: Parameters<typeof catatAudit>[1],
  tabel: string,
  recordId: number | null,
  ringkasan: string,
  rekam: Perekam,
): Promise<TokenUrung | undefined> {
  const perubahan = rekam.perubahan();
  const auditId = await catatAudit(sesi, aksi, tabel, recordId, ringkasan, {
    perubahan: perubahan ?? undefined,
  });
  return perubahan ? { auditId, label: perubahan.label } : undefined;
}

/**
 * Bungkus satu aksi tulis: potret → kerjakan → potret → catat audit.
 *
 * Bentuk ini dipakai hampir seluruh server action supaya urutannya tidak
 * pernah tertukar. Yang paling mudah keliru bila ditulis ulang tiap kali
 * adalah mengambil potret AWAL setelah menulis — kesalahan yang tidak
 * menimbulkan galat apa pun, hanya membuat Undo memulihkan keadaan yang sudah
 * berubah, dan baru ketahuan ketika ada yang benar-benar menekannya.
 *
 * `kerja` mengembalikan id baris pokok untuk audit log, atau `null` bila aksi
 * itu tidak berpusat pada satu baris (mis. import massal).
 */
export async function rekamAksi(
  sesi: Sesi,
  o: {
    aksi: AksiAudit;
    tabel: TabelUrung;
    label: string;
    jalur: string[];
    /**
     * Lingkup potret. Bawaannya SELURUH `tabel` — benar untuk tabel master
     * yang isinya puluhan baris, dan wajib diganti untuk tabel besar seperti
     * `catatan_tahap`, mis. `[["catatan_tahap", sql`bedeng_id = ${id}`]]`.
     */
    lingkup?: [TabelUrung, SQL][];
  },
  kerja: () => Promise<number | null>,
): Promise<{ recordId: number | null; urung?: TokenUrung }> {
  const rekam = perekam(o.label, o.jalur);
  for (const [t, w] of o.lingkup ?? [[o.tabel, sql`true`]]) rekam.lingkup(t, w);

  await rekam.awal();
  const recordId = await kerja();
  await rekam.akhir();

  const urung = await catatDenganUrung(sesi, o.aksi, o.tabel, recordId, o.label, rekam);
  return { recordId, urung };
}

/* -------------------------------------------------------------------- */
/* Menjalankan urungkan                                                  */
/* -------------------------------------------------------------------- */

/**
 * Batas usia entri yang boleh diurungkan.
 *
 * Tombolnya sendiri hanya hidup selama snackbar tampil (belasan detik), jadi
 * batas ini bukan pengatur pengalaman melainkan pagar: ia menutup kemungkinan
 * token lama dikirim ulang berjam-jam kemudian, saat keadaan database sudah
 * jauh berbeda. Dilonggarkan ke lima belas menit supaya jaringan lambat atau
 * tab yang sempat ditinggal tidak ikut tertolak.
 */
export const BATAS_MENIT_URUNG = 15;

type EntriAudit = {
  id: number;
  tabel: string | null;
  record_id: number | null;
  ringkasan: string | null;
  user_id: number | null;
  detail: { perubahan?: Perubahan; diurungkanOleh?: number } | null;
  umur_menit: number;
};

export type HasilUrung = {
  galat?: string;
  sukses?: string;
  /** Path yang perlu disegarkan pemanggil; hanya terisi bila berhasil. */
  jalur?: string[];
};

/**
 * Inti "urungkan", tanpa sesi peramban dan tanpa `revalidatePath`.
 *
 * Dipisah dari server action-nya supaya seluruh penjagaan di sini — pemilik,
 * usia, sudah pernah diurungkan, tabrakan — bisa diuji langsung oleh skrip
 * tanpa memalsukan kuki. Yang tinggal di action hanyalah pengambilan sesi dan
 * penyegaran halaman.
 */
export async function urungkanEntri(sesi: Sesi, auditId: number): Promise<HasilUrung> {
  if (idBarisSah(auditId) === null) {
    return { galat: "Tanda urungkan tidak sah." };
  }

  const [entri] = (await db.execute(sql`
    select id, tabel, record_id, ringkasan, user_id, detail,
           extract(epoch from (now() - created_at)) / 60 umur_menit
    from audit_log where id = ${auditId}
  `)) as unknown as EntriAudit[];

  if (!entri) return { galat: "Entri yang mau diurungkan tidak ditemukan." };

  /*
   * Hanya pelakunya sendiri. Undo adalah "saya keliru barusan", bukan alat
   * membatalkan pekerjaan orang lain — yang itu punya jalurnya sendiri
   * (Koreksi angka, Batalkan BAST) dan menuntut alasan tertulis.
   */
  if (entri.user_id !== sesi.userId) {
    return { galat: "Hanya yang melakukan perubahan yang bisa mengurungkannya." };
  }
  if (entri.detail?.diurungkanOleh) {
    return { galat: "Perubahan ini sudah diurungkan sebelumnya." };
  }
  if (Number(entri.umur_menit) > BATAS_MENIT_URUNG) {
    return {
      galat:
        `Perubahan ini sudah lewat ${BATAS_MENIT_URUNG} menit sehingga tidak bisa ` +
        `diurungkan lagi. Betulkan lewat form.`,
    };
  }

  const perubahan = entri.detail?.perubahan;
  if (!perubahan) {
    return {
      galat: "Perubahan ini tidak merekam rupa-sebelumnya, jadi tidak bisa diurungkan.",
    };
  }

  try {
    await pulihkan(perubahan);
  } catch (e) {
    if (e instanceof TabrakanUrung) return { galat: e.message };
    return {
      galat: `Gagal mengurungkan: ${e instanceof Error ? e.message : "galat tidak dikenal"}.`,
    };
  }

  const idBaru = await catatAudit(
    sesi,
    "koreksi",
    entri.tabel ?? "audit_log",
    entri.record_id,
    `Urungkan: ${entri.ringkasan ?? perubahan.label}`,
    { mengurungkan: entri.id },
  );

  /*
   * Entri asli DITANDAI, bukan dihapus. Riwayat tetap memuat keduanya:
   * perubahannya pernah terjadi, lalu ditarik kembali (PRD §14). Penandaan
   * ini pula yang mencegah satu token dipakai dua kali.
   */
  await db.execute(sql`
    update audit_log
    set detail = jsonb_set(coalesce(detail, '{}'::jsonb), '{diurungkanOleh}', to_jsonb(${idBaru}::int))
    where id = ${entri.id}
  `);

  return { sukses: `Diurungkan: ${perubahan.label}.`, jalur: perubahan.jalur };
}

/**
 * Kabar tertunda untuk token yang dititipkan lewat URL.
 *
 * Aksi yang membuat halamannya sendiri lenyap — hapus blok, hapus draft BAST
 * — harus mengalihkan halaman lewat `redirect()` di SERVER. Percobaan
 * mengalihkannya dari klien (supaya hasilnya sempat dibaca dan snackbar
 * muncul) gagal: setiap server action yang menyegarkan apa pun membuat Next
 * merender ulang halaman berjalan, halaman itu tidak menemukan barisnya lalu
 * menjadi 404, dan komponennya dilepas sebelum sempat berpindah. Yang tersisa
 * di layar hanyalah 404 dengan snackbar melayang di atasnya.
 *
 * Jadi `redirect()` dipulihkan, dan nomor entri auditnya dititipkan sebagai
 * parameter URL di tujuan. Yang lewat URL hanya ANGKA; kalimatnya diambil di
 * sini dari audit log. Membiarkan teksnya ikut di URL berarti satu tautan
 * kiriman bisa memunculkan snackbar palsu berbunyi apa saja.
 */
export async function kabarUrungTertunda(
  sesi: Sesi,
  auditId: number,
): Promise<{ pesan: string; urung: TokenUrung } | null> {
  if (idBarisSah(auditId) === null) return null;

  const [entri] = (await db.execute(sql`
    select id, user_id, detail,
           extract(epoch from (now() - created_at)) / 60 umur_menit
    from audit_log where id = ${auditId}
  `)) as unknown as EntriAudit[];

  if (!entri) return null;
  if (entri.user_id !== sesi.userId) return null;
  if (entri.detail?.diurungkanOleh) return null;
  if (Number(entri.umur_menit) > BATAS_MENIT_URUNG) return null;

  const perubahan = entri.detail?.perubahan;
  if (!perubahan) return null;

  return {
    pesan: `${perubahan.label}.`,
    urung: { auditId: entri.id, label: perubahan.label },
  };
}
