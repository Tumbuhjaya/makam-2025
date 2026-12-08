// Ubah shape liang yang tidak beraturan menjadi kotak 0,8 x 2 m (sama seperti halaman edit / edit shape digitasi liang).
// Posisi = titik berat shape lama, arah = sisi terpanjang shape lama.
// Tidak diubah: shape yang sudah 1x2, semua shape di TPU khusus (master_makam.kategori_tpu = '1', isinya blok makam),
// polygon blok induk makam_tambahan, shape bukan Polygon,
// luas di luar --min..--max m2 (kemungkinan salah digitasi, perlu dicek manual), dan (default) liang yang
// kotak barunya akan tumpang tindih dengan liang lain.
//
// Pemakaian (default uji coba, TIDAK mengubah data):
//   node src/sql_basic/rapikan_shape_liang_1x2.js [--tpu=5817] [--min=0.3] [--max=10] [--laporan=file.csv] [--termasuk_tumpang]
// Menyimpan perubahan: tambahkan --jalankan
// Cadangan: tabel bak_shape_liang_<tpu|semua>_<tanggal jam> (id, SHAPE). Pembatalan:
//   UPDATE makam m JOIN bak_shape_liang_<tpu|semua>_<tanggal jam> b ON b.id = m.id SET m.SHAPE = b.SHAPE;
require('dotenv').config({ path: __dirname + '/../../.env' })
const fs = require('fs')
const moment = require('moment')
const d = require('knex')({ client: 'mysql2', connection: { host: process.env.DB_HOST, port: process.env.DB_PORT, user: process.env.DB_USER, password: process.env.DB_PASSWORD, database: process.env.DB_NAME } })

const arg = Object.fromEntries(process.argv.slice(2).map(a => { const [k, v] = a.replace(/^--/, '').split('='); return [k, v === undefined ? true : v] }))
const LUAS_MIN = parseFloat(arg.min || 0.3), LUAS_MAX = parseFloat(arg.max || 10)
const LEBAR = 0.8, PANJANG = 2, TOLERANSI = 0.1 // meter
const M_LAT = 111320

// ring GeoJSON [lng, lat] -> titik meter lokal terhadap lintang acuan
function keMeter(ring, lat0) {
  const mLng = M_LAT * Math.cos(lat0 * Math.PI / 180)
  return ring.map(p => [p[0] * mLng, p[1] * M_LAT])
}
function keLngLat(xy, lat0) {
  const mLng = M_LAT * Math.cos(lat0 * Math.PI / 180)
  return xy.map(p => [p[0] / mLng, p[1] / M_LAT])
}
function analisa(ring) {
  const pts = ring.slice()
  if (pts.length > 1 && pts[0][0] == pts.at(-1)[0] && pts[0][1] == pts.at(-1)[1]) pts.pop()
  const lat0 = pts.reduce((s, p) => s + p[1], 0) / pts.length
  const xy = keMeter(pts, lat0)
  // luas & titik berat dihitung relatif ke titik pertama: koordinat meter absolut (~1e7) membuat perkalian
  // shoelace kehilangan presisi sampai titik berat meleset kilometer
  const o = xy[0]
  const rel = xy.map(p => [p[0] - o[0], p[1] - o[1]])
  let a2 = 0, cx = 0, cy = 0, terpanjang = 0, sudut = 0
  const sisi = []
  rel.forEach((p, i) => {
    const q = rel[(i + 1) % rel.length]
    const c = p[0] * q[1] - q[0] * p[1]
    a2 += c; cx += (p[0] + q[0]) * c; cy += (p[1] + q[1]) * c
    const dx = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dx, dy)
    sisi.push(l)
    if (l > terpanjang) { terpanjang = l; sudut = Math.atan2(dx, dy) }
  })
  const luas = Math.abs(a2) / 2
  // titik berat polygon; kalau luas ~0 pakai rata-rata titik
  const pusatRel = Math.abs(a2) > 1e-9 ? [cx / (3 * a2), cy / (3 * a2)] : [rel.reduce((s, p) => s + p[0], 0) / rel.length, rel.reduce((s, p) => s + p[1], 0) / rel.length]
  const pusat = [pusatRel[0] + o[0], pusatRel[1] + o[1]]
  const s = sisi.slice().sort((a, b) => a - b)
  const sudah1x2 = pts.length == 4 && Math.abs(s[0] - LEBAR) < TOLERANSI && Math.abs(s[1] - LEBAR) < TOLERANSI && Math.abs(s[2] - PANJANG) < TOLERANSI && Math.abs(s[3] - PANJANG) < TOLERANSI
  return { lat0, xy, luas, pusat, sudut, sudah1x2 }
}
// kotak 0,8x2 m (meter lokal), sisi panjang searah sudut (radian dari utara, searah jarum jam)
function kotak(pusat, sudut) {
  const w = LEBAR / 2, h = PANJANG / 2
  return [[-w, -h], [w, -h], [w, h], [-w, h]].map(p => [
    pusat[0] + p[0] * Math.cos(sudut) + p[1] * Math.sin(sudut),
    pusat[1] - p[0] * Math.sin(sudut) + p[1] * Math.cos(sudut)
  ])
}
// separating axis theorem untuk dua polygon cembung; menyentuh di tepi (< 2 cm) tidak dihitung tumpang tindih
function tumpang(a, b) {
  for (const poly of [a, b]) {
    for (let i = 0; i < poly.length; i++) {
      const p = poly[i], q = poly[(i + 1) % poly.length]
      const nx = q[1] - p[1], ny = p[0] - q[0], l = Math.hypot(nx, ny) || 1
      const proj = pl => pl.map(t => (t[0] * nx + t[1] * ny) / l)
      const pa = proj(a), pb = proj(b)
      if (Math.max(...pa) - 0.02 <= Math.min(...pb) || Math.max(...pb) - 0.02 <= Math.min(...pa)) return false
    }
  }
  return true
}
;(async () => {
  const filterTpu = arg.tpu ? 'AND m.master_makam_id = ?' : ''
  // TPU khusus (master_makam.kategori_tpu = '1'): shape-nya blok makam, bukan liang -> tidak pernah diubah
  const rows = (await d.raw(`SELECT m.id, m.master_makam_id, m.blok, m.sub_blok, m.no_liang, ST_AsGeoJSON(ST_SRID(m.SHAPE, 0)) g,
      EXISTS (SELECT 1 FROM makam_tambahan mt WHERE mt.makam_id = m.id) AS blok_induk, mm.kategori_tpu = '1' AS tpu_khusus
    FROM makam m LEFT JOIN master_makam mm ON mm.id = m.master_makam_id
    WHERE m.deleted = 0 AND m.SHAPE IS NOT NULL ${filterTpu}`, arg.tpu ? [arg.tpu] : []))[0]

  const hitung = { total: rows.length, sudah_1x2: 0, tpu_khusus: 0, blok_induk: 0, bukan_polygon: 0, luas_tidak_wajar: 0, posisi_meleset: 0, kandidat: 0, tumpang_tindih: 0, diubah: 0 }
  const laporan = []
  const semua = []
  for (const r of rows) {
    const g = typeof r.g == 'string' ? JSON.parse(r.g) : r.g
    if (r.tpu_khusus) { hitung.tpu_khusus++; continue }
    if (r.blok_induk) { hitung.blok_induk++; continue }
    if (!g || g.type != 'Polygon' || g.coordinates.length != 1) { hitung.bukan_polygon++; laporan.push([r, 'bukan_polygon', '']); continue }
    const a = analisa(g.coordinates[0])
    const x = { r, a, xyLama: a.xy, baru: null }
    semua.push(x)
    if (a.sudah1x2) { hitung.sudah_1x2++; continue }
    if (a.luas < LUAS_MIN || a.luas > LUAS_MAX) { hitung.luas_tidak_wajar++; laporan.push([r, 'luas_tidak_wajar', a.luas.toFixed(2)]); continue }
    // pengaman: titik tengah kotak baru harus berada di dalam kotak pembatas shape lama (+0,5 m)
    const xs = a.xy.map(p => p[0]), ys = a.xy.map(p => p[1])
    if (a.pusat[0] < Math.min(...xs) - 0.5 || a.pusat[0] > Math.max(...xs) + 0.5 || a.pusat[1] < Math.min(...ys) - 0.5 || a.pusat[1] > Math.max(...ys) + 0.5) {
      hitung.posisi_meleset++; laporan.push([r, 'posisi_meleset', '']); continue
    }
    x.baru = kotak(a.pusat, a.sudut)
    hitung.kandidat++
  }

  // cek tumpang tindih kotak baru dengan liang lain (bentuk akhir) per TPU, pakai grid 3 m supaya cepat.
  // semua titik dihitung ulang ke meter dengan lintang acuan per TPU supaya sebanding.
  const perTpu = {}
  semua.forEach(x => (perTpu[x.r.master_makam_id] = perTpu[x.r.master_makam_id] || []).push(x))
  for (const daftar of Object.values(perTpu)) {
    const lat0 = daftar[0].a.lat0
    daftar.forEach(x => {
      const ubah = xy => keMeter(keLngLat(xy, x.a.lat0), lat0)
      x.lama0 = ubah(x.xyLama)
      x.baru0 = x.baru && ubah(x.baru)
    })
    const SEL = 3, grid = new Map()
    const kunci = (i, j) => i + ':' + j
    daftar.forEach(x => {
      const b = x.baru0 || x.lama0
      const xs = b.map(p => p[0]), ys = b.map(p => p[1])
      x.kotakPembatas = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]
      for (let i = Math.floor(x.kotakPembatas[0] / SEL); i <= Math.floor(x.kotakPembatas[2] / SEL); i++)
        for (let j = Math.floor(x.kotakPembatas[1] / SEL); j <= Math.floor(x.kotakPembatas[3] / SEL); j++) {
          const k = kunci(i, j); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(x)
        }
    })
    daftar.filter(x => x.baru0).forEach(x => {
      const lain = new Set()
      for (let i = Math.floor(x.kotakPembatas[0] / SEL); i <= Math.floor(x.kotakPembatas[2] / SEL); i++)
        for (let j = Math.floor(x.kotakPembatas[1] / SEL); j <= Math.floor(x.kotakPembatas[3] / SEL); j++)
          (grid.get(kunci(i, j)) || []).forEach(y => { if (y !== x) lain.add(y) })
      for (const y of lain) {
        const bentuk = y.baru0 || y.lama0
        // shape lain yang tidak cembung/4 titik dibandingkan lewat kotak pembatasnya (lebih ketat)
        const yb = bentuk.length == 4 ? bentuk : [[y.kotakPembatas[0], y.kotakPembatas[1]], [y.kotakPembatas[2], y.kotakPembatas[1]], [y.kotakPembatas[2], y.kotakPembatas[3]], [y.kotakPembatas[0], y.kotakPembatas[3]]]
        if (tumpang(x.baru0, yb)) { x.tumpangDengan = y.r.id; break }
      }
    })
  }

  const diubah = semua.filter(x => x.baru && (arg.termasuk_tumpang || !x.tumpangDengan))
  semua.filter(x => x.tumpangDengan).forEach(x => { hitung.tumpang_tindih++; laporan.push([x.r, 'tumpang_tindih', 'dengan id ' + x.tumpangDengan]) })
  hitung.diubah = diubah.length

  console.log(arg.jalankan ? 'MODE: JALANKAN (data akan diubah)' : 'MODE: UJI COBA (data tidak diubah)', arg.tpu ? `TPU ${arg.tpu}` : 'semua TPU', `luas wajar ${LUAS_MIN}-${LUAS_MAX} m2`)
  console.log(hitung)
  if (arg.laporan) {
    const csv = ['id,master_makam_id,blok,sub_blok,no_liang,alasan,keterangan']
      .concat(laporan.map(([r, alasan, ket]) => [r.id, r.master_makam_id, r.blok, r.sub_blok, r.no_liang, alasan, ket].map(v => `"${String(v == null ? '' : v).replace(/"/g, '""')}"`).join(',')))
    fs.writeFileSync(arg.laporan, csv.join('\n'))
    console.log('laporan liang yang dilewati:', arg.laporan, `(${laporan.length} baris)`)
  }
  // cek independen oleh MySQL: titik tengah kotak baru vs titik tengah shape lama (meter)
  const wktBaru = x => { const t = keLngLat(x.baru, x.a.lat0); return 'POLYGON((' + t.concat([t[0]]).map(p => p[0] + ' ' + p[1]).join(',') + '))' }
  let geserMaks = 0
  for (let i = 0; i < diubah.length; i += 200) {
    const potong = diubah.slice(i, i + 200)
    const sumber = potong.map(() => 'SELECT ? AS id, ? AS wkt').join(' UNION ALL ')
    const r = (await d.raw(`SELECT MAX(ST_Distance_Sphere(ST_Centroid(ST_SRID(m.SHAPE, 0)), ST_Centroid(ST_GeomFromText(b.wkt, 0)))) AS geser
      FROM (${sumber}) b JOIN makam m ON m.id = b.id`, potong.flatMap(x => [x.r.id, wktBaru(x)])))[0][0]
    geserMaks = Math.max(geserMaks, r.geser || 0)
  }
  console.log('pergeseran titik tengah terjauh (cek MySQL):', geserMaks.toFixed(3), 'm')
  if (geserMaks > 0.5) { console.error('BATAL: ada kotak baru yang bergeser lebih dari 0,5 m dari posisi liang lama.'); process.exit(1) }
  if (!arg.jalankan) { console.log('Tambahkan --jalankan untuk menyimpan perubahan.'); process.exit() }

  const tabelBak = 'bak_shape_liang_' + (arg.tpu ? Number(arg.tpu) : 'semua') + '_' + moment().format('YYYYMMDDHHmm')
  if ((await d.raw('SHOW TABLES LIKE ?', [tabelBak]))[0].length) {
    console.error(`Tabel cadangan ${tabelBak} sudah ada. Hapus/ganti nama dulu supaya cadangan lama tidak tertimpa.`)
    process.exit(1)
  }
  await d.raw(`CREATE TABLE ${tabelBak} (id INT PRIMARY KEY, SHAPE GEOMETRY NULL, waktu DATETIME NOT NULL)`)
  for (let i = 0; i < diubah.length; i += 500) {
    const ids = diubah.slice(i, i + 500).map(x => x.r.id)
    await d.raw(`INSERT INTO ${tabelBak} (id, SHAPE, waktu) SELECT id, SHAPE, NOW() FROM makam WHERE id IN (?)`, [ids])
  }
  console.log('cadangan:', tabelBak, (await d.raw(`SELECT COUNT(*) n FROM ${tabelBak}`))[0][0].n, 'baris')
  // satu UPDATE untuk 200 liang supaya transaksi tidak lama mengunci tabel
  await d.transaction(async t => {
    for (let i = 0; i < diubah.length; i += 200) {
      const potong = diubah.slice(i, i + 200)
      await t.raw(`UPDATE makam SET SHAPE = CASE id ${potong.map(() => "WHEN ? THEN ST_GeomFromText(?, 4326, 'axis-order=long-lat')").join(' ')} END WHERE id IN (?)`,
        potong.flatMap(x => [x.r.id, wktBaru(x)]).concat([potong.map(x => x.r.id)]))
    }
  })
  console.log('selesai, liang diubah:', diubah.length)
  console.log(`Pembatalan: UPDATE makam m JOIN ${tabelBak} b ON b.id = m.id SET m.SHAPE = b.SHAPE;`)
  process.exit()
})().catch(e => { console.error(e.message); process.exit(1) })
