-- Index untuk query dashboard (laporan QueryInsight fingerprint 81479244e85245cc03fb97189ea5a814)
-- Jalankan di database server Kominfo (MySQL 8). Hanya menambah index, tidak mengubah data.
--
-- 1) Cek dulu index yang sudah ada, supaya tidak dobel:
--    SHOW INDEX FROM perpanjangan;
--    SHOW INDEX FROM dokument;
--    SHOW INDEX FROM jenazah;
--    SHOW INDEX FROM permohonan;
--    SHOW INDEX FROM makam;
--    Lewati baris CREATE INDEX yang kolom depannya sudah punya index sama.
--
-- 2) Di MySQL 8 + InnoDB, CREATE INDEX berjalan online (ALGORITHM=INPLACE, LOCK=NONE),
--    tabel tetap bisa dibaca/ditulis selama proses. Tetap sebaiknya di jam sepi.

-- Paling penting: subquery EXISTS / ringkasan perpanjangan per dokument.
-- Covering index -> tidak perlu baca baris tabel sama sekali.
CREATE INDEX idx_p2_stat_del_doc_tgl ON perpanjangan (status, deleted, dokument_id, tanggal_berlaku_surat);
CREATE INDEX idx_p2_doc_del_stat_tgl ON perpanjangan (dokument_id, deleted, status, tanggal_berlaku_surat);

-- Kolom relasi (foreign key) yang dipakai join di banyak query.
CREATE INDEX idx_dokument_jenazah ON dokument (jenazah_id);
CREATE INDEX idx_jenazah_permohonan ON jenazah (permohonan_id);
CREATE INDEX idx_jenazah_makam ON jenazah (makam_id);

-- Filter makam & permohonan (saran laporan).
CREATE INDEX idx_m_status_deleted ON makam (status_makam, deleted);
CREATE INDEX idx_p_jns_pemakaman ON permohonan (jns_pemakaman);

-- 3) Perbarui statistik supaya optimizer memakai index baru:
ANALYZE TABLE perpanjangan, dokument, jenazah, permohonan, makam;
