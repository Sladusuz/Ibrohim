import express from 'express';
import { json, raw } from './body.js';
import crypto from 'node:crypto';
import { lazyLimit } from './ratelimit.js';
import { config } from './config.js';
import { db } from './db.js';
import { authMiddleware } from './auth.js';
import { api as tgApi, notifyAdmins, send, esc, appButton } from './tg.js';
import { putImage, removeImage } from './storage.js';
import { subPrice, trialDays, payInstructions, subStatus, startTrialFor, extendSub, isLive } from './subs.js';
import { searchBusinesses, matchCategories, suggestServices, bustSearch } from './search.js';
import { captureError } from '#monitor';
import { botUsername, applyPromotion } from './bot.js';
import { nowSec, todayStr, addDays, dayStart, validDate, validHHMM, toMin } from './time.js';
import {
  HttpError, getBusiness, computeSlots, createBooking, ownerSetStatus,
  customerCancel, customerAttend, addReview, reschedule, isPro, priceFor, activeStaff, joinWaitlist, hideReview, nextSlot, bustNext, activatePackage,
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
function bizInput(b, user) {
  const category_id = String(b.category_id || '');
  if (!catExists.get(category_id)) fail(400, "Kategoriya noto'g'ri");
  const phone = str(b.phone, 0, 20, 'Telefon');
  if (phone && !phoneRe.test(phone)) fail(400, "Telefon raqami noto'g'ri");
  const step = int(b.slot_step, 5, 120, 'Vaqt qadami');
  const num = (v, lo, hi, label) => { if (v === '' || v === null || v === undefined) return null; const n = Number(v); if (!Number.isFinite(n) || n < lo || n > hi) fail(400, `${label} noto'g'ri`); return n; };
  const promo_percent = int(b.promo_percent || 0, 0, 90, 'Chegirma foizi');
  const loyalty_every = int(b.loyalty_every || 0, 0, 30, 'Sodiqlik');
  const deposit_percent = int(b.deposit_percent || 0, 0, 100, 'Depozit foizi');
  if (!isPro(user.id) && (promo_percent || loyalty_every || deposit_percent)) fail(402, 'Aksiya, sodiqlik va depozit — Pro obuna imkoniyati');
  let promo_until = 0;
  if (b.promo_until) { if (!validDate(String(b.promo_until))) fail(400, "Aksiya sanasi noto'g'ri"); promo_until = dayStart(String(b.promo_until)) + 86400; }
  return {
    rebook_days: int(b.rebook_days === undefined || b.rebook_days === '' ? config.rebookDefaultDays : b.rebook_days, 0, 365, 'Qayta eslatma'),
    lat: num(b.lat, -90, 90, 'Kenglik'), lng: num(b.lng, -180, 180, 'Uzunlik'), promo_percent, loyalty_every, deposit_percent, promo_until,
    promo_title: str(b.promo_title, 0, 60, 'Aksiya nomi'), promo_first_only: b.promo_first_only ? 1 : 0,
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
const LIST_SQL = (uid, now, lang = 'uz') => ({
  sql: `SELECT b.id,b.name,b.description,b.address,b.city,b.phone,b.emoji,b.category_id,b.rating_sum,b.rating_count,
  b.lat,b.lng,b.verified,
  ${catCol(lang)} AS cat_name, c.emoji AS cat_emoji, ${SCORE} AS score,
  (SELECT file FROM photos p WHERE p.business_id=b.id ORDER BY p.sort,p.id LIMIT 1) AS cover,
  (SELECT COUNT(*) FROM staff st WHERE st.business_id=b.id AND st.is_active=1) AS staff_count,
  CASE WHEN b.promo_percent>0 AND (b.promo_until=0 OR b.promo_until>${now}) AND (SELECT pro_until FROM users u WHERE u.id=b.owner_id)>${now} THEN b.promo_percent ELSE 0 END AS promo_percent,
  CASE WHEN b.promo_percent>0 AND (b.promo_until=0 OR b.promo_until>${now}) AND (SELECT pro_until FROM users u WHERE u.id=b.owner_id)>${now} THEN b.promo_title ELSE '' END AS promo_title,
  CASE WHEN b.promoted_until>${now} THEN 1 ELSE 0 END AS promoted,
  CASE WHEN ${openNowSql()} THEN 1 ELSE 0 END AS open_now,
  (SELECT MIN(price) FROM services s WHERE s.business_id=b.id AND s.is_active=1) AS min_price,
  EXISTS(SELECT 1 FROM favorites f WHERE f.business_id=b.id AND f.user_id=${uid}) AS is_fav
  FROM businesses b JOIN categories c ON c.id=b.category_id
  WHERE b.is_active=1 AND b.is_blocked=0 AND (b.sub_free=1 OR b.sub_until>${now}) AND EXISTS(SELECT 1 FROM services s WHERE s.business_id=b.id AND s.is_active=1)`,
});
const km = (la1, lo1, la2, lo2) => { const R = 6371, d = Math.PI / 180, a = Math.sin(((la2 - la1) * d) / 2) ** 2 + Math.cos(la1 * d) * Math.cos(la2 * d) * Math.sin(((lo2 - lo1) * d) / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(a)); };
const shape = (r, geo) => ({ ...r, verified: !!r.verified, distance_km: geo && r.lat != null ? Math.round(km(geo.lat, geo.lng, r.lat, r.lng) * 10) / 10 : null, rating: r.rating_count ? Math.round((r.rating_sum / r.rating_count) * 10) / 10 : null, promoted: !!r.promoted, open_now: !!r.open_now, is_fav: !!r.is_fav, rating_sum: undefined });
const like = (s) => `%${s.replace(/[\\%_]/g, (m) => '\\' + m)}%`;

const catCol = (lang) => (lang === 'ru' ? "CASE WHEN c.name_ru<>'' THEN c.name_ru ELSE c.name END" : lang === 'en' ? "CASE WHEN c.name_en<>'' THEN c.name_en ELSE c.name END" : 'c.name');
const LANGS = ['uz', 'ru', 'en'];
const router = express.Router();
router.use(json(20_000));
router.get('/health', (_q, res) => { try { db.prepare('SELECT 1').get(); res.json({ ok: true }); } catch { res.status(500).json({ ok: false }); } });
router.use(lazyLimit({ windowMs: 60_000, limit: 240, standardHeaders: true, legacyHeaders: false, validate: false }));
router.use(authMiddleware);
router.use((req, _res, next) => { const h = req.get('x-lang'); req.lang = LANGS.includes(h) ? h : req.user.lang; next(); });
const writeLimit = lazyLimit({ windowMs: 60_000, limit: 40, keyGenerator: (req) => `u${req.user.id}`, validate: false, message: { error: "Juda ko'p so'rov. Biroz kuting." } });
router.use((req, res, next) => (req.method === 'GET' ? next() : writeLimit(req, res, next)));

// ---------- Profil ----------
router.get('/me', wrap((req) => ({
  user: { id: req.user.id, first_name: req.user.first_name, last_name: req.user.last_name, username: req.user.username, phone: req.user.phone, city: req.user.city, is_admin: req.user.is_admin, lang: req.user.lang, lang_set: req.user.lang_set, notify_marketing: req.user.notify_marketing, pro_until: req.user.pro_until, bonus_days: req.user.bonus_days },
  sub: { price: subPrice(), trial_days: trialDays(), instructions: payInstructions(), online: !!config.paymentToken, trial_used: !!req.user.trial_used },
  pro: isPro(req.user.id), pro_plans: config.proPlans, limits: config.limits, payments: !!config.paymentToken,
  support: config.supportUsername, commission: config.commissionPercent,
  referrals: db.prepare('SELECT COUNT(*) c FROM users WHERE referred_by=?').get(req.user.id).c,
  has_business: !!db.prepare('SELECT 1 FROM businesses WHERE owner_id=?').get(req.user.id),
  bot: botUsername, now: nowSec(), today: todayStr(), tz: config.tzOffsetMin, plans: config.promoPlans,
})));
router.put('/me', wrap((req) => {
  const phone = str(req.body.phone, 0, 20, 'Telefon');
  if (phone && !phoneRe.test(phone)) fail(400, "Telefon raqami noto'g'ri");
  db.prepare('UPDATE users SET phone=?, city=? WHERE id=?').run(phone, str(req.body.city, 0, 60, 'Shahar'), req.user.id);
  if (LANGS.includes(req.body.lang)) db.prepare('UPDATE users SET lang=?, lang_set=1 WHERE id=?').run(req.body.lang, req.user.id);
  if (req.body.notify_marketing !== undefined) db.prepare('UPDATE users SET notify_marketing=? WHERE id=?').run(req.body.notify_marketing ? 1 : 0, req.user.id);
  return { ok: true };
}));

// ---------- Katalog ----------
router.get('/categories', wrap((req) => db.prepare(`
  SELECT c.id,${catCol(req.lang)} AS name,c.emoji,EXISTS(SELECT 1 FROM files f WHERE f.name='cat-'||c.id||'.jpg') AS photo,(SELECT COUNT(*) FROM businesses b WHERE b.category_id=c.id AND b.is_active=1 AND b.is_blocked=0 AND EXISTS(SELECT 1 FROM services s WHERE s.business_id=b.id AND s.is_active=1)) AS count
  FROM categories c ORDER BY c.sort`).all()));

router.get('/businesses', wrap((req) => {
  const { sql } = LIST_SQL(req.user.id, nowSec(), req.lang);
  const where = []; const args = [];
  const gl = Number(req.query.lat), gn = Number(req.query.lng);
  const geo = req.query.lat !== undefined && Math.abs(gl) <= 90 && Math.abs(gn) <= 180 && Number.isFinite(gl) && Number.isFinite(gn) ? { lat: gl, lng: gn } : null;
  if (req.query.category) { where.push('b.category_id=?'); args.push(String(req.query.category)); }
  if (req.query.city) { where.push('b.city LIKE ? ESCAPE \'\\\''); args.push(like(String(req.query.city).slice(0, 60))); }
  let ranked = null;
  if (req.query.q) {
    ranked = searchBusinesses(String(req.query.q).slice(0, 60)) || [];
    if (!ranked.length) return [];
    where.push(`b.id IN (${ranked.map((r) => r.id).join(',')})`);
  }
  if (req.query.fav === '1') { where.push('EXISTS(SELECT 1 FROM favorites f WHERE f.business_id=b.id AND f.user_id=?)'); args.push(req.user.id); }
  if (req.query.open === '1') where.push(openNowSql());
  if (req.query.geo === '1') where.push('b.lat IS NOT NULL');
  const mr = Number(req.query.minrating);
  if (mr >= 1 && mr <= 5) { where.push('(b.rating_count>0 AND b.rating_sum*1.0/b.rating_count>=?)'); args.push(mr); }
  const c2 = geo ? Math.cos((geo.lat * Math.PI) / 180) ** 2 : 1;
  const sort = req.query.sort === 'near' && geo ? `CASE WHEN b.lat IS NULL THEN 1 ELSE 0 END, ((b.lat-${geo.lat})*(b.lat-${geo.lat})+(b.lng-${geo.lng})*(b.lng-${geo.lng})*${c2})` : req.query.sort === 'price' ? 'min_price ASC' : req.query.sort === 'new' ? 'b.id DESC' : req.query.sort === 'reviews' ? 'b.rating_count DESC, score DESC' : 'score DESC, b.rating_count DESC, b.id DESC';
  const limit = Math.min(Math.max(parseInt(req.query.limit) || 20, 1), req.query.geo === '1' ? 150 : 50);
  const offset = Math.max(parseInt(req.query.offset) || 0, 0);
  let rows = db.prepare(`${sql}${where.length ? ' AND ' + where.join(' AND ') : ''} ORDER BY promoted DESC, ${sort} LIMIT ? OFFSET ?`).all(...args, ranked ? 300 : limit, ranked ? 0 : offset);
  if (ranked) { // qidiruvda avval mosligi, keyin odatiy tartib (reklama, reyting)
    const sc = new Map(ranked.map((r) => [r.id, r.score]));
    rows = rows.map((r, i) => ({ r, i })).sort((a, b) => (sc.get(b.r.id) - sc.get(a.r.id)) || (a.i - b.i)).map((x) => x.r).slice(offset, offset + limit);
  }
  return rows.map((r) => ({ ...shape(r, geo), next_ts: req.query.geo === '1' ? null : nextSlot(getBusiness(r.id)) }));
}));

router.get('/search/suggest', wrap((req) => {
  const q = String(req.query.q || '').slice(0, 40).trim();
  if (q.length < 2) return { categories: [], businesses: [], services: [] };
  const cats = db.prepare(`SELECT c.id, ${catCol(req.lang)} AS name, c.emoji FROM categories c ORDER BY c.sort`).all();
  const ids = (searchBusinesses(q) || []).slice(0, 5).map((r) => r.id);
  const businesses = ids.length ? db.prepare(`SELECT b.id,b.name,b.emoji,c.emoji AS cat_emoji,${catCol(req.lang)} AS cat_name FROM businesses b JOIN categories c ON c.id=b.category_id WHERE b.id IN (${ids.join(',')})`).all()
    .sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id)) : [];
  return { categories: matchCategories(q, cats).slice(0, 4), businesses, services: suggestServices(q) };
}));

router.get('/businesses/:id', wrap((req) => {
  const bid = id(req.params.id);
  const { sql } = LIST_SQL(req.user.id, nowSec(), req.lang);
  const noSvc = sql.replace(/ AND EXISTS\(SELECT 1 FROM services s WHERE s\.business_id=b\.id AND s\.is_active=1\)$/, '');
  const row = db.prepare(`${noSvc} AND b.id=?`).get(bid);
  if (!row) fail(404, 'Biznes topilmadi');
  const b = getBusiness(bid);
  const owner = db.prepare('SELECT pro_until FROM users WHERE id=?').get(b.owner_id);
  const proOwner = owner.pro_until > nowSec();
  const done = db.prepare("SELECT COUNT(*) c FROM bookings WHERE business_id=? AND customer_id=? AND status='completed'").get(bid, req.user.id).c;
  return {
    ...shape(row),
    slot_step: b.slot_step, max_days_ahead: b.max_days_ahead, auto_confirm: !!b.auto_confirm, cancel_before_min: b.cancel_before_min,
    promo_first_only: !!b.promo_first_only, promo_until: row.promo_percent ? b.promo_until : 0,
    loyalty: proOwner && b.loyalty_every ? { every: b.loyalty_every, done: done % b.loyalty_every } : null,
    deposit_percent: proOwner && config.paymentToken ? b.deposit_percent : 0,
    next_ts: nextSlot(b),
    rebook_days: b.rebook_days,
    packages: db.prepare('SELECT id,name,visits,price,valid_days FROM packages WHERE business_id=? AND is_active=1 ORDER BY price').all(bid),
    my_packages: db.prepare("SELECT id,name,remaining,expires_at FROM customer_packages WHERE business_id=? AND customer_id=? AND status='active' AND remaining>0 AND (expires_at=0 OR expires_at>?) AND (gift=0 OR redeemed=1)").all(bid, req.user.id, nowSec()),
    services: db.prepare('SELECT id,name,price,duration_min FROM services WHERE business_id=? AND is_active=1 ORDER BY price,id').all(bid)
      .map((sv) => { const pr = priceFor(b, sv, req.user.id); return { ...sv, final_price: pr.price, discount: pr.reason }; }),
    staff: db.prepare(`SELECT st.id,st.name,st.role,st.emoji,
      (SELECT AVG(r.rating) FROM reviews r JOIN bookings k ON k.id=r.booking_id WHERE k.staff_id=st.id AND r.is_hidden=0) AS rating,
      (SELECT COUNT(*) FROM reviews r JOIN bookings k ON k.id=r.booking_id WHERE k.staff_id=st.id AND r.is_hidden=0) AS rating_count
      FROM staff st WHERE st.business_id=? AND st.is_active=1 ORDER BY st.id`).all(bid),
    photos: db.prepare('SELECT id,file FROM photos WHERE business_id=? ORDER BY sort,id').all(bid),
    hours: db.prepare('SELECT weekday,is_off,open,close,break_start,break_end FROM work_hours WHERE business_id=? ORDER BY weekday').all(bid),
    closed: db.prepare('SELECT date FROM closed_dates WHERE business_id=? AND date>=?').all(bid, todayStr()).map((r) => r.date),
    reviews: db.prepare(`SELECT r.id,r.rating,r.comment,r.reply,r.photo,r.created_at,u.first_name,k.staff_name FROM reviews r JOIN users u ON u.id=r.customer_id JOIN bookings k ON k.id=r.booking_id WHERE r.business_id=? AND r.is_hidden=0 ORDER BY r.id DESC LIMIT 30`).all(bid),
    dist: db.prepare('SELECT rating, COUNT(*) c FROM reviews WHERE business_id=? AND is_hidden=0 GROUP BY rating').all(bid),
  };
}));

router.get('/businesses/:id/slots', wrap((req) => {
  const biz = getBusiness(id(req.params.id));
  if (!biz || !biz.is_active || biz.is_blocked || !isLive(biz)) fail(404, 'Biznes topilmadi');
  const sids = String(req.query.services || req.query.service || '').split(',').map(Number).filter((n) => Number.isInteger(n) && n > 0).slice(0, 4);
  const found = sids.map((i) => db.prepare('SELECT * FROM services WHERE id=? AND business_id=? AND is_active=1').get(i, biz.id));
  if (!found.length || found.some((x) => !x)) fail(404, 'Xizmat topilmadi');
  const svc = { duration_min: found.reduce((n, x) => n + x.duration_min, 0) };
  return computeSlots(biz, svc, String(req.query.date), Number(req.query.exclude) || 0, Number(req.query.staff) || 0);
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
  const b = createBooking(req.user, { business_id: id(req.body.business_id), service_id: Number(req.body.service_id) || 0, service_ids: Array.isArray(req.body.service_ids) ? req.body.service_ids : undefined, ts: req.body.ts, note: req.body.note, staff_id: req.body.staff_id, package_cp_id: req.body.package_cp_id });
  return { booking: b };
}));
router.get('/bookings', wrap((req) => db.prepare(`
  SELECT k.id,k.business_id,k.service_id,k.service_name,k.staff_name,k.deposit,k.expires_at,k.price_orig,k.price,k.start_ts,k.end_ts,k.status,k.note,b.name AS biz_name,b.emoji AS biz_emoji,b.address,b.phone AS biz_phone,b.cancel_before_min,
  r.rating AS my_rating, r.comment AS my_comment, r.photo AS my_photo
  FROM bookings k JOIN businesses b ON b.id=k.business_id LEFT JOIN reviews r ON r.booking_id=k.id
  WHERE k.customer_id=? ORDER BY k.start_ts DESC LIMIT 100`).all(req.user.id)));
router.post('/bookings/:id/cancel', wrap((req) => { customerCancel(req.user, id(req.params.id)); return { ok: true }; }));
router.post('/bookings/:id/reschedule', wrap((req) => ({ ok: true, ...reschedule(req.user, id(req.params.id), req.body.ts) })));
router.post('/bookings/:id/attend', wrap((req) => ({ ok: true, came: customerAttend(req.user, id(req.params.id), !!req.body.came) })));
router.post('/bookings/:id/review', wrap((req) => ({ ok: true, rating: addReview(req.user, id(req.params.id), req.body.rating, req.body.comment) })));

// ---------- Biznes egasi ----------
function owned(req) {
  if (req.method !== 'GET') bustSearch();
  const b = getBusiness(id(req.params.id));
  if (!b || b.owner_id !== req.user.id) fail(404, 'Biznes topilmadi');
  return b;
}
const setExtra = (bid, v) => db.prepare('UPDATE businesses SET rebook_days=?,lat=?,lng=?,promo_title=?,promo_percent=?,promo_until=?,promo_first_only=?,loyalty_every=?,deposit_percent=? WHERE id=?').run(v.rebook_days, v.lat, v.lng, v.promo_title, v.promo_percent, v.promo_until, v.promo_first_only, v.loyalty_every, v.deposit_percent, bid);
const defaultHours = db.prepare('INSERT INTO work_hours(business_id,weekday,is_off,open,close) VALUES(?,?,?,?,?)');

router.get('/owner/businesses', wrap((req) => db.prepare(`
  SELECT b.*, ${catCol(req.lang)} AS cat_name, c.emoji AS cat_emoji, CASE WHEN b.promoted_until>? THEN 1 ELSE 0 END promoted,
  (SELECT COUNT(*) FROM bookings k WHERE k.business_id=b.id AND k.status='pending') AS pending_count
  FROM businesses b JOIN categories c ON c.id=b.category_id WHERE b.owner_id=? ORDER BY b.id`).all(nowSec(), req.user.id)
  .map((b) => ({ ...b, sub: { ...subStatus(b), price: subPrice(), request: !!b.sub_request }, promoted: !!b.promoted, rating: b.rating_count ? Math.round((b.rating_sum / b.rating_count) * 10) / 10 : null }))));

router.post('/owner/businesses', wrap((req) => {
  const n = db.prepare('SELECT COUNT(*) c FROM businesses WHERE owner_id=?').get(req.user.id).c;
  const lim = isPro(req.user.id) ? config.limits.proBusinesses : config.limits.freeBusinesses;
  if (n >= lim) fail(402, isPro(req.user.id) ? `Eng ko'pi bilan ${lim} ta biznes` : `Bepul tarifda ${lim} ta biznes. Ko'proq uchun Pro obunaga o'ting.`);
  const v = bizInput(req.body, req.user);
  const r = db.prepare(`INSERT INTO businesses(owner_id,category_id,name,description,address,city,phone,emoji,slot_step,capacity,auto_confirm,min_notice_min,max_days_ahead,cancel_before_min,is_active,created_at)
    VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(req.user.id, v.category_id, v.name, v.description, v.address, v.city, v.phone, v.emoji, v.slot_step, v.capacity, v.auto_confirm, v.min_notice_min, v.max_days_ahead, v.cancel_before_min, v.is_active, nowSec());
  const bid = Number(r.lastInsertRowid);
  setExtra(bid, v);
  const trial = startTrialFor(req.user.id, bid);
  for (let d = 0; d < 7; d++) defaultHours.run(bid, d, d === 6 ? 1 : 0, '09:00', '18:00');
  if (trial.trial) notifyAdmins(`🆕 Yangi biznes: <b>${esc(v.name)}</b> (#${bid}) — ${trial.days} kun bepul davr`);
  return { id: bid, trial };
}));
router.put('/owner/businesses/:id', wrap((req) => {
  const b = owned(req); const v = bizInput(req.body, req.user);
  setExtra(b.id, v);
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
    business: { ...b, promoted: b.promoted_until > nowSec(), sub: { ...subStatus(b), price: subPrice(), request: !!b.sub_request } },
    services: db.prepare('SELECT * FROM services WHERE business_id=? AND is_active=1 ORDER BY id').all(b.id),
    hours: db.prepare('SELECT * FROM work_hours WHERE business_id=? ORDER BY weekday').all(b.id),
    reviews: db.prepare('SELECT r.id,r.rating,r.comment,r.reply,r.created_at,u.first_name FROM reviews r JOIN users u ON u.id=r.customer_id WHERE r.business_id=? AND r.is_hidden=0 ORDER BY r.id DESC LIMIT 50').all(b.id),
    staff: db.prepare('SELECT * FROM staff WHERE business_id=? AND is_active=1 ORDER BY id').all(b.id).map((st) => ({ ...st, hours: db.prepare('SELECT * FROM staff_hours WHERE staff_id=? ORDER BY weekday').all(st.id) })),
    photos: db.prepare('SELECT id,file FROM photos WHERE business_id=? ORDER BY sort,id').all(b.id),
    packages: db.prepare('SELECT * FROM packages WHERE business_id=? AND is_active=1 ORDER BY price').all(b.id),
    pro: isPro(req.user.id),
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
  const sid = Number(db.prepare('INSERT INTO services(business_id,name,price,duration_min) VALUES(?,?,?,?)').run(b.id, v.name, v.price, v.duration).lastInsertRowid);
  if (req.user.referred_by && !req.user.ref_rewarded) {
    db.prepare('UPDATE users SET ref_rewarded=1 WHERE id=?').run(req.user.id);
    db.prepare('UPDATE users SET bonus_days=bonus_days+7 WHERE id=?').run(req.user.referred_by);
    send(req.user.referred_by, "🎁 Siz taklif qilgan biznes ro'yxatdan o'tdi! Sizga <b>+7 kun</b> bepul reklama bonusi qo'shildi (Biznes → Reklama).");
  }
  return { id: sid };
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
  return db.prepare(`SELECT k.id,k.service_name,k.staff_name,k.deposit,k.price,k.start_ts,k.end_ts,k.status,k.note,u.first_name,u.last_name,u.username,u.phone,
    (SELECT COUNT(*) FROM bookings x WHERE x.customer_id=k.customer_id AND x.status='no_show') AS no_shows
    FROM bookings k JOIN users u ON u.id=k.customer_id WHERE k.business_id=? AND k.status<>'awaiting_payment' AND k.start_ts>=? AND k.start_ts<? ORDER BY k.start_ts`).all(b.id, from, from + 86400);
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
  return db.prepare(`SELECT b.id,b.name,b.city,b.is_blocked,b.is_active,b.promoted_until,b.rating_count,b.owner_id,b.verified,b.verify_requested,c.emoji FROM businesses b JOIN categories c ON c.id=b.category_id WHERE b.name LIKE ? ESCAPE '\\' ORDER BY b.verify_requested DESC, b.id DESC LIMIT 100`).all(q);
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


// ---------- Ustalar ----------
function staffOwned(req) {
  const st = db.prepare('SELECT s.*, b.owner_id FROM staff s JOIN businesses b ON b.id=s.business_id WHERE s.id=?').get(id(req.params.sid));
  if (!st || st.owner_id !== req.user.id) fail(404, 'Usta topilmadi');
  return st;
}
function parseHours(hrs) {
  if (!Array.isArray(hrs) || hrs.length !== 7) fail(400, '7 kunlik jadval kerak');
  return hrs.map((h, i) => {
    if (h.is_off) return [i, 1, '09:00', '18:00', null, null];
    if (!validHHMM(h.open) || !validHHMM(h.close) || toMin(h.open) >= toMin(h.close)) fail(400, `${i + 1}-kun: ish vaqti noto'g'ri`);
    const bs = h.break_start || null, be = h.break_end || null;
    if ((bs || be) && (!validHHMM(bs) || !validHHMM(be) || toMin(bs) >= toMin(be) || toMin(bs) < toMin(h.open) || toMin(be) > toMin(h.close))) fail(400, `${i + 1}-kun: tanaffus vaqti noto'g'ri`);
    return [i, 0, h.open, h.close, bs, be];
  });
}
router.post('/owner/businesses/:id/staff', wrap((req) => {
  const b = owned(req);
  const lim = isPro(req.user.id) ? config.limits.proStaff : config.limits.freeStaff;
  if (db.prepare('SELECT COUNT(*) c FROM staff WHERE business_id=? AND is_active=1').get(b.id).c >= lim) fail(402, isPro(req.user.id) ? `Eng ko'pi bilan ${lim} usta` : `Bepul tarifda ${lim} tagacha usta. Ko'proq uchun Pro obunaga o'ting.`);
  const sid = Number(db.prepare('INSERT INTO staff(business_id,name,role,emoji) VALUES(?,?,?,?)').run(b.id, str(req.body.name, 2, 40, 'Ism'), str(req.body.role, 0, 40, 'Lavozim'), [...String(req.body.emoji || '')].slice(0, 2).join('')).lastInsertRowid);
  for (const h of db.prepare('SELECT * FROM work_hours WHERE business_id=?').all(b.id)) db.prepare('INSERT INTO staff_hours(staff_id,weekday,is_off,open,close,break_start,break_end) VALUES(?,?,?,?,?,?,?)').run(sid, h.weekday, h.is_off, h.open, h.close, h.break_start, h.break_end);
  return { id: sid };
}));
router.put('/owner/staff/:sid', wrap((req) => {
  const st = staffOwned(req);
  db.prepare('UPDATE staff SET name=?,role=?,emoji=? WHERE id=?').run(str(req.body.name, 2, 40, 'Ism'), str(req.body.role, 0, 40, 'Lavozim'), [...String(req.body.emoji || '')].slice(0, 2).join(''), st.id);
  return { ok: true };
}));
router.delete('/owner/staff/:sid', wrap((req) => {
  const st = staffOwned(req);
  const n = db.prepare("SELECT COUNT(*) c FROM bookings WHERE staff_id=? AND status IN ('pending','confirmed') AND end_ts>?").get(st.id, nowSec()).c;
  if (n) fail(400, `Bu ustada ${n} ta faol bron bor. Avval ularni yakunlang yoki bekor qiling.`);
  db.prepare('UPDATE staff SET is_active=0 WHERE id=?').run(st.id);
  return { ok: true };
}));
router.put('/owner/staff/:sid/hours', wrap((req) => {
  const st = staffOwned(req);
  const up = db.prepare('INSERT INTO staff_hours(staff_id,weekday,is_off,open,close,break_start,break_end) VALUES(?,?,?,?,?,?,?) ON CONFLICT(staff_id,weekday) DO UPDATE SET is_off=excluded.is_off,open=excluded.open,close=excluded.close,break_start=excluded.break_start,break_end=excluded.break_end');
  parseHours(req.body.hours).forEach((r) => up.run(st.id, ...r.slice(0)));
  return { ok: true };
}));

// ---------- Rasmlar ----------
function sniff(buf) {
  if (buf.length > 12 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'jpg';
  if (buf.length > 12 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png';
  if (buf.length > 12 && buf.subarray(0, 4).toString() === 'RIFF' && buf.subarray(8, 12).toString() === 'WEBP') return 'webp';
  return null;
}
router.post('/owner/businesses/:id/photos', raw({ type: ['image/jpeg', 'image/png', 'image/webp'], limit: 4_000_000 }), wrap(async (req) => {
  const b = owned(req);
  if (!Buffer.isBuffer(req.body) || !req.body.length) fail(400, 'Rasm yuborilmadi');
  const ext = sniff(req.body);
  if (!ext) fail(400, "Faqat JPG, PNG yoki WEBP rasm qabul qilinadi");
  const lim = isPro(req.user.id) ? config.limits.proPhotos : config.limits.freePhotos;
  if (db.prepare('SELECT COUNT(*) c FROM photos WHERE business_id=?').get(b.id).c >= lim) fail(402, isPro(req.user.id) ? `Eng ko'pi bilan ${lim} ta rasm` : `Bepul tarifda ${lim} tagacha rasm. Ko'proq uchun Pro obunaga o'ting.`);
  const file = await putImage(req.body, ext);
  const mx = db.prepare('SELECT COALESCE(MAX(sort),0) m FROM photos WHERE business_id=?').get(b.id).m;
  return { id: Number(db.prepare('INSERT INTO photos(business_id,file,sort,created_at) VALUES(?,?,?,?)').run(b.id, file, mx + 1, nowSec()).lastInsertRowid), file };
}));
function photoOwned(req) {
  const ph = db.prepare('SELECT p.*, b.owner_id FROM photos p JOIN businesses b ON b.id=p.business_id WHERE p.id=?').get(id(req.params.pid));
  if (!ph || ph.owner_id !== req.user.id) fail(404, 'Rasm topilmadi');
  return ph;
}
router.delete('/owner/photos/:pid', wrap((req) => {
  const ph = photoOwned(req);
  db.prepare('DELETE FROM photos WHERE id=?').run(ph.id);
  removeImage(ph.file);
  return { ok: true };
}));
router.post('/owner/photos/:pid/cover', wrap((req) => {
  const ph = photoOwned(req);
  const mn = db.prepare('SELECT COALESCE(MIN(sort),0) m FROM photos WHERE business_id=?').get(ph.business_id).m;
  db.prepare('UPDATE photos SET sort=? WHERE id=?').run(mn - 1, ph.id);
  return { ok: true };
}));

// ---------- Kutish ro'yxati, depozit, shikoyat ----------
router.post('/waitlist', wrap((req) => { joinWaitlist(req.user, id(req.body.business_id), String(req.body.date)); return { ok: true }; }));
router.post('/bookings/:id/pay', wrap(async (req) => {
  const b = db.prepare('SELECT * FROM bookings WHERE id=? AND customer_id=?').get(id(req.params.id), req.user.id);
  if (!b) fail(404, 'Bron topilmadi');
  if (b.status !== 'awaiting_payment' || b.expires_at <= nowSec()) fail(400, "To'lov muddati tugagan. Qayta bron qiling.");
  if (!config.paymentToken) fail(503, "To'lov tizimi sozlanmagan");
  const link = await tgApi('createInvoiceLink', {
    title: 'Bron depoziti', description: `${b.service_name} — depozit`.slice(0, 255), payload: `dep:${b.id}:${req.user.id}`,
    provider_token: config.paymentToken, currency: 'UZS', prices: [{ label: 'Depozit', amount: b.deposit * 100 }],
  });
  return { link };
}));
router.post('/reports', wrap((req) => {
  const type = String(req.body.type);
  if (!['business', 'review'].includes(type)) fail(400, "Turi noto'g'ri");
  const tid = id(req.body.id);
  const ok = type === 'business' ? getBusiness(tid) : db.prepare('SELECT 1 FROM reviews WHERE id=?').get(tid);
  if (!ok) fail(404, 'Topilmadi');
  const reason = str(req.body.reason, 3, 300, 'Sabab');
  const r = db.prepare('INSERT OR IGNORE INTO reports(reporter_id,target_type,target_id,reason,created_at) VALUES(?,?,?,?,?)').run(req.user.id, type, tid, reason, nowSec());
  if (r.changes) notifyAdmins(`🚩 <b>Yangi shikoyat</b>\n${type === 'business' ? '🏢 Biznes' : '⭐ Sharh'} #${tid}\n💬 ${esc(reason)}`);
  return { ok: true };
}));

// ---------- Pro, bonus, tasdiqlash ----------
router.post('/pro/buy', wrap(async (req) => {
  const plan = config.proPlans.find((p) => p.id === String(req.body.plan));
  if (!plan) fail(400, 'Tarif topilmadi');
  if (!config.botToken) fail(503, 'Bot sozlanmagan');
  const link = await tgApi('createInvoiceLink', {
    title: `Navbat Pro: ${plan.days} kun`.slice(0, 32), description: "Cheksiz biznes, ustalar, rasmlar, aksiya, sodiqlik va depozit imkoniyatlari",
    payload: `pro:${req.user.id}:${plan.id}`, provider_token: '', currency: 'XTR', prices: [{ label: `Pro ${plan.days} kun`, amount: plan.stars }],
  });
  return { link };
}));
router.post('/owner/businesses/:id/promote-bonus', wrap((req) => {
  const b = owned(req);
  const days = int(req.body.days, 1, 365, 'Kunlar');
  const u = db.prepare('SELECT bonus_days FROM users WHERE id=?').get(req.user.id);
  if (days > u.bonus_days) fail(400, `Bonus kunlaringiz: ${u.bonus_days}`);
  db.prepare('UPDATE users SET bonus_days=bonus_days-? WHERE id=?').run(days, req.user.id);
  return { until: applyPromotion(b.id, days, 0, null, 'bonus') };
}));
router.post('/owner/businesses/:id/verify-request', wrap((req) => {
  const b = owned(req);
  db.prepare('UPDATE businesses SET verify_requested=1 WHERE id=?').run(b.id);
  notifyAdmins(`✅ Tasdiqlash so'rovi: <b>${esc(b.name)}</b> (#${b.id})`);
  return { ok: true };
}));

// ---------- Admin: shikoyatlar va tasdiqlash ----------
router.get('/admin/reports', adminOnly, wrap(() => db.prepare("SELECT * FROM reports WHERE status='open' ORDER BY id DESC LIMIT 50").all().map((r) => ({
  ...r,
  target: r.target_type === 'business' ? db.prepare('SELECT id,name FROM businesses WHERE id=?').get(r.target_id) : db.prepare('SELECT r.id,r.rating,r.comment,r.business_id FROM reviews r WHERE r.id=?').get(r.target_id),
}))));
router.post('/admin/reports/:rid', adminOnly, wrap((req) => {
  const r = db.prepare('SELECT * FROM reports WHERE id=?').get(id(req.params.rid));
  if (!r) fail(404, 'Topilmadi');
  const action = String(req.body.action);
  if (action === 'hide_review' && r.target_type === 'review') hideReview(r.target_id);
  else if (action === 'block_business' && r.target_type === 'business') db.prepare('UPDATE businesses SET is_blocked=1 WHERE id=?').run(r.target_id);
  else if (action !== 'dismiss') fail(400, "Amal noto'g'ri");
  db.prepare("UPDATE reports SET status='closed' WHERE id=?").run(r.id);
  return { ok: true };
}));
router.post('/admin/businesses/:id/verify', adminOnly, wrap((req) => {
  db.prepare('UPDATE businesses SET verified=?, verify_requested=0 WHERE id=?').run(req.body.verified ? 1 : 0, id(req.params.id));
  return { ok: true };
}));
router.post('/admin/users/:id/pro', adminOnly, wrap((req) => {
  const days = int(req.body.days, 1, 3650, 'Kunlar');
  db.prepare('UPDATE users SET pro_until=MAX(pro_until,?)+? WHERE id=?').run(nowSec(), days * 86400, id(req.params.id));
  return { ok: true };
}));


// ---------- Sharhga rasm ----------
router.post('/bookings/:id/review-photo', raw({ type: ['image/jpeg', 'image/png', 'image/webp'], limit: 4_000_000 }), wrap(async (req) => {
  const r = db.prepare('SELECT r.*, k.customer_id AS cid FROM reviews r JOIN bookings k ON k.id=r.booking_id WHERE r.booking_id=?').get(id(req.params.id));
  if (!r || r.cid !== req.user.id) fail(404, 'Sharh topilmadi');
  if (!Buffer.isBuffer(req.body) || !req.body.length) fail(400, 'Rasm yuborilmadi');
  const ext = sniff(req.body);
  if (!ext) fail(400, 'Faqat JPG, PNG yoki WEBP rasm qabul qilinadi');
  if (r.photo) await removeImage(r.photo);
  const file = await putImage(req.body, ext);
  db.prepare('UPDATE reviews SET photo=? WHERE id=?').run(file, r.id);
  return { photo: file };
}));

// ---------- Abonement va sovg'a sertifikati ----------
const codeGen = () => { const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; let c = ''; const b = crypto.randomBytes(8); for (let i = 0; i < 8; i++) c += A[b[i] % A.length]; return c; };
function pkgOwned(req) {
  const p = db.prepare('SELECT pk.*, b.owner_id FROM packages pk JOIN businesses b ON b.id=pk.business_id WHERE pk.id=?').get(id(req.params.pid));
  if (!p || p.owner_id !== req.user.id) fail(404, 'Abonement topilmadi');
  return p;
}
router.post('/owner/businesses/:id/packages', wrap((req) => {
  const b = owned(req);
  if (db.prepare('SELECT COUNT(*) c FROM packages WHERE business_id=? AND is_active=1').get(b.id).c >= 10) fail(400, "Eng ko'pi bilan 10 ta abonement");
  const r = db.prepare('INSERT INTO packages(business_id,name,visits,price,valid_days) VALUES(?,?,?,?,?)').run(b.id, str(req.body.name, 2, 60, 'Nomi'), int(req.body.visits, 2, 100, 'Tashriflar soni'), int(req.body.price, 1000, 100_000_000, 'Narx'), int(req.body.valid_days, 7, 730, 'Amal qilish muddati'));
  return { id: Number(r.lastInsertRowid) };
}));
router.delete('/owner/packages/:pid', wrap((req) => { const p = pkgOwned(req); db.prepare('UPDATE packages SET is_active=0 WHERE id=?').run(p.id); return { ok: true }; }));
router.get('/owner/cpackages', wrap((req) => db.prepare(`SELECT cp.id,cp.name,cp.price,cp.gift,cp.created_at,b.name AS biz_name,u.first_name,u.username FROM customer_packages cp JOIN businesses b ON b.id=cp.business_id JOIN users u ON u.id=cp.buyer_id
  WHERE b.owner_id=? AND cp.status='pending' ORDER BY cp.id DESC LIMIT 50`).all(req.user.id)));
router.post('/owner/cpackages/:cid/activate', wrap((req) => {
  const cp = db.prepare('SELECT cp.*, b.owner_id FROM customer_packages cp JOIN businesses b ON b.id=cp.business_id WHERE cp.id=?').get(id(req.params.cid));
  if (!cp || cp.owner_id !== req.user.id) fail(404, 'Topilmadi');
  if (!activatePackage(cp.id)) fail(400, 'Allaqachon faollashgan');
  return { ok: true };
}));
router.post('/packages/:pid/buy', wrap(async (req) => {
  const pk = db.prepare('SELECT pk.*, b.owner_id, b.name AS biz_name, b.is_active, b.is_blocked FROM packages pk JOIN businesses b ON b.id=pk.business_id WHERE pk.id=? AND pk.is_active=1').get(id(req.params.pid));
  if (!pk || !pk.is_active || pk.is_blocked) fail(404, 'Abonement topilmadi');
  if (pk.owner_id === req.user.id) fail(400, "O'z abonementingizni sotib ola olmaysiz");
  const gift = req.body.gift ? 1 : 0;
  const pending = db.prepare("SELECT COUNT(*) c FROM customer_packages WHERE buyer_id=? AND status='pending'").get(req.user.id).c;
  if (pending >= 5) fail(429, "Tasdiqlanmagan buyurtmalar ko'p. Avval ularni yakunlang.");
  const cpId = Number(db.prepare('INSERT INTO customer_packages(package_id,business_id,customer_id,buyer_id,name,remaining,visits,price,valid_days,gift,code,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)')
    .run(pk.id, pk.business_id, req.user.id, req.user.id, pk.name, pk.visits, pk.visits, pk.price, pk.valid_days, gift, gift ? codeGen() : null, nowSec()).lastInsertRowid);
  if (config.paymentToken) {
    const link = await tgApi('createInvoiceLink', { title: pk.name.slice(0, 32), description: `${pk.biz_name} — ${pk.visits} ta tashrif`.slice(0, 255), payload: `pkg:${cpId}:${req.user.id}`, provider_token: config.paymentToken, currency: 'UZS', prices: [{ label: pk.name.slice(0, 32), amount: pk.price * 100 }] });
    return { id: cpId, link };
  }
  send(pk.owner_id, `🎟 <b>Abonement buyurtmasi</b>\n🏢 ${esc(pk.biz_name)}\n📦 ${esc(pk.name)} — ${pk.price.toLocaleString('ru-RU')} so'm${gift ? '\n🎁 Sovg\'a' : ''}\n👤 ${esc(req.user.first_name)}${req.user.username ? ` (@${esc(req.user.username)})` : ''}\nTo'lovni olgach ilovada faollashtiring.`, { reply_markup: appButton('📋 Ochish', '?owner=1') });
  return { id: cpId, pending: true };
}));
router.get('/my/packages', wrap((req) => db.prepare(`SELECT cp.id,cp.name,cp.remaining,cp.visits,cp.status,cp.expires_at,cp.gift,cp.redeemed,cp.business_id,b.name AS biz_name,b.emoji,
  CASE WHEN cp.buyer_id=? AND cp.gift=1 AND cp.redeemed=0 THEN cp.code ELSE NULL END AS code
  FROM customer_packages cp JOIN businesses b ON b.id=cp.business_id
  WHERE (cp.customer_id=? AND (cp.gift=0 OR cp.redeemed=1)) OR (cp.buyer_id=? AND cp.gift=1 AND cp.redeemed=0) ORDER BY cp.id DESC LIMIT 50`).all(req.user.id, req.user.id, req.user.id)));
router.post('/packages/redeem', wrap((req) => {
  const code = String(req.body.code || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (code.length !== 8) fail(400, "Kod noto'g'ri");
  const cp = db.prepare("SELECT * FROM customer_packages WHERE code=? AND gift=1 AND redeemed=0 AND status='active'").get(code);
  if (!cp) fail(404, 'Kod topilmadi yoki ishlatilgan');
  if (cp.buyer_id === req.user.id) fail(400, "O'zingizga sovg'a qila olmaysiz");
  db.prepare('UPDATE customer_packages SET customer_id=?, redeemed=1 WHERE id=?').run(req.user.id, cp.id);
  send(cp.buyer_id, `🎁 Sovg'angiz qabul qilindi: <b>${esc(cp.name)}</b> — ${esc(req.user.first_name)} uni faollashtirdi.`);
  return { ok: true };
}));

// ---------- Obuna (1-oy bepul, keyin oyiga to'lov) ----------
router.post('/owner/businesses/:id/subscribe', wrap(async (req) => {
  const b = owned(req);
  const months = int(req.body.months || 1, 1, 12, 'Oylar');
  if (!config.paymentToken) fail(503, "Onlayn to'lov hozircha ulanmagan. To'lovni ko'rsatilgan usulda amalga oshirib, «To'lov qildim» tugmasini bosing.");
  const amount = subPrice() * months;
  const link = await tgApi('createInvoiceLink', {
    title: `Navbat obunasi: ${months} oy`.slice(0, 32), description: `«${b.name}» biznesi uchun ${months} oylik obuna`.slice(0, 255),
    payload: `sub:${b.id}:${months}:${req.user.id}`, provider_token: config.paymentToken, currency: 'UZS', prices: [{ label: `${months} oylik obuna`, amount: amount * 100 }],
  });
  return { link, amount };
}));
router.post('/owner/businesses/:id/sub-request', wrap((req) => {
  const b = owned(req);
  db.prepare('UPDATE businesses SET sub_request=1 WHERE id=?').run(b.id);
  notifyAdmins(`💳 <b>To'lov so'rovi</b>\n🏢 ${esc(b.name)} (#${b.id})\n👤 ${esc(req.user.first_name)}${req.user.username ? ` @${esc(req.user.username)}` : ''} (ID ${req.user.id})\n💰 ${subPrice().toLocaleString('ru-RU')} so'm — tasdiqlash uchun admin panelga kiring`);
  return { ok: true };
}));

// ---------- Hisob-kitob (komissiya va to'lovlar) ----------
const ledgerFor = (ownerId) => {
  const ids = db.prepare('SELECT id FROM businesses WHERE owner_id=?').all(ownerId).map((r) => r.id);
  if (!ids.length) return { gross: 0, fees: 0, paid: 0, balance: 0, items: [], payouts: [] };
  const ph = ids.map(() => '?').join(',');
  const t = db.prepare(`SELECT COALESCE(SUM(amount),0) g, COALESCE(SUM(fee),0) f FROM payments WHERE refunded=0 AND business_id IN (${ph})`).get(...ids);
  const paid = db.prepare(`SELECT COALESCE(SUM(amount),0) a FROM payouts WHERE business_id IN (${ph})`).get(...ids).a;
  return {
    gross: t.g, fees: t.f, paid, balance: t.g - t.f - paid,
    items: db.prepare(`SELECT p.id,p.kind,p.amount,p.fee,p.refunded,p.created_at,b.name AS biz_name FROM payments p JOIN businesses b ON b.id=p.business_id WHERE p.business_id IN (${ph}) ORDER BY p.id DESC LIMIT 30`).all(...ids),
    payouts: db.prepare(`SELECT po.amount,po.note,po.created_at,b.name AS biz_name FROM payouts po JOIN businesses b ON b.id=po.business_id WHERE po.business_id IN (${ph}) ORDER BY po.id DESC LIMIT 20`).all(...ids),
  };
};
router.get('/owner/ledger', wrap((req) => ({ ...ledgerFor(req.user.id), commission: config.commissionPercent })));
router.get('/admin/finance', adminOnly, wrap(() => {
  const t = db.prepare('SELECT COALESCE(SUM(amount),0) g, COALESCE(SUM(fee),0) f FROM payments WHERE refunded=0 AND business_id IS NOT NULL').get();
  const paid = db.prepare('SELECT COALESCE(SUM(amount),0) a FROM payouts').get().a;
  const per = db.prepare(`SELECT b.id,b.name,b.owner_id,COALESCE(SUM(CASE WHEN p.refunded=0 THEN p.amount-p.fee ELSE 0 END),0) AS net,
    (SELECT COALESCE(SUM(amount),0) FROM payouts po WHERE po.business_id=b.id) AS paid FROM businesses b JOIN payments p ON p.business_id=b.id GROUP BY b.id ORDER BY net DESC LIMIT 100`).all()
    .map((r) => ({ ...r, balance: r.net - r.paid })).filter((r) => r.balance !== 0 || r.net > 0);
  return { gross: t.g, fees: t.f, paid, owed: t.g - t.f - paid, businesses: per, commission: config.commissionPercent };
}));
router.post('/admin/businesses/:id/payout', adminOnly, wrap((req) => {
  const amount = int(req.body.amount, 1, 1_000_000_000, 'Summa');
  db.prepare('INSERT INTO payouts(business_id,amount,note,created_at) VALUES(?,?,?,?)').run(id(req.params.id), amount, str(req.body.note, 0, 120, 'Izoh'), nowSec());
  const b = getBusiness(id(req.params.id));
  if (b) send(b.owner_id, `💸 <b>To'lov o'tkazildi:</b> ${amount.toLocaleString('ru-RU')} so'm\n🏢 ${esc(b.name)}`);
  return { ok: true };
}));
router.post('/admin/payments/:pid/refund', adminOnly, wrap((req) => { db.prepare('UPDATE payments SET refunded=? WHERE id=?').run(req.body.refunded ? 1 : 0, id(req.params.pid)); return { ok: true }; }));

// ---------- Mijoz xatolari ----------
router.post('/client-error', lazyLimit({ windowMs: 60_000, limit: 10, keyGenerator: (req) => `ce${req.user.id}`, validate: false }), wrap((req) => {
  const e = new Error(String(req.body.message || 'client error').slice(0, 300)); e.stack = String(req.body.stack || '').slice(0, 2000);
  console.warn('[client-error]', e.message, String(req.body.url || '').slice(0, 120));
  captureError(e, { url: req.body.url, user: req.user.id });
  return { ok: true };
}));

router.use((_req, res) => res.status(404).json({ error: 'Topilmadi' }));
router.use((err, _req, res, _next) => {
  if (err instanceof HttpError) return res.status(err.status).json({ error: err.message });
  if (err.type === 'entity.parse.failed') return res.status(400).json({ error: "JSON noto'g'ri" });
  if (err.status === 413) return res.status(413).json({ error: 'Hajm juda katta' });
  console.error('[api]', err); captureError(err);
  res.status(500).json({ error: 'Server xatosi' });
});
export default router;
