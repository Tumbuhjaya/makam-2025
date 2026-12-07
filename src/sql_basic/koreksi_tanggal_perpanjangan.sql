-- Koreksi tanggal juga untuk tanggal permintaan perpanjangan (perpanjangan.inserted_perpanjangan).
-- Jalankan setelah koreksi_tanggal_permohonan.sql.
-- jenis: 'permohonan' (permohonan.inserted) atau 'perpanjangan' (perpanjangan.inserted_perpanjangan)
-- Pemakaian: node src/sql_basic/jalankan_sql.js src/sql_basic/koreksi_tanggal_perpanjangan.sql
ALTER TABLE koreksi_tanggal_permohonan
  ADD COLUMN jenis VARCHAR(20) NOT NULL DEFAULT 'permohonan' AFTER id,
  ADD COLUMN perpanjangan_id INT NULL AFTER permohonan_id,
  MODIFY permohonan_id INT NULL,
  ADD KEY idx_koreksi_tanggal_perpanjangan_id (perpanjangan_id);
