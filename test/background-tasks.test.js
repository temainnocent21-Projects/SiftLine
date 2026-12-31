'use strict';

const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');
const { once } = require('node:events');
const Database = require('better-sqlite3');
const test = require('node:test');

const projectRoot = path.resolve(__dirname, '..');

async function reservePort() {
  const server = net.createServer();
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const { port } = server.address();
  await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  return port;
}

function wait(milliseconds) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

test('document processing persists in the background and stays scoped to its account', { timeout: 30000 }, async (t) => {
  const testRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'siftline-background-test-'));
  const port = await reservePort();
  const baseUrl = `http://127.0.0.1:${port}`;
  const dataDir = path.join(testRoot, 'data');
  const tempDir = path.join(testRoot, 'tmp');
  const dbPath = path.join(dataDir, 'siftline-test.sqlite');
  const serverEnv = {
    ...process.env,
    NODE_ENV: 'test',
    PORT: String(port),
    APP_URL: baseUrl,
    DATA_DIR: dataDir,
    TEMP_DIR: tempDir,
    DB_PATH: dbPath,
    SESSION_SECRET: 'test-only-session-secret-never-use-in-production',
    AI_API_KEY: '',
    OPENAI_API_KEY: '',
    GEMINI_API_KEY: '',
    FLW_SECRET_KEY: '',
    FLW_WEBHOOK_SECRET_HASH: '',
    GOOGLE_CLIENT_ID: '',
    GOOGLE_CLIENT_SECRET: '',
    RESEND_API_KEY: '',
    EMAIL_FROM: '',
  };
  let child;
  let serverError = '';
  function startServer() {
    child = spawn(process.execPath, [path.join(projectRoot, 'server.js')], {
      cwd: projectRoot,
      env: serverEnv,
      stdio: ['ignore', 'ignore', 'pipe'],
    });
    child.stderr.setEncoding('utf8');
    child.stderr.on('data', (chunk) => { serverError += chunk; });
  }
  async function stopServer() {
    if (!child || child.exitCode !== null) return;
    const exited = once(child, 'exit');
    child.kill();
    await Promise.race([exited, wait(3000)]);
    if (child.exitCode === null) {
      child.kill('SIGKILL');
      await Promise.race([exited, wait(1000)]);
    }
  }

  async function waitForReady() {
    for (let attempt = 0; attempt < 100; attempt++) {
      if (child.exitCode !== null) throw new Error(`Test server exited early: ${serverError}`);
      try {
        const response = await fetch(`${baseUrl}/health`);
        if (response.ok) return;
      } catch {}
      await wait(100);
    }
    throw new Error(`Test server did not start: ${serverError}`);
  }

  async function register(email) {
    const tokenResponse = await fetch(`${baseUrl}/api/csrf-token`);
    const tokenData = await tokenResponse.json();
    const csrfCookie = tokenResponse.headers.get('set-cookie').split(';')[0];
    const response = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: csrfCookie, 'X-CSRF-Token': tokenData.csrfToken },
      body: JSON.stringify({ name: 'Jordan Sample', email, password: 'background-test-password' }),
    });
    assert.equal(response.status, 200);
    return { cookie: response.headers.get('set-cookie').split(';')[0], userId: (await response.json()).user.id };
  }

  async function api(cookie, route, options = {}) {
    const method = String(options.method || 'GET').toUpperCase();
    let csrfHeaders = {};
    let requestCookie = cookie;
    if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) {
      const tokenResponse = await fetch(`${baseUrl}/api/csrf-token`, { headers: cookie ? { Cookie: cookie } : {} });
      const tokenData = await tokenResponse.json();
      csrfHeaders['X-CSRF-Token'] = tokenData.csrfToken;
      if (!requestCookie) requestCookie = tokenResponse.headers.get('set-cookie').split(';')[0];
    }
    const response = await fetch(`${baseUrl}${route}`, {
      ...options,
      headers: { ...(options.headers || {}), ...csrfHeaders, ...(requestCookie ? { Cookie: requestCookie } : {}) },
    });
    return { response, data: await response.json() };
  }

  async function queueTextDocument(cookie, name, contents) {
    const form = new FormData();
    form.append('files', new Blob([contents], { type: 'text/plain' }), name);
    return api(cookie, '/api/documents/queue', { method: 'POST', body: form });
  }

  async function waitForTask(cookie, taskId) {
    for (let attempt = 0; attempt < 150; attempt++) {
      const { response, data } = await api(cookie, '/api/background-tasks');
      assert.equal(response.status, 200);
      const task = data.tasks.find((candidate) => candidate.id === taskId);
      if (task && ['completed', 'failed'].includes(task.status)) return task;
      await wait(100);
    }
    throw new Error('Background task did not reach a terminal state.');
  }

  t.after(async () => {
    await stopServer();
    fs.rmSync(testRoot, { recursive: true, force: true });
  });

  startServer();
  await waitForReady();
  const anonymous = await fetch(`${baseUrl}/api/background-tasks`);
  assert.equal(anonymous.status, 401);
  const authOptions = await api('', '/api/auth/options');
  assert.equal(authOptions.response.status, 200);
  assert.equal(authOptions.data.googleConfigured, false);
  assert.equal(authOptions.data.passwordResetConfigured, false);
  const googleSetup = await fetch(`${baseUrl}/api/auth/google`);
  assert.equal(googleSetup.status, 503);
  const invalidGoogleCallback = await fetch(`${baseUrl}/api/auth/google/callback?state=forged&code=unused`, { redirect: 'manual' });
  assert.equal(invalidGoogleCallback.status, 302);
  assert.match(invalidGoogleCallback.headers.get('location'), /oauth_error=invalid_state/);
  const resetSetup = await api('', '/api/auth/forgot-password', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'person@example.test' }),
  });
  assert.equal(resetSetup.response.status, 503);

  const crossOriginMutation = await fetch(`${baseUrl}/api/auth/forgot-password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: 'https://attacker.example' },
    body: JSON.stringify({ email: 'person@example.test' }),
  });
  assert.equal(crossOriginMutation.status, 403);
  assert.equal((await crossOriginMutation.json()).code, 'ORIGIN_NOT_ALLOWED');
  const sameOriginToken = await fetch(`${baseUrl}/api/csrf-token`);
  const sameOriginTokenData = await sameOriginToken.json();
  const sameOriginCookie = sameOriginToken.headers.get('set-cookie').split(';')[0];
  const missingCsrf = await fetch(`${baseUrl}/api/auth/forgot-password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: baseUrl, Cookie: sameOriginCookie },
    body: JSON.stringify({ email: 'person@example.test' }),
  });
  assert.equal(missingCsrf.status, 403);
  assert.equal((await missingCsrf.json()).code, 'CSRF_TOKEN_INVALID');
  const sameOriginMutation = await fetch(`${baseUrl}/api/auth/forgot-password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: baseUrl, Cookie: sameOriginCookie, 'X-CSRF-Token': sameOriginTokenData.csrfToken },
    body: JSON.stringify({ email: 'person@example.test' }),
  });
  assert.equal(sameOriginMutation.status, 503); // passed origin and CSRF checks; email provider is intentionally unconfigured
  const invalidReset = await api('', '/api/auth/reset-password', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token: 'a'.repeat(64), password: 'valid-reset-password', confirmPassword: 'valid-reset-password' }),
  });
  assert.equal(invalidReset.response.status, 400);

  const owner = await register(`owner-${Date.now()}@example.test`);
  const ownerCookie = owner.cookie;
  const anonymousProgress = await api('', '/api/forms/progress/missing');
  assert.equal(anonymousProgress.response.status, 401);
  const anonymousBatchList = await api('', '/api/form-batches');
  assert.equal(anonymousBatchList.response.status, 401);
  const invalidBatchCsv = await api(ownerCookie, '/api/form-batches/prepare', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url: 'https://docs.google.com/forms/d/e/test/viewform', csvText: 'Name,Status\nJordan,Ready\nJordan,Ready\n' }),
  });
  assert.equal(invalidBatchCsv.response.status, 400);
  assert.match(invalidBatchCsv.data.error, /Duplicate CSV rows/);
  const oversizedBatchCsv = ['Name,Status', ...Array.from({ length: 501 }, (_, index) => `Person ${index},Ready`)].join('\n');
  const oversizedBatch = await api(ownerCookie, '/api/form-batches/prepare', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url: 'https://docs.google.com/forms/d/e/test/viewform', csvText: oversizedBatchCsv }),
  });
  assert.equal(oversizedBatch.response.status, 400);
  assert.match(oversizedBatch.data.error, /at most 500 records/);
  const beyondFreeQuotaCsv = ['Name,Status', ...Array.from({ length: 6 }, (_, index) => `Report ${index},Ready`)].join('\n');
  const beyondFreeQuota = await api(ownerCookie, '/api/form-batches/prepare', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url: 'https://docs.google.com/forms/d/e/test/viewform', csvText: beyondFreeQuotaCsv }),
  });
  assert.equal(beyondFreeQuota.response.status, 402);
  assert.match(beyondFreeQuota.data.error, /5 form runs remaining/);
  const expiredProgress = await api(ownerCookie, '/api/forms/progress/missing');
  assert.equal(expiredProgress.response.status, 404);
  const missingBatch = await api(ownerCookie, '/api/form-batches/missing');
  assert.equal(missingBatch.response.status, 404);
  const anonymousDraft = await fetch(`${baseUrl}/api/forms/draft-answer`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ jobId: 'missing', questionId: 'missing' }),
  });
  assert.equal(anonymousDraft.status, 401);
  const expiredDraft = await api(ownerCookie, '/api/forms/draft-answer', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ jobId: 'missing', questionId: 'missing' }),
  });
  assert.equal(expiredDraft.response.status, 404);
  const account = await api(ownerCookie, '/api/me');
  assert.equal(account.data.aiConfigured, false);

  const initialProfile = await api(ownerCookie, '/api/profile');
  assert.equal(initialProfile.response.status, 200);
  const upload = await queueTextDocument(ownerCookie, 'profile.txt', 'Jordan Sample\njordan@example.test');
  assert.equal(upload.response.status, 202);

  const completed = await waitForTask(ownerCookie, upload.data.task.id);
  assert.equal(completed.status, 'completed');
  assert.equal(completed.extractionMode, 'basic');
  assert.equal(Object.prototype.hasOwnProperty.call(completed, 'payloadJson'), false);

  const saved = await api(ownerCookie, '/api/profile');
  assert.equal(saved.data.profile.fullName, 'Jordan Sample');
  assert.equal(saved.data.profile.email, 'jordan@example.test');
  assert.equal(saved.data.documents.length, 1);
  assert.ok(saved.data.updatedAt);
  const autoEvidence = await api(ownerCookie, '/api/intelligence/evidence');
  assert.equal(autoEvidence.response.status, 200);
  assert.ok(autoEvidence.data.entries.some((entry) => entry.field_path === 'email' && entry.value_text === 'jordan@example.test'));
  assert.ok(autoEvidence.data.entries.every((entry) => entry.document_id && entry.source_filename === 'profile.txt'));
  assert.ok(autoEvidence.data.entries.every((entry) => entry.source_excerpt && 'Jordan Sample jordan@example.test'.toLowerCase().includes(entry.source_excerpt.replace(/\\s+/g, ' ').trim().toLowerCase())));

  const withSkill = await api(ownerCookie, '/api/profile', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ profile: { ...saved.data.profile, skills: ['Field validation'] }, updatedAt: saved.data.updatedAt }),
  });
  assert.equal(withSkill.response.status, 200);
  const clearedSkills = await api(ownerCookie, '/api/profile', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ profile: { ...withSkill.data.profile, skills: [] }, updatedAt: withSkill.data.updatedAt }),
  });
  assert.equal(clearedSkills.response.status, 200);
  assert.deepEqual(clearedSkills.data.profile.skills, []);

  const staleWrite = await api(ownerCookie, '/api/profile', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ profile: { ...initialProfile.data.profile, fullName: 'Stale overwrite' }, updatedAt: initialProfile.data.updatedAt }),
  });
  assert.equal(staleWrite.response.status, 409);

  const failedUpload = await queueTextDocument(ownerCookie, 'empty.txt', '');
  assert.equal(failedUpload.response.status, 202);
  const failed = await waitForTask(ownerCookie, failedUpload.data.task.id);
  assert.equal(failed.status, 'failed');
  assert.equal(failed.errorCode, 'document_processing_failed');
  assert.deepEqual(fs.readdirSync(path.join(testRoot, 'tmp')), []);

  const other = await register(`other-${Date.now()}@example.test`);
  const otherCookie = other.cookie;
  const otherTasks = await api(otherCookie, '/api/background-tasks');
  assert.equal(otherTasks.response.status, 200);
  assert.deepEqual(otherTasks.data.tasks, []);

  const anonymousExport = await fetch(`${baseUrl}/api/account/export`);
  assert.equal(anonymousExport.status, 401);
  const anonymousTemplates = await fetch(`${baseUrl}/api/form-templates`);
  assert.equal(anonymousTemplates.status, 401);
  const invalidTemplate = await api(ownerCookie, '/api/form-templates', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ jobId: 'missing', name: 'Test workflow', category: 'Personal' }),
  });
  assert.equal(invalidTemplate.response.status, 404);

  const workflowId = crypto.randomUUID();
  const workflowTimestamp = new Date().toISOString();
  const seedDb = new Database(dbPath);
  seedDb.prepare(`INSERT INTO form_templates(id,user_id,name,category,url,title,schema_fingerprint,created_at,updated_at)
    VALUES(?,?,'Monthly report','Business','https://example.com/public-form','Example form',?,?,?)`)
    .run(workflowId, owner.userId, 'a'.repeat(64), workflowTimestamp, workflowTimestamp);
  seedDb.close();
  const ownerTemplates = await api(ownerCookie, '/api/form-templates');
  assert.equal(ownerTemplates.response.status, 200);
  assert.equal(ownerTemplates.data.templates.length, 1);
  assert.equal(ownerTemplates.data.templates[0].url, 'https://example.com/public-form');
  const otherTemplates = await api(otherCookie, '/api/form-templates');
  assert.deepEqual(otherTemplates.data.templates, []);
  const otherExport = await api(otherCookie, '/api/account/export');
  assert.equal(otherExport.data.documents.length, 0);
  assert.deepEqual(otherExport.data.savedWorkflows, []);

  const evidenceId = crypto.randomUUID();
  const evidenceDocId = crypto.randomUUID();
  const evidenceDb = new Database(dbPath);
  evidenceDb.prepare('INSERT INTO documents(id,user_id,filename,file_type,file_size,created_at) VALUES(?,?,?,?,?,?)')
    .run(evidenceDocId, owner.userId, 'resume.txt', '.txt', 120, new Date().toISOString());
  evidenceDb.close();
  const evidenceCreate = await api(ownerCookie, '/api/intelligence/evidence', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ fieldPath: 'experience.role', value: 'Software Developer', documentId: evidenceDocId, sourceExcerpt: 'Software Developer at Example', confidence: 0.92 }),
  });
  assert.equal(evidenceCreate.response.status, 201);
  assert.equal(evidenceCreate.data.entry.reviewStatus, 'unreviewed');
  const evidenceList = await api(ownerCookie, '/api/intelligence/evidence');
  assert.equal(evidenceList.response.status, 200);
  const evidenceForDoc = evidenceList.data.entries.filter((entry) => entry.document_id === evidenceDocId);
  assert.equal(evidenceForDoc.length, 1);
  assert.equal(evidenceForDoc[0].source_filename, 'resume.txt');
  const conflictingEvidence = await api(ownerCookie, '/api/intelligence/evidence', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ fieldPath: 'experience.role', value: 'Product Engineer', documentId: evidenceDocId, sourceExcerpt: 'Product Engineer at Example', confidence: 0.81 }),
  });
  assert.equal(conflictingEvidence.response.status, 201);
  const withConflict = await api(ownerCookie, '/api/intelligence/evidence');
  assert.ok(withConflict.data.conflicts.some((item) => item.fieldPath === 'experience.role' && item.distinctValues >= 2));
  const evidenceReview = await api(ownerCookie, `/api/intelligence/evidence/${evidenceCreate.data.entry.id}/review`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status: 'verified' }),
  });
  assert.equal(evidenceReview.response.status, 200);
  assert.equal(evidenceReview.data.reviewStatus, 'verified');
  const otherEvidence = await api(otherCookie, '/api/intelligence/evidence');
  assert.equal(otherEvidence.response.status, 200);
  assert.deepEqual(otherEvidence.data.entries, []);
  const invalidEvidence = await api(ownerCookie, '/api/intelligence/evidence', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ fieldPath: 'x', value: 'y', confidence: 2 }),
  });
  assert.equal(invalidEvidence.response.status, 400);
  const foreignDocumentEvidence = await api(otherCookie, '/api/intelligence/evidence', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ fieldPath: 'x', value: 'y', documentId: evidenceDocId }),
  });
  assert.equal(foreignDocumentEvidence.response.status, 404);

  const reportId = crypto.randomUUID();
  const reportTimestamp = new Date().toISOString();
  const reportDb = new Database(dbPath);
  reportDb.prepare('INSERT INTO submission_reports(id,user_id,job_id,destination,report_json,created_at) VALUES(?,?,?,?,?,?)')
    .run(reportId, owner.userId, 'completed-job', 'https://example.com/application', JSON.stringify({
      outcome: 'confirmed', actionSent: true, confirmationDetected: true, adapter: 'web', submittedAt: reportTimestamp,
    }), reportTimestamp);
  reportDb.close();
  const ownerReports = await api(ownerCookie, '/api/intelligence/reports');
  assert.equal(ownerReports.response.status, 200);
  assert.equal(ownerReports.response.headers.get('cache-control'), 'no-store');
  assert.equal(ownerReports.data.reports.length, 1);
  assert.equal(ownerReports.data.reports[0].id, reportId);
  assert.equal(ownerReports.data.reports[0].report.outcome, 'confirmed');
  const otherReports = await api(otherCookie, '/api/intelligence/reports');
  assert.equal(otherReports.response.status, 200);
  assert.deepEqual(otherReports.data.reports, []);

  const crossAccountDelete = await api(otherCookie, `/api/form-templates/${workflowId}`, { method: 'DELETE' });
  assert.equal(crossAccountDelete.response.status, 404);
  const useWorkflow = await api(ownerCookie, `/api/form-templates/${workflowId}/use`, { method: 'POST', body: JSON.stringify({}) });
  assert.equal(useWorkflow.response.status, 200);
  assert.equal(useWorkflow.data.template.schemaFingerprint, 'a'.repeat(64));
  const ownerExport = await api(ownerCookie, '/api/account/export');
  assert.equal(ownerExport.response.status, 200);
  assert.match(ownerExport.response.headers.get('content-disposition'), /siftline-data-export\.json/);
  assert.equal(ownerExport.response.headers.get('cache-control'), 'no-store');
  assert.equal(ownerExport.data.schemaVersion, 1);
  assert.equal(ownerExport.data.savedWorkflows.length, 1);
  assert.equal(ownerExport.data.documents.length, 2);
  assert.equal(Object.prototype.hasOwnProperty.call(ownerExport.data.account, 'password_hash'), false);
  assert.equal(Object.prototype.hasOwnProperty.call(ownerExport.data, 'sessions'), false);
  assert.equal(JSON.stringify(ownerExport.data).includes('background-test-password'), false);
  const deletedWorkflow = await api(ownerCookie, `/api/form-templates/${workflowId}`, { method: 'DELETE' });
  assert.equal(deletedWorkflow.response.status, 200);
  const templatesAfterDelete = await api(ownerCookie, '/api/form-templates');
  assert.deepEqual(templatesAfterDelete.data.templates, []);

  const activity = await api(ownerCookie, '/api/activity');
  assert.ok(activity.data.events.some((event) => event.event_type === 'document_upload'));

  await stopServer();
  const recoveryFile = path.join(tempDir, `${crypto.randomUUID()}.txt`);
  fs.writeFileSync(recoveryFile, 'Recovered Facts\n+256 701 234567\nrecovered@example.org');
  const recoveryTaskId = crypto.randomUUID();
  const recoveryDb = new Database(dbPath);
  const timestamp = new Date().toISOString();
  recoveryDb.prepare(`INSERT INTO background_tasks(id,user_id,task_type,status,progress,item_count,payload_json,created_at,updated_at)
    VALUES(?,?,'document_import','processing',45,1,?,?,?)`)
    .run(recoveryTaskId, owner.userId, JSON.stringify([{ path: recoveryFile, name: 'recovery.txt', size: fs.statSync(recoveryFile).size }]), timestamp, timestamp);
  recoveryDb.close();

  startServer();
  await waitForReady();
  const recovered = await waitForTask(ownerCookie, recoveryTaskId);
  assert.equal(recovered.status, 'completed');
  const recoveredProfile = await api(ownerCookie, '/api/profile');
  assert.equal(recoveredProfile.data.profile.email, 'jordan@example.test');
  assert.equal(recoveredProfile.data.profile.phone, '+256 701 234567');
  assert.equal(recoveredProfile.data.documents.length, 3);
  const recoveredExport = await api(ownerCookie, '/api/account/export');
  assert.equal(recoveredExport.data.documents.length, 3);
  assert.equal(recoveredExport.data.backgroundTasks.length, 3);
  assert.equal(Object.prototype.hasOwnProperty.call(recoveredExport.data.backgroundTasks[0], 'payload_json'), false);
});
