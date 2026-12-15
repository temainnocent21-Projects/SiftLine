# SiftLine Commercial — v3.0

## Added intelligence and safety suite

- Form fingerprint awareness and saved-workflow change detection.
- Answer confidence review with evidence-linked suggestions.
- Authorized protected-step checkpoints for sign-in, CAPTCHA, MFA, payment, signature, consent, upload, and verification handoffs.
- Live fill-session status and processed-control progress.
- Profile conflict detection and restorable profile snapshots.
- Reusable application playbooks and submission readiness reports.
- Smart missing-information review and required-field readiness checks.
- Team invitations for viewers, reviewers, and operators plus account audit events.
- Accessibility, language, RTL, private-processing preference, and retention controls.
- Form compatibility event recording and batch-safety receipts.
- Local/private-mode preference, export masking preference, and new account-export sections for intelligence data.
- Founder/CEO console foundation at `/ceo` with separate session cookies and real account, audit, support, security, operational, entitlement, and suspension controls.

**SiftLine** is a universal document-to-form automation workspace. A user uploads source documents in a range of common formats; SiftLine extracts facts into a private, reusable profile; the user provides a public form URL; and SiftLine maps supported form fields to the extracted information, shows evidence-backed suggestions, and fills the fields after the user reviews them.

## Deployment operations

- Run `npm run backup` to create a timestamped SQLite backup in `BACKUP_DIR` or `./backups`.
- Set `DATABASE_URL` and run `npm run migrate:postgres` after provisioning the PostgreSQL schema and before switching the application data adapter.
- Set `CLAMAV_SOCKET` or `CLAMAV_HOST` to enable optional ClamAV scanning. Files are rejected when ClamAV reports an infection.
- Set `REQUIRE_SUBMISSION_APPROVAL=true` to require an approved submission record before individual or batch submission.
- Configure `RESEND_API_KEY` and `EMAIL_FROM` to enable email verification and team invitations.
- Configure an authenticator app through the account security panel to enable TOTP MFA.
- Set `CEO_BOOTSTRAP_EMAIL` and `CEO_BOOTSTRAP_PASSWORD_HASH` to provision the first founder account. Generate the password hash with bcrypt, never store the plain founder password in `.env`.
- Set `CEO_SESSION_SECRET` to a separate production random secret and keep `CEO_COOKIE_NAME` unique from normal account sessions.
- Retention preferences remove old document records and audit events; temporary files are swept automatically.

The product name is a working brand choice. Trademark, company-name and domain availability have not been legally cleared.

**Submission remains a separate, explicit action.** SiftLine does not silently submit an application. Unsupported, uncertain or unverified answers should be completed or checked by the user.

## What is new in v3.0

- Rebranded the existing FormBot project as **SiftLine** without replacing its account, profile, billing or usage architecture.
- Added a public marketing landing page at `/` and kept the authenticated workspace at `/app`.
- Restyled the signed-in workspace to share the landing page's warm palette, original brand mark, typography and responsive navigation.
- Added single-use, time-limited password resets and optional Google OAuth sign-in, both disabled in the interface until their server-side providers are configured.
- Added a reduced-motion-aware landing animation system and pricing content driven by the server's actual plan limits and billing configuration.
- Added authenticated saved account activity for document uploads, form scans, profile updates and confirmed submission actions.
- Added a persistent, per-account document-processing queue. Upload tasks continue on the SiftLine server after the user leaves the page, expose progress and safe failure states, reserve monthly document capacity while queued, and are re-queued after a server restart.
- Added authenticated per-form fill progress that reports the number of visible controls processed without exposing answer values.
- Added an accessible structured editor for common profile facts while retaining advanced JSON editing for education, experience, links and custom records. Source facts with conflicting values are flagged for user review.
- Added private saved form workflows. A workflow stores the user-provided form URL, a first-page schema fingerprint and its label/category, but never stores answers. Reuse always rescans the destination and warns when the first-page question schema changed.
- Added scan summaries showing detected supported controls, suggested answers ready for review, and answers that need attention. These counts do not claim to detect every custom or unsupported widget on a page.
- Added authenticated JSON account export for profile data, document metadata, activity, saved workflows, task/batch summaries and payment status. Secrets, session identifiers, temporary uploads, active form answers and active form URLs are excluded. Saved workflow URLs are included because the user explicitly saved them.
- Added a controlled Google Forms batch workflow for CSV-uploaded or manually pasted recovery records: exact-label field mapping, full-row preview, one explicit confirmation per batch, per-row schema checks, stop-on-uncertainty behavior, and usage-limit enforcement.
- Added profile update version checks so a background extraction cannot silently overwrite profile edits made in another open session.
- Added a general public-web form adapter alongside the existing Google Forms adapter.
- Clarified support for public forms from builders such as forms.app when they expose standard, accessible controls; Google Docs documents can be uploaded as source data, but editing a Google Docs document as a form destination is not supported.
- Added scanning and filling for common visible native HTML controls: text inputs, dates, textareas, select lists, radio groups and checkbox groups.
- Added standard multi-page web-form navigation and explicit final submission confirmation where a conventional submit control is detected.
- Added optional AI-assisted drafts for supported open-ended form questions. Drafts use a bounded subset of the user's saved professional profile, remain editable in the review step, and are never filled or submitted automatically.
- Expanded source-document ingestion to modern Microsoft Office and OpenDocument files, PDFs, RTF, HTML, EPUB, Markdown, LaTeX, CSV, JSON, XML, YAML, email text, logs and images.
- Added OCR for scanned PDF pages and uploaded images using the document parser and Tesseract.js.
- Added host and URL checks to block localhost, private and non-public network destinations when browsing a user-supplied form URL.
- Added document decompression limits to reduce resource-exhaustion risk from compressed Office documents.

## Supported source documents

SiftLine accepts up to eight files per upload, with a 12 MB limit per file. Supported extensions include:

- **PDF:** `.pdf`, including many scanned/image-only PDFs through OCR.
- **Word:** `.docx`, `.docm`, `.dotx`, `.dotm`.
- **Excel:** `.xlsx`, `.xlsm`, `.xltx`.
- **PowerPoint:** `.pptx`, `.pptm`, `.potx`, `.ppsx`.
- **OpenDocument:** `.odt`, `.ott`, `.ods`, `.ots`, `.odp`, `.otp`, `.odg`.
- **Other document formats:** `.rtf`, `.html`, `.htm`, `.epub`, `.md`, `.tex`.
- **Structured and text data:** `.csv`, `.json`, `.xml`, `.yaml`, `.yml`, `.txt`, `.eml`, `.log`.
- **Images with OCR:** `.png`, `.jpg`, `.jpeg`, `.webp`, `.tif`, `.tiff`, `.bmp`.

Legacy binary Office formats such as `.doc`, `.xls` and `.ppt`, password-protected files, encrypted files the parser cannot unlock, archives and arbitrary proprietary formats are not included in this build. Convert those to a supported format before uploading. OCR defaults to English; configure `OCR_LANGUAGE` for another Tesseract language or language combination, for example `eng+fra`.

Document parsing is best-effort. Complex tables, embedded objects, unusual layouts, handwriting, low-resolution images and unusual encodings can be misread. Users should verify extracted profile data before using it in an application.

### Background document processing

Document uploads are explicitly queued by the signed-in user and processed by a single worker in the SiftLine server process. The task status is saved in SQLite, so leaving the dashboard or closing its tab does not cancel processing. If the process restarts, queued and interrupted tasks are retried when the server starts, provided the temporary uploaded files remain available. Tasks run only while the deployment is online; this is not browser automation and does not continue while the server or host is offline.

Temporary source files are held in the configured `TEMP_DIR` while their task is being processed; SiftLine attempts to remove them when processing finishes and sweeps orphaned, application-named uploads on startup. Secure this directory with host-level access controls. A failed task does not add documents to the vault or consume document quota. The current SQLite queue is suitable for a single-instance deployment; multi-instance production hosting needs a shared durable queue and storage design.

This build does not include email verification, a browser extension, separate reusable profile records, or multi-seat team workspaces. It therefore does not enable access to users' browser tabs or shared organisation data. The Business plan is shown as planned and cannot be purchased in this deployment.

## Supported destination forms

- Google Forms has a dedicated adapter for its common short-answer, paragraph, date, multiple-choice, checkbox and dropdown fields.
- Other publicly accessible HTTPS websites, including builders such as forms.app, can be scanned when their forms expose standard visible HTML controls: text-like inputs, textareas, dates, select lists, radio buttons and checkbox groups. This depends on the actual page markup; custom controls may not work.
- Public forms from Microsoft Forms, Jotform, Typeform, SurveyMonkey, Qualtrics, Zoho Forms, Formstack, Cognito Forms, forms.app, Tally, Fillout, Paperform, Airtable, HubSpot and Salesforce may work through that same generic adapter when their pages expose supported controls. These providers do not have dedicated SiftLine adapters or API integrations in this build; no provider-wide compatibility is guaranteed.
- Google Docs are editable documents rather than form controls. A supported exported document may be uploaded as profile source material, but the Docs editor is not a supported destination.
- Standard multi-page flows may be advanced using conventional **Next** or **Continue** controls.
- A conventional **Submit**, **Send**, **Apply** or **Finish** button can be offered as a separate confirmed action.
- Saved workflows are account-private and limited to 100 per account. They store a form URL and first-page question fingerprint only; they do not store answer values. Reusing one always opens a new scan and requires a fresh review.

### Controlled daily batches

The workspace can prepare up to 500 records for one public, single-page Google Form from a CSV upload or pasted CSV text. Column headers must match Google Form question labels; checkbox choices in a cell are separated with `|`. The full batch is shown for review, duplicate rows within that batch are rejected, and a user must explicitly confirm that specific batch before SiftLine submits it sequentially. Every row consumes one form run under the account's existing monthly plan limit. A future day's batch always requires a new upload and confirmation; there is no unattended daily schedule. Connectors to external record systems are not configured in this deployment.

Batch answers and the form URL are held in an in-memory job and are not saved to the batch-history table, usage events or application logs. The Playwright browser may use temporary runtime storage, and Google receives each response that is submitted. Only status, counts and redacted error codes are persisted. Prepared batches expire after 15 minutes. Processing runs in the single SiftLine server process; do not horizontally scale this feature without redesigning its private payload handling and worker coordination. A server restart interrupts a running batch and does not retry it; the user must check the Google Form before preparing another batch because the in-flight response may already have been accepted. The batch stops if the form's question structure changes, a response cannot be confirmed, or sign-in, CAPTCHA, consent, signature, payment or unsupported controls appear. It never works around those conditions.

#### Authorized protected fields

Public forms may expose sign-in, CAPTCHA, MFA, payment, signature, consent, file-upload or verification fields. Individual form sessions detect these categories and require explicit per-category authorization plus a separate confirmation that the user completed them. SiftLine does not solve CAPTCHA challenges, collect account secrets or card details, bypass MFA, apply signatures, give consent, or upload files. After authorization and manual completion, the remaining supported fields can be filled, and submission remains a separate confirmation.

## Important boundaries

“Any form” is the product goal, not a guarantee that every website will work. This version does not bypass or automate:

- Sign-in gates, private organisation portals, passwords or one-time codes.
- CAPTCHA, bot challenges, MFA, access controls or other site security.
- Payment-card fields, banking authorisations or signature/consent checkboxes.
- File-upload controls inside destination forms.
- Canvas-rendered forms, unusual custom widgets, unsupported shadow-DOM controls or pages that require site-specific interaction logic.
- Forms whose owner or platform prohibits automated completion.

For other websites, support depends on the actual markup, controls, page flow and destination policies. Test each important destination before selling support for it. Users remain responsible for the accuracy of answers and for confirming that a submission is appropriate.

Form filling runs only while the SiftLine server and its browser session are available and the destination page can be reached. Closing the user's tab does not make an offline destination accessible, and a stopped server cannot continue work. Individual form runs require a separate confirmation before submission. A batch requires a separate explicit confirmation after its complete record preview; that confirmation does not authorize future batches.

## Requirements

- **Node.js 22.23.4 or later** (required by the selected `officeparser` version for the patched Brotli runtime).
- npm.
- Chromium installed through Playwright.
- An OpenAI-compatible AI provider key for AI-assisted document extraction and semantic question matching. Without an AI key, basic local matching is available but extraction and suggestions are more limited.
- A Flutterwave merchant account with approved credentials before collecting live payments.

## Run locally

1. Extract the project into a folder.
2. Open a terminal in that folder.
3. Install dependencies:

   ```bash
   npm install
   npx playwright install chromium
   ```

4. Copy `.env.example` to `.env`.
5. Set a long, unique `SESSION_SECRET` and configure an AI provider. Example Gemini Developer API settings:

   ```env
   AI_API_KEY=your_real_key
   AI_BASE_URL=https://generativelanguage.googleapis.com/v1beta/openai/
   AI_MODEL=gemini-3.5-flash-lite
   ```

6. Choose the OCR language (English by default):

   ```env
   OCR_LANGUAGE=eng
   ```

7. Start the application:

   ```bash
   npm start
   ```

8. Open `http://localhost:3000` to view the public landing page, then choose **Get started** to open the workspace at `/app` and create an account.

Keep `BROWSER_HEADLESS=true` on a hosted server. Setting it to `false` displays Chromium on the local machine running the app; it does not display the server's browser on a customer's device.

## User workflow

1. Create an account.
2. Upload one or more source documents or images.
3. Let SiftLine extract profile information and supporting evidence.
4. Review and correct the Data Vault.
5. Paste a public HTTPS form URL.
6. Review the fields, suggested answers, confidence indicators and source notes.
7. Edit or approve suggestions, then choose **Fill this page**.
8. Review values on the destination page. A detected next page is presented for another review.
9. Submit only after an explicit confirmation.

SiftLine attempts to remove original uploads after processing; application-named orphaned files in `TEMP_DIR` are swept at startup. Extracted profile values and evidence snippets remain in the user's profile until edited or deleted. The project does not retain original files as a retrievable document archive.

### Sign-in and account recovery

Email/password sign-in remains available. Google sign-in requires `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`; register `${APP_URL}/api/auth/google/callback` as the OAuth redirect URI in the Google Cloud project. The flow requests only OpenID identity, email and basic profile, uses state plus PKCE, and accepts only a verified Google email.

Password reset requires a Resend API key and a verified sender configured as `RESEND_API_KEY` and `EMAIL_FROM`. Links contain a one-time random token in the URL fragment, expire after 30 minutes, and are stored only as a hash. Successful password changes revoke active sessions. Requests use a generic response to avoid confirming whether an email belongs to an account. If email delivery isn't configured, the UI explains that recovery is unavailable; losing access to the registered email still requires administrator assistance.

Neither social sign-in nor password reset is active in a deployment without its credentials. The app does not claim that a reset email was delivered when the mail provider is unavailable.

### Optional open-ended answer drafts

When an AI provider is configured, supported open-ended textarea questions can offer a **Draft from saved facts** action. The question and a bounded subset of professional summary, skills, education, experience and matching evidence are sent to the configured AI provider. Contact details and arbitrary additional profile fields are excluded from this request. Drafts may be unavailable when the profile does not support a truthful answer, especially for personal motivations or preferences the user has not recorded. Every draft must be checked and edited by the user; it is not inserted into the destination form until the user separately chooses to fill the reviewed page.

## Architecture

- Node.js and Express API.
- SQLite accounts, profile, usage, payment records and a persistent single-worker document task queue for the MVP.
- Playwright Chromium browser automation.
- `officeparser` for office, open-document, PDF and text extraction.
- Tesseract.js OCR for images and scanned document content.
- Configurable OpenAI-compatible chat completions for profile extraction and question mapping.
- Flutterwave hosted checkout and server-side transaction verification.

## Security and deployment notes

- Browser navigation is restricted to HTTPS public hosts. Localhost, private and reserved IP destinations are blocked by URL/DNS checks.
- **Add network-level egress firewall rules in production** to deny private, loopback, link-local and cloud metadata ranges. Application-level DNS checks are one defence, not a complete SSRF boundary against every DNS-rebinding or infrastructure configuration.
- The form browser is operated by the server. Do not promise authenticated personal website support in this build.
- Uploaded documents are untrusted data. The AI prompts instruct the model not to follow instructions embedded in documents, but prompt instructions are not a security boundary. Keep extracted values reviewable.
- Keep `data/` and `tmp/` outside the public web root; encrypt disks and backups; use HTTPS; restrict file-system permissions; and do not expose database files.
- The current SQLite database is not application-level encrypted. Migrate to managed PostgreSQL and add field-level encryption before operating at larger scale with sensitive records.
- The browser agent may interact with third-party websites. Respect their terms, robots and acceptable-use rules. Do not use automation to bypass site protections.
- Review the selected parser and AI providers' data-processing, retention, licensing and commercial-use terms before onboarding customers.
- The AI provider receives form question text and the limited profile context described above when a user explicitly requests an open-ended draft. Do not enable this feature without disclosing the provider's handling and retention practices to users.

## Validation

Run the backend syntax check and isolated background-processing integration test with:

```bash
npm run check
npm test
```

The integration test starts a temporary server and database, then checks successful processing, safe failure reporting, profile concurrency protection, and account-level task isolation.

## Commercial model represented in the project

- Free: 5 form runs per month.
- Pro: 200 form runs per month and a configurable 30-day purchase.
- Business: a displayed future/custom plan; multi-seat workspaces are not implemented yet.

Flutterwave checkout is configured through `.env`. The server verifies transaction reference, amount, currency and status, then grants 30 days of Pro access. Renewal is manual in this build; automatic recurring billing is not enabled.

## Important launch work still required

- Add integration tests against a test matrix of public forms from different vendors and layouts.
- Replace the single-instance SQLite queue with shared storage and worker backpressure before multi-instance hosting; add per-user concurrency limits and queue monitoring.
- Add stronger upload malware scanning and server-level egress controls.
- Add email verification, password reset, MFA and account recovery.
- Build and review a least-privilege browser extension only after account verification and extension authentication are implemented. The current background queue processes uploaded documents only; it does not operate browser tabs.
- Add managed PostgreSQL, encrypted storage and tested backups.
- Publish privacy policy, terms, retention/deletion policy and support contact.
- Complete Flutterwave merchant approval and payment tests.
- Verify the brand name, domain and trademark before public launch.

## Original project and license

The supplied starter project included an MIT license attributed to its original author. The license file is retained in this package. Review that file and the source provenance before making any exclusive-ownership claim; preserve required notices when distributing derivative work.
