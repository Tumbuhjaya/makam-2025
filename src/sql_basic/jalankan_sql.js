// Jalankan file .sql (mendukung perintah client `DELIMITER`) memakai koneksi .env.
// Pemakaian: node src/sql_basic/jalankan_sql.js src/sql_basic/isi_uuid.sql
const fs = require('fs');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../../.env') });
const mysql = require('mysql2/promise');

function pecahStatement(isi) {
  const hasil = [];
  let delim = ';';
  let buf = '';
  for (const baris of isi.split(/\r?\n/)) {
    const m = baris.match(/^\s*DELIMITER\s+(\S+)\s*$/i);
    if (m) { delim = m[1]; continue; }
    if (!buf && /^\s*(--|$)/.test(baris)) continue;
    buf += baris + '\n';
    if (buf.trimEnd().endsWith(delim)) {
      const s = buf.trimEnd().slice(0, -delim.length).trim();
      if (s) hasil.push(s);
      buf = '';
    }
  }
  if (buf.trim()) hasil.push(buf.trim());
  return hasil;
}

(async () => {
  const file = process.argv[2];
  if (!file) { console.error('Pakai: node jalankan_sql.js <file.sql>'); process.exit(1); }
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST, port: process.env.DB_PORT, user: process.env.DB_USER,
    password: process.env.DB_PASSWORD, database: process.env.DB_NAME,
  });
  const statements = pecahStatement(fs.readFileSync(file, 'utf8'));
  for (const [i, s] of statements.entries()) {
    const ringkas = s.replace(/\s+/g, ' ').slice(0, 90);
    try {
      const [res] = await conn.query(s);
      if (Array.isArray(res)) { console.log(`[${i + 1}] ${ringkas}`); console.table(res); }
      else console.log(`[${i + 1}] OK (${res.affectedRows ?? 0} baris) ${ringkas}`);
    } catch (e) {
      console.error(`[${i + 1}] GAGAL: ${ringkas}\n    ${e.message}`);
      await conn.end();
      process.exit(1);
    }
  }
  await conn.end();
})();
