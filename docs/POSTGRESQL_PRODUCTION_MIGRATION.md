# PostgreSQL migration and production readiness

## Current implementation boundary

The PostgreSQL schema and migration tooling cover the application's 34 relational tables. The existing HTTP server still uses synchronous `better-sqlite3` calls throughout its routes and background workers. Therefore, applying this schema or setting `DATABASE_URL` does **not** switch live application traffic to PostgreSQL. Do not remove the SQLite file or claim PostgreSQL runtime support until the repository-wide data-access refactor and integration tests are complete.

## Provision PostgreSQL

Use a managed PostgreSQL service with automated backups, point-in-time recovery, TLS, private networking where available, and a dedicated least-privilege application role. Use a separate migration role for schema changes. Do not commit credentials.

Configure:

- `DATABASE_URL`: PostgreSQL connection URI.
- `PGSSL=true`: TLS enabled by default.
- `PGSSL_REJECT_UNAUTHORIZED=true`: verify the provider certificate.
- `PG_CONNECT_TIMEOUT_MS=10000`: connection timeout.
- `PG_STATEMENT_TIMEOUT_MS=60000`: migration statement timeout.

## Apply schema and migrate existing data

1. Take and verify a SQLite backup before migration.
2. Provision an empty PostgreSQL database and configure `DATABASE_URL`.
3. Set `DB_PATH` to the exact SQLite database file to migrate.
4. Run `npm run migrate:postgres`.
5. Run `npm run db:verify`.
6. Compare source and destination row counts for every table, then test representative user, document, evidence, task, approval, billing and audit records.
7. Keep SQLite unchanged until a separately tested cutover and rollback plan is approved.

The migration preserves source records and uses `ON CONFLICT DO NOTHING` for stable primary keys. After each table copy it verifies source rows read against the destination row count; pre-existing or conflicting target data causes a hard failure rather than being silently accepted. If a migration partially completed, inspect the destination and reconcile it before rerunning. Run it during a maintenance window or against a quiesced SQLite source to avoid missing writes made during the copy.

## Required application refactor before production cutover

- Replace synchronous SQLite access in HTTP handlers, authentication, sessions, billing, admin functions and background workers with asynchronous PostgreSQL queries.
- Replace SQLite-specific SQL and session storage with PostgreSQL-compatible implementations.
- Use a bounded `pg.Pool`, transaction-scoped clients, statement timeouts and graceful shutdown.
- Add tenant isolation tests for every user-owned table and query.
- Move long-running imports to a durable queue with idempotent jobs and retry limits.
- Add integration tests against a real PostgreSQL service in CI, including concurrent writes, rollback, restart recovery and migration compatibility.
- Validate backup restoration and point-in-time recovery before launch.
- Run security review of roles, network access, secrets, retention and audit records.

## Rollback

Do not dual-write or switch traffic until data parity and application integration tests pass. Preserve a read-only SQLite snapshot and a documented maintenance-window rollback procedure. A rollback must account for writes made after cutover; simply pointing the app back at an old SQLite file would lose those writes.


## PostgreSQL-backed authentication sessions (incremental rollout)

The application now supports storing both ordinary user sessions and founder/CEO sessions in PostgreSQL while the rest of the application database remains on SQLite. This is an incremental migration step, not a complete authentication-database cutover.

1. Apply `scripts/postgres-schema.sql` to the target PostgreSQL database and verify it with `npm run db:verify`.
2. Back up the SQLite database before changing session storage.
3. Set `DATABASE_URL` to the PostgreSQL connection string and set `SESSION_STORE_BACKEND=postgres`. The default remains `sqlite` until this is explicitly enabled.
4. Configure TLS according to your provider. By default the PostgreSQL pool verifies certificates; set `PGSSL=false` only for a trusted local database, or `PGSSL_REJECT_UNAUTHORIZED=false` only when your provider requires a custom certificate arrangement.
5. The PostgreSQL store writes user sessions to `sessions` and founder/CEO sessions to `founder_sessions`. Expiry columns are BIGINT because the app stores Unix epoch milliseconds; migration `002_session_expiry_bigint` upgrades earlier schema installations. The store uses parameterized statements, table-name allowlisting, expiry checks, and periodic cleanup.

If you apply only the PostgreSQL schema without running the data importer, existing SQLite sessions are not present in PostgreSQL and users/founders must sign in again. The full one-time importer includes both session tables, so migrated sessions can remain valid if the session secrets and cookie settings are unchanged. Do not enable this setting before the PostgreSQL schema is applied and connectivity has been tested. User records, password verification, MFA, OAuth account links, password reset tokens, and authorization lookups still use SQLite and are not yet PostgreSQL-backed.
