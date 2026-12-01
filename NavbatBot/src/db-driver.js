// Node.js drayveri (node:sqlite). Cloudflare build'da db-driver-cf.js bilan almashtiriladi (wrangler alias).
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { config } from './config.js';

export function makeDriver() {
  for (const d of [path.dirname(config.dbPath), config.uploadDir, config.backupDir]) fs.mkdirSync(d, { recursive: true });
  const raw = new DatabaseSync(config.dbPath);
  raw.exec('PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;');
  return {
    get: (q, a) => raw.prepare(q).get(...a),
    all: (q, a) => raw.prepare(q).all(...a),
    run: (q, a) => raw.prepare(q).run(...a),
    exec: (q) => raw.exec(q),
    tx(fn) {
      raw.exec('BEGIN IMMEDIATE');
      try { const r = fn(); raw.exec('COMMIT'); return r; } catch (e) { raw.exec('ROLLBACK'); throw e; }
    },
  };
}
