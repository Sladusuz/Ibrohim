import express from 'express';
import { json, raw } from './body.js';
import crypto from 'node:crypto';
import { lazyLimit } from './ratelimit.js';
import { config } from './config.js';
import { db } from './db.js';
import { nowSec, todayStr, addDays, dayStart } from './time.js';
import { missingCatImages, CAT_PROMPTS } from './catimg.js';
import { subPrice, trialDays, payInstructions, setSetting, extendSub, subStatus } from './subs.js';
import { hideReview, getBusiness } from './booking.js';
import { applyPromotion } from './bot.js';
import { send, esc } from './tg.js';
import { validateInitData, isAdmin } from './auth.js';

const secret = () => crypto.createHash('sha256').update(`${config.botToken}|${config.panelPassword}|panel`).digest();
const sign = (exp) => crypto.createHmac('sha256', secret()).update(`panel.${exp}`).digest('hex');
const safeEq = (a, b) => { const x = Buffer.from(a), y = Buffer.from(b); return x.length === y.length && crypto.timingSafeEqual(x, y); };
function cookie(req, name) { const m = (req.headers.cookie || '').split(/;\s*/).find((c) => c.startsWith(name + '=')); return m ? m.slice(name.length + 1) : ''; }
const okToken = (t) => { const [exp, sig] = String(t || '').split('.'); return !!exp && !!sig && Number(exp) > nowSec() && safeEq(sig, sign(exp)); };
function authed(req) {
  if (!config.panelPassword && !config.adminBotPassword && !config.adminIds.size) return false;
  // cookie, sarlavha (x-panel-token) yoki GET uchun ?t= (CSV yuklab olish)
  return okToken(cookie(req, 'navbat_panel')) || okToken(req.get('x-panel-token')) || (req.method === 'GET' && okToken(req.query.t));
}
const issue = (req, res) => {
  const exp = nowSec() + 12 * 3600, token = `${exp}.${sign(exp)}`;
  res.cookie('navbat_panel', token, { httpOnly: true, sameSite: 'strict', secure: req.secure || req.get('x-forwarded-proto') === 'https', maxAge: 12 * 3600 * 1000, path: '/panel' });
  return token;
};

export const panel = express.Router();
panel.use(json(2_000));
panel.use((req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });

panel.post('/login', lazyLimit({ windowMs: 15 * 60_000, limit: 10, validate: false, message: { error: "Juda ko'p urinish. 15 daqiqadan keyin qayta urining." } }), (req, res) => {
  if (!config.panelPassword) return res.status(404).json({ error: "Parol bilan kirish o'chirilgan" });
  const pw = String(req.body.password || '');
  const ok = safeEq(crypto.createHash('sha256').update(pw).digest('hex'), crypto.createHash('sha256').update(config.panelPassword).digest('hex'));
  if (!ok) return res.status(401).json({ error: "Parol noto'g'ri" });
  res.json({ ok: true, token: issue(req, res) });
});
/** Telegram ichidan (Mini App) kirish: faqat adminlar */
panel.post('/tg-login', lazyLimit({ windowMs: 15 * 60_000, limit: 30, validate: false }), (req, res) => {
  const h = req.get('authorization') || '';
  const u = h.startsWith('tma ') ? validateInitData(h.slice(4)) : null;
  if (!u) return res.status(401).json({ error: 'Telegram imzosi noto\'g\'ri. Botdan oching.' });
  if (!isAdmin(u.id)) return res.status(403).json({ error: "Sizda admin huquqi yo'q. Botda /admin parol yuboring." });
  res.json({ ok: true, token: issue(req, res), name: u.first_name });
});
panel.post('/logout', (_req, res) => { res.clearCookie('navbat_panel', { path: '/panel' }); res.json({ ok: true }); });
panel.get('/api/me', (req, res) => res.json({ ok: authed(req), password_login: !!config.panelPassword }));

const series = (rows, days) => { const m = new Map(rows.map((r) => [r.d, r.v])); const t = todayStr(); return Array.from({ length: days }, (_, i) => { const d = addDays(t, i - days + 1); return { d, v: m.get(d) || 0 }; }); };
panel.get('/api/overview', (req, res) => {
  if (!authed(req)) return res.status(401).json({ error: 'Kirish talab qilinadi' });
  const off = config.tzOffsetMin * 60, since = dayStart(addDays(todayStr(), -29)), now = nowSec();
  const day = (col) => `strftime('%Y-%m-%d', ${col} + ${off}, 'unixepoch')`;
  const q = (sql, ...a) => db.prepare(sql).all(...a);
  const one = (sql, ...a) => db.prepare(sql).get(...a);
  const c = (sql, ...a) => one(sql, ...a).c;
  res.json({
    totals: {
      users: c('SELECT COUNT(*) c FROM users'), businesses: c('SELECT COUNT(*) c FROM businesses WHERE is_active=1'),
      bookings: c('SELECT COUNT(*) c FROM bookings'), completed: c("SELECT COUNT(*) c FROM bookings WHERE status='completed'"),
      pro: c('SELECT COUNT(*) c FROM users WHERE pro_until>?', now), promoted: c('SELECT COUNT(*) c FROM businesses WHERE promoted_until>?', now),
      active_biz_30d: c('SELECT COUNT(DISTINCT business_id) c FROM bookings WHERE created_at>=?', since),
      active_users_30d: c('SELECT COUNT(DISTINCT customer_id) c FROM bookings WHERE created_at>=?', since),
      cat_images: Object.keys(CAT_PROMPTS).length - missingCatImages().length, cat_images_total: Object.keys(CAT_PROMPTS).length,
      open_reports: c("SELECT COUNT(*) c FROM reports WHERE status='open'"),
      gmv30: one("SELECT COALESCE(SUM(price),0) s FROM bookings WHERE status='completed' AND start_ts>=?", since).s,
      stars: one('SELECT COALESCE(SUM(stars),0) s FROM promotions').s,
      fees: one('SELECT COALESCE(SUM(fee),0) s FROM payments WHERE refunded=0').s,
      owed: one('SELECT COALESCE(SUM(amount-fee),0) s FROM payments WHERE refunded=0 AND business_id IS NOT NULL').s - one('SELECT COALESCE(SUM(amount),0) s FROM payouts').s,
    },
    users: series(q(`SELECT ${day('created_at')} d, COUNT(*) v FROM users WHERE created_at>=? GROUP BY d`, since), 30),
    bookings: series(q(`SELECT ${day('created_at')} d, COUNT(*) v FROM bookings WHERE created_at>=? GROUP BY d`, since), 30),
    gmv: series(q(`SELECT ${day('start_ts')} d, SUM(price) v FROM bookings WHERE status='completed' AND start_ts>=? GROUP BY d`, since), 30),
    categories: q("SELECT c.name, c.emoji, COUNT(b.id) AS n FROM categories c LEFT JOIN businesses b ON b.category_id=c.id AND b.is_active=1 GROUP BY c.id ORDER BY n DESC"),
    top: q("SELECT b.id,b.name,COUNT(k.id) AS n, COALESCE(SUM(k.price),0) AS s FROM businesses b JOIN bookings k ON k.business_id=b.id AND k.status='completed' AND k.start_ts>=? GROUP BY b.id ORDER BY n DESC LIMIT 8", since),
    status: q('SELECT status, COUNT(*) n FROM bookings GROUP BY status'),
    recent: q('SELECT id, first_name, username, created_at FROM users ORDER BY created_at DESC LIMIT 8'),
  });
});

/* ====================== To'liq admin API ====================== */
const needAuth = (req, res, next) => (authed(req) ? next() : res.status(401).json({ error: 'Kirish talab qilinadi' }));
const P = (v, d, lo, hi) => Math.min(hi, Math.max(lo, parseInt(v) || d));
const like = (v) => `%${String(v || '').slice(0, 60).replace(/[\\%_]/g, (m) => '\\' + m)}%`;
const STATE = (now) => `(CASE WHEN b.sub_free=1 THEN 'free' WHEN b.sub_until<=${now} THEN 'expired' WHEN EXISTS(SELECT 1 FROM sub_payments p WHERE p.business_id=b.id AND p.method<>'trial') THEN 'active' ELSE 'trial' END)`;
const bad = (res, m, c = 400) => res.status(c).json({ error: m });

panel.get('/api/subs', needAuth, (_req, res) => {
  const now = nowSec(), price = subPrice(), c = (sql, ...a) => db.prepare(sql).get(...a).c;
  const by = Object.fromEntries(db.prepare(`SELECT ${STATE(now)} AS st, COUNT(*) n FROM businesses b GROUP BY st`).all().map((r) => [r.st, r.n]));
  const since = dayStart(addDays(todayStr(), -29)), off = config.tzOffsetMin * 60;
  const rev = db.prepare(`SELECT strftime('%Y-%m-%d', created_at + ${off}, 'unixepoch') d, SUM(amount) v FROM sub_payments WHERE amount>0 AND created_at>=? GROUP BY d`).all(since);
  const m = new Map(rev.map((r) => [r.d, r.v])), t = todayStr();
  res.json({
    price, trial_days: trialDays(), trial: by.trial || 0, active: by.active || 0, expired: by.expired || 0, free: by.free || 0,
    expiring7: c(`SELECT COUNT(*) c FROM businesses b WHERE b.sub_free=0 AND b.sub_until>? AND b.sub_until<=?`, now, now + 7 * 86400),
    requests: c('SELECT COUNT(*) c FROM businesses WHERE sub_request=1'),
    revenue_total: db.prepare('SELECT COALESCE(SUM(amount),0) s FROM sub_payments').get().s,
    revenue_30d: db.prepare('SELECT COALESCE(SUM(amount),0) s FROM sub_payments WHERE created_at>=?').get(since).s,
    mrr: (by.active || 0) * price,
    series: Array.from({ length: 30 }, (_, i) => { const d = addDays(t, i - 29); return { d, v: m.get(d) || 0 }; }),
  });
});

panel.get('/api/businesses', needAuth, (req, res) => {
  const now = nowSec(), where = ['1=1'], args = [];
  if (req.query.q) { where.push("(b.name LIKE ? ESCAPE '\\' OR o.first_name LIKE ? ESCAPE '\\' OR o.username LIKE ? ESCAPE '\\' OR o.phone LIKE ? ESCAPE '\\' OR b.city LIKE ? ESCAPE '\\' OR CAST(b.id AS TEXT)=? OR CAST(b.owner_id AS TEXT)=?)"); const l = like(req.query.q); args.push(l, l, l, l, l, String(req.query.q).trim(), String(req.query.q).trim()); }
  const st = String(req.query.status || '');
  if (['trial', 'active', 'expired', 'free'].includes(st)) { where.push(`${STATE(now)}=?`); args.push(st); }
  if (st === 'request') where.push('b.sub_request=1');
  if (st === 'blocked') where.push('b.is_blocked=1');
  if (st === 'expiring') { where.push(`b.sub_free=0 AND b.sub_until>${now} AND b.sub_until<=${now + 7 * 86400}`); }
  const total = db.prepare(`SELECT COUNT(*) c FROM businesses b JOIN users o ON o.id=b.owner_id WHERE ${where.join(' AND ')}`).get(...args).c;
  const rows = db.prepare(`SELECT b.id,b.name,b.city,b.emoji,b.is_active,b.is_blocked,b.verified,b.promoted_until,b.rating_sum,b.rating_count,b.created_at,b.sub_until,b.sub_free,b.sub_request,b.owner_id,
    c.name AS category,o.first_name AS o_name,o.username AS o_user,o.phone AS o_phone,${STATE(now)} AS state,
    (SELECT COUNT(*) FROM bookings k WHERE k.business_id=b.id) AS bookings,
    (SELECT COUNT(*) FROM bookings k WHERE k.business_id=b.id AND k.status='completed') AS completed,
    (SELECT COALESCE(SUM(price),0) FROM bookings k WHERE k.business_id=b.id AND k.status='completed') AS revenue,
    (SELECT COUNT(*) FROM services s WHERE s.business_id=b.id AND s.is_active=1) AS services,
    (SELECT COUNT(*) FROM staff s WHERE s.business_id=b.id AND s.is_active=1) AS staff
    FROM businesses b JOIN users o ON o.id=b.owner_id JOIN categories c ON c.id=b.category_id WHERE ${where.join(' AND ')}
    ORDER BY b.sub_request DESC, b.id DESC LIMIT ? OFFSET ?`).all(...args, P(req.query.limit, 30, 1, 100), P(req.query.offset, 0, 0, 1e6));
  res.json({ total, rows: rows.map((r) => ({ ...r, days_left: r.sub_free ? null : Math.ceil((r.sub_until - now) / 86400), rating: r.rating_count ? Math.round((r.rating_sum / r.rating_count) * 10) / 10 : null, rating_sum: undefined })) });
});

panel.get('/api/businesses/:id', needAuth, (req, res) => {
  const b = db.prepare('SELECT b.*, c.name AS category, o.first_name AS o_name, o.username AS o_user, o.phone AS o_phone FROM businesses b JOIN categories c ON c.id=b.category_id JOIN users o ON o.id=b.owner_id WHERE b.id=?').get(Number(req.params.id));
  if (!b) return bad(res, 'Topilmadi', 404);
  res.json({
    business: { ...b, sub: subStatus(b) },
    services: db.prepare('SELECT name,price,duration_min FROM services WHERE business_id=? AND is_active=1').all(b.id),
    staff: db.prepare('SELECT name,role FROM staff WHERE business_id=? AND is_active=1').all(b.id),
    history: db.prepare('SELECT method,days,amount,note,paid_until,created_at FROM sub_payments WHERE business_id=? ORDER BY id DESC LIMIT 30').all(b.id),
    bookings: db.prepare("SELECT k.id,k.service_name,k.start_ts,k.status,k.price,u.first_name FROM bookings k JOIN users u ON u.id=k.customer_id WHERE k.business_id=? ORDER BY k.start_ts DESC LIMIT 15").all(b.id),
    stats: db.prepare("SELECT COUNT(*) total, SUM(status='completed') done, SUM(status='no_show') noshow, SUM(status='cancelled') cancelled, COALESCE(SUM(CASE WHEN status='completed' THEN price END),0) revenue FROM bookings WHERE business_id=?").get(b.id),
  });
});

const bizAction = (name, fn) => panel.post(`/api/businesses/:id/${name}`, needAuth, (req, res) => {
  const b = getBusiness(Number(req.params.id));
  if (!b) return bad(res, 'Topilmadi', 404);
  try { res.json({ ok: true, ...(fn(b, req.body || {}) || {}) }); } catch (e) { bad(res, e.message); }
});
bizAction('extend', (b, d) => {
  const days = P(d.days, 30, 1, 3650), amount = Math.max(0, parseInt(d.amount) || 0);
  return { until: extendSub(b.id, days, { amount, method: amount > 0 ? 'manual' : 'admin', note: d.note || (amount > 0 ? "Qo'lda to'lov" : 'Admin sovg\'asi') }) };
});
bizAction('free', (b, d) => { db.prepare('UPDATE businesses SET sub_free=? WHERE id=?').run(d.on ? 1 : 0, b.id); });
bizAction('expire', (b) => { db.prepare('UPDATE businesses SET sub_until=? WHERE id=?').run(nowSec() - 1, b.id); });
bizAction('block', (b, d) => { db.prepare('UPDATE businesses SET is_blocked=? WHERE id=?').run(d.blocked ? 1 : 0, b.id); });
bizAction('verify', (b, d) => { db.prepare('UPDATE businesses SET verified=?, verify_requested=0 WHERE id=?').run(d.verified ? 1 : 0, b.id); });
bizAction('promo', (b, d) => ({ until: applyPromotion(b.id, P(d.days, 7, 1, 365), 0, null, 'admin') }));
bizAction('message', (b, d) => { const t = String(d.text || '').trim().slice(0, 1000); if (t.length < 2) throw new Error('Matn kerak'); send(b.owner_id, `📢 <b>Navbat</b>\n${esc(t)}`); });

panel.get('/api/users', needAuth, (req, res) => {
  const where = ['1=1'], args = [];
  if (req.query.q) { const l = like(req.query.q); where.push("(u.first_name LIKE ? ESCAPE '\\' OR u.username LIKE ? ESCAPE '\\' OR u.phone LIKE ? ESCAPE '\\' OR CAST(u.id AS TEXT)=?)"); args.push(l, l, l, String(req.query.q).trim()); }
  if (req.query.role === 'owner') where.push('EXISTS(SELECT 1 FROM businesses b WHERE b.owner_id=u.id)');
  if (req.query.role === 'blocked') where.push('u.is_blocked=1');
  const total = db.prepare(`SELECT COUNT(*) c FROM users u WHERE ${where.join(' AND ')}`).get(...args).c;
  const rows = db.prepare(`SELECT u.id,u.first_name,u.last_name,u.username,u.phone,u.city,u.lang,u.is_blocked,u.created_at,u.pro_until,u.referred_by,
    (SELECT COUNT(*) FROM businesses b WHERE b.owner_id=u.id) AS businesses,
    (SELECT COUNT(*) FROM bookings k WHERE k.customer_id=u.id) AS bookings,
    (SELECT COUNT(*) FROM bookings k WHERE k.customer_id=u.id AND k.status='no_show') AS no_shows
    FROM users u WHERE ${where.join(' AND ')} ORDER BY u.created_at DESC LIMIT ? OFFSET ?`).all(...args, P(req.query.limit, 30, 1, 100), P(req.query.offset, 0, 0, 1e6));
  res.json({ total, rows });
});
panel.post('/api/users/:id/block', needAuth, (req, res) => {
  const id = Number(req.params.id);
  if (config.adminIds.has(id)) return bad(res, "Adminni bloklab bo'lmaydi");
  db.prepare('UPDATE users SET is_blocked=? WHERE id=?').run(req.body && req.body.blocked ? 1 : 0, id); res.json({ ok: true });
});

panel.get('/api/bookings', needAuth, (req, res) => {
  const where = ['1=1'], args = [];
  const st = String(req.query.status || '');
  if (['pending', 'confirmed', 'completed', 'no_show', 'cancelled', 'expired', 'awaiting_payment'].includes(st)) { where.push('k.status=?'); args.push(st); }
  if (req.query.q) { const l = like(req.query.q); where.push("(b.name LIKE ? ESCAPE '\\' OR u.first_name LIKE ? ESCAPE '\\' OR u.username LIKE ? ESCAPE '\\' OR k.service_name LIKE ? ESCAPE '\\')"); args.push(l, l, l, l); }
  const total = db.prepare(`SELECT COUNT(*) c FROM bookings k JOIN businesses b ON b.id=k.business_id JOIN users u ON u.id=k.customer_id WHERE ${where.join(' AND ')}`).get(...args).c;
  const rows = db.prepare(`SELECT k.id,k.status,k.service_name,k.staff_name,k.price,k.deposit,k.start_ts,k.created_at,b.id AS biz_id,b.name AS biz,u.id AS uid,u.first_name AS customer,u.username,u.phone
    FROM bookings k JOIN businesses b ON b.id=k.business_id JOIN users u ON u.id=k.customer_id WHERE ${where.join(' AND ')} ORDER BY k.id DESC LIMIT ? OFFSET ?`).all(...args, P(req.query.limit, 30, 1, 100), P(req.query.offset, 0, 0, 1e6));
  res.json({ total, rows });
});

const paymentsSql = `SELECT * FROM (
  SELECT 'sub-'||p.id AS key, 'Obuna' AS type, p.created_at, p.amount, 'UZS' AS currency, p.method AS note, b.name AS biz, u.first_name AS who, p.days AS extra, p.charge_id FROM sub_payments p JOIN businesses b ON b.id=p.business_id JOIN users u ON u.id=p.owner_id WHERE p.method<>'trial'
  UNION ALL SELECT 'pay-'||p.id, CASE p.kind WHEN 'deposit' THEN 'Depozit' WHEN 'package' THEN 'Abonement' ELSE p.kind END, p.created_at, p.amount, p.currency, 'komissiya '||p.fee, COALESCE(b.name,''), u.first_name, 0, p.charge_id FROM payments p LEFT JOIN businesses b ON b.id=p.business_id LEFT JOIN users u ON u.id=p.user_id
  UNION ALL SELECT 'promo-'||p.id, 'Reklama', p.created_at, p.stars, 'XTR', p.source, b.name, '', p.days, p.charge_id FROM promotions p JOIN businesses b ON b.id=p.business_id
) ORDER BY created_at DESC`;
panel.get('/api/payments', needAuth, (req, res) => {
  const type = String(req.query.type || ''); let rows = db.prepare(paymentsSql).all();
  if (type) rows = rows.filter((r) => r.type === type);
  res.json({ total: rows.length, rows: rows.slice(P(req.query.offset, 0, 0, 1e6), P(req.query.offset, 0, 0, 1e6) + P(req.query.limit, 40, 1, 200)) });
});

panel.get('/api/reports', needAuth, (_req, res) => res.json(db.prepare("SELECT r.*, u.first_name AS reporter FROM reports r JOIN users u ON u.id=r.reporter_id WHERE r.status='open' ORDER BY r.id DESC LIMIT 100").all().map((r) => ({
  ...r, target: r.target_type === 'business' ? db.prepare('SELECT id,name FROM businesses WHERE id=?').get(r.target_id) : db.prepare('SELECT id,rating,comment,business_id FROM reviews WHERE id=?').get(r.target_id),
}))));
panel.post('/api/reports/:id', needAuth, (req, res) => {
  const r = db.prepare('SELECT * FROM reports WHERE id=?').get(Number(req.params.id));
  if (!r) return bad(res, 'Topilmadi', 404);
  const a = String((req.body || {}).action);
  if (a === 'hide_review' && r.target_type === 'review') hideReview(r.target_id);
  else if (a === 'block_business' && r.target_type === 'business') db.prepare('UPDATE businesses SET is_blocked=1 WHERE id=?').run(r.target_id);
  else if (a !== 'dismiss') return bad(res, "Amal noto'g'ri");
  db.prepare("UPDATE reports SET status='closed' WHERE id=?").run(r.id); res.json({ ok: true });
});

panel.get('/api/settings', needAuth, (_req, res) => res.json({ sub_price: subPrice(), trial_days: trialDays(), pay_instructions: payInstructions() }));
panel.put('/api/settings', needAuth, (req, res) => {
  const d = req.body || {};
  const price = parseInt(d.sub_price), trial = parseInt(d.trial_days);
  if (!(price >= 1000 && price <= 100_000_000)) return bad(res, "Obuna narxi 1 000 – 100 000 000 so'm oralig'ida bo'lsin");
  if (!(trial >= 0 && trial <= 365)) return bad(res, "Bepul davr 0–365 kun bo'lsin");
  setSetting('sub_price', price); setSetting('trial_days', trial); setSetting('pay_instructions', String(d.pay_instructions || '').slice(0, 600));
  res.json({ ok: true });
});

const csv = (rows) => '﻿' + (rows.length ? [Object.keys(rows[0]).join(','), ...rows.map((r) => Object.values(r).map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(','))].join('\n') : '');
panel.get('/api/export/:what', needAuth, (req, res) => {
  const now = nowSec(), W = req.params.what.replace(/\.csv$/, '');
  const Q = {
    businesses: `SELECT b.id,b.name,c.name AS category,b.city,b.address,b.phone,${STATE(now)} AS obuna,datetime(b.sub_until,'unixepoch') AS obuna_tugaydi,b.rating_count AS baholar,b.verified,b.is_blocked,o.id AS egasi_id,o.first_name AS egasi,o.username,o.phone AS egasi_tel,datetime(b.created_at,'unixepoch') AS yaratilgan FROM businesses b JOIN categories c ON c.id=b.category_id JOIN users o ON o.id=b.owner_id ORDER BY b.id`,
    users: `SELECT id,first_name,last_name,username,phone,city,lang,is_blocked,datetime(created_at,'unixepoch') AS royxatdan FROM users ORDER BY id`,
    bookings: `SELECT k.id,k.status,b.name AS biznes,u.first_name AS mijoz,k.service_name,k.staff_name,k.price,datetime(k.start_ts,'unixepoch') AS vaqt FROM bookings k JOIN businesses b ON b.id=k.business_id JOIN users u ON u.id=k.customer_id ORDER BY k.id DESC LIMIT 20000`,
  };
  const rows = W === 'payments' ? db.prepare(paymentsSql).all().map((r) => ({ ...r, sana: new Date(r.created_at * 1000).toISOString() })) : Q[W] ? db.prepare(Q[W]).all() : null;
  if (!rows) return bad(res, 'Topilmadi', 404);
  res.set({ 'content-type': 'text/csv; charset=utf-8', 'content-disposition': `attachment; filename="navbat-${W}.csv"` }).send(csv(rows));
});
