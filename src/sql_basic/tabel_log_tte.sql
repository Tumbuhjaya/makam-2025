-- Log setiap permintaan TTE ke BSrE (/cetak-tte-qrcode & /cetak-tte-qrcode-p), ditampilkan di menu "Log TTE BSrE".
-- Passphrase TIDAK pernah disimpan.
-- Pemakaian: node src/sql_basic/jalankan_sql.js src/sql_basic/tabel_log_tte.sql
CREATE TABLE IF NOT EXISTS log_tte (
  id BIGINT NOT NULL AUTO_INCREMENT,
  waktu DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  user_id INT NULL,
  username VARCHAR(255) NULL,
  ip VARCHAR(64) NULL,
  endpoint VARCHAR(64) NOT NULL,
  file VARCHAR(255) NULL,
  nik VARCHAR(32) NULL,
  berhasil TINYINT(1) NOT NULL DEFAULT 0,
  http_status INT NULL COMMENT 'status HTTP dari BSrE, NULL kalau tidak sampai ke BSrE',
  durasi_ms INT NULL,
  ukuran_kirim INT NULL COMMENT 'byte PDF yang dikirim',
  ukuran_hasil INT NULL COMMENT 'byte PDF hasil TTE',
  pesan TEXT NULL COMMENT 'pesan error / ringkasan',
  respon MEDIUMTEXT NULL COMMENT 'isi respon BSrE kalau bukan PDF',
  PRIMARY KEY (id),
  KEY idx_log_tte_waktu (waktu),
  KEY idx_log_tte_file (file)
);
