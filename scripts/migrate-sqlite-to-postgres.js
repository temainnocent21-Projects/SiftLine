'use strict';

require('dotenv').config();
const path = require('path');
const fs = require('fs');
const Database = require('better-sqlite3');
const { Client } = require('pg');

const sqlitePath = path.resolve(process.env.DB_PATH || path.join(process.cwd(), 'data', 'formbot.sqlite'));
const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) throw new Error('Set DATABASE_URL to the managed PostgreSQL connection string.');

const sqlite = new Database(sqlitePath, { readonly: true });
const pg = new Client({
  connectionString: databaseUrl,
  ssl: process.env.PGSSL === 'false' ? false : { rejectUnauthorized: process.env.PGSSL_REJECT_UNAUTHORIZED !== 'false' },
});

async function migrateTable(table, insertSql, columns) {
  const rows = sqlite.prepare(`SELECT ${columns.join(',')} FROM ${table}`).all();
  if (!rows.length) return 0;
  await pg.query('BEGIN');
  try {
    for (const row of rows) await pg.query(insertSql, columns.map((column) =>
      ['email_verified', 'mfa_enabled'].includes(column) ? Boolean(row[column]) : row[column]));
    await pg.query('COMMIT');
  } catch (error) {
    await pg.query('ROLLBACK');
    throw error;
  }
  return rows.length;
}

(async () => {
  await pg.connect();
  await pg.query(fs.readFileSync(path.join(process.cwd(), 'scripts', 'postgres-schema.sql'), 'utf8'));
  const counts = {};
  counts.users = await migrateTable('users',
    `INSERT INTO users(id,name,email,password_hash,plan,plan_expires_at,subscription_status,created_at,email_verified,mfa_enabled,mfa_secret)
     VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) ON CONFLICT(id) DO NOTHING`,
    ['id','name','email','password_hash','plan','plan_expires_at','subscription_status','created_at','email_verified','mfa_enabled','mfa_secret']);
  counts.profiles = await migrateTable('profiles',
    'INSERT INTO profiles(user_id,profile_json,updated_at) VALUES($1,$2,$3) ON CONFLICT(user_id) DO NOTHING',
    ['user_id','profile_json','updated_at']);
  counts.documents = await migrateTable('documents',
    'INSERT INTO documents(id,user_id,filename,file_type,file_size,created_at) VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT(id) DO NOTHING',
    ['id','user_id','filename','file_type','file_size','created_at']);
  console.log('Migrated rows:', counts);
})().finally(() => {
  sqlite.close();
  pg.end().catch(() => {});
}).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
