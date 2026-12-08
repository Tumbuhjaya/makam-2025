-- Jejak koreksi tanggal permohonan (permohonan.inserted) dan tanggal permintaan perpanjangan
-- (perpanjangan.inserted_perpanjangan) oleh admin TPU (is_admin = 0 + master_makam_id).
-- Setiap koreksi wajib beralasan; tanggal sebelum/sesudah, petugas & waktu perubahan disimpan untuk pertanggungjawaban.
-- jenis: 'permohonan' (permohonan.inserted) atau 'perpanjangan' (perpanjangan.inserted_perpanjangan)
-- Pemakaian: node src/sql_basic/jalankan_sql.js src/sql_basic/koreksi_tanggal_permohonan.sql
CREATE TABLE IF NOT EXISTS koreksi_tanggal_permohonan (
  id INT NOT NULL AUTO_INCREMENT,
  jenis VARCHAR(20) NOT NULL DEFAULT 'permohonan',
  permohonan_id INT NULL,
  perpanjangan_id INT NULL,
  jenazah_id INT NULL,
  tanggal_sebelum DATE NULL,
  tanggal_sesudah DATE NOT NULL,
  alasan TEXT NOT NULL,
  user_id INT NOT NULL,
  nama_petugas VARCHAR(255) NULL,
  master_makam_id INT NULL,
  inserted DATETIME NOT NULL,
  PRIMARY KEY (id),
  KEY idx_koreksi_tanggal_permohonan_id (permohonan_id),
  KEY idx_koreksi_tanggal_perpanjangan_id (perpanjangan_id),
  KEY idx_koreksi_tanggal_jenazah_id (jenazah_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
