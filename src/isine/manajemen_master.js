var connection = require('../database').connection;
var express = require('express');
var router = express.Router();
var passport = require('passport')
  , LocalStrategy = require('passport-local').Strategy
  , static = require('serve-static')
  , bodyParser = require('body-parser')
  , cookieParser = require('cookie-parser')
  , path = require('path')
  ,  sha1 = require('sha1');
  var moment = require("moment");
var CronJob = require("cron").CronJob;
moment.locale('id')
  var sql_enak = require('../database/mysql_enak.js').connection;
  var cek_login = require('./login').cek_login;
  var cek_login_google = require('./login').cek_login_google;
  var { catatRiwayat } = require('../helpper/riwayat.js');
  var { catatLogLiang, riwayatLiang } = require('../helpper/log_liang.js');
  var dbgeo = require("dbgeo");
  var multer = require("multer");
  var st = require('knex-postgis')(sql_enak);
  var deasync = require('deasync');
  path.join(__dirname, '/public/foto')
  router.use(bodyParser.json());
  router.use(bodyParser.urlencoded({ extended: true }));

  router.use(cookieParser() );
  router.use(passport.initialize());
  router.use(passport.session());
  router.use(function (req, res, next) {

    // Website you wish to allow to connect
    res.setHeader('Access-Control-Allow-Origin', '*');

    // Request methods you wish to allow
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS, PUT, PATCH, DELETE');

    // Request headers you wish to allow
    res.setHeader('Access-Control-Allow-Headers', 'X-Requested-With,content-type');

    // Set to true if you need the website to include cookies in the requests sent
    // to the API (e.g. in case you use sessions)
    res.setHeader('Access-Control-Allow-Credentials', true);

    // Pass to next layer of middleware
    next();
});
// middleware that is specific to this router
router.use(function timeLog(req, res, next) {
  console.log('Time: ', Date.now());
  next();
});

var storage = require('../storage').storage;

var upload = multer({ storage: storage })

//start-------------------------------------
router.get('/digitasi_liang', cek_login,async function(req, res) {
  let data
  if (req.user[0].is_admin != 0) {
    // superadmin / Ka UPTD tidak terikat ke satu TPU -> tampilkan semua TPU
    data = await sql_enak.raw(`SELECT m.id AS master_makam_id, k.kecamatan, m.nama_tpu FROM master_makam m LEFT JOIN kecamatan k on m.id_kec = k.id_kecamatan WHERE m.deleted = 0 ORDER BY m.nama_tpu`)
  } else {
    data = await sql_enak.raw(`SELECT DISTINCT  u.master_makam_id , u.id_user , k.kecamatan , m.nama_tpu  FROM user u join master_makam m on m.id  = u.master_makam_id  LEFT JOIN kecamatan k on m.id_kec = k.id_kecamatan  WHERE u.id_user = ?`, [req.user[0].id_user])
  }
  res.render('content-backoffice/manajemen_digitasi_liang/list',{data:data[0]}); 
});

// router.get('/digitasi_liang/insert', cek_login,async function(req, res) {
//   res.render('content-backoffice/manajemen_digitasi_liang/insert'); 
// });

router.get('/digitasi_liang/edit/:id', cek_login,async function(req, res) {
//   let data = await sql_enak.raw(`SELECT id, ST_X(ST_Centroid(ST_SRID(SHAPE, 0))) as x, ST_Y(ST_Centroid(ST_SRID(SHAPE, 0))) as y, blok, sub_blok, no_liang ,     COALESCE(jml_jenazah, 0) AS jml_jenazah
//  FROM makam m left join (select count(*) as jml_jenazah ,j.makam_id    from jenazah j where j.deleted = 0 group by j.makam_id  ) as a on
// a.makam_id = m.id WHERE m.master_makam_id ='${req.params.id}' and  m.deleted = 0  ORDER BY blok asc, sub_blok asc, no_liang asc`)
  let agama = await sql_enak.raw(`SELECT DISTINCT  m.agama  as agama FROM makam m WHERE m.deleted = 0  and m.master_makam_id = '${req.params.id}'`)
  let master_makam = await sql_enak.raw(`SELECT * FROM master_makam m WHERE m.deleted = 0  and m.id = '${req.params.id}'`)
  let kecamatan = await sql_enak.raw(`SELECT distinct m.kecamatan  FROM makam m WHERE m.master_makam_id    = '${req.params.id}' and m.kecamatan is not null`)
  // console.log(master_makam);
  if (!master_makam[0].length) {
    // id TPU tidak ada / sudah dihapus di tabel master_makam (data makam & user masih menunjuk ke id ini)
    // tanpa alert(): dialog alert memblokir tab browser (terlihat seperti server macet)
    return res.status(404).send(`<h3>Data TPU tidak ditemukan</h3><p>TPU dengan id ${Number(req.params.id) || '-'} tidak ada di master TPU. Hubungi admin untuk memperbaiki data TPU akun ini.</p><p><a href="/manajemen_master/digitasi_liang">Kembali ke daftar Digitasi Liang</a></p>`)
  }
  // , makam:data[0]
  res.render('content-backoffice/manajemen_digitasi_liang/edit',{nama_makam:req.params.id,kecamatan:kecamatan[0][0]?.kecamatan||'',agama:agama[0], master_makam:master_makam[0]}); 
});
router.post('/digitasi_liang',cek_login,async function(req, res) {
  let o = ''
  if (req.user[0].is_admin==0) {
    o+=` and  m.master_makam_id = ${req.user[0].master_makam_id}`
  }
  let {count,limit,makam_id, offset,cari,no_liang} = req.body
  console.log(req.body);
  let = str = ''
  let value = []
  if (makam_id) {
   o+=` and m.master_makam_id =? `
    value.push(makam_id)
  }
  if (no_liang) {
   o+=` and m.no_liang =? `
    value.push(no_liang)
  }
  
  if (limit) {
    str += ` limit ${limit} `
  }
  if (offset) {
    str += `  offset ${offset} `

  }
  
  if (cari) {
    o += ` and ( m.blok like ? or m.sub_blok like ? or m.no_liang like ?)`
      value.push(`%${cari}%`)
      value.push(`%${cari}%`)
      value.push(`%${cari}%`)
  }
  let sql = ` id, ST_X(ST_Centroid(ST_SRID(SHAPE, 0))) as x, ST_Y(ST_Centroid(ST_SRID(SHAPE, 0))) as y, blok, sub_blok, no_liang ,  keterangan_pengelola,   COALESCE(jml_jenazah, 0) AS jml_jenazah `
  if (count) {
    sql = ' count(*) as jml'
  }
   let sql_query = `SELECT ${sql}
 FROM makam m left join (select count(*) as jml_jenazah ,j.makam_id    from jenazah j where j.deleted = 0 group by j.makam_id  ) as a on
a.makam_id = m.id WHERE   m.deleted = 0 ${o} ORDER BY blok asc, sub_blok asc, no_liang asc ${str}`

  const data = await sql_enak.raw(sql_query,value)
  console.log(sql_query,value);
  
  res.json({data:data[0],user:req.user[0]})
})
router.get('/digitasi_liang/hapus/:id/:tpu', cek_login,async function(req, res) {
  await sql_enak('makam').where('id', '=', req.params.id).update({
    deleted: 1
  });
  await catatLogLiang(req, req.params.id, 'Liang dihapus')
  res.redirect(`/manajemen_master/digitasi_liang/edit/`+req.params.tpu)
});
router.post('/digitasi_liang/keterangan', cek_login,async function(req, res) {
  let post = req.body
  console.log(post,'post');
  
  const lama = (await sql_enak.raw(`SELECT keterangan_pengelola FROM makam WHERE id = ?`, [post.id]))[0][0]
  await sql_enak('makam').where('id', '=', post.id).update(post);
  if (lama && (lama.keterangan_pengelola || '') != (post.keterangan_pengelola || '')) {
    await catatLogLiang(req, post.id, `Keterangan liang diubah: ${lama.keterangan_pengelola || '-'} -> ${post.keterangan_pengelola || '-'}`)
  }
  res.redirect(`/manajemen_master/digitasi_liang/edit/`+post.master_makam_id)
});

// reset liang: liang terisi jadi kosong & jenazah di dalamnya dihapus, keterangan wajib diisi dan dicatat ke log
router.post('/digitasi_liang/reset_liang', cek_login, async function(req, res) {
  const id = Number(req.body.id)
  const keterangan = String(req.body.keterangan || '').trim()
  if (!keterangan) return res.status(400).json({ message: 'Keterangan reset liang wajib diisi' })
  const liang = (await sql_enak.raw(`SELECT id, master_makam_id, blok, sub_blok, no_liang FROM makam WHERE id = ? AND deleted = 0`, [id]))[0][0]
  if (!liang || !bolehEditTpu(req, liang.master_makam_id)) return res.status(403).json({ message: 'Liang tidak ditemukan atau tidak berhak mereset liang ini' })
  try {
    const jenazah = (await sql_enak.raw(`SELECT id, nama_jenazah FROM jenazah WHERE makam_id = ? AND deleted = 0`, [id]))[0]
    // sama seperti /api/reset_makam
    await sql_enak.transaction(async trx => {
      await trx('jenazah').where('makam_id', '=', id).update({ deleted: 1 })
      await trx('makam').where('id', '=', id).update({
        status_tumpang: 0,
        jns_makam: 0,
        jumlah_jenazah: 0,
        status_ijin: 0,
        status_makam: 0
      })
    })
    const user_id = req.user[0].id_user
    await catatLogLiang(req, id, `Reset liang: ${keterangan}`)
    const lokasi = `Blok ${liang.blok || '-'} / Sub Blok ${liang.sub_blok || '-'} / No. Liang ${liang.no_liang || '-'}`
    for (const j of jenazah) {
      await catatRiwayat(j.id, `Data jenazah dihapus karena reset liang (${lokasi}). Keterangan: ${keterangan}`, user_id)
    }
    res.json({ message: 'Liang berhasil direset' })
  } catch (e) {
    console.log(e, 'reset liang')
    res.status(500).json({ message: 'Gagal mereset liang' })
  }
});
// blok + sub blok yang sudah ada di satu TPU (modal referensi saat menambah liang)
router.get('/digitasi_liang/daftar_blok/:id', cek_login, async function(req, res) {
  const master_makam_id = Number(req.params.id)
  if (req.user[0].is_admin == 0 && master_makam_id != req.user[0].master_makam_id) {
    return res.status(404).json({ message: 'Data TPU tidak ditemukan' })
  }
  const data = (await sql_enak.raw(`SELECT agama, blok, sub_blok, COUNT(*) AS jml_liang FROM makam
    WHERE deleted = 0 AND master_makam_id = ? AND blok IS NOT NULL AND blok <> ''
    GROUP BY agama, blok, sub_blok`, [master_makam_id]))[0]
  res.json({ data })
});
router.get('/digitasi_liang/riwayat/:id', cek_login, async function(req, res) {
  const liang = (await sql_enak.raw(`SELECT id, master_makam_id FROM makam WHERE id = ?`, [req.params.id]))[0][0]
  if (!liang || (req.user[0].is_admin == 0 && liang.master_makam_id != req.user[0].master_makam_id)) {
    return res.status(404).json({ message: 'Data liang tidak ditemukan' })
  }
  try {
    res.json({ data: await riwayatLiang(liang.id) })
  } catch (e) {
    console.log(e, 'riwayat liang')
    res.status(500).json({ message: 'Gagal memuat riwayat liang (tabel log_liang sudah dibuat?)' })
  }
});

// edit shape (polygon) satu liang; hal & cari dibawa supaya kembali ke halaman list yang sama
function urlKembaliDigitasi(master_makam_id, q, tambahan) {
  const p = new URLSearchParams()
  if (q.hal) p.set('hal', q.hal)
  if (q.cari) p.set('cari', q.cari)
  if (tambahan) p.set('pesan', tambahan)
  const s = p.toString()
  return `/manajemen_master/digitasi_liang/edit/${master_makam_id}${s ? '?' + s : ''}`
}
async function ambilLiangUntukShape(req, id) {
  const liang = (await sql_enak.raw(`SELECT m.id, m.blok, m.sub_blok, m.no_liang, m.nama_tpu, m.master_makam_id, ST_AsGeoJSON(ST_SRID(m.SHAPE, 0)) AS geojson
    FROM makam m WHERE m.id = ? AND m.deleted = 0`, [id]))[0][0]
  // admin TPU hanya boleh mengubah liang di TPU-nya sendiri
  if (liang && req.user[0].is_admin == 0 && liang.master_makam_id != req.user[0].master_makam_id) return null
  return liang
}
router.get('/digitasi_liang/edit_shape/:id', cek_login, async function(req, res) {
  const liang = await ambilLiangUntukShape(req, req.params.id)
  if (!liang) {
    return res.status(404).send(`<h3>Data liang tidak ditemukan</h3><p><a href="/manajemen_master/digitasi_liang">Kembali ke daftar Digitasi Liang</a></p>`)
  }
  // liang lain di sub blok yang sama sebagai acuan posisi
  const tetangga = await sql_enak.raw(`SELECT m.id, m.no_liang, ST_AsGeoJSON(ST_SRID(m.SHAPE, 0)) AS geojson FROM makam m
    WHERE m.deleted = 0 AND m.master_makam_id = ? AND m.blok = ? AND m.sub_blok = ? AND m.id <> ? AND m.SHAPE IS NOT NULL`,
    [liang.master_makam_id, liang.blok, liang.sub_blok, liang.id])
  res.render('content-backoffice/manajemen_digitasi_liang/edit_shape', {
    liang,
    tetangga: tetangga[0],
    hal: req.query.hal || '',
    cari: req.query.cari || '',
    url_kembali: urlKembaliDigitasi(liang.master_makam_id, req.query)
  });
});
router.post('/digitasi_liang/edit_shape', cek_login, async function(req, res) {
  const { id, SHAPE } = req.body
  const liang = await ambilLiangUntukShape(req, id)
  if (!liang) {
    return res.status(404).send(`<script>alert('Data liang tidak ditemukan.');history.back();</script>`)
  }
  let valid = false
  if (/^POLYGON\s*\(\(/i.test(SHAPE || '')) {
    try {
      valid = (await sql_enak.raw(`SELECT ST_IsValid(ST_GeomFromText(?, 4326, 'axis-order=long-lat')) AS v`, [SHAPE]))[0][0].v == 1
    } catch (e) {
      valid = false
    }
  }
  if (!valid) {
    return res.status(400).send(`<script>alert('Shape liang tidak valid. Pastikan polygon tidak saling memotong.');history.back();</script>`)
  }
  // disimpan sama seperti saat insert liang (submit_insert_makam)
  await sql_enak('makam').where('id', '=', liang.id).update({
    SHAPE: sql_enak.raw("ST_GeomFromText(?, 4326, 'axis-order=long-lat')", [SHAPE])
  })
  await catatLogLiang(req, liang.id, 'Shape liang diubah')
  res.redirect(urlKembaliDigitasi(liang.master_makam_id, req.body, 'shape_tersimpan'))
});

// edit massal: banyak liang satu TPU dalam satu peta, digeser/diputar lalu disimpan sekaligus
function bolehEditTpu(req, master_makam_id) {
  const user = req.user && req.user[0]
  if (!user) return false
  // superadmin semua TPU, admin TPU hanya TPU-nya; penandatangan (2/3) & akun token tidak boleh ubah liang
  return user.is_admin == 1 || (user.is_admin == 0 && user.master_makam_id == master_makam_id)
}
router.get('/digitasi_liang/edit_massal/:id', cek_login, async function(req, res) {
  const id = Number(req.params.id)
  const master_makam = (await sql_enak.raw(`SELECT id, nama_tpu FROM master_makam WHERE id = ? AND deleted = 0`, [id]))[0][0]
  if (!master_makam || !bolehEditTpu(req, id)) {
    return res.status(404).send(`<h3>Data TPU tidak ditemukan</h3><p><a href="/manajemen_master/digitasi_liang">Kembali ke daftar Digitasi Liang</a></p>`)
  }
  const daftarBlok = (await sql_enak.raw(`SELECT blok, COUNT(*) AS jml FROM makam WHERE master_makam_id = ? AND deleted = 0 AND SHAPE IS NOT NULL
    GROUP BY blok ORDER BY blok`, [id]))[0]
  const total = daftarBlok.reduce((s, b) => s + b.jml, 0)
  // TPU besar: default satu blok supaya peta tetap ringan; ?blok= (kosong) berarti semua blok
  let blok = req.query.blok
  if (blok === undefined && total > 3000 && daftarBlok.length) blok = daftarBlok[0].blok
  const liang = (await sql_enak.raw(`SELECT m.id, m.blok, m.sub_blok, m.no_liang, ST_AsGeoJSON(ST_SRID(m.SHAPE, 0), 9) AS g,
      (SELECT COUNT(*) FROM jenazah j WHERE j.makam_id = m.id AND j.deleted = 0) AS jml_jenazah
    FROM makam m WHERE m.master_makam_id = ? AND m.deleted = 0 AND m.SHAPE IS NOT NULL ${blok ? 'AND m.blok = ?' : ''}
    ORDER BY m.blok, m.sub_blok, m.no_liang`, blok ? [id, blok] : [id]))[0]
  res.render('content-backoffice/manajemen_digitasi_liang/edit_massal', {
    master_makam, daftarBlok, blok: blok || '', total,
    liang: liang.map(l => {
      const g = typeof l.g == 'string' ? JSON.parse(l.g) : l.g
      const ring = g && g.type == 'Polygon' ? g.coordinates[0] : null
      return ring && { id: l.id, blok: l.blok, sub_blok: l.sub_blok, no_liang: l.no_liang, jml_jenazah: l.jml_jenazah, titik: ring.slice(0, -1) }
    }).filter(Boolean)
  })
})
// dikirim sebagai text/plain: bodyParser.json() global (router.use di atas) dibatasi 100kb (sekitar 450 liang)
// dan sudah jalan sebelum middleware route, jadi express.json({ limit }) di sini tidak bisa menaikkan batasnya
router.post('/digitasi_liang/simpan_massal', cek_login, express.text({ type: 'text/plain', limit: '10mb' }), async function(req, res) {
  let body
  try { body = JSON.parse(req.body) } catch (e) { return res.status(400).json({ message: 'Data tidak valid' }) }
  const master_makam_id = Number(body.master_makam_id)
  const perubahan = Array.isArray(body.perubahan) ? body.perubahan : []
  if (!master_makam_id || !bolehEditTpu(req, master_makam_id)) return res.status(403).json({ message: 'Tidak berhak mengubah liang TPU ini' })
  if (!perubahan.length) return res.status(400).json({ message: 'Tidak ada perubahan' })
  if (perubahan.length > 10000) return res.status(400).json({ message: 'Terlalu banyak liang dalam satu simpan' })
  const angka = v => typeof v == 'number' && isFinite(v)
  const titikValid = t => Array.isArray(t) && t.length >= 3 && t.every(c => Array.isArray(c) && angka(c[0]) && angka(c[1]) && Math.abs(c[0]) <= 180 && Math.abs(c[1]) <= 90)
  const wkt = {}, asli = {}
  for (const p of perubahan) {
    if (!Number.isInteger(p.id) || !titikValid(p.titik) || !titikValid(p.asli)) {
      return res.status(400).json({ message: `Shape liang id ${p.id} tidak valid` })
    }
    wkt[p.id] = 'POLYGON((' + p.titik.concat([p.titik[0]]).map(c => c[0] + ' ' + c[1]).join(',') + '))'
    asli[p.id] = p.asli
  }
  const ids = Object.keys(wkt).map(Number)
  // posisi di database harus sama dengan posisi saat halaman dibuka (toleransi ~1 mm),
  // kalau beda berarti sudah diubah orang lain dan tidak boleh ditimpa
  const samaDenganAsli = (g, t) => {
    const ring = g && g.type == 'Polygon' ? g.coordinates[0].slice(0, -1) : null
    return ring && ring.length == t.length && ring.every((c, i) => Math.abs(c[0] - t[i][0]) < 1e-8 && Math.abs(c[1] - t[i][1]) < 1e-8)
  }
  const gagal = (status, isi) => Object.assign(new Error(isi.message), { status, isi })
  try {
    await sql_enak.transaction(async trx => {
      for (let i = 0; i < ids.length; i += 200) {
        const potong = ids.slice(i, i + 200)
        // kunci baris liang supaya tidak diubah orang lain sampai simpan selesai
        const lama = (await trx.raw(`SELECT id, blok, sub_blok, no_liang, ST_AsGeoJSON(ST_SRID(SHAPE, 0), 9) AS g
          FROM makam WHERE id IN (?) AND master_makam_id = ? AND deleted = 0 FOR UPDATE`, [potong, master_makam_id]))[0]
        if (lama.length != potong.length) throw gagal(400, { message: 'Sebagian liang tidak ditemukan di TPU ini, muat ulang halaman' })
        const bentrok = lama.filter(l => !samaDenganAsli(typeof l.g == 'string' ? JSON.parse(l.g) : l.g, asli[l.id]))
        if (bentrok.length) {
          const nama = bentrok.slice(0, 5).map(l => `${l.blok}/${l.sub_blok}/${l.no_liang}`).join(', ') + (bentrok.length > 5 ? ` dan ${bentrok.length - 5} lainnya` : '')
          throw gagal(409, { message: `${bentrok.length} liang sudah diubah orang lain sejak halaman dibuka (${nama}). Muat ulang halaman lalu ulangi perubahan.`, bentrok: bentrok.map(l => l.id) })
        }
        // shape harus valid dan tidak pindah lebih dari 100 m dari posisi lama (mencegah salah geser)
        const sumber = potong.map(() => 'SELECT ? AS id, ? AS wkt').join(' UNION ALL ')
        const cek = (await trx.raw(`SELECT b.id, ST_IsValid(ST_GeomFromText(b.wkt, 0)) AS valid,
            ST_Distance_Sphere(ST_Centroid(ST_SRID(m.SHAPE, 0)), ST_Centroid(ST_GeomFromText(b.wkt, 0))) AS geser
          FROM (${sumber}) b JOIN makam m ON m.id = b.id`, potong.flatMap(id => [id, wkt[id]])))[0]
        const salah = cek.find(c => c.valid != 1 || c.geser > 100)
        if (salah) throw gagal(400, { message: salah.valid != 1 ? `Shape liang id ${salah.id} tidak valid (bersilangan)` : `Liang id ${salah.id} bergeser ${Math.round(salah.geser)} m, lebih dari batas 100 m` })
        // satu UPDATE untuk 200 liang
        await trx.raw(`UPDATE makam SET SHAPE = CASE id ${potong.map(() => "WHEN ? THEN ST_GeomFromText(?, 4326, 'axis-order=long-lat')").join(' ')} END WHERE id IN (?)`,
          potong.flatMap(id => [id, wkt[id]]).concat([potong]))
      }
    })
    console.log('edit massal liang', master_makam_id, ids.length, 'liang oleh', req.user[0].username)
    await catatLogLiang(req, ids, 'Posisi liang diubah (edit massal)')
    res.json({ message: `${ids.length} liang berhasil disimpan` })
  } catch (e) {
    if (e.status) return res.status(e.status).json(e.isi)
    console.log(e, 'simpan massal liang')
    res.status(500).json({ message: 'Gagal menyimpan perubahan' })
  }
})

router.get('/lokasi_pemakaman', cek_login,async function(req, res) {
  res.render('content-backoffice/manajemen_lokasi_pemakaman/list'); 
});

router.get('/lokasi_pemakaman/insert', cek_login,async function(req, res) {3
  const makam =await sql_enak.raw(`SELECT * FROM master_makam mm left join kecamatan k on k.id_kecamatan = mm.id_kec WHERE mm.deleted = 0`)
 const kec = await sql_enak.raw(`SELECT * FROM kecamatan k `)
  res.render('content-backoffice/manajemen_lokasi_pemakaman/insert',{makam:makam[0],kec:kec[0]}); 
});

router.get('/lokasi_pemakaman/edit/:id', cek_login,async function(req, res) {
  res.render('content-backoffice/manajemen_lokasi_pemakaman/edit'); 
});


router.get('/retribusi/pemakaman/:id', cek_login,async function(req, res) {
  let data = await sql_enak.raw(`SELECT * FROM master_retribusi mr WHERE mr.id = 1`)
  res.render('content-backoffice/manajemen_retribusi/pemakaman' , {data:data[0]}); 
});
router.post('/updateRetribusiPermohonan',cek_login,async function (req,res) {
  await sql_enak("master_retribusi")
  .where("id", "=", 1)
  .update({retribusi:req.body.retribusi}) 
  res.redirect(`/backoffice`)
})
router.post('/updateRetribusiMakamTumpang',cek_login,async function (req,res) {
  await sql_enak("master_retribusi")
  .where("id", "=", 2)
  .update({retribusi:req.body.retribusi}) 
  res.redirect(`/backoffice`)
})
router.post('/updateRetribusiPesanMakam',cek_login,async function (req,res) {
  await sql_enak("master_retribusi")
  .where("id", "=", 3)
  .update({retribusi:req.body.retribusi}) 
  res.redirect(`/backoffice`)
})
router.get('/retribusi/pesan_tempat_makam/:id', cek_login,async function(req, res) {
  let data = await sql_enak.raw(`SELECT * FROM master_retribusi mr WHERE mr.id = 3`)

  res.render('content-backoffice/manajemen_retribusi/pesan_tempat_makam', {data:data[0]}); 
});

router.get('/retribusi/pemakaman_tumpang/:id', cek_login,async function(req, res) {
  let data = await sql_enak.raw(`SELECT * FROM master_retribusi mr WHERE mr.id = 2`)
  res.render('content-backoffice/manajemen_retribusi/pemakaman_tumpang', {data:data[0]}); 
});
router.get(`/deleted/:id`,cek_login,async function (req,res) {
  await sql_enak("master_makam")
      .where("id", "=", req.params.id)
      .update({deleted:1,thisKeyIsSkipped: undefined,})
      await sql_enak("makam")
      .where("master_makam_id", "=", req.params.id)
      .update({deleted:1,thisKeyIsSkipped: undefined,})
      res.redirect(`/manajemen_master/lokasi_pemakaman/insert`)

})
router.post(`/submit_insert_makam`,cek_login,async function (req,res) {
  let post = req.body;
  console.log(req.body,'req.body');
  
  let jenazah_id = post.jenazah_id
  console.log(jenazah_id,'jenazah_id');
  
  delete post.jenazah_id
  let nama_jenazah = post.nama_jenazah
  delete post.nama_jenazah
  let tanggal_meninggal = post.tanggal_meninggal
  delete post.tanggal_meninggal
  // blok & sub blok sekarang input teks (bisa blok baru), buang spasi di ujung
  if (typeof post.blok == 'string') post.blok = post.blok.trim()
  if (typeof post.sub_blok == 'string') post.sub_blok = post.sub_blok.trim()


  if(req.body.SHAPE){

    post['SHAPE']= sql_enak.raw("ST_GeomFromText(?, 4326, 'axis-order=long-lat')", [req.body.SHAPE]);
  }
if (jenazah_id||nama_jenazah) {
  post.status_makam =2
  post.jumlah_jenazah=1
  
}
try {
    await sql_enak("makam")
      .insert(post).then(async function (data) {
        console.log(data);
        
        if (jenazah_id) {
          let jenazah = await sql_enak.raw(`select p2.id as perpanjangan_id , d.id as dokument_id , j.id as jenazah_id , p.id as permohonan_id 
from jenazah j  
left join permohonan p on j.id = p.jenazah_id and p.deleted = 0
LEFT JOIN dokument d on d.jenazah_id = j.id  and d.deleted = 0
LEFT JOIN perpanjangan p2 on p2.dokument_id = d.id and p2.deleted = 0 and p2.id = (SELECT MAX(x.id) FROM perpanjangan x WHERE x.dokument_id = d.id AND x.deleted = 0) 
  LEFT join makam m on m.id = j.makam_id 
  LEFT JOIN kecamatan k on k.id_kecamatan = m.id_kec  
  where j.id = ${jenazah_id} and j.deleted = 0`)
  console.log(jenazah_id , jenazah[0][0]);
                    await sql_enak('jenazah').where('id','=',jenazah_id).update({makam_id:data[0],status_survey:1})
             await sql_enak('perpanjangan').where('id','=',jenazah[0][0].perpanjangan_id).update({status:2,status_pembayaran:1,status_perpanjangan:0,perpanjangan_ke:0,tanggal_surat:tanggal_meninggal,tanggal_berlaku_surat:moment(tanggal_meninggal).add(3, 'Y').format('YYYY-MM-DD')})

        }else if (nama_jenazah){
            let jenazah_id = await sql_enak("jenazah").insert({nama_jenazah,makam_id:data[0],status_survey:1,tanggal_meninggal,tanggal_dimakamkan:tanggal_meninggal,inserted:tanggal_meninggal})
            let permohonan_id = await sql_enak("permohonan").insert({jns_pemakaman:0,jenazah_id:jenazah_id[0],inserted:new Date()})
            let dokument_id = await sql_enak("dokument").insert({jenazah_id:jenazah_id[0],periode:1})
            let perpanjangan_id = await sql_enak("perpanjangan").insert({status:2,status_pembayaran:1,status_perpanjangan:0,perpanjangan_ke:0, permohonan_id:permohonan_id[0],dokument_id:dokument_id[0],tanggal_surat:tanggal_meninggal,tanggal_berlaku_surat:moment(tanggal_meninggal).add(3, 'Y').format('YYYY-MM-DD')})

        }

              res.redirect(`/manajemen_master/digitasi_liang/edit/${post.master_makam_id}`)

      })
} catch (error) {
  console.log(error);
  
}


})


router.get('/data_jenazah', cek_login,async function(req, res) {  
  res.render('content-backoffice/manajemen_data_jenazah/list',{user:req.user[0]}); 
});

router.get('/data_jenazah/insert', cek_login,async function(req, res) {
  res.render('content-backoffice/manajemen_data_jenazah/insert'); 
});

router.get('/data_jenazah/edit/:id/:tujuan', cek_login,async function(req, res) {
  const data = await sql_enak.raw(`SELECT *,p.jns_pemakaman,jml_jenazah,d.keterangan as ket,DATE_FORMAT(p2.tanggal_surat , '%Y-%m-%d') as tanggal_surat,p.alamat as alamat_pemohon , j.alamat as alamat_jenazah,p.kec_id as kec_pemohon,p.kel_id as kel_pemohon,m.id as makam_id ,j.kec_id as kec_jenazah,j.kel_id as kel_jenazah ,DATE_FORMAT(j.inserted , '%Y-%m-%d') as inserted,p2.id as perpanjangan_id ,DATE_FORMAT(j.tanggal_meninggal  , '%Y-%m-%d') as tanggal_meninggal,DATE_FORMAT(j.tanggal_dimakamkan  , '%Y-%m-%d') as tanggal_dimakamkan,p.id as permohonan_id , j.id as jenazah_id , d.id as dokument_id , m.id_kec as kecamatan_makam,m.nama_tpu as lokasi_makam , m.blok as blok_makam , m.sub_blok as subblok_makam ,m.no_liang as nomor_liang_makam,j.agama as agama_jenazah ,m.agama as cluster,d.keterangan as ket,
m.master_makam_id as master_makam_id, j.tpu as tpu_jenazah, j.blok as blok_jenazah, j.sub_blok as subblok_jenazah from  jenazah j
left join (select p.jenazah_id , max(p.id) as permohonan_id from permohonan p where deleted = 0 group by p.jenazah_id) as p3 on p3.jenazah_id = j.id
left join permohonan p on p.id = p3.permohonan_id   LEFT JOIN dokument d on d.jenazah_id = j.id
LEFT join makam m on m.id = j.makam_id
left join (select max(p.id) as perpanjangan_id,p.dokument_id  from perpanjangan p where deleted = 0 and p.status =2 group by p.dokument_id ) as p4
on p4.dokument_id = d.id
LEFT JOIN perpanjangan p2 on p2.dokument_id = d.id and p2.id = p4.perpanjangan_id
left join (select count(id) jml_jenazah , makam_id from jenazah where deleted = 0 group by makam_id ) jml on jml.makam_id = m.id
WHERE   j.deleted = 0  and p.deleted = 0  and p.id = p2.permohonan_id and j.id =${req.params.id}`)
  if (!data[0].length) {
    return res.status(404).send('Data jenazah tidak ditemukan')
  }
  const d0 = data[0][0]
  // jenazah yang belum punya liang (makam_id kosong): pakai lokasi/blok yang tercatat di jenazah
  d0.master_makam_id = d0.master_makam_id || d0.tpu_jenazah || null
  d0.blok_makam = d0.blok_makam || d0.blok_jenazah || null
  d0.subblok_makam = d0.subblok_makam || d0.subblok_jenazah || null
  const kec = await sql_enak.raw("SELECT id_kecamatan, kecamatan from kecamatan")
  const lokasi = await sql_enak.raw(`SELECT * FROM master_makam mm  WHERE mm.deleted = 0  and mm.id = ?`, [d0.master_makam_id])
  if (!d0.kecamatan_makam && lokasi[0][0]) d0.kecamatan_makam = lokasi[0][0].id_kec
  const blok = await sql_enak.raw(`SELECT DISTINCT  m.blok  as blok FROM makam m WHERE m.deleted = 0    and m.master_makam_id = ?`, [d0.master_makam_id])
  const sub_blok = await sql_enak.raw(`SELECT DISTINCT  m.sub_blok as subblok FROM makam m WHERE m.deleted = 0 and m.master_makam_id = ?  and m.blok = ? `, [d0.master_makam_id, d0.blok_makam])
  const no_liang = await sql_enak.raw(`SELECT  m.id,m.no_liang  as no_liang  FROM makam m WHERE m.deleted = 0 and m.jns_makam !=2  and m.master_makam_id = ?  and m.blok = ?  and m.sub_blok  = ?  order by CAST(m.no_liang AS SIGNED)`, [d0.master_makam_id, d0.blok_makam, d0.subblok_makam])
  let x = sub_blok[0].filter(a=>a.subblok).sort((a,b)=>a.subblok.substring(1,a.subblok.length)-b.subblok.substring(1,b.subblok.length))
  // console.log(data[0][0]);

  res.render('content-backoffice/manajemen_data_jenazah/edit',{user:req.user[0],id:req.params.id,tujuan:req.params.tujuan , data:data[0],kec:kec[0],lokasi:lokasi[0],blok:blok[0],sub_blok:x,no_liang:no_liang[0]}); 
});

router.get('/data_jenazah_khusus/edit/:id/:tujuan', cek_login,async function(req, res) {
    const data = await sql_enak.raw(`SELECT *, j.makam_id as makam_sebelumnya,d.keterangan as ket,DATE_FORMAT(p2.tanggal_surat , '%Y-%m-%d') as tanggal_surat,p.alamat as alamat_pemohon , j.alamat as alamat_jenazah,p.kec_id as kec_pemohon,p.kel_id as kel_pemohon ,j.kec_id as kec_jenazah,j.kel_id as kel_jenazah ,DATE_FORMAT(j.inserted , '%Y-%m-%d') as inserted,p2.id as perpanjangan_id ,DATE_FORMAT(j.tanggal_meninggal  , '%Y-%m-%d') as tanggal_meninggal,DATE_FORMAT(j.tanggal_dimakamkan  , '%Y-%m-%d') as tanggal_dimakamkan,p.id as permohonan_id , j.id as jenazah_id , d.id as dokument_id ,j.agama as agama_jenazah ,d.keterangan as ket ,
      k.id_kecamatan as kecamatan_pemohon_id,k3.id_kelurahan as kelurahan_pemohon_id,k2.id_kecamatan as kecamatan_jenazah_id,k4.id_kelurahan as kelurahan_jenazah_id , j.makam_id as makam_id
      from  jenazah j   left join makam_tambahan mt on mt.id = j.makam_id and mt.deleted =0
      left join makam m on m.id = mt.makam_id and m.deleted = 0
left join (select p.jenazah_id ,max(p.id) as permohonan_id from permohonan p where deleted = 0 group by p.jenazah_id) as p3 on p3.jenazah_id = j.id
left join permohonan p on p.id = p3.permohonan_id    
LEFT JOIN dokument d on d.jenazah_id = j.id 
left join kecamatan k on k.id_kecamatan = p.kec_id 
left join kecamatan k2 on k2.id_kecamatan = j.kec_id 
left join kelurahan k3 on k3.id_kelurahan = p.kel_id 
left join kelurahan k4 on k4.id_kelurahan = j. kel_id 
left join (select max(p.id) as id,p.dokument_id  FROM perpanjangan p group by p.dokument_id  ) as p4 on p4.dokument_id = d.id 
LEFT JOIN perpanjangan p2 on p2.id = p4.id
left join master_makam mm on mm.id = j.tpu  WHERE j.deleted = 0  and p.deleted = 0  and p.id = p2.permohonan_id and j.id =${req.params.id}`)
  const kec = await sql_enak.raw("SELECT id_kecamatan, kecamatan from kecamatan")
  console.log(data[0]);
  
  const kel_pemohon = await sql_enak.raw(`SELECT * FROM kelurahan k WHERE k.id_kec =${data[0].length>0?data[0][0].kecamatan_pemohon_id:0}`)
  const kel_jenazah = await sql_enak.raw(`SELECT * FROM kelurahan k WHERE k.id_kec =${data[0].length>0?data[0][0].kecamatan_jenazah_id:0}`)
  const lokasi = await sql_enak.raw(`SELECT * FROM master_makam mm  WHERE mm.deleted = 0  and mm.id = ${data[0][0].tpu} `)
  const blok = await sql_enak.raw(`SELECT DISTINCT  m.blok  as blok FROM makam m WHERE m.deleted = 0    and m.nama_tpu = '${data[0][0].nama_tpu}'`)
  const sub_blok = await sql_enak.raw(`SELECT m.id,m.sub_blok as subblok FROM makam m WHERE m.deleted = 0 and m.nama_tpu = '${data[0][0].nama_tpu}'  and m.blok =   '${data[0][0].blok}' `)
  const no_liang = await sql_enak.raw(`SELECT  j.nama_jenazah , mt.id,  ST_X(ST_Centroid(ST_SRID(SHAPE, 0))) as x, ST_Y(ST_Centroid(ST_SRID(SHAPE, 0))) as y 
FROM makam m left JOIN  makam_tambahan mt on mt.makam_id = m.id 
left join (SELECT max(j.tanggal_meninggal ) as tanggal_meninggal,j.id,j.makam_id   from jenazah j where j.kategori_tpu =1 GROUP by j.makam_id ) as j2 on j2.makam_id = mt.id
left join jenazah j on j.id = j2.id 
WHERE mt.deleted = 0      AND j2.tanggal_meninggal <= DATE_SUB(CURDATE(), INTERVAL 3 YEAR) and m.nama_tpu = '${data[0][0].nama_tpu}'  and m.blok =   '${data[0][0].blok}'  and m.sub_blok  = '${data[0][0].sub_blok}'   order by j.nama_jenazah `)
  let x = sub_blok[0].sort((a,b)=>a.subblok.substring(1,a.subblok.length)-b.subblok.substring(1,b.subblok.length))
  // console.log(data[0][0]);
  res.render('content-backoffice/manajemen_data_jenazah/edit_special',{id:req.params.id ,tujuan:req.params.tujuan,kel_pemohon:kel_pemohon[0],kel_jenazah:kel_jenazah[0], data:data[0],kec:kec[0],lokasi:lokasi[0],blok:blok[0],sub_blok:x,no_liang:no_liang[0]}); 
});
// CRUD master penandatangan tidak dipakai lagi: penandatangan diambil dari tabel user (menu sudah dikomentari di header.ejs)
// router.get('/penandatangan', cek_login,async function(req, res) {
//   let data = await sql_enak.raw(`SELECT * FROM penandatangan p WHERE p.deleted  = 0`)
//   res.render('content-backoffice/manajemen_penandatangan/list',{data:data[0]}); 
// });

// router.get('/penandatangan/insert', cek_login,async function(req, res) {
//   res.render('content-backoffice/manajemen_penandatangan/insert'); 
// });

// router.get('/penandatangan/edit/:id', cek_login,async function(req, res) {
//   let data = await sql_enak.raw(`SELECT * FROM penandatangan p WHERE p.deleted  = 0 and p.id = ${req.params.id}`)

//   res.render('content-backoffice/manajemen_penandatangan/edit',{data:data[0]}); 
// });
// router.post('/penandatangan/insert',cek_login,async function (req,res) {
//   let post = req.body
//   await sql_enak("penandatangan").insert(post).then(function (data) {
//     res.redirect(`/manajemen_master/penandatangan`)
//   }).catch(function (err) {
//     res.json({res:500,err})
//   })
// })
// router.post('/penandatangan/edit',cek_login,async function (req,res) {
//   let post = req.body
//   await sql_enak("penandatangan").where("id", "=", req.body.id).update(post).then(function (data) {
//     res.redirect(`/manajemen_master/penandatangan`)
//   }).catch(function (err) {
//     res.json({res:500,err})
//   })
// })

// router.get('/penandatangan/hapus/:id',cek_login,async function (req,res) {
//   await sql_enak("penandatangan")
//   .where("id", "=", req.params.id)
//   .update({deleted:1,thisKeyIsSkipped: undefined,}).then(function (data) {
//     res.redirect(`/manajemen_master/penandatangan`)
//   }).catch(function (err) {
//     res.json({res:500,err})
//   })
// })
module.exports = router;
