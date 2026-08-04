ALTER TABLE "blok" ALTER COLUMN "kode" SET DATA TYPE varchar(8);--> statement-breakpoint
ALTER TABLE "blok" ADD COLUMN "urutan" integer DEFAULT 0 NOT NULL;
