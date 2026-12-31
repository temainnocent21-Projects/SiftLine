'use strict';

const session = require('express-session');

const ALLOWED_TABLES = new Set(['sessions', 'founder_sessions']);

class PostgresSessionStore extends session.Store {
  constructor(pool, options = {}) {
    super();
    if (!pool || typeof pool.query !== 'function') throw new TypeError('A PostgreSQL pool with query() is required.');
    const table = options.table || 'sessions';
    if (!ALLOWED_TABLES.has(table)) throw new TypeError('Unsupported PostgreSQL session table.');
    this.pool = pool;
    this.table = table;
    this.defaultTtlMs = Number.isSafeInteger(options.defaultTtlMs) && options.defaultTtlMs > 0
      ? options.defaultTtlMs : 24 * 60 * 60 * 1000;
  }

  get(sid, callback) {
    const done = typeof callback === 'function' ? callback : () => {};
    this.pool.query(
      `SELECT sess FROM ${this.table} WHERE sid = $1 AND expire > $2`,
      [sid, Date.now()]
    ).then(async (result) => {
      if (!result.rows.length) {
        await this.pool.query(`DELETE FROM ${this.table} WHERE sid = $1 AND expire <= $2`, [sid, Date.now()]);
        return done(null, null);
      }
      try {
        const sess = JSON.parse(result.rows[0].sess);
        // JSON serialization turns Date values into ISO strings. Restore the
        // express-session cookie expiry type before returning the session.
        if (sess.cookie && typeof sess.cookie.expires === 'string') {
          const expires = new Date(sess.cookie.expires);
          if (Number.isNaN(expires.getTime())) throw new TypeError('Stored session expiry is invalid.');
          sess.cookie.expires = expires;
        }
        done(null, sess);
      } catch (error) { done(error); }
    }).catch(done);
  }

  set(sid, sess, callback) {
    const done = typeof callback === 'function' ? callback : () => {};
    const expiresAt = sess.cookie && sess.cookie.expires
      ? new Date(sess.cookie.expires).getTime() : Date.now() + this.defaultTtlMs;
    if (!Number.isFinite(expiresAt)) return done(new TypeError('Session expiry is invalid.'));
    this.pool.query(
      `INSERT INTO ${this.table} (sid, sess, expire) VALUES ($1, $2, $3)
       ON CONFLICT (sid) DO UPDATE SET sess = EXCLUDED.sess, expire = EXCLUDED.expire`,
      [sid, JSON.stringify(sess), Math.trunc(expiresAt)]
    ).then(() => done(null)).catch(done);
  }

  destroy(sid, callback) {
    const done = typeof callback === 'function' ? callback : () => {};
    this.pool.query(`DELETE FROM ${this.table} WHERE sid = $1`, [sid])
      .then(() => done(null)).catch(done);
  }

  touch(sid, sess, callback) {
    this.set(sid, sess, callback);
  }

  async pruneExpired() {
    const result = await this.pool.query(`DELETE FROM ${this.table} WHERE expire <= $1`, [Date.now()]);
    return result.rowCount;
  }
}

module.exports = PostgresSessionStore;
