# SiftLine Competitive Product Roadmap

## Product ambition

Build SiftLine into a trusted workflow automation platform that turns user-approved documents, structured business knowledge, and web tasks into verified outcomes.

SiftLine should not compete by claiming to automate every website or by copying a general-purpose browser agent. Its initial competitive advantage should be **document-grounded, reviewable, repeatable workflow automation** for applications, onboarding, compliance, operations, and structured data collection.

## Positioning

**SiftLine — From information to verified action.**

A user should be able to provide source material and a goal, have SiftLine plan the work, gather and map evidence, execute supported steps, and return a traceable result with clear human approval gates.

## Priority customer segments

1. Individuals completing repeated applications, registrations, and intake forms.
2. Small organisations processing recurring forms and documents.
3. Operations teams converting incoming documents into validated records.
4. NGOs, education providers, and service organisations managing structured intake and reporting.

Start with one narrow segment and prove repeat usage before expanding.

## Competitive principles

- Evidence before action: every extracted or proposed fact should link to its source and extraction location where possible.
- Human control: require approval for submissions, payments, signatures, consent, account changes, and other consequential actions.
- Honest capability: show supported, unsupported, and uncertain controls rather than claiming universal compatibility.
- Reproducibility: workflows should be versioned, testable, and explainable.
- Privacy by design: minimise collection, retention, and third-party AI disclosure.
- Resilience: jobs need durable state, retries with idempotency, observable failures, and safe recovery.
- Open integration: provide APIs, webhooks, and import/export so customers are not locked in.

## Product pillars and proposed capabilities

### 1. Workflow Studio

- Visual workflow builder with trigger, extraction, validation, browser action, human review, and output steps.
- Reusable templates with version history, ownership, permissions, and change previews.
- Dry-run mode that shows planned actions without changing external systems.
- Workflow test fixtures and regression runs against saved page structures.

### 2. Evidence and data intelligence

- Structured evidence ledger: source document, page/section, extracted value, confidence, timestamp, and user correction.
- Conflict resolution that asks the user to select the authoritative value.
- Field-level confidence and explanation, not a single opaque AI score.
- Data schemas for common use cases such as job applications, grants, supplier onboarding, and NGO intake.
- User-controlled profile versions and provenance-aware exports.

### 3. Reliable browser execution

- Provider adapters for high-value destinations rather than pretending generic selectors work everywhere.
- Browser session isolation, strict URL/redirect validation, network egress restrictions, and per-job resource limits.
- Step-level screenshots and redacted execution traces.
- Explicit checkpoints for login, CAPTCHA, MFA, payment, file upload, signature, consent, and final submission.
- Idempotency keys and duplicate-submission protection where destinations support it.
- Resume only from a verified safe checkpoint.

### 4. Integrations and developer platform

- Public API with scoped keys, quotas, revocation, and audit history.
- Webhooks for workflow lifecycle events, with signatures and retry controls.
- CSV, JSON, and document import/export.
- First integrations should be selected from validated customer demand, not added for feature-count marketing.
- Publish SDKs and practical integration examples after API stability.

### 5. Team and governance

- Workspaces, roles, invitations, and least-privilege permissions.
- Approval policies for sensitive actions.
- Immutable audit events for critical actions.
- Retention, deletion, export, and privacy controls.
- Admin visibility into workflow health without exposing private answer content.

### 6. Commercial model

- Free: personal evaluation with strict monthly limits.
- Pro: higher individual usage, saved workflows, evidence history, and advanced review.
- Team: shared templates, roles, approvals, and workspace audit.
- Business/API: usage-based automation and integrations, only after reliability and support capacity are proven.

Avoid advertising recurring billing, team features, or provider coverage until they are configured, tested, and operational.

## Delivery sequence

### Phase 0 — Trust and production baseline

- Remove bundled runtime binaries and keep the repository source-only.
- Audit authentication, session cookies, upload validation, file parsing, SSRF, browser navigation, and payment webhooks.
- Add malware scanning, file signature checks, storage isolation, and documented retention/deletion.
- Replace single-process assumptions before multi-instance deployment.
- Add CI for tests, lint/static checks, dependency and secret scanning.
- Add restore-tested backups and operational alerts.

**Exit criteria:** repeatable CI; no known critical security findings; verified backup restore; documented production configuration.

### Phase 1 — Make the current product dependable

- Build a provider compatibility test suite for Google Forms and selected standard HTML forms.
- Test multi-page flows, validation, changed schemas, timeouts, and interrupted sessions.
- Add structured execution traces with redaction.
- Add idempotency and duplicate-submission safeguards.
- Add a clear capability matrix and unsupported-control handoff.
- Run a small opt-in pilot with non-sensitive test data.

**Exit criteria:** measured completion rate, duplicate-action rate, failure reasons, and user correction rate from real pilot workflows.

### Phase 2 — Workflow Studio and evidence ledger

- Introduce typed workflow steps and a visual editor.
- Store field-level provenance and user corrections.
- Add dry runs, workflow versioning, and regression tests.
- Add approval policies and signed execution reports.

**Exit criteria:** users can safely reuse a workflow and understand why each value/action was proposed.

### Phase 3 — Integrations and team operations

- Ship scoped API keys and signed webhooks.
- Add team workspaces and role-based approvals.
- Integrate the first two external systems requested by pilot customers.
- Add usage analytics, support tooling, and service health reporting.

**Exit criteria:** at least three repeat-use customer workflows and demonstrated retention.

## Metrics that matter

Track these by workflow type and destination:

- Successful completion rate.
- Median time saved against a manual baseline.
- Human correction rate for extracted and suggested fields.
- Unsupported-control and handoff rate.
- Duplicate or unintended action rate (target: zero).
- Workflow retry and recovery success rate.
- Cost per completed workflow.
- Weekly active teams and repeat workflows.
- Paid conversion and customer retention.

Do not optimise for number of browser actions or number of supported websites alone.

## First 30-day execution plan

1. Complete a security and reliability audit of the existing backend.
2. Remove committed runtime binaries and add CI checks.
3. Select one pilot use case and three representative destination forms.
4. Build repeatable end-to-end tests and record baseline metrics.
5. Add a redacted execution report with evidence and human approval checkpoints.
6. Interview five target users and validate willingness to pay before expanding scope.

## Competitive boundary

A general web automation platform may be better suited to broad, custom, cross-site browser tasks. SiftLine should win where users need trustworthy document understanding, structured data, repeatable workflows, evidence, governance, and safe completion. Expand into broader agentic automation only after this core is demonstrably reliable.

## Current-state caveat

This roadmap is a product direction, not a statement that the capabilities above already exist. Existing functionality and deployment limitations must be verified separately before being advertised.
