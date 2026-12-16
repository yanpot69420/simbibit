-- Tenggat kontrak untuk beranda operator dan Kurva S di dashboard pemeriksa.
-- batas_kontrak : tanggal terakhir penyaluran menurut kontrak.
-- mulai_salur   : titik nol garis rencana Kurva S (penyaluran perdana, PRD §2.1).
-- siklus_trip_hari : lama satu putaran truk di koridor tercepat (Amolengu–Labuan,
--                    PRD §11.2); dipakai menaksir kapasitas armada per hari.
-- Baris dibuat sekali; nilai yang sudah diubah operator tidak ditimpa.
INSERT INTO "pengaturan" ("kunci", "nilai", "keterangan") VALUES
  ('batas_kontrak', '2026-12-31', 'Tanggal terakhir penyaluran menurut kontrak. Dipakai menghitung sisa hari dan laju salur yang dibutuhkan.'),
  ('mulai_salur', '2026-08-01', 'Awal garis rencana Kurva S penyaluran (garis lurus dari tanggal ini ke batas kontrak).'),
  ('siklus_trip_hari', '1.5', 'Lama satu putaran truk (muat sampai kembali), dalam hari. Kapasitas armada per hari = jumlah truk aktif × kapasitas ÷ siklus.')
ON CONFLICT DO NOTHING;
