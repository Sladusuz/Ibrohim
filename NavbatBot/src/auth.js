import crypto from 'node:crypto';
import { config } from './config.js';
import { db } from './db.js';
import { nowSec } from './time.js';

/** Telegram Mini App initData imzosini tekshiradi (HMAC-SHA256). */
export function validateInitData(initData, token = config.botToken, maxAgeSec = 86400) {
  if (!initData || !token || initData.length > 4096) return null;
  const p = new URLSearchParams(initData);
  const hash = p.get('hash');
  if (!hash || !/^[0-9a-f]{64}$/.test(hash)) return null;
  p.delete('hash');
  const dcs = [...p.entries()].map(([k, v]) => `${k}=${v}`).sort().join('\n');
  const secret = crypto.createHmac('sha256', 'WebAppData').update(token).digest();
  const calc = crypto.createHmac('sha256', secret).update(dcs).digest();
  const given = Buffer.from(hash, 'hex');
  if (given.length !== calc.length || !crypto.timingSafeEqual(given, calc)) return null;
  const authDate = Number(p.get('auth_date'));
  if (!authDate || nowSec() - authDate > maxAgeSec) return null;
  try {
    const user = JSON.parse(p.get('user') || 'null');
    return user && Number.isSafeInteger(user.id) ? user : null;
  } catch { return null; }
}

const upsert = db.prepare(`
INSERT INTO users(id,first_name,last_name,username,created_at,lang) VALUES(?,?,?,?,?,?)
ON CONFLICT(id) DO UPDATE SET first_name=excluded.first_name, last_name=excluded.last_name, username=excluded.username`);
export const getUser = db.prepare('SELECT * FROM users WHERE id=?');
export function touchUser(u) {
  upsert.run(u.id, String(u.first_name || '').slice(0, 64), String(u.last_name || '').slice(0, 64), String(u.username || '').slice(0, 64), nowSec(), (() => { const c = String(u.language_code || '').toLowerCase(); return /^(ru|be|uk|kk|ky|tg)/.test(c) ? 'ru' : /^en/.test(c) ? 'en' : 'uz'; })());
}
export const isAdmin = (id) => config.adminIds.has(id) || !!db.prepare('SELECT 1 FROM admins WHERE user_id=?').get(id);

export function authMiddleware(req, res, next) {
  let tgUser = null;
  const h = req.get('authorization') || '';
  if (h.startsWith('tma ')) tgUser = validateInitData(h.slice(4));
  else if (config.devAuth && /^\d{1,15}$/.test(req.get('x-dev-user') || '')) {
    const id = Number(req.get('x-dev-user'));
    tgUser = { id, first_name: String(req.get('x-dev-name') || `Dev${id}`).slice(0, 40) };
  }
  if (!tgUser) return res.status(401).json({ error: 'Avtorizatsiya talab qilinadi. Botdan oching.' });
  touchUser(tgUser);
  const user = getUser.get(tgUser.id);
  if (user.is_blocked) return res.status(403).json({ error: 'Hisobingiz bloklangan.' });
  req.user = { ...user, is_admin: isAdmin(user.id) };
  next();
}
