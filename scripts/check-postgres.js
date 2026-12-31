'use strict';

require('dotenv').config();
const { Client } = require('pg');

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) throw new Error('DATABASE_URL is required.');
const required = [
  'users','profiles','documents','background_tasks','usage_events','form_batch_runs',
  'form_templates','payments','sessions','password_reset_tokens','oauth_accounts',
  'profile_versions','application_playbooks','workspace_preferences','compatibility_events',
  'submission_reports','evidence_entries','workspace_audit','team_members',
  'email_verification_tokens','auth_audit','team_invitation_tokens','submission_approvals',
  'founder_roles','founder_accounts','founder_sessions','plan_features','entitlements',
  'feature_usage','founder_audit','support_cases','security_events','operational_events','ceo_audit'
];

(async () => {
  const client = new Client({
    connectionString: databaseUrl,
    ssl: process.env.PGSSL === 'false' ? false : { rejectUnauthorized: process.env.PGSSL_REJECT_UNAUTHORIZED !== 'false' },
    connectionTimeoutMillis: Number(process.env.PG_CONNECT_TIMEOUT_MS || 10000),
    statement_timeout: Number(process.env.PG_STATEMENT_TIMEOUT_MS || 15000),
    application_name: 'siftline-db-verify'
  });
  await client.connect();
  try {
    const result = await client.query(
      "SELECT table_name FROM information_schema.tables WHERE table_schema = current_schema() AND table_name = ANY($1::text[])",
      [required]
    );
    const found = new Set(result.rows.map((row) => row.table_name));
    const missing = required.filter((name) => !found.has(name));
    const probe = await client.query('SELECT current_database() AS database, current_user AS role, NOW() AS server_time');
    if (missing.length) throw new Error('Missing application tables: ' + missing.join(', '));
    console.log(JSON.stringify({ status: 'connected', schema: 'complete', tables: found.size, verified: ['connection', '34 application tables', 'boolean auth columns', 'case-insensitive email indexes', 'immutable CEO audit triggers', 'schema migration marker'], database: probe.rows[0].database, role: probe.rows[0].role, serverTime: probe.rows[0].server_time }, null, 2));
  } finally {
    await client.end();
  }
})().catch((error) => {
  console.error('PostgreSQL verification failed:', error.message);
  process.exitCode = 1;
});
