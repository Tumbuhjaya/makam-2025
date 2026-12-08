// Menu "Log TTE BSrE": riwayat setiap permintaan TTE ke BSrE beserta respon/error-nya (khusus admin).
var express = require('express');
var router = express.Router();
var sql_enak = require('../database/mysql_enak.js').connection;
var cek_login = require('./login').cek_login;

function cekAdmin(req, res, next) {
  if (req.user && req.user[0] && req.user[0].is_admin == 1) return next()
  res.status(403).send('<h3>Hanya admin yang dapat membuka Log TTE</h3><p><a href="/backoffice">Kembali</a></p>')
}

router.get('/', cek_login, cekAdmin, async function(req, res) {
  const filter = {
    dari: /^\d{4}-\d{2}-\d{2}$/.test(req.query.dari || '') ? req.query.dari : '',
    sampai: /^\d{4}-\d{2}-\d{2}$/.test(req.query.sampai || '') ? req.query.sampai : '',
    status: ['1', '0'].includes(req.query.status) ? req.query.status : '',
    cari: String(req.query.cari || '').trim().slice(0, 100),
  }
  const per = 50
  const halaman = Math.max(1, parseInt(req.query.halaman) || 1)
  const where = [], params = []
  if (filter.dari) { where.push('waktu >= ?'); params.push(filter.dari) }
  if (filter.sampai) { where.push('waktu < DATE_ADD(?, INTERVAL 1 DAY)'); params.push(filter.sampai) }
  if (filter.status) { where.push('berhasil = ?'); params.push(filter.status) }
  if (filter.cari) {
    where.push('(file LIKE ? OR nik LIKE ? OR username LIKE ? OR pesan LIKE ?)')
    const like = '%' + filter.cari.replace(/[\\%_]/g, '\\$&') + '%'
    params.push(like, like, like, like)
  }
  const kondisi = where.length ? 'WHERE ' + where.join(' AND ') : ''
  const ringkas = (await sql_enak.raw(`SELECT COUNT(*) AS total, COALESCE(SUM(berhasil), 0) AS berhasil FROM log_tte ${kondisi}`, params))[0][0]
  const data = (await sql_enak.raw(`SELECT id, waktu, username, ip, endpoint, file, nik, berhasil, http_status, durasi_ms, ukuran_kirim, ukuran_hasil, pesan,
      respon IS NOT NULL AS ada_respon
    FROM log_tte ${kondisi} ORDER BY id DESC LIMIT ? OFFSET ?`, params.concat([per, (halaman - 1) * per])))[0]
  res.render('content-backoffice/log_tte/list', {
    data, filter, halaman, total: ringkas.total, jml_berhasil: Number(ringkas.berhasil), jml_halaman: Math.max(1, Math.ceil(ringkas.total / per))
  })
})

// isi respon mentah BSrE (kalau bukan PDF), dibuka dari tombol "Respon"
router.get('/respon/:id', cek_login, cekAdmin, async function(req, res) {
  const row = (await sql_enak.raw(`SELECT respon FROM log_tte WHERE id = ?`, [Number(req.params.id)]))[0][0]
  res.type('text/plain; charset=utf-8').send(row && row.respon ? row.respon : '(tidak ada respon)')
})

module.exports = router;
