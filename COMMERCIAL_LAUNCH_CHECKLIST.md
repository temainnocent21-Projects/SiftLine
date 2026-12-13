# SiftLine — commercial launch checklist

## Product and reliability
- [ ] Confirm the working brand name, domain and trademark availability.
- [ ] Build automated parser tests for PDF (born-digital and scanned), DOCX, XLSX, PPTX, ODT, ODS, RTF, HTML, CSV, JSON, XML, YAML and image formats.
- [ ] Test OCR quality across supported languages, scans, images and document qualities.
- [ ] Test Google Forms question types and multi-page flows.
- [ ] Test public native HTML forms from different sites: text, email, telephone, date, textarea, select, radio and checkbox.
- [ ] Test forms with required fields, validation messages and multiple pages.
- [ ] Document unsupported custom widgets, CAPTCHAs, login pages, file inputs, payment fields and consent controls.
- [ ] Add test coverage for field matching, unsupported answers, evidence links and conflicting facts.
- [ ] Test saved workflow ownership, changed-schema warnings, URL safety and answer non-retention against representative public forms.
- [ ] Verify account exports contain only the signed-in user's data and exclude credentials, session identifiers and transient form answers.
- [ ] Complete separate reusable profiles before marketing personal/business/education profile switching as available.
- [x] Add per-account background document-processing tasks with persisted status, quota reservations, restart recovery, and redacted progress UI.
- [ ] Load-test queue backpressure and document parser timeouts under production-sized workloads.
- [ ] Implement and security-review email verification before enabling any browser-extension activation flow.
- [x] Implement one-time password reset tokens, generic account-enumeration-resistant responses, and session revocation after password changes.
- [ ] Configure and test Resend with a verified sender before advertising password recovery as available.
- [x] Implement Google OAuth with state, PKCE, verified-email checks, and server-side account linking.
- [ ] Configure and test a production Google OAuth client and exact HTTPS callback URL before advertising Google sign-in as available.
- [ ] Build and test a Chrome Manifest V3 extension with runtime-granted site permissions; do not claim page automation while the browser is closed.
- [ ] Add browser job isolation, queue limits, timeouts and cleanup monitoring.

## Security and privacy
- [ ] Replace all development secrets and set `NODE_ENV=production`.
- [ ] Set `APP_URL` to a real HTTPS domain.
- [ ] Enforce network egress controls blocking private, loopback, link-local and cloud metadata IP ranges.
- [ ] Run upload malware scanning and validate file signatures as well as extensions.
- [ ] Keep `data/` and `tmp/` outside the public web root and restrict file permissions.
- [ ] Migrate to managed PostgreSQL and implement encryption at rest for sensitive data.
- [ ] Publish privacy policy, terms, user consent and data retention/deletion procedures.
- [ ] Document the AI provider's data handling and do not send unnecessary sensitive documents.
- [ ] Add email verification, MFA and account activity logs for authentication events.

## Billing and customer operations
- [ ] Configure Flutterwave test credentials, webhook secret hash and public webhook URL.
- [ ] Confirm pricing, currency, payment methods, settlement, refund and tax handling.
- [ ] Test successful, failed, cancelled, duplicate webhook and expired subscription cases.
- [ ] Complete merchant/KYC approval before switching to live payment credentials.
- [ ] Add email notifications, customer support and an operational status page.
- [ ] Implement actual multi-seat Business functionality before selling it as available.
- [ ] Design and security-review workspace membership, invitations, roles and shared-template permissions before enabling team workspaces.

## Revenue model currently represented
- Free: 5 form runs per month.
- Pro: 200 form runs per month, with a configurable 30-day purchase and manual renewal.
- Business: displayed as a future/custom plan; multi-seat accounts are not implemented in this release.

A Pro payment is verified server-side and grants 30 days of access. It is not an automatic recurring subscription in this build.
