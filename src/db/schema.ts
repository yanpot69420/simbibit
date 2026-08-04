/**
 * Skema database — Sistem Manajemen Persemaian Benih Kakao Sambung Pucuk.
 * Acuan: docs/PRD_Persemaian_Kakao.md v1.2 §6 (Model Data Inti) dan §7 (Invariant).
 *
 * Dua prinsip yang menentukan bentuk skema ini:
 *  1. Identitas (statis) dipisah dari catatan aktivitas (berubah tiap tahap),
 *     sehingga Survival Rate dan Success Rate bisa dihitung dan diaudit.
 *  2. Jumlah bibit hidup di `catatanTahap`, bukan di `batch`, karena menyusut.
 */

import {
  boolean,
  date,
  index,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
  varchar,
} from "drizzle-orm/pg-core";
import { relations } from "drizzle-orm";

/* ------------------------------------------------------------------ */
/* Enum                                                                */
/* ------------------------------------------------------------------ */

export const peranEnum = pgEnum("peran", ["admin", "operator", "viewer"]);

/** Instansi pemeriksa — menentukan bagian dashboard mana yang disorot (PRD §5.3). */
export const instansiEnum = pgEnum("instansi", ["ppk", "bpsb"]);

export const tipeVarietasEnum = pgEnum("tipe_varietas", [
  "batang_bawah", // F1 Hybrida
  "entres", // MCC 02, Sulawesi 2
]);

export const jabatanEnum = pgEnum("jabatan", [
  "manager",
  "supervisor",
  "petugas_sambung",
]);

/**
 * Tahap milestone — hanya yang tunduk rekonsiliasi jumlah.
 * Pemeliharaan (tahap 2 & 6) TIDAK di sini; ia dicatat sebagai log berulang.
 */
export const tahapEnum = pgEnum("tahap", [
  "semai", // tahap 1
  "kesiapan_batang_bawah", // tahap 3 — snapshot, tidak mengubah populasi
  "sambung", // tahap 4
  "monitoring", // tahap 5
  "seleksi", // tahap 7
  "distribusi", // tahap 8
]);

/** Posisi tahap sebuah bedeng — sumber daftar tunggakan & corong dashboard. */
export const statusBedengEnum = pgEnum("status_bedeng", [
  "kosong",
  "semai",
  "pemeliharaan_awal",
  "siap_sambung",
  "tersambung",
  "pemeliharaan_pasca",
  "seleksi",
  "siap_salur",
  "tersalur",
]);

/**
 * Asal-usul sebuah record (PRD §14).
 * `baseline` = produksi yang sudah berjalan sebelum sistem ada, tanpa form kertas
 * bertanda tangan. Dibedakan agar laporan tidak mencampur fakta dengan rekonstruksi.
 */
export const sumberDataEnum = pgEnum("sumber_data", ["baseline", "form"]);

export const kabupatenEnum = pgEnum("kabupaten", [
  "buton_utara",
  "buton",
  "kabaena",
]);

/** Koridor pengiriman — menentukan siklus trip dan jangkar kalender feri. */
export const koridorEnum = pgEnum("koridor", [
  "amolengu_labuan", // Buton & Buton Utara — feri tiap 1,5 jam
  "kabaena", // feri 3x/minggu
]);

export const statusBastEnum = pgEnum("status_bast", [
  "draft",
  "terbit",
  "batal",
]);

export const statusTripEnum = pgEnum("status_trip", [
  "rencana",
  "berangkat",
  "selesai",
  "batal",
]);

export const aksiAuditEnum = pgEnum("aksi_audit", [
  "buat",
  "ubah",
  "hapus",
  "koreksi",
  "login",
  "logout",
  "cetak",
  "ekspor",
  "impor",
]);

/* ------------------------------------------------------------------ */
/* Pengguna & pengaturan                                               */
/* ------------------------------------------------------------------ */

export const users = pgTable(
  "users",
  {
    id: serial("id").primaryKey(),
    username: varchar("username", { length: 64 }).notNull(),
    passwordHash: text("password_hash").notNull(),
    nama: varchar("nama", { length: 128 }).notNull(),
    peran: peranEnum("peran").notNull().default("operator"),
    /** Diisi hanya untuk peran viewer, menentukan bagian dashboard yang disorot. */
    instansi: instansiEnum("instansi"),
    aktif: boolean("aktif").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [uniqueIndex("users_username_idx").on(t.username)],
);

/** Key-value sederhana: target kontrak, asumsi laju sambung, cutoff go-live, dll. */
export const pengaturan = pgTable("pengaturan", {
  kunci: varchar("kunci", { length: 64 }).primaryKey(),
  nilai: text("nilai").notNull(),
  keterangan: text("keterangan"),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

/* ------------------------------------------------------------------ */
/* Master data                                                         */
/* ------------------------------------------------------------------ */

/**
 * Blok tanam.
 *
 * `kode` bukan sekadar label: ia ikut membentuk `bedeng.nomorKartu` (KB-A-07)
 * yang sudah tercetak di kartu F-A fisik di lapangan. Karena itu kode blok yang
 * sudah punya bedeng TIDAK boleh diubah — layar dan kertas harus tetap menyebut
 * bedeng yang sama (PRD §10.1). `nama` bebas diubah kapan saja karena tidak ada
 * data lain yang bergantung padanya.
 *
 * Panjang kode 8 karakter, bukan 4, supaya blok tidak terkurung pola alfabet
 * A–H: "1", "10", atau "TMR" sama sahnya. Disimpan huruf besar agar cocok
 * dengan import baseline yang meng-uppercase kolom blok (lihat lib/excel).
 */
export const blok = pgTable(
  "blok",
  {
    id: serial("id").primaryKey(),
    kode: varchar("kode", { length: 8 }).notNull(), // A..H bawaan; blok baru bebas
    nama: varchar("nama", { length: 64 }),
    /**
     * Urutan tampilan. Diperlukan karena pengurutan teks menempatkan "10"
     * sebelum "2"; tanpa kolom ini blok bernomor tampil kacau begitu ada
     * lebih dari sembilan.
     */
    urutan: integer("urutan").notNull().default(0),
    aktif: boolean("aktif").notNull().default(true),
  },
  (t) => [uniqueIndex("blok_kode_idx").on(t.kode)],
);

export const masterVarietas = pgTable(
  "master_varietas",
  {
    id: serial("id").primaryKey(),
    nama: varchar("nama", { length: 64 }).notNull(), // F1 Hybrida, MCC 02, Sulawesi 2
    tipe: tipeVarietasEnum("tipe").notNull(),
    keterangan: text("keterangan"),
    aktif: boolean("aktif").notNull().default(true),
  },
  (t) => [uniqueIndex("varietas_nama_idx").on(t.nama)],
);

export const masterPersonel = pgTable("master_personel", {
  id: serial("id").primaryKey(),
  nama: varchar("nama", { length: 128 }).notNull(),
  jabatan: jabatanEnum("jabatan").notNull(),
  /** Blok tanggung jawab — diisi untuk supervisor, dipakai mengisi "Dicatat oleh" di laporan. */
  blokId: integer("blok_id").references(() => blok.id),
  aktif: boolean("aktif").notNull().default(true),
});

export const armada = pgTable(
  "armada",
  {
    id: serial("id").primaryKey(),
    kode: varchar("kode", { length: 16 }).notNull(), // Fuso 1 .. Fuso 5
    nomorPolisi: varchar("nomor_polisi", { length: 16 }),
    kapasitas: integer("kapasitas").notNull().default(8000),
    aktif: boolean("aktif").notNull().default(true),
  },
  (t) => [uniqueIndex("armada_kode_idx").on(t.kode)],
);

export const kelompokTani = pgTable("kelompok_tani", {
  id: serial("id").primaryKey(),
  nama: varchar("nama", { length: 128 }).notNull(),
  ketua: varchar("ketua", { length: 128 }).notNull(),
  desa: varchar("desa", { length: 96 }),
  kecamatan: varchar("kecamatan", { length: 96 }),
  kabupaten: kabupatenEnum("kabupaten").notNull(),
  /** Target alokasi dari CPCL. Bisa diubah sampai kontrak terbit, lalu dikunci (PRD T1). */
  targetAlokasi: integer("target_alokasi").notNull().default(0),
  terkunci: boolean("terkunci").notNull().default(false),
  aktif: boolean("aktif").notNull().default(true),
  catatan: text("catatan"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

/* ------------------------------------------------------------------ */
/* Hulu rantai audit: penerimaan benih per Delivery Order              */
/* ------------------------------------------------------------------ */

/**
 * PRD §7: jumlah disemai dihitung dari butir DITERIMA (termasuk refraksi),
 * bukan dari jumlah pesanan. Karena itu ketiganya disimpan terpisah.
 */
export const penerimaanBenih = pgTable(
  "penerimaan_benih",
  {
    id: serial("id").primaryKey(),
    nomorDO: varchar("nomor_do", { length: 64 }).notNull(),
    tanggalTerima: date("tanggal_terima").notNull(),
    pemasok: varchar("pemasok", { length: 160 }),
    varietasId: integer("varietas_id").references(() => masterVarietas.id),
    jumlahPesan: integer("jumlah_pesan").notNull().default(0),
    refraksi: integer("refraksi").notNull().default(0),
    jumlahDiterima: integer("jumlah_diterima").notNull(),
    nomorForm: varchar("nomor_form", { length: 32 }),
    sumberData: sumberDataEnum("sumber_data").notNull().default("form"),
    catatan: text("catatan"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [uniqueIndex("penerimaan_do_idx").on(t.nomorDO)],
);

/* ------------------------------------------------------------------ */
/* Bedeng & batch                                                      */
/* ------------------------------------------------------------------ */

/**
 * Invariant PRD §7: 1 bedeng = 1 klon entres.
 * Satu bedeng BOLEH berisi lebih dari satu batch; asal-usul tetap terlacak
 * lewat `perpindahanBibit`.
 */
export const bedeng = pgTable(
  "bedeng",
  {
    id: serial("id").primaryKey(),
    blokId: integer("blok_id")
      .notNull()
      .references(() => blok.id),
    nomor: varchar("nomor", { length: 16 }).notNull(),
    /** Nomor kartu F-A, mis. KB-A-07. Tautan audit kertas ke digital. */
    nomorKartu: varchar("nomor_kartu", { length: 32 }),
    klonEntresId: integer("klon_entres_id").references(() => masterVarietas.id),
    /** Tanggal SELESAI penyambungan — acuan jendela monitoring H+14..H+21 (PRD §8.2). */
    tanggalSambungSelesai: date("tanggal_sambung_selesai"),
    status: statusBedengEnum("status").notNull().default("kosong"),
    aktif: boolean("aktif").notNull().default(true),
    catatan: text("catatan"),
  },
  (t) => [
    uniqueIndex("bedeng_blok_nomor_idx").on(t.blokId, t.nomor),
    index("bedeng_status_idx").on(t.status),
  ],
);

export const batch = pgTable(
  "batch",
  {
    id: serial("id").primaryKey(),
    kode: varchar("kode", { length: 32 }).notNull(),
    /** Nullable: batch baseline sering tidak diketahui berasal dari DO yang mana. */
    penerimaanBenihId: integer("penerimaan_benih_id").references(
      () => penerimaanBenih.id,
    ),
    bedengAwalId: integer("bedeng_awal_id")
      .notNull()
      .references(() => bedeng.id),
    tanggalSemai: date("tanggal_semai"),
    /**
     * Jumlah awal disemai. Untuk batch baseline sering tidak diketahui —
     * bila null, Survival Rate ditampilkan "tidak tersedia", bukan diisi karangan (PRD §9).
     */
    jumlahAwal: integer("jumlah_awal"),
    sumberData: sumberDataEnum("sumber_data").notNull().default("form"),
    catatan: text("catatan"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [uniqueIndex("batch_kode_idx").on(t.kode)],
);

/* ------------------------------------------------------------------ */
/* Catatan tahap (milestone)                                           */
/* ------------------------------------------------------------------ */

/**
 * Satu baris per bedeng per kejadian milestone.
 *
 * Kolom umum dipakai semua tahap; kolom spesifik tahap dibiarkan nullable.
 * Dipilih satu tabel (bukan tabel per tahap) supaya logika rekonsiliasi dan
 * kueri laporan terkumpul di satu tempat — proyek ini kecil, dan menyebar
 * enam tabel hanya menambah join tanpa imbalan.
 */
export const catatanTahap = pgTable(
  "catatan_tahap",
  {
    id: serial("id").primaryKey(),
    bedengId: integer("bedeng_id")
      .notNull()
      .references(() => bedeng.id),
    batchId: integer("batch_id").references(() => batch.id),
    tahap: tahapEnum("tahap").notNull(),

    /** Tanggal kejadian di lapangan — TERPISAH dari waktu input (createdAt). */
    tanggalAktivitas: date("tanggal_aktivitas").notNull(),

    /* --- rekonsiliasi jumlah (PRD §7.2) --- */
    jumlahMasuk: integer("jumlah_masuk"),
    jumlahKeluar: integer("jumlah_keluar"),
    jumlahMatiGagal: integer("jumlah_mati_gagal").notNull().default(0),
    alasan: text("alasan"),
    /**
     * Ditandai bila jumlah tidak balance. Record TETAP tersimpan —
     * rekonsiliasi adalah peringatan lunak, bukan blokir (PRD §7.2).
     */
    selisihBelumDijelaskan: boolean("selisih_belum_dijelaskan")
      .notNull()
      .default(false),

    /* --- tahap 1: semai --- */
    mediaTanam: varchar("media_tanam", { length: 128 }),
    penerimaanBenihId: integer("penerimaan_benih_id").references(
      () => penerimaanBenih.id,
    ),

    /* --- tahap 3: kesiapan batang bawah (snapshot, tidak mengubah populasi) --- */
    tinggiRataRata: numeric("tinggi_rata_rata", { precision: 6, scale: 2 }),
    diameterRataRata: numeric("diameter_rata_rata", { precision: 6, scale: 2 }),
    jumlahSiap: integer("jumlah_siap"),
    jumlahBelumSiap: integer("jumlah_belum_siap"),

    /* --- tahap 4: sambung --- */
    tanggalMulaiSambung: date("tanggal_mulai_sambung"),
    klonEntresId: integer("klon_entres_id").references(() => masterVarietas.id),
    asalEntres: varchar("asal_entres", { length: 160 }),
    nomorSertifikatEntres: varchar("nomor_sertifikat_entres", { length: 96 }),
    jumlahDisambung: integer("jumlah_disambung"),
    /** Wajib diisi agar rekonsiliasi balance: siap = disambung + sisa (PRD §8.1). */
    sisaTidakDisambung: integer("sisa_tidak_disambung"),
    alasanSisa: text("alasan_sisa"),
    metode: varchar("metode", { length: 64 }),
    petugasId: integer("petugas_id").references(() => masterPersonel.id),

    /* --- tahap 5: monitoring --- */
    jumlahBerhasil: integer("jumlah_berhasil"),
    jumlahGagal: integer("jumlah_gagal"),
    penyebabKegagalan: text("penyebab_kegagalan"),

    /* --- tahap 7: seleksi + pemeriksaan BPSB (dicatat ringkas, bukan tahap sendiri) --- */
    jumlahLayak: integer("jumlah_layak"),
    jumlahPerluPerawatan: integer("jumlah_perlu_perawatan"),
    jumlahReject: integer("jumlah_reject"),
    alasanReject: text("alasan_reject"),
    bpsbTanggal: date("bpsb_tanggal"),
    bpsbPetugas: varchar("bpsb_petugas", { length: 160 }),
    bpsbNomorLabel: varchar("bpsb_nomor_label", { length: 96 }),
    bpsbJumlahLolos: integer("bpsb_jumlah_lolos"),

    /* --- jejak --- */
    supervisorId: integer("supervisor_id").references(() => masterPersonel.id),
    /** Nomor kartu + bagian, mis. "KB-A-07 / Sambung". */
    nomorForm: varchar("nomor_form", { length: 48 }),
    sumberData: sumberDataEnum("sumber_data").notNull().default("form"),
    fotoUrls: jsonb("foto_urls").$type<string[]>(),
    catatan: text("catatan"),
    createdBy: integer("created_by").references(() => users.id),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index("catatan_bedeng_tahap_idx").on(t.bedengId, t.tahap),
    index("catatan_tanggal_idx").on(t.tanggalAktivitas),
    index("catatan_selisih_idx").on(t.selisihBelumDijelaskan),
  ],
);

/* ------------------------------------------------------------------ */
/* Log pemeliharaan (tahap 2 & 6) — berulang, TANPA rekonsiliasi       */
/* ------------------------------------------------------------------ */

/** Bagian A form F-B: kegiatan harian per blok. */
export const logPemeliharaan = pgTable(
  "log_pemeliharaan",
  {
    id: serial("id").primaryKey(),
    blokId: integer("blok_id")
      .notNull()
      .references(() => blok.id),
    tanggalAktivitas: date("tanggal_aktivitas").notNull(),
    siram: boolean("siram").notNull().default(false),
    pupuk: boolean("pupuk").notNull().default(false),
    penyiangan: boolean("penyiangan").notNull().default(false),
    hama: boolean("hama").notNull().default(false),
    pemangkasan: boolean("pemangkasan").notNull().default(false),
    catatan: text("catatan"),
    nomorForm: varchar("nomor_form", { length: 32 }),
    supervisorId: integer("supervisor_id").references(() => masterPersonel.id),
    sumberData: sumberDataEnum("sumber_data").notNull().default("form"),
    createdBy: integer("created_by").references(() => users.id),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    uniqueIndex("log_blok_tanggal_idx").on(t.blokId, t.tanggalAktivitas),
  ],
);

/**
 * Bagian B form F-B: kematian per bedeng — HANYA diisi bila ada kematian.
 * Angka di sini diagregasi otomatis menjadi penjelasan penyusutan pada
 * milestone berikutnya (PRD §7.2).
 */
export const kematianBibit = pgTable(
  "kematian_bibit",
  {
    id: serial("id").primaryKey(),
    logPemeliharaanId: integer("log_pemeliharaan_id").references(
      () => logPemeliharaan.id,
      { onDelete: "cascade" },
    ),
    bedengId: integer("bedeng_id")
      .notNull()
      .references(() => bedeng.id),
    tanggalAktivitas: date("tanggal_aktivitas").notNull(),
    jumlah: integer("jumlah").notNull(),
    penyebab: text("penyebab"),
    sumberData: sumberDataEnum("sumber_data").notNull().default("form"),
    createdBy: integer("created_by").references(() => users.id),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index("kematian_bedeng_idx").on(t.bedengId),
    index("kematian_tanggal_idx").on(t.tanggalAktivitas),
  ],
);

/* ------------------------------------------------------------------ */
/* Perpindahan bibit antar bedeng                                      */
/* ------------------------------------------------------------------ */

export const perpindahanBibit = pgTable(
  "perpindahan_bibit",
  {
    id: serial("id").primaryKey(),
    tanggal: date("tanggal").notNull(),
    bedengAsalId: integer("bedeng_asal_id")
      .notNull()
      .references(() => bedeng.id),
    bedengTujuanId: integer("bedeng_tujuan_id")
      .notNull()
      .references(() => bedeng.id),
    batchId: integer("batch_id").references(() => batch.id),
    jumlah: integer("jumlah").notNull(),
    alasan: text("alasan"),
    nomorForm: varchar("nomor_form", { length: 48 }),
    supervisorId: integer("supervisor_id").references(() => masterPersonel.id),
    sumberData: sumberDataEnum("sumber_data").notNull().default("form"),
    createdBy: integer("created_by").references(() => users.id),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [index("pindah_tanggal_idx").on(t.tanggal)],
);

/* ------------------------------------------------------------------ */
/* Penyaluran: trip, muatan, BAST                                      */
/* ------------------------------------------------------------------ */

/** PRD S2: satu trip melayani SATU kelompok tani. */
export const trip = pgTable(
  "trip",
  {
    id: serial("id").primaryKey(),
    nomorTrip: varchar("nomor_trip", { length: 32 }).notNull(),
    tanggalMuat: date("tanggal_muat").notNull(),
    tanggalFeri: date("tanggal_feri"),
    armadaId: integer("armada_id").references(() => armada.id),
    sopir: varchar("sopir", { length: 128 }),
    koridor: koridorEnum("koridor").notNull(),
    kelompokTaniId: integer("kelompok_tani_id")
      .notNull()
      .references(() => kelompokTani.id),
    totalMuatan: integer("total_muatan").notNull().default(0),
    status: statusTripEnum("status").notNull().default("rencana"),
    nomorForm: varchar("nomor_form", { length: 32 }),
    catatan: text("catatan"),
    createdBy: integer("created_by").references(() => users.id),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    uniqueIndex("trip_nomor_idx").on(t.nomorTrip),
    index("trip_tanggal_idx").on(t.tanggalMuat),
  ],
);

export const tripMuatan = pgTable("trip_muatan", {
  id: serial("id").primaryKey(),
  tripId: integer("trip_id")
    .notNull()
    .references(() => trip.id, { onDelete: "cascade" }),
  bedengId: integer("bedeng_id").references(() => bedeng.id),
  batchId: integer("batch_id").references(() => batch.id),
  klonEntresId: integer("klon_entres_id").references(() => masterVarietas.id),
  jumlah: integer("jumlah").notNull(),
  keterangan: text("keterangan"),
});

/**
 * PRD §7: nomor BAST TIDAK didaur ulang. BAST batal tetap tersimpan
 * lengkap dengan alasannya — karena itu status `batal`, bukan penghapusan baris.
 */
export const bast = pgTable(
  "bast",
  {
    id: serial("id").primaryKey(),
    nomor: varchar("nomor", { length: 64 }).notNull(),
    tanggal: date("tanggal").notNull(),
    kelompokTaniId: integer("kelompok_tani_id")
      .notNull()
      .references(() => kelompokTani.id),
    tripId: integer("trip_id").references(() => trip.id),

    /* pihak-pihak pada dokumen cetak (PRD §11.3) */
    pihakPertamaNama: varchar("pihak_pertama_nama", { length: 128 }),
    pihakPertamaJabatan: varchar("pihak_pertama_jabatan", { length: 128 }),
    ketuaPenerima: varchar("ketua_penerima", { length: 128 }),
    saksiNama: varchar("saksi_nama", { length: 128 }),
    saksiJabatan: varchar("saksi_jabatan", { length: 128 }),

    totalJumlah: integer("total_jumlah").notNull().default(0),
    terbilang: text("terbilang"),
    status: statusBastEnum("status").notNull().default("draft"),
    alasanBatal: text("alasan_batal"),
    dokumenScanUrl: text("dokumen_scan_url"),
    nomorForm: varchar("nomor_form", { length: 32 }),
    catatan: text("catatan"),
    createdBy: integer("created_by").references(() => users.id),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    uniqueIndex("bast_nomor_idx").on(t.nomor),
    index("bast_tanggal_idx").on(t.tanggal),
    index("bast_status_idx").on(t.status),
  ],
);

/** Relasi many-to-many batch <-> BAST (PRD B6). */
export const alokasiBast = pgTable(
  "alokasi_bast",
  {
    id: serial("id").primaryKey(),
    bastId: integer("bast_id")
      .notNull()
      .references(() => bast.id, { onDelete: "cascade" }),
    batchId: integer("batch_id").references(() => batch.id),
    bedengId: integer("bedeng_id").references(() => bedeng.id),
    klonEntresId: integer("klon_entres_id").references(() => masterVarietas.id),
    jumlah: integer("jumlah").notNull(),
    keterangan: text("keterangan"),
  },
  (t) => [index("alokasi_bast_idx").on(t.bastId)],
);

/* ------------------------------------------------------------------ */
/* Koreksi, audit, snapshot laporan                                    */
/* ------------------------------------------------------------------ */

/**
 * Koreksi resmi (PRD A1). Dibuat & disetujui operator sendiri; kontrolnya
 * adalah VISIBILITAS — seluruh koreksi tampil di laporan rekonsiliasi dan
 * tidak bisa dihapus.
 */
export const koreksi = pgTable(
  "koreksi",
  {
    id: serial("id").primaryKey(),
    tabel: varchar("tabel", { length: 48 }).notNull(),
    recordId: integer("record_id").notNull(),
    kolom: varchar("kolom", { length: 48 }).notNull(),
    nilaiLama: text("nilai_lama"),
    nilaiBaru: text("nilai_baru"),
    alasan: text("alasan").notNull(),
    userId: integer("user_id").references(() => users.id),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index("koreksi_tabel_record_idx").on(t.tabel, t.recordId),
    index("koreksi_created_idx").on(t.createdAt),
  ],
);

export const auditLog = pgTable(
  "audit_log",
  {
    id: serial("id").primaryKey(),
    aksi: aksiAuditEnum("aksi").notNull(),
    tabel: varchar("tabel", { length: 48 }),
    recordId: integer("record_id"),
    ringkasan: text("ringkasan"),
    detail: jsonb("detail"),
    userId: integer("user_id").references(() => users.id),
    ipAddress: varchar("ip_address", { length: 64 }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index("audit_created_idx").on(t.createdAt),
    index("audit_user_idx").on(t.userId),
  ],
);

/**
 * Snapshot laporan (PRD §9.2). Angka dibekukan saat laporan dicetak supaya
 * laporan yang sudah diserahkan ke PPK tidak berubah diam-diam ketika data
 * bertanggal mundur masuk belakangan.
 */
export const laporanSnapshot = pgTable(
  "laporan_snapshot",
  {
    id: serial("id").primaryKey(),
    nomorLaporan: varchar("nomor_laporan", { length: 48 }).notNull(),
    jenis: varchar("jenis", { length: 32 }).notNull().default("mingguan"),
    periodeMulai: date("periode_mulai").notNull(),
    periodeSelesai: date("periode_selesai").notNull(),
    /** Cutoff berdasarkan TANGGAL AKTIVITAS, bukan tanggal input. */
    cutoffTanggal: date("cutoff_tanggal").notNull(),
    data: jsonb("data").notNull(),
    dicetakOleh: integer("dicetak_oleh").references(() => users.id),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [uniqueIndex("snapshot_nomor_idx").on(t.nomorLaporan)],
);

/* ------------------------------------------------------------------ */
/* Relasi                                                              */
/* ------------------------------------------------------------------ */

export const blokRelations = relations(blok, ({ many }) => ({
  bedengList: many(bedeng),
  personel: many(masterPersonel),
  logPemeliharaan: many(logPemeliharaan),
}));

export const bedengRelations = relations(bedeng, ({ one, many }) => ({
  blok: one(blok, { fields: [bedeng.blokId], references: [blok.id] }),
  klonEntres: one(masterVarietas, {
    fields: [bedeng.klonEntresId],
    references: [masterVarietas.id],
  }),
  catatanTahap: many(catatanTahap),
  kematian: many(kematianBibit),
}));

export const batchRelations = relations(batch, ({ one, many }) => ({
  penerimaanBenih: one(penerimaanBenih, {
    fields: [batch.penerimaanBenihId],
    references: [penerimaanBenih.id],
  }),
  bedengAwal: one(bedeng, {
    fields: [batch.bedengAwalId],
    references: [bedeng.id],
  }),
  catatanTahap: many(catatanTahap),
  alokasi: many(alokasiBast),
}));

export const catatanTahapRelations = relations(catatanTahap, ({ one }) => ({
  bedeng: one(bedeng, {
    fields: [catatanTahap.bedengId],
    references: [bedeng.id],
  }),
  batch: one(batch, {
    fields: [catatanTahap.batchId],
    references: [batch.id],
  }),
  klonEntres: one(masterVarietas, {
    fields: [catatanTahap.klonEntresId],
    references: [masterVarietas.id],
  }),
  supervisor: one(masterPersonel, {
    fields: [catatanTahap.supervisorId],
    references: [masterPersonel.id],
  }),
}));

export const logPemeliharaanRelations = relations(
  logPemeliharaan,
  ({ one, many }) => ({
    blok: one(blok, {
      fields: [logPemeliharaan.blokId],
      references: [blok.id],
    }),
    kematian: many(kematianBibit),
  }),
);

export const kematianBibitRelations = relations(kematianBibit, ({ one }) => ({
  log: one(logPemeliharaan, {
    fields: [kematianBibit.logPemeliharaanId],
    references: [logPemeliharaan.id],
  }),
  bedeng: one(bedeng, {
    fields: [kematianBibit.bedengId],
    references: [bedeng.id],
  }),
}));

export const tripRelations = relations(trip, ({ one, many }) => ({
  armada: one(armada, { fields: [trip.armadaId], references: [armada.id] }),
  kelompokTani: one(kelompokTani, {
    fields: [trip.kelompokTaniId],
    references: [kelompokTani.id],
  }),
  muatan: many(tripMuatan),
  bastList: many(bast),
}));

export const tripMuatanRelations = relations(tripMuatan, ({ one }) => ({
  trip: one(trip, { fields: [tripMuatan.tripId], references: [trip.id] }),
  bedeng: one(bedeng, {
    fields: [tripMuatan.bedengId],
    references: [bedeng.id],
  }),
}));

export const bastRelations = relations(bast, ({ one, many }) => ({
  kelompokTani: one(kelompokTani, {
    fields: [bast.kelompokTaniId],
    references: [kelompokTani.id],
  }),
  trip: one(trip, { fields: [bast.tripId], references: [trip.id] }),
  alokasi: many(alokasiBast),
}));

export const alokasiBastRelations = relations(alokasiBast, ({ one }) => ({
  bast: one(bast, { fields: [alokasiBast.bastId], references: [bast.id] }),
  batch: one(batch, { fields: [alokasiBast.batchId], references: [batch.id] }),
  bedeng: one(bedeng, {
    fields: [alokasiBast.bedengId],
    references: [bedeng.id],
  }),
}));

export const kelompokTaniRelations = relations(kelompokTani, ({ many }) => ({
  trips: many(trip),
  bastList: many(bast),
}));

/* ------------------------------------------------------------------ */
/* Tipe bantu                                                          */
/* ------------------------------------------------------------------ */

export type User = typeof users.$inferSelect;
export type Bedeng = typeof bedeng.$inferSelect;
export type Batch = typeof batch.$inferSelect;
export type CatatanTahap = typeof catatanTahap.$inferSelect;
export type NewCatatanTahap = typeof catatanTahap.$inferInsert;
export type Bast = typeof bast.$inferSelect;
export type Trip = typeof trip.$inferSelect;
export type KelompokTani = typeof kelompokTani.$inferSelect;
export type Peran = (typeof peranEnum.enumValues)[number];
export type Tahap = (typeof tahapEnum.enumValues)[number];
