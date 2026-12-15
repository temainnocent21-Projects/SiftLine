'use strict';

require('dotenv').config();
const fs = require('fs');
const path = require('path');
const Database = require('better-sqlite3');

const dbPath = path.resolve(process.env.DB_PATH || path.join(process.cwd(), 'data', 'formbot.sqlite'));
const backupDir = path.resolve(process.env.BACKUP_DIR || path.join(process.cwd(), 'backups'));
fs.mkdirSync(backupDir, { recursive: true, mode: 0o700 });
const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const backupPath = path.join(backupDir, `siftline-${stamp}.sqlite`);
(async () => {
  const db = new Database(dbPath, { readonly: true });
  try {
    await db.backup(backupPath);
    console.log(`Backup created: ${backupPath}`);
  } finally {
    db.close();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
