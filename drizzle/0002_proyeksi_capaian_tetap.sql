-- Proyeksi capaian s.d. Desember ditetapkan manajemen (bukan dihitung dari kapasitas sambung).
-- Baris pengaturan dibuat sekali; nilai yang sudah diubah operator tidak ditimpa.
INSERT INTO "pengaturan" ("kunci", "nilai", "keterangan")
VALUES ('proyeksi_capaian', '2000000', 'Proyeksi capaian s.d. Desember 2026 yang ditampilkan di dashboard dan laporan. Angka tetap, ditetapkan manajemen.')
ON CONFLICT DO NOTHING;
