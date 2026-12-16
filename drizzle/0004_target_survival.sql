-- Target survival per bedeng (bibit hidup ÷ disemai). Peta bedeng di detail blok
-- dan kurva populasi bedeng menandai bedeng di bawah angka ini. Baris dibuat
-- sekali; nilai yang sudah diubah operator tidak ditimpa.
INSERT INTO "pengaturan" ("kunci", "nilai", "keterangan") VALUES
  ('target_survival', '85', 'Peta & kurva survival: bedeng ditandai bila bibit hidup kurang dari persen ini terhadap jumlah disemai.')
ON CONFLICT DO NOTHING;
