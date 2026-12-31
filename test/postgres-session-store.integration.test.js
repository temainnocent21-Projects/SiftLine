'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { Pool } = require('pg');
const PostgresSessionStore = require('../lib/postgres-session-store');

const enabled = process.env.SIFTL_RUN_POSTGRES_INTEGRATION === '1' && Boolean(process.env.DATABASE_URL);

function invoke(store, method, ...args) {
  return new Promise((resolve, reject) => {
    store[method](...args, (error, value) => error ? reject(error) : resolve(value));
  });
}

test('PostgreSQL persists and expires user and founder sessions', { skip: !enabled }, async () => {
  const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: process.env.PGSSL === 'false' ? false : { rejectUnauthorized: process.env.PGSSL_REJECT_UNAUTHORIZED !== 'false' },
    application_name: 'siftline-session-integration-test'
  });
  const sid = 'siftline-test-' + crypto.randomUUID();
  const founderSid = 'siftline-test-founder-' + crypto.randomUUID();
  try {
    const userStore = new PostgresSessionStore(pool, { table: 'sessions' });
    const founderStore = new PostgresSessionStore(pool, { table: 'founder_sessions' });
    const userSession = { userId: 'integration-user', cookie: { expires: new Date(Date.now() + 60000) } };
    const founderSession = { founderId: 'integration-founder', cookie: { expires: new Date(Date.now() + 60000) } };

    await invoke(userStore, 'set', sid, userSession);
    await invoke(founderStore, 'set', founderSid, founderSession);
    assert.deepEqual(await invoke(userStore, 'get', sid), userSession);
    assert.deepEqual(await invoke(founderStore, 'get', founderSid), founderSession);

    await invoke(userStore, 'touch', sid, { userId: 'integration-user', cookie: { expires: new Date(Date.now() + 120000) } });
    const expiry = await pool.query('SELECT expire FROM sessions WHERE sid = $1', [sid]);
    assert.ok(Number(expiry.rows[0].expire) > Date.now() + 60000);

    await invoke(userStore, 'set', sid + '-expired', { cookie: { expires: new Date(Date.now() - 1000) } });
    assert.equal(await invoke(userStore, 'get', sid + '-expired'), null);

    await invoke(userStore, 'destroy', sid);
    await invoke(founderStore, 'destroy', founderSid);
    assert.equal(await invoke(userStore, 'get', sid), null);
    assert.equal(await invoke(founderStore, 'get', founderSid), null);
  } finally {
    await pool.query('DELETE FROM sessions WHERE sid LIKE $1', ['siftline-test-%']).catch(() => {});
    await pool.query('DELETE FROM founder_sessions WHERE sid LIKE $1', ['siftline-test-founder-%']).catch(() => {});
    await pool.end();
  }
});
