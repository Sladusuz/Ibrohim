// Umumiy yordamchi funksiyalar

export const TZ_OFFSET_H = 5; // Toshkent UTC+5

export function today() {
  return new Date(Date.now() + TZ_OFFSET_H * 3600e3).toISOString().slice(0, 10);
}

export function nowTime() {
  return new Date(Date.now() + TZ_OFFSET_H * 3600e3).toISOString().slice(11, 16);
}

export function addDays(date, n) {
  const d = new Date(date + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export function isDate(s) {
  return typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);
}

export function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });
}

export class HttpError extends Error {
  constructor(status, message, extra) {
    super(message);
    this.status = status;
    this.extra = extra;
  }
}

export function fmt(n, digits = 2) {
  const v = Number(n || 0);
  const s = v.toFixed(digits);
  const [int, dec] = s.split('.');
  const sign = int.startsWith('-') ? '-' : '';
  const body = int.replace('-', '').replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return sign + body + (dec !== undefined && digits > 0 ? ',' + dec : '');
}

export function fmtQty(n) {
  const v = Number(n || 0);
  return Number.isInteger(v) ? fmt(v, 0) : fmt(v, 2);
}

export const UNIT_LABEL = { kg: 'kg', sht: 'dona', l: 'l', m: 'm', qop: 'qop', t: 't' };

export const MOVE_LABEL = {
  opening: 'Boshida bor edi',
  in: 'Keldi',
  out: 'Ishlatildi',
  return: 'Qaytib keldi',
  adjust: 'Sanab to\'g\'rilandi',
  prod_in: 'Ishlab chiqarildi',
  prod_out: 'Ishlab chiqarishga ketdi',
  sale: 'Sotildi',
};

// Qoldiqqa ta'sir yo'nalishi
export const MOVE_SIGN = { opening: 1, in: 1, return: 1, prod_in: 1, out: -1, prod_out: -1, sale: -1 };

export const ROLE_RANK = { viewer: 0, worker: 1, manager: 2, admin: 3, owner: 4 };
export const ROLE_LABEL = {
  owner: 'Egasi',
  admin: 'Administrator',
  manager: 'Menejer',
  worker: 'Omborchi',
  viewer: 'Kuzatuvchi',
};

export function can(user, minRole) {
  return user && user.status === 'active' && ROLE_RANK[user.role] >= ROLE_RANK[minRole];
}

export function requireRole(user, minRole) {
  if (!can(user, minRole)) throw new HttpError(403, 'Bu amal uchun huquqingiz yetarli emas');
}

export function num(v, field, { min = null, allowZero = true } = {}) {
  const n = typeof v === 'string' ? Number(v.replace(',', '.').replace(/\s/g, '')) : Number(v);
  if (!Number.isFinite(n)) throw new HttpError(400, `${field}: son kiriting`);
  if (min !== null && n < min) throw new HttpError(400, `${field}: ${min} dan kichik bo'lmasin`);
  if (!allowZero && n === 0) throw new HttpError(400, `${field}: 0 bo'lmasin`);
  return n;
}

export function str(v, max = 300) {
  if (v === undefined || v === null) return null;
  const s = String(v).trim();
  return s ? s.slice(0, max) : null;
}

export function esc(s) {
  return String(s ?? '').replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);
}

// Telegram WebApp initData tekshiruvi (HMAC-SHA256)
export async function verifyInitData(initData, botToken) {
  if (!initData) return null;
  const params = new URLSearchParams(initData);
  const hash = params.get('hash');
  if (!hash) return null;
  params.delete('hash');
  const dataCheck = [...params.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `${k}=${v}`)
    .join('\n');
  const enc = new TextEncoder();
  const k1 = await crypto.subtle.importKey('raw', enc.encode('WebAppData'), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const secret = await crypto.subtle.sign('HMAC', k1, enc.encode(botToken));
  const k2 = await crypto.subtle.importKey('raw', secret, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', k2, enc.encode(dataCheck));
  const hex = [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, '0')).join('');
  if (hex !== hash) return null;
  const authDate = Number(params.get('auth_date') || 0);
  if (Date.now() / 1000 - authDate > 7 * 86400) return null;
  try {
    return JSON.parse(params.get('user'));
  } catch {
    return null;
  }
}

export async function getSettings(env) {
  const { results } = await env.DB.prepare('SELECT key, value FROM settings').all();
  const s = Object.fromEntries(results.map((r) => [r.key, r.value]));
  s.usd_rate = Number(s.usd_rate || 12000);
  return s;
}

export function toUZS(amount, currency, rate) {
  return currency === 'USD' ? amount * rate : amount;
}

/** Kasr sonlardagi suzuvchi nuqta xatolarini tozalash (0.1+0.2 → 0.3) */
export function r6(x) {
  const v = Math.round((Number(x) || 0) * 1e6) / 1e6;
  return Object.is(v, -0) ? 0 : v;
}
