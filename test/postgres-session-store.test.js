'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const PostgresSessionStore = require('../lib/postgres-session-store');

function fakePool() {
  const rows = new Map();
  const calls = [];
  return {
    rows,
    calls,
    async query(sql, values) {
      calls.push({ sql, values });
      if (sql.startsWith('INSERT INTO')) {
        rows.set(values[0], { sess: values[1], expire: values[2] });
        return { rowCount: 1, rows: [] };
      }
      if (sql.startsWith('SELECT sess')) {
        const row = rows.get(values[0]);
        return { rowCount: row && row.expire > values[1] ? 1 : 0, rows: row && row.expire > values[1] ? [{ sess: row.sess }] : [] };
      }
      if (sql.startsWith('DELETE')) {
        if (sql.includes('expire <= $2')) {
          const row = rows.get(values[0]);
          if (row && row.expire <= values[1]) rows.delete(values[0]);
          return { rowCount: 1, rows: [] };
        }
        if (sql.includes('expire <= $1')) {
          let count = 0;
          for (const [key, row] of rows) if (row.expire <= values[0]) { rows.delete(key); count++; }
          return { rowCount: count, rows: [] };
        }
        const existed = rows.delete(values[0]);
        return { rowCount: existed ? 1 : 0, rows: [] };
      }
      throw new Error('Unexpected SQL: ' + sql);
    }
  };
}

function invoke(store, method, ...args) {
  return new Promise((resolve, reject) => {
    store[method](...args, (error, value) => error ? reject(error) : resolve(value));
  });
}

test('PostgreSQL session store persists, retrieves and destroys sessions', async () => {
  const pool = fakePool();
  const store = new PostgresSessionStore(pool);
  const sess = { userId: 'user-1', cookie: { expires: new Date(Date.now() + 60000) } };
  await invoke(store, 'set', 'sid-1', sess);
  assert.deepEqual(await invoke(store, 'get', 'sid-1'), sess);
  await invoke(store, 'destroy', 'sid-1');
  assert.equal(await invoke(store, 'get', 'sid-1'), null);
});

test('expired sessions are not returned and are deleted', async () => {
  const pool = fakePool();
  const store = new PostgresSessionStore(pool);
  pool.rows.set('expired', { sess: JSON.stringify({ userId: 'old' }), expire: Date.now() - 1 });
  assert.equal(await invoke(store, 'get', 'expired'), null);
  assert.equal(pool.rows.has('expired'), false);
});

test('touch refreshes the expiry and cleanup prunes expired rows', async () => {
  const pool = fakePool();
  const store = new PostgresSessionStore(pool);
  await invoke(store, 'set', 'sid-2', { cookie: { expires: new Date(Date.now() + 60000) } });
  await invoke(store, 'touch', 'sid-2', { cookie: { expires: new Date(Date.now() + 120000) } });
  assert.ok(pool.rows.get('sid-2').expire > Date.now() + 60000);
  pool.rows.set('old', { sess: '{}', expire: Date.now() - 1 });
  assert.equal(await store.pruneExpired(), 1);
  assert.equal(pool.rows.has('old'), false);
});

test('only the two known session tables can be selected', () => {
  assert.throws(() => new PostgresSessionStore(fakePool(), { table: 'users' }), /Unsupported/);
  assert.throws(() => new PostgresSessionStore(null), /pool/);
});
