require('dotenv').config()

module.exports.connection = require('knex')({
  client: 'mysql2',
  connection: {
    host : process.env.DB_HOST,
    user : process.env.DB_USER,
    port : process.env.DB_PORT,
    password : process.env.DB_PASSWORD,
    database : process.env.DB_NAME,
    // cegah koneksi idle diputus jaringan (ECONNRESET), lihat database/index.js
    enableKeepAlive: true,
    keepAliveInitialDelay: 10000
  },
  // sql_mode sama dengan server 5.7 lama, lihat database/index.js
  pool: {
    // min 0: koneksi idle tidak ditahan selamanya (default knex min 2 -> basi & ECONNRESET)
    min: 0,
    max: 10,
    idleTimeoutMillis: 60000,
    afterCreate: function (conn, done) {
      conn.query('SET SESSION sql_mode = ?', [process.env.DB_SQL_MODE || ''], function (err) {
        done(err, conn);
      });
    }
  }
});
