import express from 'express';
import { json, raw } from './body.js';
import crypto from 'node:crypto';
import { lazyLimit } from './ratelimit.js';
import { config } from './config.js';
import { db } from './db.js';
import { nowSec, todayStr, addDays, dayStart } from './time.js';
import { missingCatImages, CAT_PROMPTS } from './catimg.js';

const secret = () => crypto.createHash('sha256').update(`${config.botToken}|${config.panelPassword}`).digest();
const sign = (exp) => crypto.createHmac('sha256', secret()).update(`panel.${exp}`).digest('hex');
const safeEq = (a, b) => { const x = Buffer.from(a), y = Buffer.from(b); return x.length === y.length && crypto.timingSafeEqual(x, y); };
function cookie(req, name) { const m = (req.headers.cookie || '').split(/;\s*/).find((c) => c.startsWith(name + '=')); return m ? m.slice(name.length + 1) : ''; }
function authed(req) {
  if (!config.panelPassword) return false;
  const [exp, sig] = cookie(req, 'navbat_panel').split('.');
  return !!exp && !!sig && Number(exp) > nowSec() && safeEq(sig, sign(exp));
}

export const panel = express.Router();
panel.use(json(2_000));
panel.use((req, res, next) => { res.set('Cache-Control', 'no-store'); if (!config.panelPassword) return res.status(404).end(); next(); });

panel.post('/login', lazyLimit({ windowMs: 15 * 60_000, limit: 10, validate: false, message: { error: "Juda ko'p urinish. 15 daqiqadan keyin qayta urining." } }), (req, res) => {
  const pw = String(req.body.password || '');
  const ok = safeEq(crypto.createHash('sha256').update(pw).digest('hex'), crypto.createHash('sha256').update(config.panelPassword).digest('hex'));
  if (!ok) return res.status(401).json({ error: "Parol noto'g'ri" });
  const exp = nowSec() + 12 * 3600;
  res.cookie('navbat_panel', `${exp}.${sign(exp)}`, { httpOnly: true, sameSite: 'strict', secure: req.secure || req.get('x-forwarded-proto') === 'https', maxAge: 12 * 3600 * 1000, path: '/panel' });
  res.json({ ok: true });
});
panel.post('/logout', (_req, res) => { res.clearCookie('navbat_panel', { path: '/panel' }); res.json({ ok: true }); });
panel.get('/api/me', (req, res) => res.json({ ok: authed(req) }));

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
