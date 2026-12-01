import express from 'express';
import rateLimit from 'express-rate-limit';
import { config } from './config.js';
import { db } from './db.js';
import { authMiddleware } from './auth.js';
import { api as tgApi } from './tg.js';
import { botUsername, applyPromotion } from './bot.js';
import { nowSec, todayStr, addDays, dayStart, validDate, validHHMM, toMin } from './time.js';
import {
  HttpError, getBusiness, computeSlots, createBooking, ownerSetStatus,
  customerCancel, customerAttend, addReview, reschedule,
} from './booking.js';

const fail = (s, m) => { throw new HttpError(s, m); };
const wrap = (fn) => (req, res, next) => { try { const r = fn(req, res); if (r && r.then) r.then((v) => v !== undefined && res.json(v)).catch(next); else if (r !== undefined) res.json(r); } catch (e) { next(e); } };

// ---------- Validatsiya ----------
const str = (v, min, max, label) => {
  const s = String(v ?? '').trim().replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '');
  if (s.length < min || s.length > max) fail(400, `${label}: ${min}–${max} belgi bo'lishi kerak`);
  return s;
};
const int = (v, min, max, label) => {
  const n = Number(v);
  if (!Number.isInteger(n) || n < min || n > max) fail(400, `${label}: ${min}–${max} oralig'ida butun son kiriting`);
  return n;
};
const phoneRe = /^\+?[0-9 ()\-]{7,20}$/;
const id = (v) => { const n = Number(v); if (!Number.isInteger(n) || n < 1) fail(400, 'ID noto\'g\'ri'); return n; };

const catExists = db.prepare('SELECT 1 FROM categories WHERE id=?');
function bizInput(b) {
  const category_id = String(b.category_id || '');
  if (!catExists.get(category_id)) fail(400, "Kategoriya noto'g'ri");
  const phone = str(b.phone, 0, 20, 'Telefon');
  if (phone && !phoneRe.test(phone)) fail(400, "Telefon raqami noto'g'ri");
  const step = int(b.slot_step, 5, 120, 'Vaqt qadami');
  return {
    category_id, name: str(b.name, 2, 60, 'Nomi'), description: str(b.description, 0, 600, 'Tavsif'),
    address: str(b.address, 0, 200, 'Manzil'), city: str(b.city, 0, 60, 'Shahar'), phone,
    emoji: [...String(b.emoji || '')].slice(0, 2).join(''),
    slot_step: step, capacity: int(b.capacity, 1, 50, 'Ish joylari soni'),
    auto_confirm: b.auto_confirm ? 1 : 0, min_notice_min: int(b.min_notice_min, 0, 2880, 'Oldindan ogohlantirish'),
    max_days_ahead: int(b.max_days_ahead, 1, 90, 'Necha kun oldin'), cancel_before_min: int(b.cancel_before_min, 0, 2880, 'Bekor qilish muddati'),
    is_active: b.is_active === undefined ? 1 : (b.is_active ? 1 : 0),
  };
}

// ---------- So'rov shakllari ----------
const SCORE = `((b.rating_sum + ${config.priorMean} * ${config.priorWeight}) / (b.rating_count + ${config.priorWeight}))`;
const openNowSql = () => {
  const t = nowSec(); const d = todayStr(t); const x = new Date((t + config.tzOffsetMin * 60) * 1000);
  const hm = `${String(x.getUTCHours()).padStart(2, '0')}:${String(x.getUTCMinutes()).padStart(2, '0')}`;
  const wd = (x.getUTCDay() + 6) % 7;
  return `(EXISTS(SELECT 1 FROM work_hours w WHERE w.business_id=b.id AND w.weekday=${wd} AND w.is_off=0 AND w.open<='${hm}' AND w.close>'${hm}' AND NOT (w.break_start IS NOT NULL AND w.break_start<='${hm}' AND w.break_end>'${hm}')) AND NOT EXISTS(SELECT 1 FROM closed_dates cd WHERE cd.business_id=b.id AND cd.date='${d}'))`;
};
const LIST_SQL = (uid, now) => ({
  sql: `SELECT b.id,b.name,b.description,b.address,b.city,b.phone,b.emoji,b.category_id,b.rating_sum,b.rating_count,
  c.name AS cat_name, c.emoji AS cat_emoji, ${SCORE} AS score,
  CASE WHEN b.promoted_until>${now} THEN 1 ELSE 0 END AS promoted,
  CASE WHEN ${openNowSql()} THEN 1 ELSE 0 END AS open_now,
  (SELECT MIN(price) FROM services s WHERE s.business_id=b.id AND s.is_active=1) AS min_price,
  EXISTS(SELECT 1 FROM favorites f WHERE f.business_id=b.id AND f.user_id=${uid}) AS is_fav
  FROM businesses b JOIN categories c ON c.id=b.category_id
  WHERE b.is_active=1 AND b.is_blocked=0 AND EXISTS(SELECT 1 FROM services s WHERE s.business_id=b.id AND s.is_active=1)`,
});
const shape = (r) => ({ ...r, rating: r.rating_count ? Math.round((r.rating_sum / r.rating_count) * 10) / 10 : null, promoted: !!r.promoted, open_now: !!r.open_now, is_fav: !!r.is_fav, rating_sum: undefined });
const like = (s) => `%${s.replace(/[\\%_]/g, (m) => '\\' + m)}%`;

const router = express.Router();
router.use(express.json({ limit: '20kb' }));
router.get('/health', (_q, res) => res.json({ ok: true }));
router.use(rateLimit({ windowMs: 60_000, limit: 240, standardHeaders: true, legacyHeaders: false }));
router.use(authMiddleware);
router.use((req, res, next) => (req.method === 'GET' ? next() : rateLimit({
  windowMs: 60_000, limit: 40, keyGenerator: () => `u${req.user.id}`, validate: false,
  message: { error: "Juda ko'p so'rov. Biroz kuting." },
})(req, res, next)));

// ---------- Profil ----------
router.get('/me', wrap((req) => ({
  user: { id: req.user.id, first_name: req.user.first_name, last_name: req.user.last_name, username: req.user.username, phone: req.user.phone, city: req.user.city, is_admin: req.user.is_admin },
  has_business: !!db.prepare('SELECT 1 FROM businesses WHERE owner_id=?').get(req.user.id),
  bot: botUsername, now: nowSec(), today: todayStr(), tz: config.tzOffsetMin, plans: config.promoPlans,
})));
router.put('/me', wrap((req) => {
  const phone = str(req.body.phone, 0, 20, 'Telefon');
  if (phone && !phoneRe.test(phone)) fail(400, "Telefon raqami noto'g'ri");
  db.prepare('UPDATE users SET phone=?, city=? WHERE id=?').run(phone, str(req.body.city, 0, 60, 'Shahar'), req.user.id);
  return { ok: true };
}));

// ---------- Katalog ----------
router.get('/categories', wrap(() => db.prepare(`
  SELECT c.id,c.name,c.emoji,(SELECT COUNT(*) FROM businesses b WHERE b.category_id=c.id AND b.is_active=1 AND b.is_blocked=0 AND EXISTS(SELECT 1 FROM services s WHERE s.business_id=b.id AND s.is_active=1)) AS count
  FROM categories c ORDER BY c.sort`).all()));

router.get('/businesses', wrap((req) => {
  const { sql } = LIST_SQL(req.user.id, nowSec());
  const where = []; const args = [];
  if (req.query.category) { where.push('b.category_id=?'); args.push(String(req.query.category)); }
  if (req.query.city) { where.push('b.city LIKE ? ESCAPE \'\\\''); args.push(like(String(req.query.city).slice(0, 60))); }
  if (req.query.q) { where.push('(b.name LIKE ? ESCAPE \'\\\' OR b.description LIKE ? ESCAPE \'\\\' OR b.address LIKE ? ESCAPE \'\\\' OR EXISTS(SELECT 1 FROM services s WHERE s.business_id=b.id AND s.is_active=1 AND s.name LIKE ? ESCAPE \'\\\'))'); const l = like(String(req.query.q).slice(0, 60)); args.push(l, l, l, l); }
  if (req.query.fav === '1') { where.push('EXISTS(SELECT 1 FROM favorites f WHERE f.business_id=b.id AND f.user_id=?)'); args.push(req.user.id); }
  if (req.query.open === '1') where.push(openNowSql());
  const mr = Number(req.query.minrating);
  if (mr >= 1 && mr <= 5) { where.push('(b.rating_count>0 AND b.rating_sum*1.0/b.rating_count>=?)'); args.push(mr); }
  const sort = req.query.sort === 'price' ? 'min_price ASC' : req.query.sort === 'new' ? 'b.id DESC' : req.query.sort === 'reviews' ? 'b.rating_count DESC, score DESC' : 'score DESC, b.rating_count DESC, b.id DESC';
  const limit = Math.min(Math.max(parseInt(req.query.limit) || 20, 1), 50);
  const offset = Math.max(parseInt(req.query.offset) || 0, 0);
  const rows = db.prepare(`${sql}${where.length ? ' AND ' + where.join(' AND ') : ''} ORDER BY promoted DESC, ${sort} LIMIT ? OFFSET ?`).all(...args, limit, offset);
  return rows.map(shape);
}));

router.get('/businesses/:id', wrap((req) => {
  const bid = id(req.params.id);
  const { sql } = LIST_SQL(req.user.id, nowSec());
  const noSvc = sql.replace(/ AND EXISTS\(SELECT 1 FROM services s WHERE s\.business_id=b\.id AND s\.is_active=1\)$/, '');
  const row = db.prepare(`${noSvc} AND b.id=?`).get(bid);
  if (!row) fail(404, 'Biznes topilmadi');
  const b = getBusiness(bid);
  return {
    ...shape(row),
    slot_step: b.slot_step, max_days_ahead: b.max_days_ahead, auto_confirm: !!b.auto_confirm, cancel_before_min: b.cancel_before_min,
    services: db.prepare('SELECT id,name,price,duration_min FROM services WHERE business_id=? AND is_active=1 ORDER BY price,id').all(bid),
    hours: db.prepare('SELECT weekday,is_off,open,close,break_start,break_end FROM work_hours WHERE business_id=? ORDER BY weekday').all(bid),
    closed: db.prepare('SELECT date FROM closed_dates WHERE business_id=? AND date>=?').all(bid, todayStr()).map((r) => r.date),
    reviews: db.prepare(`SELECT r.rating,r.comment,r.reply,r.created_at,u.first_name FROM reviews r JOIN users u ON u.id=r.customer_id WHERE r.business_id=? ORDER BY r.id DESC LIMIT 30`).all(bid),
    dist: db.prepare('SELECT rating, COUNT(*) c FROM reviews WHERE business_id=? GROUP BY rating').all(bid),
  };
}));

router.get('/businesses/:id/slots', wrap((req) => {
  const biz = getBusiness(id(req.params.id));
  if (!biz || !biz.is_active || biz.is_blocked) fail(404, 'Biznes topilmadi');
  const svc = db.prepare('SELECT * FROM services WHERE id=? AND business_id=? AND is_active=1').get(id(req.query.service), biz.id);
  if (!svc) fail(404, 'Xizmat topilmadi');
  return computeSlots(biz, svc, String(req.query.date), Number(req.query.exclude) || 0);
}));

router.post('/favorites/:id', wrap((req) => {
  const bid = id(req.params.id);
  if (!getBusiness(bid)) fail(404, 'Biznes topilmadi');
  const ex = db.prepare('DELETE FROM favorites WHERE user_id=? AND business_id=?').run(req.user.id, bid);
  if (!ex.changes) db.prepare('INSERT INTO favorites(user_id,business_id) VALUES(?,?)').run(req.user.id, bid);
  return { fav: !ex.changes };
}));

// ---------- Mijoz bronlari ----------
router.post('/bookings', wrap((req) => {
  const b = createBooking(req.user, { business_id: id(req.body.business_id), service_id: id(req.body.service_id), ts: req.body.ts, note: req.body.note });
  return { booking: b };
}));
router.get('/bookings', wrap((req) => db.prepare(`
  SELECT k.id,k.business_id,k.service_id,k.service_name,k.price,k.start_ts,k.end_ts,k.status,k.note,b.name AS biz_name,b.emoji AS biz_emoji,b.address,b.phone AS biz_phone,b.cancel_before_min,
  r.rating AS my_rating, r.comment AS my_comment
  FROM bookings k JOIN businesses b ON b.id=k.business_id LEFT JOIN reviews r ON r.booking_id=k.id
  WHERE k.customer_id=? ORDER BY k.start_ts DESC LIMIT 100`).all(req.user.id)));
router.post('/bookings/:id/cancel', wrap((req) => { customerCancel(req.user, id(req.params.id)); return { ok: true }; }));
router.post('/bookings/:id/reschedule', wrap((req) => ({ ok: true, ...reschedule(req.user, id(req.params.id), req.body.ts) })));
router.post('/bookings/:id/attend', wrap((req) => ({ ok: true, came: customerAttend(req.user, id(req.params.id), !!req.body.came) })));
router.post('/bookings/:id/review', wrap((req) => ({ ok: true, rating: addReview(req.user, id(req.params.id), req.body.rating, req.body.comment) })));

// ---------- Biznes egasi ----------
function owned(req) {
  const b = getBusiness(id(req.params.id));
  if (!b || b.owner_id !== req.user.id) fail(404, 'Biznes topilmadi');
  return b;
}
const defaultHours = db.prepare('INSERT INTO work_hours(business_id,weekday,is_off,open,close) VALUES(?,?,?,?,?)');

router.get('/owner/businesses', wrap((req) => db.prepare(`
  SELECT b.*, c.name AS cat_name, c.emoji AS cat_emoji, CASE WHEN b.promoted_until>? THEN 1 ELSE 0 END promoted,
  (SELECT COUNT(*) FROM bookings k WHERE k.business_id=b.id AND k.status='pending') AS pending_count
  FROM businesses b JOIN categories c ON c.id=b.category_id WHERE b.owner_id=? ORDER BY b.id`).all(nowSec(), req.user.id)
  .map((b) => ({ ...b, promoted: !!b.promoted, rating: b.rating_count ? Math.round((b.rating_sum / b.rating_count) * 10) / 10 : null }))));

router.post('/owner/businesses', wrap((req) => {
  const n = db.prepare('SELECT COUNT(*) c FROM businesses WHERE owner_id=?').get(req.user.id).c;
  if (n >= 10) fail(400, "Eng ko'pi bilan 10 ta biznes qo'shish mumkin");
  const v = bizInput(req.body);
  const r = db.prepare(`INSERT INTO businesses(owner_id,category_id,name,description,address,city,phone,emoji,slot_step,capacity,auto_confirm,min_notice_min,max_days_ahead,cancel_before_min,is_active,created_at)
    VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(req.user.id, v.category_id, v.name, v.description, v.address, v.city, v.phone, v.emoji, v.slot_step, v.capacity, v.auto_confirm, v.min_notice_min, v.max_days_ahead, v.cancel_before_min, v.is_active, nowSec());
  const bid = Number(r.lastInsertRowid);
  for (let d = 0; d < 7; d++) defaultHours.run(bid, d, d === 6 ? 1 : 0, '09:00', '18:00');
  return { id: bid };
}));
router.put('/owner/businesses/:id', wrap((req) => {
  const b = owned(req); const v = bizInput(req.body);
  db.prepare(`UPDATE businesses SET category_id=?,name=?,description=?,address=?,city=?,phone=?,emoji=?,slot_step=?,capacity=?,auto_confirm=?,min_notice_min=?,max_days_ahead=?,cancel_before_min=?,is_active=? WHERE id=?`)
    .run(v.category_id, v.name, v.description, v.address, v.city, v.phone, v.emoji, v.slot_step, v.capacity, v.auto_confirm, v.min_notice_min, v.max_days_ahead, v.cancel_before_min, v.is_active, b.id);
  return { ok: true };
}));
router.delete('/owner/businesses/:id', wrap((req) => {
  const b = owned(req);
  const open = db.prepare("SELECT COUNT(*) c FROM bookings WHERE business_id=? AND status IN ('pending','confirmed') AND end_ts>?").get(b.id, nowSec()).c;
  if (open) fail(400, `Faol ${open} ta bron bor. Avval ularni yakunlang yoki bekor qiling.`);
  db.prepare('UPDATE businesses SET is_active=0 WHERE id=?').run(b.id); // yumshoq o'chirish (tarix saqlanadi)
  return { ok: true };
}));

router.get('/owner/businesses/:id/full', wrap((req) => {
  const b = owned(req);
  return {
    business: { ...b, promoted: b.promoted_until > nowSec() },
    services: db.prepare('SELECT * FROM services WHERE business_id=? AND is_active=1 ORDER BY id').all(b.id),
    hours: db.prepare('SELECT * FROM work_hours WHERE business_id=? ORDER BY weekday').all(b.id),
    reviews: db.prepare('SELECT r.id,r.rating,r.comment,r.reply,r.created_at,u.first_name FROM reviews r JOIN users u ON u.id=r.customer_id WHERE r.business_id=? ORDER BY r.id DESC LIMIT 50').all(b.id),
    closed: db.prepare('SELECT date FROM closed_dates WHERE business_id=? AND date>=? ORDER BY date').all(b.id, todayStr()).map((r) => r.date),
  };
}));

router.post('/owner/businesses/:id/closed', wrap((req) => {
  const b = owned(req); const date = String(req.body.date);
  if (!validDate(date) || date < todayStr()) fail(400, "Sana noto'g'ri");
  const n = db.prepare("SELECT COUNT(*) c FROM bookings WHERE business_id=? AND status IN ('pending','confirmed') AND start_ts>=? AND start_ts<?").get(b.id, dayStart(date), dayStart(date) + 86400).c;
  if (n) fail(400, `Bu kunda ${n} ta faol bron bor. Avval ularni bekor qiling.`);
  db.prepare('INSERT OR IGNORE INTO closed_dates(business_id,date) VALUES(?,?)').run(b.id, date);
  return { ok: true };
}));
router.delete('/owner/businesses/:id/closed/:date', wrap((req) => {
  const b = owned(req);
  db.prepare('DELETE FROM closed_dates WHERE business_id=? AND date=?').run(b.id, String(req.params.date));
  return { ok: true };
}));

function svcInput(b) {
  return { name: str(b.name, 2, 80, 'Xizmat nomi'), price: int(b.price, 0, 100_000_000, 'Narx'), duration: int(b.duration_min, 5, 600, 'Davomiyligi (daqiqa)') };
}
router.post('/owner/businesses/:id/services', wrap((req) => {
  const b = owned(req); const v = svcInput(req.body);
  if (db.prepare('SELECT COUNT(*) c FROM services WHERE business_id=? AND is_active=1').get(b.id).c >= 50) fail(400, "Xizmatlar soni 50 dan oshmasin");
  return { id: Number(db.prepare('INSERT INTO services(business_id,name,price,duration_min) VALUES(?,?,?,?)').run(b.id, v.name, v.price, v.duration).lastInsertRowid) };
}));
router.put('/owner/businesses/:id/services/:sid', wrap((req) => {
  const b = owned(req); const v = svcInput(req.body);
  db.prepare('UPDATE services SET name=?,price=?,duration_min=? WHERE id=? AND business_id=?').run(v.name, v.price, v.duration, id(req.params.sid), b.id);
  return { ok: true };
}));
router.delete('/owner/businesses/:id/services/:sid', wrap((req) => {
  const b = owned(req);
  db.prepare('UPDATE services SET is_active=0 WHERE id=? AND business_id=?').run(id(req.params.sid), b.id);
  return { ok: true };
}));

router.put('/owner/businesses/:id/hours', wrap((req) => {
  const b = owned(req);
  const hrs = req.body.hours;
  if (!Array.isArray(hrs) || hrs.length !== 7) fail(400, "7 kunlik jadval kerak");
  const rows = hrs.map((h, i) => {
    if (h.is_off) return [b.id, i, 1, '09:00', '18:00', null, null];
    if (!validHHMM(h.open) || !validHHMM(h.close) || toMin(h.open) >= toMin(h.close)) fail(400, `${i + 1}-kun: ish vaqti noto'g'ri`);
    let bs = h.break_start || null, be = h.break_end || null;
    if (bs || be) {
      if (!validHHMM(bs) || !validHHMM(be) || toMin(bs) >= toMin(be) || toMin(bs) < toMin(h.open) || toMin(be) > toMin(h.close)) fail(400, `${i + 1}-kun: tanaffus vaqti noto'g'ri`);
    }
    return [b.id, i, 0, h.open, h.close, bs, be];
  });
  const up = db.prepare('INSERT INTO work_hours(business_id,weekday,is_off,open,close,break_start,break_end) VALUES(?,?,?,?,?,?,?) ON CONFLICT(business_id,weekday) DO UPDATE SET is_off=excluded.is_off,open=excluded.open,close=excluded.close,break_start=excluded.break_start,break_end=excluded.break_end');
  rows.forEach((r) => up.run(...r));
  return { ok: true };
}));

router.get('/owner/businesses/:id/bookings', wrap((req) => {
  const b = owned(req);
  const date = req.query.date ? String(req.query.date) : todayStr();
  if (!validDate(date)) fail(400, "Sana noto'g'ri");
  const from = dayStart(date);
  return db.prepare(`SELECT k.id,k.service_name,k.price,k.start_ts,k.end_ts,k.status,k.note,u.first_name,u.last_name,u.username,u.phone,
    (SELECT COUNT(*) FROM bookings x WHERE x.customer_id=k.customer_id AND x.status='no_show') AS no_shows
    FROM bookings k JOIN users u ON u.id=k.customer_id WHERE k.business_id=? AND k.start_ts>=? AND k.start_ts<? ORDER BY k.start_ts`).all(b.id, from, from + 86400);
}));
router.get('/owner/pending', wrap((req) => db.prepare(`SELECT k.id,k.business_id,b.name AS biz_name,k.service_name,k.start_ts,u.first_name,u.username FROM bookings k JOIN businesses b ON b.id=k.business_id JOIN users u ON u.id=k.customer_id
  WHERE b.owner_id=? AND k.status='pending' AND k.end_ts>? ORDER BY k.start_ts LIMIT 50`).all(req.user.id, nowSec())));
router.post('/owner/bookings/:id/status', wrap((req) => {
  const k = db.prepare('SELECT * FROM bookings WHERE id=?').get(id(req.params.id));
  const biz = k && getBusiness(k.business_id);
  if (!k || biz.owner_id !== req.user.id) fail(404, 'Bron topilmadi');
  const st = String(req.body.status);
  if (!['confirmed', 'cancelled', 'completed', 'no_show'].includes(st)) fail(400, "Holat noto'g'ri");
  ownerSetStatus(k, biz, st);
  return { ok: true };
}));
router.post('/owner/reviews/:rid/reply', wrap((req) => {
  const r = db.prepare('SELECT r.*, b.owner_id FROM reviews r JOIN businesses b ON b.id=r.business_id WHERE r.id=?').get(id(req.params.rid));
  if (!r || r.owner_id !== req.user.id) fail(404, 'Sharh topilmadi');
  db.prepare('UPDATE reviews SET reply=? WHERE id=?').run(str(req.body.reply, 0, 400, 'Javob'), r.id);
  return { ok: true };
}));

router.get('/owner/businesses/:id/stats', wrap((req) => {
  const b = owned(req);
  const now = nowSec(); const t0 = dayStart(todayStr());
  const cnt = (from, to, st) => db.prepare(`SELECT COUNT(*) c, COALESCE(SUM(price),0) s FROM bookings WHERE business_id=? AND start_ts>=? AND start_ts<? ${st ? `AND status IN (${st})` : ''}`).get(b.id, from, to);
  const month = t0 - 29 * 86400;
  const done = cnt(month, now + 1, "'completed'");
  const noShow = cnt(month, now + 1, "'no_show'").c;
  const daily = db.prepare(`SELECT start_ts FROM bookings WHERE business_id=? AND start_ts>=? AND status IN ('pending','confirmed','completed')`).all(b.id, t0 - 6 * 86400);
  const byDay = {};
  daily.forEach((r) => { const d = todayStr(r.start_ts); byDay[d] = (byDay[d] || 0) + 1; });
  const days = Array.from({ length: 7 }, (_, i) => { const d = addDays(todayStr(), i - 6); return { date: d, count: byDay[d] || 0 }; });
  return {
    today: cnt(t0, t0 + 86400, "'pending','confirmed','completed'").c,
    upcoming: db.prepare("SELECT COUNT(*) c FROM bookings WHERE business_id=? AND status IN ('pending','confirmed') AND start_ts>=?").get(b.id, now).c,
    completed30: done.c, revenue30: done.s, noShow30: noShow,
    rating: b.rating_count ? Math.round((b.rating_sum / b.rating_count) * 10) / 10 : null, rating_count: b.rating_count,
    unique_clients: db.prepare("SELECT COUNT(DISTINCT customer_id) c FROM bookings WHERE business_id=? AND status='completed'").get(b.id).c,
    top_services: db.prepare("SELECT service_name name, COUNT(*) c FROM bookings WHERE business_id=? AND status='completed' GROUP BY service_name ORDER BY c DESC LIMIT 5").all(b.id),
    days,
  };
}));

// ---------- Reklama (Telegram Stars) ----------
router.post('/owner/businesses/:id/promote', wrap(async (req) => {
  const b = owned(req);
  const plan = config.promoPlans.find((p) => p.id === String(req.body.plan));
  if (!plan) fail(400, 'Tarif topilmadi');
  if (!config.botToken) fail(503, 'Bot sozlanmagan');
  const link = await tgApi('createInvoiceLink', {
    title: `Reklama: ${plan.days} kun`.slice(0, 32), description: `«${b.name}» biznesini ${plan.days} kun ro'yxat tepasida ko'rsatish`.slice(0, 255),
    payload: `promo:${b.id}:${plan.id}:${req.user.id}`, provider_token: '', currency: 'XTR',
    prices: [{ label: `${plan.days} kun reklama`, amount: plan.stars }],
  });
  return { link };
}));

// ---------- Admin ----------
const adminOnly = (req, _res, next) => (req.user.is_admin ? next() : next(new HttpError(403, 'Ruxsat yo\'q')));
router.get('/admin/stats', adminOnly, wrap(() => {
  const c = (sql) => db.prepare(sql).get().c;
  return {
    users: c('SELECT COUNT(*) c FROM users'), businesses: c('SELECT COUNT(*) c FROM businesses'), bookings: c('SELECT COUNT(*) c FROM bookings'),
    bookings_today: c(`SELECT COUNT(*) c FROM bookings WHERE created_at>=${dayStart(todayStr())}`),
    promoted: c(`SELECT COUNT(*) c FROM businesses WHERE promoted_until>${nowSec()}`),
    stars: c('SELECT COALESCE(SUM(stars),0) c FROM promotions'),
  };
}));
router.get('/admin/businesses', adminOnly, wrap((req) => {
  const q = req.query.q ? like(String(req.query.q).slice(0, 60)) : '%';
  return db.prepare(`SELECT b.id,b.name,b.city,b.is_blocked,b.is_active,b.promoted_until,b.rating_count,b.owner_id,c.emoji FROM businesses b JOIN categories c ON c.id=b.category_id WHERE b.name LIKE ? ESCAPE '\\' ORDER BY b.id DESC LIMIT 100`).all(q);
}));
router.post('/admin/businesses/:id/block', adminOnly, wrap((req) => {
  db.prepare('UPDATE businesses SET is_blocked=? WHERE id=?').run(req.body.blocked ? 1 : 0, id(req.params.id));
  return { ok: true };
}));
router.post('/admin/businesses/:id/promo', adminOnly, wrap((req) => {
  const days = int(req.body.days, 1, 365, 'Kunlar');
  if (!getBusiness(id(req.params.id))) fail(404, 'Biznes topilmadi');
  return { until: applyPromotion(id(req.params.id), days, 0, null, 'admin') };
}));
router.post('/admin/users/:id/block', adminOnly, wrap((req) => {
  if (config.adminIds.has(id(req.params.id))) fail(400, 'Adminni bloklab bo\'lmaydi');
  db.prepare('UPDATE users SET is_blocked=? WHERE id=?').run(req.body.blocked ? 1 : 0, id(req.params.id));
  return { ok: true };
}));

router.use((_req, res) => res.status(404).json({ error: 'Topilmadi' }));
router.use((err, _req, res, _next) => {
  if (err instanceof HttpError) return res.status(err.status).json({ error: err.message });
  if (err.type === 'entity.parse.failed') return res.status(400).json({ error: "JSON noto'g'ri" });
  console.error('[api]', err);
  res.status(500).json({ error: 'Server xatosi' });
});
export default router;
