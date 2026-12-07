-- Index untuk query lambat dari laporan QueryInsight (makam-v2, 2026-12-04).
-- Hanya menambah index (tidak mengubah data). ALGORITHM=INPLACE, LOCK=NONE: tabel tetap
-- bisa dibaca/ditulis selama index dibuat (tabel ~13-65 ribu baris, hitungan detik).
-- Jalankan sekali; kalau index sudah ada MySQL akan menolak dengan "Duplicate key name".

-- join dokument ke jenazah (d.jenazah_id = j.id). Index yang ada diawali kolom `deleted`,
-- jadi tidak terpakai untuk join tanpa filter deleted.
CREATE INDEX idx_dokument_jenazah_id_deleted ON dokument (jenazah_id, deleted) ALGORITHM=INPLACE LOCK=NONE;

-- perpanjangan terakhir per dokumen: p2.id = (SELECT MAX(x.id) ... WHERE x.dokument_id = d.id AND x.deleted = 0)
-- dan EXISTS (... p2.dokument_id = d.id AND p2.deleted = 0 AND p2.status = 2 AND p2.tanggal_berlaku_surat ...)
-- id (primary key) otomatis ikut di ujung index, jadi MAX(id) cukup dibaca dari index.
CREATE INDEX idx_perpanjangan_dokument_deleted_status_berlaku ON perpanjangan (dokument_id, deleted, status, tanggal_berlaku_surat) ALGORITHM=INPLACE LOCK=NONE;

-- derived table "WHERE deleted = 0 GROUP BY dokument_id" (penandatanganan ijin)
CREATE INDEX idx_perpanjangan_deleted_dokument ON perpanjangan (deleted, dokument_id) ALGORITHM=INPLACE LOCK=NONE;

-- permohonan terakhir per jenazah: MAX(p3.id) ... WHERE p3.jenazah_id = j.id AND p3.deleted = 0
CREATE INDEX idx_permohonan_jenazah_id_deleted ON permohonan (jenazah_id, deleted) ALGORITHM=INPLACE LOCK=NONE;

-- dashboard status liang: jenazah j ON j.permohonan_id = p.id (sebelumnya full scan jenazah)
CREATE INDEX idx_jenazah_permohonan_id ON jenazah (permohonan_id) ALGORITHM=INPLACE LOCK=NONE;

-- filter admin TPU khusus: j.tpu = '<id>' (kolom varchar, hampir semua NULL -> sangat selektif)
CREATE INDEX idx_jenazah_tpu ON jenazah (tpu) ALGORITHM=INPLACE LOCK=NONE;

-- makam khusus: makam_tambahan mt -> makam m (mt.makam_id)
CREATE INDEX idx_makam_tambahan_makam_id ON makam_tambahan (makam_id, deleted) ALGORITHM=INPLACE LOCK=NONE;

-- Opsional, setelah index di atas terpasang: index lama berikut jadi tumpang-tindih
-- (sudah tercakup index baru) dan bisa dihapus untuk menghemat tulis:
-- DROP INDEX idx_perpanjangan_dokument_id ON perpanjangan;
-- DROP INDEX permohonan_jenazah_id_IDX ON permohonan;
