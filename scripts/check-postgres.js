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
    if (missing.length) throw new Error('Missing application tables: ' + missing.join(', '));

    const columns = await client.query(
      `SELECT column_name, data_type FROM information_schema.columns
       WHERE table_schema = current_schema() AND table_name = 'users'
         AND column_name = ANY($1::text[])`,
      [['email_verified', 'mfa_enabled']]
    );
    const booleanColumns = new Set(columns.rows.filter((row) => row.data_type === 'boolean').map((row) => row.column_name));
    const missingBooleanColumns = ['email_verified', 'mfa_enabled'].filter((name) => !booleanColumns.has(name));
    if (missingBooleanColumns.length) {
      throw new Error('Expected PostgreSQL BOOLEAN columns are missing or have the wrong type: ' + missingBooleanColumns.join(', '));
    }

    const indexes = await client.query(
      `SELECT indexname FROM pg_indexes WHERE schemaname = current_schema()
       AND indexname = ANY($1::text[])`,
      [['idx_users_email_lower', 'idx_founder_accounts_email_lower']]
    );
    const foundIndexes = new Set(indexes.rows.map((row) => row.indexname));
    const missingIndexes = ['idx_users_email_lower', 'idx_founder_accounts_email_lower'].filter((name) => !foundIndexes.has(name));
    if (missingIndexes.length) throw new Error('Missing case-insensitive uniqueness indexes: ' + missingIndexes.join(', '));

    const auditTriggers = await client.query(
      `SELECT tgname FROM pg_trigger
       WHERE tgrelid = 'ceo_audit'::regclass AND NOT tgisinternal
         AND tgname = ANY($1::text[])`,
      [['ceo_audit_no_update', 'ceo_audit_no_delete']]
    );
    const foundTriggers = new Set(auditTriggers.rows.map((row) => row.tgname));
    const missingTriggers = ['ceo_audit_no_update', 'ceo_audit_no_delete'].filter((name) => !foundTriggers.has(name));
    if (missingTriggers.length) throw new Error('Missing immutable CEO audit triggers: ' + missingTriggers.join(', '));

    const sessionExpiry = await client.query(
      `SELECT table_name, data_type FROM information_schema.columns
       WHERE table_schema = current_schema() AND table_name = ANY($1::text[]) AND column_name = 'expire'`,
      [['sessions', 'founder_sessions']]
    );
    const expiryTypes = new Map(sessionExpiry.rows.map((row) => [row.table_name, row.data_type]));
    for (const table of ['sessions', 'founder_sessions']) {
      if (expiryTypes.get(table) !== 'bigint') throw new Error(`Session expiry column on ${table} must be BIGINT to store millisecond timestamps safely.`);
    }

    const migration = await client.query('SELECT version FROM schema_migrations WHERE version = ANY($1::text[])', [['001_complete_application_schema', '002_session_expiry_bigint']]);
    const appliedMigrations = new Set(migration.rows.map((row) => row.version));
    for (const version of ['001_complete_application_schema', '002_session_expiry_bigint']) {
      if (!appliedMigrations.has(version)) throw new Error('Required schema migration marker is missing: ' + version);
    }

    const probe = await client.query('SELECT current_database() AS database, current_user AS role, NOW() AS server_time');
    console.log(JSON.stringify({
      status: 'connected',
      schema: 'complete',
      tables: found.size,
      verified: [
        'database connection',
        '34 application tables',
        'BOOLEAN authentication columns',
        'case-insensitive email indexes',
        'immutable CEO audit triggers',
        'BIGINT session expiry columns',
        'schema migration marker'
      ],
      database: probe.rows[0].database,
      role: probe.rows[0].role,
      serverTime: probe.rows[0].server_time
    }, null, 2));
  } finally {
    await client.end();
  }
})().catch((error) => {
  console.error('PostgreSQL verification failed:', error.message);
  process.exitCode = 1;
});
