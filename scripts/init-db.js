// Creates the database, tables, views, triggers and stored procedures from database/schema.sql
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');

function splitStatements(sql) {
  const out = [];
  let delimiter = ';';
  let buf = '';
  for (const line of sql.split(/\r?\n/)) {
    const t = line.trim();
    if (/^DELIMITER\s+/i.test(t)) { delimiter = t.split(/\s+/)[1]; continue; }
    if (!buf && (t === '' || t.startsWith('--'))) continue;
    buf += line + '\n';
    if (t.endsWith(delimiter)) {
      out.push(buf.trim().slice(0, -delimiter.length).trim());
      buf = '';
    }
  }
  if (buf.trim()) out.push(buf.trim());
  return out.filter(Boolean);
}

(async () => {
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST || 'localhost',
    port: process.env.DB_PORT || 3306,
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || ''
  });
  const sql = fs.readFileSync(path.join(__dirname, '..', 'database', 'schema.sql'), 'utf8');
  const statements = splitStatements(sql);
  for (const st of statements) await conn.query(st);
  console.log(`Database ready (${statements.length} statements executed).`);
  await conn.end();
})().catch((e) => { console.error('init-db failed:', e.message); process.exit(1); });
