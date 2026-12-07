var sql_enak = require('../database/mysql_enak.js').connection;
const crypto = require('crypto')
const moment = require('moment')
moment.locale('id')

const JENIS_PEMAKAMAN = { 0: 'Pemakaman', 2: 'Pesan Tempat Makam', 4: 'Pemakaman Tumpang' }
const STATUS_VERIFIKASI = { 0: 'Belum Diverifikasi', 1: 'Revisi (dikembalikan ke pemohon)', 2: 'Disetujui', 3: 'Ditolak / Dibatalkan', 4: 'Telah direvisi pemohon' }

// catat satu kejadian ke tabel log untuk riwayat jenazah (t = 'jenazah', id = jenazah.id).
// gagal mencatat tidak boleh menggagalkan proses utama (verifikasi, simpan, dll).
async function catatRiwayat(jenazah_id, riwayat, user_id) {
  if (!jenazah_id || !riwayat) return
  const now = new Date()
  const luuid = crypto.randomUUID()
  try {
    await sql_enak.insert({
      id: String(jenazah_id), t: 'jenazah', riwayat: String(riwayat).slice(0, 300),
      user_uuid: user_id || null, insertedAt: now, lastUpdateAt: now,
      log_id: luuid, log_uuid: luuid, luuid: luuid
    }).into('log')
  } catch (e) {
    console.log(e, 'gagal mencatat riwayat jenazah')
  }
}

// teks riwayat untuk hasil verifikasi; status 0 (belum diverifikasi) tidak perlu dicatat
function teksVerifikasi(jenis, status, keterangan) {
  if (status === undefined || status === null || status === '' || status == 0) return ''
  let teks = `${jenis} diverifikasi: ${STATUS_VERIFIKASI[status] || status}`
  if (keterangan) teks += `. Keterangan: ${keterangan}`
  return teks
}

const LABEL_JENAZAH = {
  nama_jenazah: 'Nama jenazah', nik_jenazah: 'NIK jenazah', jenis_kelamin: 'Jenis kelamin', agama: 'Agama',
  tanggal_meninggal: 'Tanggal meninggal', tanggal_dimakamkan: 'Tanggal dimakamkan', alamat: 'Alamat jenazah', makam_id: 'Liang makam'
}
function nilaiBanding(v) {
  if (v === undefined || v === null) return ''
  if (v instanceof Date) return moment(v).format('YYYY-MM-DD')
  return String(v).trim()
}
// catat perubahan data jenazah oleh petugas: lama = baris jenazah sebelum update, baru = objek yang di-update
async function catatPerubahanJenazah(jenazah_id, lama, baru, user_id) {
  if (!lama) return
  const beda = []
  Object.keys(LABEL_JENAZAH).forEach(k => {
    if (!(k in baru) || baru[k] === undefined) return
    const a = nilaiBanding(lama[k]), b = nilaiBanding(baru[k])
    if (a == b) return
    beda.push(k == 'makam_id' ? `${LABEL_JENAZAH[k]} dipindah` : `${LABEL_JENAZAH[k]}: ${a || '-'} -> ${b || '-'}`)
  })
  await catatRiwayat(jenazah_id, beda.length ? `Data jenazah diubah petugas. ${beda.join('; ')}` : 'Data permohonan disimpan ulang oleh petugas', user_id)
}

// tanggal impor lama banyak yang kosong/0000 (terbaca 1899) -> dianggap tidak tercatat
function tanggalValid(t) {
  return t && moment(t).isValid() && moment(t).year() > 1900
}

// susun riwayat kronologis satu jenazah dari data permohonan, perpanjangan & tabel log
async function riwayatJenazah(jenazah_id) {
  const jenazah = (await sql_enak.raw(`SELECT j.id, j.nama_jenazah, j.tanggal_meninggal, j.tanggal_dimakamkan, j.kategori_tpu,
      m.nama_tpu, m.blok, m.sub_blok, m.no_liang
    FROM jenazah j
    LEFT JOIN makam_tambahan mt ON j.kategori_tpu = '1' AND mt.id = j.makam_id
    LEFT JOIN makam m ON m.id = IF(j.kategori_tpu = '1', mt.makam_id, j.makam_id)
    WHERE j.id = ?`, [jenazah_id]))[0][0]
  if (!jenazah) return null

  const permohonan = (await sql_enak.raw(`SELECT id, inserted, jns_pemakaman, nama_ahli_waris FROM permohonan WHERE jenazah_id = ? AND deleted = 0 ORDER BY id`, [jenazah_id]))[0]
  const dokument = (await sql_enak.raw(`SELECT id FROM dokument WHERE jenazah_id = ?`, [jenazah_id]))[0].map(d => d.id)
  const perpanjangan = dokument.length ? (await sql_enak.raw(`SELECT id, status, perpanjangan_ke, inserted_perpanjangan, tanggal_surat, tanggal_berlaku_surat, nomor_surat,
      catatan_revisi, keterangan_verifikasi
    FROM perpanjangan WHERE dokument_id IN (?) AND deleted = 0 ORDER BY id`, [dokument]))[0] : []
  const perpanjanganId = perpanjangan.map(p => p.id)

  const kejadian = []
  const tambah = (waktu, judul, detail, sumber, petugas, adaJam) => {
    if (!tanggalValid(waktu)) return
    kejadian.push({ waktu: new Date(waktu), judul, detail: detail || '', sumber, petugas: petugas || '', ada_jam: !!adaJam })
  }

  const p0 = permohonan[0]
  if (p0) {
    tambah(p0.inserted, `Permohonan ${JENIS_PEMAKAMAN[p0.jns_pemakaman] || ''} didaftarkan`, p0.nama_ahli_waris ? `Pemohon/ahli waris: ${p0.nama_ahli_waris}` : '', 'pendaftaran')
  }
  tambah(jenazah.tanggal_meninggal, 'Jenazah meninggal dunia', '', 'jenazah')
  const lokasi = [jenazah.nama_tpu, jenazah.blok && `Blok ${jenazah.blok}`, jenazah.sub_blok && `Sub Blok ${jenazah.sub_blok}`, jenazah.no_liang && `No. Liang ${jenazah.no_liang}`].filter(Boolean).join(', ')
  tambah(jenazah.tanggal_dimakamkan, 'Jenazah dimakamkan', lokasi, 'jenazah')

  // baris perpanjangan pertama = ijin awal, berikutnya = pengajuan perpanjangan
  perpanjangan.forEach((p, i) => {
    const nama = i == 0 ? 'Ijin awal' : `Perpanjangan ke-${p.perpanjangan_ke || i}`
    const status = STATUS_VERIFIKASI[p.status] || '-'
    const catatan = [p.catatan_revisi && p.status == 1 && `Catatan revisi: ${p.catatan_revisi}`, p.keterangan_verifikasi && `Keterangan: ${p.keterangan_verifikasi}`].filter(Boolean).join('. ')
    if (i > 0) tambah(p.inserted_perpanjangan, `Pengajuan ${nama.toLowerCase()}`, `Status saat ini: ${status}${catatan ? '. ' + catatan : ''}`, 'perpanjangan')
    if (p.status == 2) {
      const berlaku = tanggalValid(p.tanggal_berlaku_surat) ? ` berlaku s/d ${moment(p.tanggal_berlaku_surat).format('DD MMMM YYYY')}` : ''
      const nomor = p.nomor_surat && p.nomor_surat != '-' ? ` No. ${p.nomor_surat}` : ''
      tambah(p.tanggal_surat, `SK ${nama.toLowerCase()} terbit`, `SK${nomor}${berlaku}`.trim(), 'sk')
    } else if (i == 0 && p.status != 0) {
      tambah(p0 && p0.inserted, `Status ijin awal: ${status}`, catatan, 'perpanjangan')
    }
  })

  // kejadian yang dicatat petugas/sistem di tabel log
  const syarat = ["(l.t = 'jenazah' AND l.id = ?)"]
  const nilai = [String(jenazah_id)]
  if (dokument.length) { syarat.push("(l.t IN ('dokument', 'nomor_sk') AND l.id IN (?))"); nilai.push(dokument.map(String)) }
  if (perpanjanganId.length) { syarat.push("(l.t IN ('perpanjangan', 'nomor_sk') AND l.id IN (?))"); nilai.push(perpanjanganId.map(String)) }
  const log = (await sql_enak.raw(`SELECT l.riwayat, l.insertedAt, u.fullname, u.username FROM log l
    LEFT JOIN user u ON u.id_user = l.user_uuid
    WHERE l.deletedAt IS NULL AND (${syarat.join(' OR ')})`, nilai))[0]
  log.forEach(l => tambah(l.insertedAt, l.riwayat, '', 'log', l.fullname || l.username, true))

  kejadian.sort((a, b) => a.waktu - b.waktu)
  return {
    jenazah: {
      nama_jenazah: jenazah.nama_jenazah,
      tanggal_meninggal: tanggalValid(jenazah.tanggal_meninggal) ? moment(jenazah.tanggal_meninggal).format('DD MMMM YYYY') : '-',
      tanggal_dimakamkan: tanggalValid(jenazah.tanggal_dimakamkan) ? moment(jenazah.tanggal_dimakamkan).format('DD MMMM YYYY') : '-',
      lokasi: lokasi || '-',
      jenis: p0 ? JENIS_PEMAKAMAN[p0.jns_pemakaman] || '-' : '-'
    },
    riwayat: kejadian.map(k => ({
      tanggal: moment(k.waktu).format(k.ada_jam ? 'DD MMMM YYYY, HH:mm' : 'DD MMMM YYYY'),
      judul: k.judul, detail: k.detail, sumber: k.sumber, petugas: k.petugas
    }))
  }
}

module.exports = { catatRiwayat, catatPerubahanJenazah, teksVerifikasi, riwayatJenazah, STATUS_VERIFIKASI, JENIS_PEMAKAMAN }
