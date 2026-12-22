// Catat edit / reset liang ke tabel log_liang (lihat src/sql_basic/tabel_log_liang.sql).
// Gagal mencatat tidak boleh menggagalkan proses utama, jadi error hanya ditulis ke console.
var sql_enak = require('../database/mysql_enak.js').connection;
const moment = require('moment')
moment.locale('id')

// makam_id boleh array (edit massal) -> satu baris per liang, di-insert per 500 baris
async function catatLogLiang(req, makam_id, keterangan) {
  const ids = (Array.isArray(makam_id) ? makam_id : [makam_id]).map(Number).filter(Boolean)
  if (!ids.length) return
  const user_id = req.user && req.user[0] ? req.user[0].id_user : null
  try {
    for (let i = 0; i < ids.length; i += 500) {
      await sql_enak('log_liang').insert(ids.slice(i, i + 500).map(id => ({ makam_id: id, user_id, keterangan })))
    }
  } catch (e) {
    console.error('gagal mencatat log_liang:', e.message)
  }
}

// riwayat satu liang, terbaru di atas
async function riwayatLiang(makam_id) {
  const log = (await sql_enak.raw(`SELECT l.keterangan, l.waktu, u.fullname, u.username FROM log_liang l
    LEFT JOIN user u ON u.id_user = l.user_id
    WHERE l.makam_id = ? ORDER BY l.id DESC`, [makam_id]))[0]
  return log.map(l => ({
    waktu: moment(l.waktu).format('DD MMMM YYYY, HH:mm'),
    user: l.fullname || l.username || '-',
    keterangan: l.keterangan || ''
  }))
}

module.exports = { catatLogLiang, riwayatLiang }
