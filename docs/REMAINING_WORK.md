# SiftLine — remaining engineering and release work

This is the execution checklist for taking the current foundation to a safe, competitive production release. It is intentionally explicit about what is implemented versus what is still outstanding.

## Current verified boundary

- PostgreSQL DDL and a guarded one-time SQLite importer exist for the 34 application tables.
- PostgreSQL schema verification and PostgreSQL 16 CI coverage are configured.
- An opt-in PostgreSQL Express session store exists for the `sessions` and `founder_sessions` tables.
- The default application database and most application data access remain SQLite through synchronous `better-sqlite3` calls.
- No production PostgreSQL instance, production credentials, or completed application cutover is established by this repository work.
- The current PR must remain unmerged until CI, CodeQL, and the remaining release gates are satisfied.

## Phase 0 — establish a reliable baseline

- [ ] Get the current branch CI and CodeQL runs to a completed green state; investigate and fix failures rather than dismissing them.
- [ ] Run the complete test suite locally and in CI, including PostgreSQL integration tests.
- [ ] Inventory every SQLite table, query, transaction, trigger, pragma, and database-dependent background task.
- [ ] Map each route/service to its data dependencies and tenant/owner authorization rules.
- [ ] Record current behavior for auth, billing, document ingestion, extraction, evidence, approvals, teams, founder administration, audit logs, and integrations.
- [ ] Add a migration compatibility policy for schema versioning and rollback.

**Exit gate:** a reviewed data-access inventory and reproducible green baseline.

## Phase 1 — build the PostgreSQL runtime foundation

- [ ] Introduce a single PostgreSQL database module with bounded pool configuration, TLS verification, connection and statement timeouts, health checks, and graceful shutdown.
- [ ] Add transaction helpers that guarantee one checked-out client per transaction and always release it.
- [ ] Add typed/validated repository boundaries for common query operations; keep SQL parameterized.
- [ ] Add structured database error mapping, safe logging, and request correlation without leaking credentials or personal data.
- [ ] Add readiness/liveness checks that distinguish application health from database readiness.
- [ ] Define a consistent timestamp, JSON, UUID/ID, pagination, and case-insensitive lookup policy.
- [ ] Keep SQLite as the default until each vertical slice is migrated and verified; avoid an untested dual-write design.

**Exit gate:** the server can initialize, query, transact, report health, and shut down against PostgreSQL in an isolated integration test.

## Phase 2 — migrate authentication and identity as one coherent slice

- [ ] Move user and founder/CEO identity records to PostgreSQL.
- [ ] Move password hash verification/update, email verification, MFA state/secrets, account suspension, OAuth provider links, and password-reset/verification tokens.
- [ ] Move role, permission, entitlement, and authorization lookups that depend on identity.
- [ ] Review password hashing parameters and ensure secrets are never logged or returned.
- [ ] Preserve session invalidation, rotation, fixation protection, cookie security, and founder/user session separation.
- [ ] Implement transactional account creation, password changes, MFA enrollment/recovery, OAuth linking, and token consumption.
- [ ] Add tests for duplicate/case-variant emails, concurrent signup, token replay/expiry, suspended users, privilege boundaries, session revocation, and founder isolation.
- [ ] Migrate existing identity records with deterministic ID mapping and foreign-key validation; do not split related identity tables across SQLite and PostgreSQL.

**Exit gate:** all identity and authorization flows run against PostgreSQL end-to-end, with migration parity and security tests passing.

## Phase 3 — migrate product data by dependency-aware vertical slices

For each slice: migrate schema/repository, route handlers, background workers, ownership checks, tests, and data migration together. Do not move a table alone if its references or authorization checks remain in SQLite.

- [ ] **Documents and ingestion:** document metadata, uploads, processing state, source files, extraction results, OCR jobs, retries, and retention.
- [ ] **Evidence and field matching:** evidence records, citations/source locations, confidence, review decisions, and provenance.
- [ ] **Forms and submissions:** form definitions, mapped fields, submission attempts, validation results, reports, and idempotency keys.
- [ ] **Approvals and workflows:** tasks, approval chains, reviewer assignments, comments, status transitions, and immutable event history.
- [ ] **Teams and tenancy:** organizations/workspaces, memberships, invitations, roles, tenant ownership, and cross-tenant access controls.
- [ ] **Billing and entitlements:** plans, subscriptions, usage, invoices/payment references, limits, credits, and webhook idempotency. Never store raw payment-card data.
- [ ] **Founder/CEO administration and audit:** admin actions, security events, immutable audit records, support access, and sensitive-operation controls.
- [ ] **Integrations and configuration:** API credentials (encrypted at rest), provider settings, sync state, and integration event logs.
- [ ] **Notifications and user preferences:** delivery state, preferences, templates, and retry-safe dispatch.

**Exit gate:** every route and worker in a migrated slice uses PostgreSQL only; ownership and authorization tests prove tenant isolation.

## Phase 4 — make asynchronous work durable

- [ ] Replace in-process/background-task assumptions for long-running extraction, OCR, imports, and external submissions with a durable queue.
- [ ] Add idempotent job keys, bounded retries with backoff, dead-letter handling, cancellation, and observable job states.
- [ ] Ensure workers claim jobs safely under concurrency and recover after process restarts.
- [ ] Keep external side effects outside database transactions; use an outbox or equivalent reliable dispatch pattern where needed.
- [ ] Add operational controls for stuck jobs, retry storms, and provider rate limits.

**Exit gate:** restart, duplicate delivery, worker concurrency, retry, and failure-recovery integration tests pass.

## Phase 5 — security, reliability, and performance

- [ ] Enforce tenant scoping in repository APIs and add negative cross-tenant tests for every user-owned resource.
- [ ] Review all authorization checks server-side; never rely on client-supplied owner or tenant IDs.
- [ ] Add indexes from measured query plans, bounded pagination, query timeouts, and slow-query observability.
- [ ] Verify rate limits, CSRF/origin protections, upload limits, file-type validation, SSRF protections, and secrets handling.
- [ ] Add dependency/security scanning and resolve actionable high/critical findings.
- [ ] Test concurrent updates, transaction rollback, deadlocks/retries, pool exhaustion, and database outages.
- [ ] Define data retention, deletion/export, audit retention, and backup encryption policies.

**Exit gate:** security review completed, no known critical/high release blockers, and load/failure tests meet documented service targets.

## Phase 6 — production migration and cutover

- [ ] Provision managed PostgreSQL with TLS, private networking where possible, least-privilege runtime and migration roles, automated backups, and point-in-time recovery.
- [ ] Take a consistent SQLite backup and rehearse restoration.
- [ ] Run the importer against a quiesced source and fresh empty target; compare every table's row counts and key aggregates.
- [ ] Validate representative records and relationships across identity, documents, evidence, submissions, billing, teams, and audit history.
- [ ] Rehearse the cutover and rollback with realistic data volume and a written maintenance window.
- [ ] Decide explicitly how writes made after cutover are preserved if rollback is needed.
- [ ] Switch runtime traffic only after all route/worker dependencies are migrated and verified; remove SQLite runtime dependencies only in a separate, reviewed change.
- [ ] Monitor errors, latency, pool saturation, job backlog, data parity, and security events after launch.

**Exit gate:** signed-off data parity, restore test, rollback rehearsal, observability, and production smoke tests.

## Phase 7 — competitive product capability work

These are product capabilities, not prerequisites for the database migration. Prioritize based on customer validation and measured usage.

- [ ] Guided workflow builder for multi-step document-to-form automations.
- [ ] Reliable connectors and reusable authenticated integrations, with permission-scoped credentials.
- [ ] Human review queues, assignment, comments, and approval SLAs.
- [ ] Evidence traceability from every extracted/mapped value back to its source page/region.
- [ ] Bulk processing, templates, reusable mappings, and scheduled workflows.
- [ ] Usage analytics, audit-ready exports, and workspace-level reporting.
- [ ] Clear API/webhook surface, developer documentation, sandbox, and integration examples.
- [ ] Team collaboration, granular roles, and enterprise controls.
- [ ] Pricing/usage limits, onboarding, support operations, and customer-facing status/incident communication.
- [ ] Benchmark extraction accuracy, completion rate, time saved, and cost per successful workflow against real customer tasks; do not claim superiority without measured results.

## Release policy

Do not describe SiftLine as fully PostgreSQL-backed, production-cutover-ready, or a proven TinyFish competitor until the relevant gates above are completed and measured. Keep the SQLite fallback and migration artifacts until a verified backup/restore and rollback plan exists. Update this checklist as each item is implemented, tested, reviewed, and deployed.
