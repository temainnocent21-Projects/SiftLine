'use strict';

require('dotenv').config();
const path = require('node:path');
const fs = require('node:fs');
const Database = require('better-sqlite3');
const { Client } = require('pg');

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) throw new Error('DATABASE_URL is required.');
const sqlitePath = path.resolve(process.env.DB_PATH || path.join(process.cwd(), 'data', 'formbot.sqlite'));
if (!fs.existsSync(sqlitePath)) throw new Error(`SQLite source database not found: ${sqlitePath}`);

const sqlite = new Database(sqlitePath, { readonly: true, fileMustExist: true });
const pg = new Client({
  connectionString: databaseUrl,
  ssl: process.env.PGSSL === 'false' ? false : { rejectUnauthorized: process.env.PGSSL_REJECT_UNAUTHORIZED !== 'false' },
  connectionTimeoutMillis: Number(process.env.PG_CONNECT_TIMEOUT_MS || 10000),
  statement_timeout: Number(process.env.PG_STATEMENT_TIMEOUT_MS || 60000),
  application_name: 'siftline-migration',
});

const TABLES = [
  'users','profiles','documents','background_tasks','usage_events','form_batch_runs',
  'form_templates','payments','sessions','password_reset_tokens','oauth_accounts',
  'profile_versions','application_playbooks','workspace_preferences','compatibility_events',
  'submission_reports','evidence_entries','workspace_audit','team_members',
  'email_verification_tokens','auth_audit','team_invitation_tokens','submission_approvals',
  'founder_roles','founder_accounts','founder_sessions','plan_features','entitlements',
  'feature_usage','founder_audit','support_cases','security_events','operational_events','ceo_audit'
];

function quoteIdentifier(value) {
  if (!/^[a-z_][a-z0-9_]*$/i.test(value)) throw new Error('Unsafe SQL identifier.');
  return '"' + value.replace(/"/g, '""') + '"';
}

async function migrateTable(table) {
  const columns = sqlite.prepare(`PRAGMA table_info(${quoteIdentifier(table)})`).all().map((column) => column.name);
  if (!columns.length) throw new Error(`Required SQLite table is missing: ${table}`);
  const quoted = columns.map(quoteIdentifier);
  const rows = sqlite.prepare(`SELECT ${quoted.join(', ')} FROM ${quoteIdentifier(table)}`).iterate();
  const placeholders = columns.map((_, index) => '$' + (index + 1));
  const insert = `INSERT INTO ${quoteIdentifier(table)} (${quoted.join(', ')}) VALUES (${placeholders.join(', ')}) ON CONFLICT DO NOTHING`;
  let sourceCount = 0;
  let insertedCount = 0;
  await pg.query('BEGIN');
  try {
    for (const row of rows) {
      const values = columns.map((column) => {
        const value = row[column];
        return ['email_verified', 'mfa_enabled'].includes(column) && value !== null ? Boolean(value) : value;
      });
      const result = await pg.query(insert, values);
      sourceCount++;
      insertedCount += result.rowCount;
    }
    if (insertedCount !== sourceCount) {
      throw new Error(`Conflict detected while migrating ${table}: read ${sourceCount} source rows but inserted ${insertedCount}. The target must be empty and source unique keys must be valid.`);
    }
    await pg.query('COMMIT');
  } catch (error) {
    await pg.query('ROLLBACK');
    throw error;
  }
  return { sourceCount, insertedCount };
}

let connected = false;

(async () => {
  await pg.connect();
  connected = true;
  const schemaPath = path.join(process.cwd(), 'scripts', 'postgres-schema.sql');
  await pg.query(fs.readFileSync(schemaPath, 'utf8'));
  // This is a one-time cutover importer, not an upsert/synchronization tool.
  // Refuse a non-empty destination before writing anything so retries cannot
  // silently mix old target data with a partial import.
  const existing = await pg.query(
    `SELECT table_name FROM information_schema.tables WHERE table_schema = current_schema() AND table_name = ANY($1::text[])`,
    [TABLES]
  );
  if (existing.rowCount !== TABLES.length) throw new Error('PostgreSQL schema verification failed: one or more application tables are missing.');
  for (const table of TABLES) {
    const result = await pg.query(`SELECT COUNT(*)::bigint AS count FROM ${quoteIdentifier(table)}`);
    if (Number(result.rows[0].count) !== 0) {
      throw new Error(`Refusing migration: PostgreSQL table ${table} is not empty. Use a fresh target database or reconcile it manually before retrying.`);
    }
  }
  const counts = {};
  for (const table of TABLES) {
    counts[table] = await migrateTable(table);
    const destination = await pg.query(`SELECT COUNT(*)::bigint AS count FROM ${quoteIdentifier(table)}`);
    const destinationCount = Number(destination.rows[0].count);
    if (destinationCount !== counts[table].sourceCount) {
      throw new Error(`Row-count mismatch for ${table}: source read ${counts[table].sourceCount}, destination contains ${destinationCount}.`);
    }
  }
  const verification = await pg.query(
    "SELECT table_name FROM information_schema.tables WHERE table_schema = current_schema() AND table_name = ANY($1::text[])",
    [TABLES]
  );
  if (verification.rowCount !== TABLES.length) throw new Error('PostgreSQL schema verification failed: one or more application tables are missing.');
  console.log(JSON.stringify({ status: 'migration_complete', source: sqlitePath, tables: verification.rowCount, rowsRead: counts }, null, 2));
})().catch((error) => {
  console.error('PostgreSQL migration failed:', error);
  process.exitCode = 1;
}).finally(async () => {
  sqlite.close();
  if (connected) await pg.end();
});
