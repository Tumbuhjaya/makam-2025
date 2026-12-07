-- Riwayat jenazah (modal "Riwayat" di menu perijinan) mencari log berdasarkan jenis (t) & id.
-- Tabel log akan terus bertambah karena setiap verifikasi/perubahan data sekarang dicatat.
CREATE INDEX idx_log_t_id ON log (t, id) ALGORITHM=INPLACE LOCK=NONE;
