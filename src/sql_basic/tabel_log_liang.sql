-- Log edit / reset liang di menu Digitasi Liang, ditampilkan di modal "Riwayat".
-- Pemakaian: node src/sql_basic/jalankan_sql.js src/sql_basic/tabel_log_liang.sql
CREATE TABLE IF NOT EXISTS log_liang (
  id BIGINT NOT NULL AUTO_INCREMENT,
  makam_id INT NOT NULL,
  user_id INT NULL,
  keterangan TEXT NULL,
  waktu DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_log_liang_makam (makam_id)
);
