// Catat setiap permintaan TTE ke BSrE ke tabel log_tte (lihat src/sql_basic/tabel_log_tte.sql).
// Gagal mencatat tidak boleh menggagalkan proses TTE, jadi error hanya ditulis ke console.
var sql_enak = require('../database/mysql_enak.js').connection;

async function catatLogTte(req, data) {
  try {
    const user = req.user && req.user[0]
    await sql_enak('log_tte').insert({
      user_id: user ? user.id_user : null,
      username: user ? user.username : null,
      ip: (req.headers['x-forwarded-for'] || req.ip || '').toString().split(',')[0].trim().slice(0, 64),
      endpoint: data.endpoint,
      file: data.file ? String(data.file).slice(0, 255) : null,
      nik: data.nik ? String(data.nik).slice(0, 32) : null,
      berhasil: data.berhasil ? 1 : 0,
      http_status: data.http_status || null,
      durasi_ms: data.durasi_ms,
      ukuran_kirim: data.ukuran_kirim || null,
      ukuran_hasil: data.ukuran_hasil || null,
      pesan: data.pesan ? String(data.pesan).slice(0, 60000) : null,
      respon: data.respon ? String(data.respon).slice(0, 1000000) : null,
    })
  } catch (e) {
    console.error('gagal mencatat log_tte:', e.message)
  }
}

module.exports = { catatLogTte }
