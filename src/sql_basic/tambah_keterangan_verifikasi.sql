-- Keterangan hasil verifikasi (alasan pengembalian / penolakan) untuk permohonan & perpanjangan.
-- Terpisah dari dokument.keterangan (keterangan persyaratan) dan sejajar dengan catatan_revisi.
ALTER TABLE perpanjangan ADD COLUMN keterangan_verifikasi TEXT NULL AFTER catatan_revisi;
