CREATE TYPE "public"."aksi_audit" AS ENUM('buat', 'ubah', 'hapus', 'koreksi', 'login', 'logout', 'cetak', 'ekspor', 'impor');--> statement-breakpoint
CREATE TYPE "public"."instansi" AS ENUM('ppk', 'bpsb');--> statement-breakpoint
CREATE TYPE "public"."jabatan" AS ENUM('manager', 'supervisor', 'petugas_sambung');--> statement-breakpoint
CREATE TYPE "public"."kabupaten" AS ENUM('buton_utara', 'buton', 'kabaena');--> statement-breakpoint
CREATE TYPE "public"."koridor" AS ENUM('amolengu_labuan', 'kabaena');--> statement-breakpoint
CREATE TYPE "public"."peran" AS ENUM('admin', 'operator', 'viewer');--> statement-breakpoint
CREATE TYPE "public"."status_bast" AS ENUM('draft', 'terbit', 'batal');--> statement-breakpoint
CREATE TYPE "public"."status_bedeng" AS ENUM('kosong', 'semai', 'pemeliharaan_awal', 'siap_sambung', 'tersambung', 'pemeliharaan_pasca', 'seleksi', 'siap_salur', 'tersalur');--> statement-breakpoint
CREATE TYPE "public"."status_trip" AS ENUM('rencana', 'berangkat', 'selesai', 'batal');--> statement-breakpoint
CREATE TYPE "public"."sumber_data" AS ENUM('baseline', 'form');--> statement-breakpoint
CREATE TYPE "public"."tahap" AS ENUM('semai', 'kesiapan_batang_bawah', 'sambung', 'monitoring', 'seleksi', 'distribusi');--> statement-breakpoint
CREATE TYPE "public"."tipe_varietas" AS ENUM('batang_bawah', 'entres');--> statement-breakpoint
CREATE TABLE "alokasi_bast" (
	"id" serial PRIMARY KEY NOT NULL,
	"bast_id" integer NOT NULL,
	"batch_id" integer,
	"bedeng_id" integer,
	"klon_entres_id" integer,
	"jumlah" integer NOT NULL,
	"keterangan" text
);
--> statement-breakpoint
CREATE TABLE "armada" (
	"id" serial PRIMARY KEY NOT NULL,
	"kode" varchar(16) NOT NULL,
	"nomor_polisi" varchar(16),
	"kapasitas" integer DEFAULT 8000 NOT NULL,
	"aktif" boolean DEFAULT true NOT NULL
);
--> statement-breakpoint
CREATE TABLE "audit_log" (
	"id" serial PRIMARY KEY NOT NULL,
	"aksi" "aksi_audit" NOT NULL,
	"tabel" varchar(48),
	"record_id" integer,
	"ringkasan" text,
	"detail" jsonb,
	"user_id" integer,
	"ip_address" varchar(64),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "bast" (
	"id" serial PRIMARY KEY NOT NULL,
	"nomor" varchar(64) NOT NULL,
	"tanggal" date NOT NULL,
	"kelompok_tani_id" integer NOT NULL,
	"trip_id" integer,
	"pihak_pertama_nama" varchar(128),
	"pihak_pertama_jabatan" varchar(128),
	"ketua_penerima" varchar(128),
	"saksi_nama" varchar(128),
	"saksi_jabatan" varchar(128),
	"total_jumlah" integer DEFAULT 0 NOT NULL,
	"terbilang" text,
	"status" "status_bast" DEFAULT 'draft' NOT NULL,
	"alasan_batal" text,
	"dokumen_scan_url" text,
	"nomor_form" varchar(32),
	"catatan" text,
	"created_by" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "batch" (
	"id" serial PRIMARY KEY NOT NULL,
	"kode" varchar(32) NOT NULL,
	"penerimaan_benih_id" integer,
	"bedeng_awal_id" integer NOT NULL,
	"tanggal_semai" date,
	"jumlah_awal" integer,
	"sumber_data" "sumber_data" DEFAULT 'form' NOT NULL,
	"catatan" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "bedeng" (
	"id" serial PRIMARY KEY NOT NULL,
	"blok_id" integer NOT NULL,
	"nomor" varchar(16) NOT NULL,
	"nomor_kartu" varchar(32),
	"klon_entres_id" integer,
	"tanggal_sambung_selesai" date,
	"status" "status_bedeng" DEFAULT 'kosong' NOT NULL,
	"aktif" boolean DEFAULT true NOT NULL,
	"catatan" text
);
--> statement-breakpoint
CREATE TABLE "blok" (
	"id" serial PRIMARY KEY NOT NULL,
	"kode" varchar(4) NOT NULL,
	"nama" varchar(64),
	"aktif" boolean DEFAULT true NOT NULL
);
--> statement-breakpoint
CREATE TABLE "catatan_tahap" (
	"id" serial PRIMARY KEY NOT NULL,
	"bedeng_id" integer NOT NULL,
	"batch_id" integer,
	"tahap" "tahap" NOT NULL,
	"tanggal_aktivitas" date NOT NULL,
	"jumlah_masuk" integer,
	"jumlah_keluar" integer,
	"jumlah_mati_gagal" integer DEFAULT 0 NOT NULL,
	"alasan" text,
	"selisih_belum_dijelaskan" boolean DEFAULT false NOT NULL,
	"media_tanam" varchar(128),
	"penerimaan_benih_id" integer,
	"tinggi_rata_rata" numeric(6, 2),
	"diameter_rata_rata" numeric(6, 2),
	"jumlah_siap" integer,
	"jumlah_belum_siap" integer,
	"tanggal_mulai_sambung" date,
	"klon_entres_id" integer,
	"asal_entres" varchar(160),
	"nomor_sertifikat_entres" varchar(96),
	"jumlah_disambung" integer,
	"sisa_tidak_disambung" integer,
	"alasan_sisa" text,
	"metode" varchar(64),
	"petugas_id" integer,
	"jumlah_berhasil" integer,
	"jumlah_gagal" integer,
	"penyebab_kegagalan" text,
	"jumlah_layak" integer,
	"jumlah_perlu_perawatan" integer,
	"jumlah_reject" integer,
	"alasan_reject" text,
	"bpsb_tanggal" date,
	"bpsb_petugas" varchar(160),
	"bpsb_nomor_label" varchar(96),
	"bpsb_jumlah_lolos" integer,
	"supervisor_id" integer,
	"nomor_form" varchar(48),
	"sumber_data" "sumber_data" DEFAULT 'form' NOT NULL,
	"foto_urls" jsonb,
	"catatan" text,
	"created_by" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "kelompok_tani" (
	"id" serial PRIMARY KEY NOT NULL,
	"nama" varchar(128) NOT NULL,
	"ketua" varchar(128) NOT NULL,
	"desa" varchar(96),
	"kecamatan" varchar(96),
	"kabupaten" "kabupaten" NOT NULL,
	"target_alokasi" integer DEFAULT 0 NOT NULL,
	"terkunci" boolean DEFAULT false NOT NULL,
	"aktif" boolean DEFAULT true NOT NULL,
	"catatan" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "kematian_bibit" (
	"id" serial PRIMARY KEY NOT NULL,
	"log_pemeliharaan_id" integer,
	"bedeng_id" integer NOT NULL,
	"tanggal_aktivitas" date NOT NULL,
	"jumlah" integer NOT NULL,
	"penyebab" text,
	"sumber_data" "sumber_data" DEFAULT 'form' NOT NULL,
	"created_by" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "koreksi" (
	"id" serial PRIMARY KEY NOT NULL,
	"tabel" varchar(48) NOT NULL,
	"record_id" integer NOT NULL,
	"kolom" varchar(48) NOT NULL,
	"nilai_lama" text,
	"nilai_baru" text,
	"alasan" text NOT NULL,
	"user_id" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "laporan_snapshot" (
	"id" serial PRIMARY KEY NOT NULL,
	"nomor_laporan" varchar(48) NOT NULL,
	"jenis" varchar(32) DEFAULT 'mingguan' NOT NULL,
	"periode_mulai" date NOT NULL,
	"periode_selesai" date NOT NULL,
	"cutoff_tanggal" date NOT NULL,
	"data" jsonb NOT NULL,
	"dicetak_oleh" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "log_pemeliharaan" (
	"id" serial PRIMARY KEY NOT NULL,
	"blok_id" integer NOT NULL,
	"tanggal_aktivitas" date NOT NULL,
	"siram" boolean DEFAULT false NOT NULL,
	"pupuk" boolean DEFAULT false NOT NULL,
	"penyiangan" boolean DEFAULT false NOT NULL,
	"hama" boolean DEFAULT false NOT NULL,
	"pemangkasan" boolean DEFAULT false NOT NULL,
	"catatan" text,
	"nomor_form" varchar(32),
	"supervisor_id" integer,
	"sumber_data" "sumber_data" DEFAULT 'form' NOT NULL,
	"created_by" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "master_personel" (
	"id" serial PRIMARY KEY NOT NULL,
	"nama" varchar(128) NOT NULL,
	"jabatan" "jabatan" NOT NULL,
	"blok_id" integer,
	"aktif" boolean DEFAULT true NOT NULL
);
--> statement-breakpoint
CREATE TABLE "master_varietas" (
	"id" serial PRIMARY KEY NOT NULL,
	"nama" varchar(64) NOT NULL,
	"tipe" "tipe_varietas" NOT NULL,
	"keterangan" text,
	"aktif" boolean DEFAULT true NOT NULL
);
--> statement-breakpoint
CREATE TABLE "penerimaan_benih" (
	"id" serial PRIMARY KEY NOT NULL,
	"nomor_do" varchar(64) NOT NULL,
	"tanggal_terima" date NOT NULL,
	"pemasok" varchar(160),
	"varietas_id" integer,
	"jumlah_pesan" integer DEFAULT 0 NOT NULL,
	"refraksi" integer DEFAULT 0 NOT NULL,
	"jumlah_diterima" integer NOT NULL,
	"nomor_form" varchar(32),
	"sumber_data" "sumber_data" DEFAULT 'form' NOT NULL,
	"catatan" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "pengaturan" (
	"kunci" varchar(64) PRIMARY KEY NOT NULL,
	"nilai" text NOT NULL,
	"keterangan" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "perpindahan_bibit" (
	"id" serial PRIMARY KEY NOT NULL,
	"tanggal" date NOT NULL,
	"bedeng_asal_id" integer NOT NULL,
	"bedeng_tujuan_id" integer NOT NULL,
	"batch_id" integer,
	"jumlah" integer NOT NULL,
	"alasan" text,
	"nomor_form" varchar(48),
	"supervisor_id" integer,
	"sumber_data" "sumber_data" DEFAULT 'form' NOT NULL,
	"created_by" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "trip" (
	"id" serial PRIMARY KEY NOT NULL,
	"nomor_trip" varchar(32) NOT NULL,
	"tanggal_muat" date NOT NULL,
	"tanggal_feri" date,
	"armada_id" integer,
	"sopir" varchar(128),
	"koridor" "koridor" NOT NULL,
	"kelompok_tani_id" integer NOT NULL,
	"total_muatan" integer DEFAULT 0 NOT NULL,
	"status" "status_trip" DEFAULT 'rencana' NOT NULL,
	"nomor_form" varchar(32),
	"catatan" text,
	"created_by" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "trip_muatan" (
	"id" serial PRIMARY KEY NOT NULL,
	"trip_id" integer NOT NULL,
	"bedeng_id" integer,
	"batch_id" integer,
	"klon_entres_id" integer,
	"jumlah" integer NOT NULL,
	"keterangan" text
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" serial PRIMARY KEY NOT NULL,
	"username" varchar(64) NOT NULL,
	"password_hash" text NOT NULL,
	"nama" varchar(128) NOT NULL,
	"peran" "peran" DEFAULT 'operator' NOT NULL,
	"instansi" "instansi",
	"aktif" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "alokasi_bast" ADD CONSTRAINT "alokasi_bast_bast_id_bast_id_fk" FOREIGN KEY ("bast_id") REFERENCES "public"."bast"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "alokasi_bast" ADD CONSTRAINT "alokasi_bast_batch_id_batch_id_fk" FOREIGN KEY ("batch_id") REFERENCES "public"."batch"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "alokasi_bast" ADD CONSTRAINT "alokasi_bast_bedeng_id_bedeng_id_fk" FOREIGN KEY ("bedeng_id") REFERENCES "public"."bedeng"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "alokasi_bast" ADD CONSTRAINT "alokasi_bast_klon_entres_id_master_varietas_id_fk" FOREIGN KEY ("klon_entres_id") REFERENCES "public"."master_varietas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_log" ADD CONSTRAINT "audit_log_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bast" ADD CONSTRAINT "bast_kelompok_tani_id_kelompok_tani_id_fk" FOREIGN KEY ("kelompok_tani_id") REFERENCES "public"."kelompok_tani"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bast" ADD CONSTRAINT "bast_trip_id_trip_id_fk" FOREIGN KEY ("trip_id") REFERENCES "public"."trip"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bast" ADD CONSTRAINT "bast_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "batch" ADD CONSTRAINT "batch_penerimaan_benih_id_penerimaan_benih_id_fk" FOREIGN KEY ("penerimaan_benih_id") REFERENCES "public"."penerimaan_benih"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "batch" ADD CONSTRAINT "batch_bedeng_awal_id_bedeng_id_fk" FOREIGN KEY ("bedeng_awal_id") REFERENCES "public"."bedeng"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bedeng" ADD CONSTRAINT "bedeng_blok_id_blok_id_fk" FOREIGN KEY ("blok_id") REFERENCES "public"."blok"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bedeng" ADD CONSTRAINT "bedeng_klon_entres_id_master_varietas_id_fk" FOREIGN KEY ("klon_entres_id") REFERENCES "public"."master_varietas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "catatan_tahap" ADD CONSTRAINT "catatan_tahap_bedeng_id_bedeng_id_fk" FOREIGN KEY ("bedeng_id") REFERENCES "public"."bedeng"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "catatan_tahap" ADD CONSTRAINT "catatan_tahap_batch_id_batch_id_fk" FOREIGN KEY ("batch_id") REFERENCES "public"."batch"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "catatan_tahap" ADD CONSTRAINT "catatan_tahap_penerimaan_benih_id_penerimaan_benih_id_fk" FOREIGN KEY ("penerimaan_benih_id") REFERENCES "public"."penerimaan_benih"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "catatan_tahap" ADD CONSTRAINT "catatan_tahap_klon_entres_id_master_varietas_id_fk" FOREIGN KEY ("klon_entres_id") REFERENCES "public"."master_varietas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "catatan_tahap" ADD CONSTRAINT "catatan_tahap_petugas_id_master_personel_id_fk" FOREIGN KEY ("petugas_id") REFERENCES "public"."master_personel"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "catatan_tahap" ADD CONSTRAINT "catatan_tahap_supervisor_id_master_personel_id_fk" FOREIGN KEY ("supervisor_id") REFERENCES "public"."master_personel"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "catatan_tahap" ADD CONSTRAINT "catatan_tahap_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "kematian_bibit" ADD CONSTRAINT "kematian_bibit_log_pemeliharaan_id_log_pemeliharaan_id_fk" FOREIGN KEY ("log_pemeliharaan_id") REFERENCES "public"."log_pemeliharaan"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "kematian_bibit" ADD CONSTRAINT "kematian_bibit_bedeng_id_bedeng_id_fk" FOREIGN KEY ("bedeng_id") REFERENCES "public"."bedeng"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "kematian_bibit" ADD CONSTRAINT "kematian_bibit_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "koreksi" ADD CONSTRAINT "koreksi_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "laporan_snapshot" ADD CONSTRAINT "laporan_snapshot_dicetak_oleh_users_id_fk" FOREIGN KEY ("dicetak_oleh") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "log_pemeliharaan" ADD CONSTRAINT "log_pemeliharaan_blok_id_blok_id_fk" FOREIGN KEY ("blok_id") REFERENCES "public"."blok"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "log_pemeliharaan" ADD CONSTRAINT "log_pemeliharaan_supervisor_id_master_personel_id_fk" FOREIGN KEY ("supervisor_id") REFERENCES "public"."master_personel"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "log_pemeliharaan" ADD CONSTRAINT "log_pemeliharaan_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "master_personel" ADD CONSTRAINT "master_personel_blok_id_blok_id_fk" FOREIGN KEY ("blok_id") REFERENCES "public"."blok"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "penerimaan_benih" ADD CONSTRAINT "penerimaan_benih_varietas_id_master_varietas_id_fk" FOREIGN KEY ("varietas_id") REFERENCES "public"."master_varietas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "perpindahan_bibit" ADD CONSTRAINT "perpindahan_bibit_bedeng_asal_id_bedeng_id_fk" FOREIGN KEY ("bedeng_asal_id") REFERENCES "public"."bedeng"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "perpindahan_bibit" ADD CONSTRAINT "perpindahan_bibit_bedeng_tujuan_id_bedeng_id_fk" FOREIGN KEY ("bedeng_tujuan_id") REFERENCES "public"."bedeng"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "perpindahan_bibit" ADD CONSTRAINT "perpindahan_bibit_batch_id_batch_id_fk" FOREIGN KEY ("batch_id") REFERENCES "public"."batch"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "perpindahan_bibit" ADD CONSTRAINT "perpindahan_bibit_supervisor_id_master_personel_id_fk" FOREIGN KEY ("supervisor_id") REFERENCES "public"."master_personel"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "perpindahan_bibit" ADD CONSTRAINT "perpindahan_bibit_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trip" ADD CONSTRAINT "trip_armada_id_armada_id_fk" FOREIGN KEY ("armada_id") REFERENCES "public"."armada"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trip" ADD CONSTRAINT "trip_kelompok_tani_id_kelompok_tani_id_fk" FOREIGN KEY ("kelompok_tani_id") REFERENCES "public"."kelompok_tani"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trip" ADD CONSTRAINT "trip_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trip_muatan" ADD CONSTRAINT "trip_muatan_trip_id_trip_id_fk" FOREIGN KEY ("trip_id") REFERENCES "public"."trip"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trip_muatan" ADD CONSTRAINT "trip_muatan_bedeng_id_bedeng_id_fk" FOREIGN KEY ("bedeng_id") REFERENCES "public"."bedeng"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trip_muatan" ADD CONSTRAINT "trip_muatan_batch_id_batch_id_fk" FOREIGN KEY ("batch_id") REFERENCES "public"."batch"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trip_muatan" ADD CONSTRAINT "trip_muatan_klon_entres_id_master_varietas_id_fk" FOREIGN KEY ("klon_entres_id") REFERENCES "public"."master_varietas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "alokasi_bast_idx" ON "alokasi_bast" USING btree ("bast_id");--> statement-breakpoint
CREATE UNIQUE INDEX "armada_kode_idx" ON "armada" USING btree ("kode");--> statement-breakpoint
CREATE INDEX "audit_created_idx" ON "audit_log" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "audit_user_idx" ON "audit_log" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "bast_nomor_idx" ON "bast" USING btree ("nomor");--> statement-breakpoint
CREATE INDEX "bast_tanggal_idx" ON "bast" USING btree ("tanggal");--> statement-breakpoint
CREATE INDEX "bast_status_idx" ON "bast" USING btree ("status");--> statement-breakpoint
CREATE UNIQUE INDEX "batch_kode_idx" ON "batch" USING btree ("kode");--> statement-breakpoint
CREATE UNIQUE INDEX "bedeng_blok_nomor_idx" ON "bedeng" USING btree ("blok_id","nomor");--> statement-breakpoint
CREATE INDEX "bedeng_status_idx" ON "bedeng" USING btree ("status");--> statement-breakpoint
CREATE UNIQUE INDEX "blok_kode_idx" ON "blok" USING btree ("kode");--> statement-breakpoint
CREATE INDEX "catatan_bedeng_tahap_idx" ON "catatan_tahap" USING btree ("bedeng_id","tahap");--> statement-breakpoint
CREATE INDEX "catatan_tanggal_idx" ON "catatan_tahap" USING btree ("tanggal_aktivitas");--> statement-breakpoint
CREATE INDEX "catatan_selisih_idx" ON "catatan_tahap" USING btree ("selisih_belum_dijelaskan");--> statement-breakpoint
CREATE INDEX "kematian_bedeng_idx" ON "kematian_bibit" USING btree ("bedeng_id");--> statement-breakpoint
CREATE INDEX "kematian_tanggal_idx" ON "kematian_bibit" USING btree ("tanggal_aktivitas");--> statement-breakpoint
CREATE INDEX "koreksi_tabel_record_idx" ON "koreksi" USING btree ("tabel","record_id");--> statement-breakpoint
CREATE INDEX "koreksi_created_idx" ON "koreksi" USING btree ("created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "snapshot_nomor_idx" ON "laporan_snapshot" USING btree ("nomor_laporan");--> statement-breakpoint
CREATE UNIQUE INDEX "log_blok_tanggal_idx" ON "log_pemeliharaan" USING btree ("blok_id","tanggal_aktivitas");--> statement-breakpoint
CREATE UNIQUE INDEX "varietas_nama_idx" ON "master_varietas" USING btree ("nama");--> statement-breakpoint
CREATE UNIQUE INDEX "penerimaan_do_idx" ON "penerimaan_benih" USING btree ("nomor_do");--> statement-breakpoint
CREATE INDEX "pindah_tanggal_idx" ON "perpindahan_bibit" USING btree ("tanggal");--> statement-breakpoint
CREATE UNIQUE INDEX "trip_nomor_idx" ON "trip" USING btree ("nomor_trip");--> statement-breakpoint
CREATE INDEX "trip_tanggal_idx" ON "trip" USING btree ("tanggal_muat");--> statement-breakpoint
CREATE UNIQUE INDEX "users_username_idx" ON "users" USING btree ("username");