var connection = require('../database').connection;
var express = require('express');
var router = express.Router();
var passport = require('passport')
  , LocalStrategy = require('passport-local').Strategy
  , static = require('serve-static')
  , bodyParser = require('body-parser')
  , session = require('express-session')
  , cookieParser = require('cookie-parser')
  , path = require('path')
  ,  sha1 = require('sha1');

 var cek_login = require('./login').cek_login;
var dbgeo = require("dbgeo");
var multer = require("multer");

path.join(__dirname, '/foto')
  router.use(bodyParser.json());
  router.use(bodyParser.urlencoded({ extended: true }));

  router.use(cookieParser() );
  router.use(session({ secret: process.env.SESSION_SECRET, cookie: { maxAge : 1200000 },saveUninitialized: true, resave: true }));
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
// Catatan perbaikan QC:
// - semua route wajib login dan hanya superadmin (is_admin = 1) yang boleh mengelola user
// - query memakai parameter (?) supaya aman dari SQL injection
// - validasi server: username/nama/otoritas wajib, password wajib saat tambah, username tidak boleh ganda,
//   Pengelola TPU wajib memilih TPU
// - edit tanpa mengisi password TIDAK mengubah password (dulu password jadi sha1('') / kosong)
// - hapus lewat POST + konfirmasi (dulu link GET langsung)
function hanyaSuperadmin(req, res, next) {
  if (req.user && req.user[0] && req.user[0].is_admin == 1) return next()
  return res.status(403).send(`<script>alert('Menu ini hanya untuk Superadmin.');history.back()</script>`)
}
const q = (sql, val) => new Promise((ok, gagal) => connection.query(sql, val, (err, rows) => err ? gagal(err) : ok(rows)))
const kembali = (res, pesan) => res.send(`<script>alert(${JSON.stringify(pesan)});history.back()</script>`)

async function validasiUser(body, id_user) {
  const salah = []
  const username = String(body.username || '').trim()
  if (!username) salah.push('Username wajib diisi')
  if (!String(body.fullname || '').trim()) salah.push('Nama lengkap wajib diisi')
  if (!['0', '1', '2', '3'].includes(String(body.is_admin))) salah.push('Otoritas wajib dipilih')
  if (String(body.is_admin) == '0' && !Number(body.master_makam_id)) salah.push('Pengelola TPU wajib memilih TPU')
  if (!id_user && !String(body.pwd || '')) salah.push('Password wajib diisi')
  if (body.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(body.email).trim())) salah.push('Format email tidak valid')
  if (username) {
    const ada = await q('SELECT id_user FROM user WHERE username = ? AND (deleted = 0 OR deleted IS NULL) AND id_user != ?', [username, id_user || 0])
    if (ada.length) salah.push('Username "' + username + '" sudah dipakai')
  }
  return salah
}

router.get('/', cek_login, hanyaSuperadmin, async function(req, res) {
  const rows = await q("SELECT u.*, mm.nama_tpu AS tpu FROM user u LEFT JOIN master_makam mm ON mm.id = u.master_makam_id WHERE u.deleted = 0 OR u.deleted IS NULL ORDER BY u.id_user")
  res.render('content-backoffice/user/list', { data: rows });
});

router.get('/insert', cek_login, hanyaSuperadmin, async function(req, res) {
  const tpu = await q("SELECT * FROM master_makam mm WHERE mm.deleted =0 ")
  res.render('content-backoffice/user/insert', { tpu });
});

router.get('/edit/:id', cek_login, hanyaSuperadmin, async function(req, res) {
  const rows = await q("select * from user where id_user = ?", [req.params.id])
  if (!rows.length) return res.status(404).send('User tidak ditemukan')
  const tpu = await q("SELECT * FROM master_makam mm WHERE mm.deleted =0 ")
  res.render('content-backoffice/user/edit', { data: rows, tpu });
});

router.post('/delete/:id', cek_login, hanyaSuperadmin, async function(req, res) {
  if (req.params.id == req.user[0].id_user) return kembali(res, 'Tidak bisa menghapus akun yang sedang dipakai login.')
  await q("update user SET deleted=1 WHERE id_user = ?", [req.params.id])
  res.redirect('/user');
});
// link lama (GET) tidak lagi menghapus langsung
router.get('/delete/:id', cek_login, function(req, res) {
  res.redirect('/user');
});

router.post('/submit_insert', cek_login, hanyaSuperadmin, upload.array(), async function(req, res){
  const b = req.body
  const salah = await validasiUser(b)
  if (salah.length) return kembali(res, 'Data belum lengkap:\n- ' + salah.join('\n- '))
  await q("insert into user (username, pwd, fullname, NIP, NIK, jabatan, email, telp, is_admin, master_makam_id, deleted) VALUES (?,?,?,?,?,?,?,?,?,?,0)",
    [String(b.username).trim(), sha1(b.pwd), String(b.fullname).trim(), b.NIP || '', b.NIK || '', b.jabatan || '', b.email || '', b.telp || '', b.is_admin, b.is_admin == 0 ? b.master_makam_id : 0])
  res.redirect('/user');
})

router.post('/submit_edit', cek_login, hanyaSuperadmin, upload.array(), async function(req, res){
  const b = req.body
  if (!Number(b.id_user)) return kembali(res, 'User tidak valid')
  const salah = await validasiUser(b, b.id_user)
  if (salah.length) return kembali(res, 'Data belum lengkap:\n- ' + salah.join('\n- '))
  const kolom = ['username = ?', 'master_makam_id = ?', 'fullname = ?', 'NIP = ?', 'NIK = ?', 'jabatan = ?', 'email = ?', 'telp = ?', 'is_admin = ?']
  const nilai = [String(b.username).trim(), b.is_admin == 0 ? b.master_makam_id : 0, String(b.fullname).trim(), b.NIP || '', b.NIK || '', b.jabatan || '', b.email || '', b.telp || '', b.is_admin]
  if (b.pwd) { kolom.push('pwd = ?'); nilai.push(sha1(b.pwd)) }
  nilai.push(b.id_user)
  await q('update user SET ' + kolom.join(', ') + ' WHERE id_user = ?', nilai)
  res.redirect('/user/edit/' + b.id_user);
})

/* ---- versi lama (sebelum perbaikan QC), disimpan sebagai referensi ----

router.get('/', function(req, res) {
      connection.query("SELECT * from user where deleted=0 ", function(err, rows, fields) {
          if (err) throw err;
          numRows = rows.length;
          // console.log(rows);
           res.render('content-backoffice/user/list',{data : rows});
        })
 
});

router.get('/insert', cek_login, function(req, res) {
  connection.query("SELECT * FROM master_makam mm WHERE mm.deleted =0 ", function(err, tpu, fields) {
    res.render('content-backoffice/user/insert',{tpu});
  })
});

router.get('/edit/:id', cek_login, function(req, res) {
  connection.query("select * from user where id_user='"+req.params.id+"'", function(err, rows, fields) {
    connection.query("SELECT * FROM master_makam mm WHERE mm.deleted =0 ", function(err, tpu, fields) {
    if (err) throw err;
     res.render('content-backoffice/user/edit', {data : rows,tpu});
    })
  })
});

router.get('/delete/:id', cek_login, function(req, res) {
  
  // senjata
  // console.log(req.params.id)
  connection.query("update user SET deleted=1 WHERE id_user='"+req.params.id+"' ", function(err, rows, fields) {
    if (err) throw err;
    numRows = rows.affectedRows;
  })
  res.redirect('/user');
});



router.post('/submit_insert', upload.array(), function(req, res){

  // baca name-namenya dari form
  // req.body.nameopo

  // senjata
  // console.log(req.body)
  connection.query("insert into user (username, pwd, fullname, NIP, NIK, jabatan, email, telp, is_admin, master_makam_id) VALUES ('"+req.body.username+"', '"+sha1(req.body.pwd)+"', '"+req.body.fullname+"', '"+req.body.NIP+"', '"+req.body.NIK+"', '"+req.body.jabatan+"', '"+req.body.email+"', '"+req.body.telp+"', '"+req.body.is_admin+"', '"+req.body.master_makam_id+"')", function(err, rows, fields) {
    if (err) throw err;
    numRows = rows.affectedRows;
  })
  res.redirect('/user');
})

router.post('/submit_edit', upload.array(),  function(req, res){

  // baca name-namenya dari form
  // req.body.nameopo
  
  // senjata
  //console.log(req.body)
  connection.query("update user SET username='"+req.body.username+"', pwd='"+sha1(req.body.pwd)+"', master_makam_id='"+req.body.master_makam_id+"', fullname='"+req.body.fullname+"', NIP='"+req.body.NIP+"', NIK='"+req.body.NIK+"', jabatan='"+req.body.jabatan+"', email='"+req.body.email+"', telp='"+req.body.telp+"', is_admin='"+req.body.is_admin+"' WHERE id_user='"+req.body.id_user+"' ", function(err, rows, fields) {
    if (err) throw err;
    numRows = rows.affectedRows;
  })
  res.redirect('/user/edit/'+req.body.id_user);
})

   

---- akhir versi lama ---- */

module.exports = router;
