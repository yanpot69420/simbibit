-- Pengaturan rekap pemeliharaan: selang maksimum kegiatan per blok, kata kunci
-- pengendalian penyakit (dibaca dari kolom catatan) dan batas laju kematian.
-- Nilai bawaan mengikuti ritme lapangan Des 2025 – Nov 2026 (pupuk ±60 hari,
-- penyiangan/hama/penyakit ±31 hari) plus sedikit toleransi. Baris dibuat sekali;
-- nilai yang sudah diubah operator tidak ditimpa.
INSERT INTO "pengaturan" ("kunci", "nilai", "keterangan") VALUES
  ('selang_pupuk_hari', '65', 'Rekap pemeliharaan: blok terlambat pupuk bila pemupukan terakhir lebih dari sekian hari. Ritme lapangan ±60 hari.'),
  ('selang_penyiangan_hari', '35', 'Rekap pemeliharaan: selang maksimum penyiangan. Ritme lapangan ±31 hari.'),
  ('selang_hama_hari', '35', 'Rekap pemeliharaan: selang maksimum pengendalian hama. Ritme lapangan ±31 hari.'),
  ('selang_penyakit_hari', '35', 'Rekap pemeliharaan: selang maksimum pengendalian penyakit (dibaca dari catatan). Ritme lapangan ±31 hari.'),
  ('kata_kunci_penyakit', 'dithane, fungisida, penyakit, jamur', 'Catatan log pemeliharaan yang memuat salah satu kata ini dihitung sebagai pengendalian penyakit.'),
  ('batas_kematian_bulanan', '3', 'Rekap pemeliharaan: blok ditandai bila laju kematian melebihi persen ini per 30 hari.')
ON CONFLICT DO NOTHING;
