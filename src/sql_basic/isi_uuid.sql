-- Isi UUID yang masih kosong + sambungkan UUID relasi antar tabel.
-- Jalankan SETELAH migrasi_struktur_A_ke_B.sql. Aman dijalankan ulang:
-- hanya mengisi yang kosong (NULL / '') dan menyamakan UUID relasi dengan induknya.
-- Backup dulu sebelum menjalankan di server. Pilih database dulu (USE nama_db;).
--
-- Relasi yang disambungkan:
--   makam.mmuuid         <- master_makam.mmuuid  (makam.master_makam_id = master_makam.id)
--   kelurahan.kcuuid     <- kecamatan.kcuuid     (kelurahan.id_kec      = kecamatan.id_kecamatan)
--   dokument.juuid       <- jenazah.juuid        (dokument.jenazah_id   = jenazah.id)
--   permohonan.juuid     <- jenazah.juuid        (permohonan.jenazah_id = jenazah.id)
--   perpanjangan.duuid   <- dokument.duuid       (perpanjangan.dokument_id = dokument.id)
--
-- PENTING:
-- * File ini memakai `DELIMITER $$` untuk trigger. DELIMITER adalah perintah
--   client (mysql CLI / DBeaver / Navicat), BUKAN SQL. Kalau dijalankan lewat
--   knex/mysql2/phpMyAdmin tanpa dukungan DELIMITER, langkah 3 (trigger) GAGAL
--   diam-diam sehingga data baru tetap NULL. Jalankan dengan:
--     mysql -h HOST -P PORT -u USER -p NAMA_DB < isi_uuid.sql
--   atau: node src/sql_basic/jalankan_sql.js src/sql_basic/isi_uuid.sql
-- * Server dengan binary log aktif butuh user ber-hak SUPER (atau
--   log_bin_trust_function_creators = 1) untuk membuat trigger.
-- * Pastikan SELURUH file selesai (cek bagian 4 + daftar trigger di bagian 5).

-- =========================================================
-- 0. Backup kolom UUID (sekali saja; tabel bak_uuid_* tidak ditimpa kalau sudah ada)
--    Hapus manual tabel bak_uuid_* kalau sudah yakin hasilnya benar.
-- =========================================================

CREATE TABLE IF NOT EXISTS bak_uuid_jenazah      AS SELECT id, juuid FROM jenazah;
CREATE TABLE IF NOT EXISTS bak_uuid_dokument     AS SELECT id, duuid, juuid FROM dokument;
CREATE TABLE IF NOT EXISTS bak_uuid_permohonan   AS SELECT id, puuid, juuid FROM permohonan;
CREATE TABLE IF NOT EXISTS bak_uuid_perpanjangan AS SELECT id, pjuuid, duuid FROM perpanjangan;
CREATE TABLE IF NOT EXISTS bak_uuid_user         AS SELECT id_user, uuuid FROM `user`;

-- =========================================================
-- 1. UUID milik tabel sendiri (UUID() menghasilkan nilai beda per baris)
-- =========================================================

UPDATE master_makam     SET mmuuid  = UUID() WHERE mmuuid  IS NULL OR mmuuid  = '';
UPDATE makam            SET muuid   = UUID() WHERE muuid   IS NULL OR muuid   = '';
UPDATE kecamatan        SET kcuuid  = UUID() WHERE kcuuid  IS NULL OR kcuuid  = '';
UPDATE kelurahan        SET kluuid  = UUID() WHERE kluuid  IS NULL OR kluuid  = '';
UPDATE jenazah          SET juuid   = UUID() WHERE juuid   IS NULL OR juuid   = '';
UPDATE dokument         SET duuid   = UUID() WHERE duuid   IS NULL OR duuid   = '';
UPDATE permohonan       SET puuid   = UUID() WHERE puuid   IS NULL OR puuid   = '';
UPDATE perpanjangan     SET pjuuid  = UUID() WHERE pjuuid  IS NULL OR pjuuid  = '';
UPDATE master_retribusi SET ruuid   = UUID() WHERE ruuid   IS NULL OR ruuid   = '';
UPDATE penandatangan    SET pttuuid = UUID() WHERE pttuuid IS NULL OR pttuuid = '';
UPDATE makam_tambahan   SET mtuuid  = UUID() WHERE mtuuid  IS NULL OR mtuuid  = '';
UPDATE `user`           SET uuuid   = UUID() WHERE uuuid   IS NULL OR uuuid   = '';

-- =========================================================
-- 2. UUID relasi: salin dari tabel induk (harus setelah langkah 1)
-- =========================================================

UPDATE makam m
  JOIN master_makam mm ON mm.id = m.master_makam_id
   SET m.mmuuid = mm.mmuuid
 WHERE NOT (m.mmuuid <=> mm.mmuuid);

UPDATE kelurahan kl
  JOIN kecamatan kc ON kc.id_kecamatan = kl.id_kec
   SET kl.kcuuid = kc.kcuuid
 WHERE NOT (kl.kcuuid <=> kc.kcuuid);

UPDATE dokument d
  JOIN jenazah j ON j.id = d.jenazah_id
   SET d.juuid = j.juuid
 WHERE NOT (d.juuid <=> j.juuid);

UPDATE permohonan p
  JOIN jenazah j ON j.id = p.jenazah_id
   SET p.juuid = j.juuid
 WHERE NOT (p.juuid <=> j.juuid);

UPDATE perpanjangan pj
  JOIN dokument d ON d.id = pj.dokument_id
   SET pj.duuid = d.duuid
 WHERE NOT (pj.duuid <=> d.duuid);

-- =========================================================
-- 3. Trigger: data baru otomatis dapat UUID & tersambung ke induknya
--    (kode yang sudah mengisi UUID sendiri tidak terpengaruh, trigger
--    hanya mengisi bila kolomnya kosong)
-- =========================================================

DROP TRIGGER IF EXISTS trg_master_makam_uuid_bi;
DROP TRIGGER IF EXISTS trg_makam_uuid_bi;
DROP TRIGGER IF EXISTS trg_makam_uuid_bu;
DROP TRIGGER IF EXISTS trg_kecamatan_uuid_bi;
DROP TRIGGER IF EXISTS trg_kelurahan_uuid_bi;
DROP TRIGGER IF EXISTS trg_kelurahan_uuid_bu;
DROP TRIGGER IF EXISTS trg_jenazah_uuid_bi;
DROP TRIGGER IF EXISTS trg_dokument_uuid_bi;
DROP TRIGGER IF EXISTS trg_dokument_uuid_bu;
DROP TRIGGER IF EXISTS trg_permohonan_uuid_bi;
DROP TRIGGER IF EXISTS trg_permohonan_uuid_bu;
DROP TRIGGER IF EXISTS trg_perpanjangan_uuid_bi;
DROP TRIGGER IF EXISTS trg_perpanjangan_uuid_bu;
DROP TRIGGER IF EXISTS trg_master_retribusi_uuid_bi;
DROP TRIGGER IF EXISTS trg_penandatangan_uuid_bi;
DROP TRIGGER IF EXISTS trg_makam_tambahan_uuid_bi;
DROP TRIGGER IF EXISTS trg_user_uuid_bi;

DELIMITER $$

CREATE TRIGGER trg_master_makam_uuid_bi BEFORE INSERT ON master_makam FOR EACH ROW
BEGIN
  IF NEW.mmuuid IS NULL OR NEW.mmuuid = '' THEN SET NEW.mmuuid = UUID(); END IF;
END$$

CREATE TRIGGER trg_makam_uuid_bi BEFORE INSERT ON makam FOR EACH ROW
BEGIN
  IF NEW.muuid IS NULL OR NEW.muuid = '' THEN SET NEW.muuid = UUID(); END IF;
  IF NEW.master_makam_id IS NOT NULL THEN
    SET NEW.mmuuid = (SELECT mmuuid FROM master_makam WHERE id = NEW.master_makam_id LIMIT 1);
  END IF;
END$$

CREATE TRIGGER trg_makam_uuid_bu BEFORE UPDATE ON makam FOR EACH ROW
BEGIN
  IF NOT (NEW.master_makam_id <=> OLD.master_makam_id) THEN
    SET NEW.mmuuid = (SELECT mmuuid FROM master_makam WHERE id = NEW.master_makam_id LIMIT 1);
  END IF;
END$$

CREATE TRIGGER trg_kecamatan_uuid_bi BEFORE INSERT ON kecamatan FOR EACH ROW
BEGIN
  IF NEW.kcuuid IS NULL OR NEW.kcuuid = '' THEN SET NEW.kcuuid = UUID(); END IF;
END$$

CREATE TRIGGER trg_kelurahan_uuid_bi BEFORE INSERT ON kelurahan FOR EACH ROW
BEGIN
  IF NEW.kluuid IS NULL OR NEW.kluuid = '' THEN SET NEW.kluuid = UUID(); END IF;
  IF NEW.id_kec IS NOT NULL THEN
    SET NEW.kcuuid = (SELECT kcuuid FROM kecamatan WHERE id_kecamatan = NEW.id_kec LIMIT 1);
  END IF;
END$$

CREATE TRIGGER trg_kelurahan_uuid_bu BEFORE UPDATE ON kelurahan FOR EACH ROW
BEGIN
  IF NOT (NEW.id_kec <=> OLD.id_kec) THEN
    SET NEW.kcuuid = (SELECT kcuuid FROM kecamatan WHERE id_kecamatan = NEW.id_kec LIMIT 1);
  END IF;
END$$

CREATE TRIGGER trg_jenazah_uuid_bi BEFORE INSERT ON jenazah FOR EACH ROW
BEGIN
  IF NEW.juuid IS NULL OR NEW.juuid = '' THEN SET NEW.juuid = UUID(); END IF;
END$$

CREATE TRIGGER trg_dokument_uuid_bi BEFORE INSERT ON dokument FOR EACH ROW
BEGIN
  IF NEW.duuid IS NULL OR NEW.duuid = '' THEN SET NEW.duuid = UUID(); END IF;
  IF (NEW.juuid IS NULL OR NEW.juuid = '') AND NEW.jenazah_id IS NOT NULL THEN
    SET NEW.juuid = (SELECT juuid FROM jenazah WHERE id = NEW.jenazah_id LIMIT 1);
  END IF;
END$$

CREATE TRIGGER trg_dokument_uuid_bu BEFORE UPDATE ON dokument FOR EACH ROW
BEGIN
  IF NOT (NEW.jenazah_id <=> OLD.jenazah_id) THEN
    SET NEW.juuid = (SELECT juuid FROM jenazah WHERE id = NEW.jenazah_id LIMIT 1);
  END IF;
END$$

CREATE TRIGGER trg_permohonan_uuid_bi BEFORE INSERT ON permohonan FOR EACH ROW
BEGIN
  IF NEW.puuid IS NULL OR NEW.puuid = '' THEN SET NEW.puuid = UUID(); END IF;
  IF (NEW.juuid IS NULL OR NEW.juuid = '') AND NEW.jenazah_id IS NOT NULL THEN
    SET NEW.juuid = (SELECT juuid FROM jenazah WHERE id = NEW.jenazah_id LIMIT 1);
  END IF;
END$$

CREATE TRIGGER trg_permohonan_uuid_bu BEFORE UPDATE ON permohonan FOR EACH ROW
BEGIN
  IF NOT (NEW.jenazah_id <=> OLD.jenazah_id) THEN
    SET NEW.juuid = (SELECT juuid FROM jenazah WHERE id = NEW.jenazah_id LIMIT 1);
  END IF;
END$$

CREATE TRIGGER trg_perpanjangan_uuid_bi BEFORE INSERT ON perpanjangan FOR EACH ROW
BEGIN
  IF NEW.pjuuid IS NULL OR NEW.pjuuid = '' THEN SET NEW.pjuuid = UUID(); END IF;
  IF (NEW.duuid IS NULL OR NEW.duuid = '') AND NEW.dokument_id IS NOT NULL THEN
    SET NEW.duuid = (SELECT duuid FROM dokument WHERE id = NEW.dokument_id LIMIT 1);
  END IF;
END$$

CREATE TRIGGER trg_perpanjangan_uuid_bu BEFORE UPDATE ON perpanjangan FOR EACH ROW
BEGIN
  IF NOT (NEW.dokument_id <=> OLD.dokument_id) THEN
    SET NEW.duuid = (SELECT duuid FROM dokument WHERE id = NEW.dokument_id LIMIT 1);
  END IF;
END$$

CREATE TRIGGER trg_master_retribusi_uuid_bi BEFORE INSERT ON master_retribusi FOR EACH ROW
BEGIN
  IF NEW.ruuid IS NULL OR NEW.ruuid = '' THEN SET NEW.ruuid = UUID(); END IF;
END$$

CREATE TRIGGER trg_penandatangan_uuid_bi BEFORE INSERT ON penandatangan FOR EACH ROW
BEGIN
  IF NEW.pttuuid IS NULL OR NEW.pttuuid = '' THEN SET NEW.pttuuid = UUID(); END IF;
END$$

CREATE TRIGGER trg_makam_tambahan_uuid_bi BEFORE INSERT ON makam_tambahan FOR EACH ROW
BEGIN
  IF NEW.mtuuid IS NULL OR NEW.mtuuid = '' THEN SET NEW.mtuuid = UUID(); END IF;
END$$

CREATE TRIGGER trg_user_uuid_bi BEFORE INSERT ON `user` FOR EACH ROW
BEGIN
  IF NEW.uuuid IS NULL OR NEW.uuuid = '' THEN SET NEW.uuuid = UUID(); END IF;
END$$

DELIMITER ;

-- =========================================================
-- 4. Cek hasil: semua angka harus 0
-- =========================================================

SELECT 'master_makam.mmuuid kosong' AS cek, COUNT(*) AS jumlah FROM master_makam WHERE mmuuid IS NULL OR mmuuid = ''
UNION ALL SELECT 'makam.muuid kosong',        COUNT(*) FROM makam        WHERE muuid  IS NULL OR muuid  = ''
UNION ALL SELECT 'jenazah.juuid kosong',      COUNT(*) FROM jenazah      WHERE juuid  IS NULL OR juuid  = ''
UNION ALL SELECT 'dokument.duuid kosong',     COUNT(*) FROM dokument     WHERE duuid  IS NULL OR duuid  = ''
UNION ALL SELECT 'permohonan.puuid kosong',   COUNT(*) FROM permohonan   WHERE puuid  IS NULL OR puuid  = ''
UNION ALL SELECT 'perpanjangan.pjuuid kosong',COUNT(*) FROM perpanjangan WHERE pjuuid IS NULL OR pjuuid = ''
UNION ALL SELECT 'makam.mmuuid tidak sama',   COUNT(*) FROM makam m JOIN master_makam mm ON mm.id = m.master_makam_id WHERE NOT (m.mmuuid <=> mm.mmuuid)
UNION ALL SELECT 'dokument.juuid tidak sama', COUNT(*) FROM dokument d JOIN jenazah j ON j.id = d.jenazah_id WHERE NOT (d.juuid <=> j.juuid)
UNION ALL SELECT 'permohonan.juuid tidak sama', COUNT(*) FROM permohonan p JOIN jenazah j ON j.id = p.jenazah_id WHERE NOT (p.juuid <=> j.juuid)
UNION ALL SELECT 'perpanjangan.duuid tidak sama', COUNT(*) FROM perpanjangan pj JOIN dokument d ON d.id = pj.dokument_id WHERE NOT (pj.duuid <=> d.duuid)
UNION ALL SELECT 'user.uuuid kosong',         COUNT(*) FROM `user`       WHERE uuuid  IS NULL OR uuuid  = '';

-- Info (boleh > 0): baris yatim, induknya sudah tidak ada sehingga juuid/duuid relasi tetap NULL
SELECT 'dokument yatim (jenazah tidak ada)' AS info, COUNT(*) AS jumlah FROM dokument d LEFT JOIN jenazah j ON j.id = d.jenazah_id WHERE j.id IS NULL
UNION ALL SELECT 'permohonan yatim (jenazah tidak ada)', COUNT(*) FROM permohonan p LEFT JOIN jenazah j ON j.id = p.jenazah_id WHERE j.id IS NULL
UNION ALL SELECT 'perpanjangan yatim (dokument tidak ada)', COUNT(*) FROM perpanjangan pj LEFT JOIN dokument d ON d.id = pj.dokument_id WHERE d.id IS NULL;

-- =========================================================
-- 5. Cek trigger: harus ada 17 baris trg_*_uuid_*
-- =========================================================

SELECT TRIGGER_NAME, EVENT_OBJECT_TABLE, ACTION_TIMING, EVENT_MANIPULATION
  FROM information_schema.TRIGGERS
 WHERE TRIGGER_SCHEMA = DATABASE() AND TRIGGER_NAME LIKE 'trg\_%\_uuid\_%'
 ORDER BY TRIGGER_NAME;
