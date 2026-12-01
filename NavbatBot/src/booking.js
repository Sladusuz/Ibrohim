import { config } from './config.js';
import { db, tx } from './db.js';
import { nowSec, dayStart, validDate, todayStr, addDays, weekday, toMin, fmtDateTime } from './time.js';
import { send, esc, appButton } from './tg.js';
import { runSubReminders } from './subs.js';

export class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
const fail = (status, msg) => { throw new HttpError(status, msg); };
const pad = (n) => String(n).padStart(2, '0');
/** Joyni band qiladigan bronlar (to'lov kutayotgani 10 daqiqa ushlab turiladi) */
const holdSql = () => `(status IN ('pending','confirmed') OR (status='awaiting_payment' AND expires_at>${nowSec()}))`;
const LIVE = ['pending', 'confirmed'];

export const getBusiness = (id) => db.prepare('SELECT * FROM businesses WHERE id=?').get(id);
/** Faol obunasi (bepul davr ham) bor egalar barcha imkoniyatlardan foydalanadi */
export const isPro = (userId) => !!db.prepare('SELECT 1 FROM users WHERE id=? AND pro_until>?').get(userId, nowSec()) || !!db.prepare('SELECT 1 FROM businesses WHERE owner_id=? AND (sub_free=1 OR sub_until>?) LIMIT 1').get(userId, nowSec());
export const activeStaff = (bizId) => db.prepare('SELECT * FROM staff WHERE business_id=? AND is_active=1 ORDER BY id').all(bizId);

/* ---------------- Narx: aksiya va sodiqlik ---------------- */
export function priceFor(biz, svc, userId) {
  const done = userId ? db.prepare("SELECT COUNT(*) c FROM bookings WHERE business_id=? AND customer_id=? AND status='completed'").get(biz.id, userId).c : 0;
  const pro = isPro(biz.owner_id);
  if (pro && biz.loyalty_every > 0 && (done + 1) % biz.loyalty_every === 0) return { price: 0, reason: 'loyalty', done };
  if (pro && biz.promo_percent > 0 && (!biz.promo_until || biz.promo_until > nowSec()) && (!biz.promo_first_only || done === 0)) {
    return { price: Math.round((svc.price * (100 - biz.promo_percent)) / 100), reason: 'promo', done };
  }
  return { price: svc.price, reason: null, done };
}

/* ---------------- Bo'sh vaqtlar (ustalar bilan) ---------------- */
function dayHours(biz, staffId, dateStr) {
  const wd = weekday(dateStr);
  if (staffId) {
    const h = db.prepare('SELECT * FROM staff_hours WHERE staff_id=? AND weekday=?').get(staffId, wd);
    if (h) return h;
  }
  return db.prepare('SELECT * FROM work_hours WHERE business_id=? AND weekday=?').get(biz.id, wd);
}

function genSlots(biz, dur, dateStr, excludeId, staffId) {
  const wh = dayHours(biz, staffId, dateStr);
  if (!wh || wh.is_off) return [];
  const base = dayStart(dateStr);
  const booked = (staffId
    ? db.prepare(`SELECT start_ts,end_ts FROM bookings WHERE business_id=? AND staff_id=? AND ${holdSql()} AND id<>? AND start_ts<? AND end_ts>?`).all(biz.id, staffId, excludeId, base + 86400, base)
    : db.prepare(`SELECT start_ts,end_ts FROM bookings WHERE business_id=? AND ${holdSql()} AND id<>? AND start_ts<? AND end_ts>?`).all(biz.id, excludeId, base + 86400, base));
  const capacity = staffId ? 1 : biz.capacity;
  const openM = toMin(wh.open), closeM = toMin(wh.close);
  const bs = wh.break_start ? toMin(wh.break_start) : null, be = wh.break_end ? toMin(wh.break_end) : null;
  const minStart = nowSec() + biz.min_notice_min * 60;
  const out = [];
  for (let m = openM; m + dur <= closeM; m += biz.slot_step) {
    if (bs !== null && be !== null && m < be && m + dur > bs) continue;
    const start = base + m * 60, end = start + dur * 60;
    if (start < minStart) continue;
    const busy = booked.reduce((n, b) => n + (b.start_ts < end && b.end_ts > start ? 1 : 0), 0);
    out.push({ time: `${pad(Math.floor(m / 60))}:${pad(m % 60)}`, ts: start, available: busy < capacity });
  }
  return out;
}

export function computeSlots(biz, service, dateStr, excludeId = 0, staffId = 0) {
  if (!validDate(dateStr)) fail(400, "Sana noto'g'ri");
  const today = todayStr();
  if (dateStr < today || dateStr > addDays(today, biz.max_days_ahead)) return [];
  if (db.prepare('SELECT 1 FROM closed_dates WHERE business_id=? AND date=?').get(biz.id, dateStr)) return [];
  const staff = activeStaff(biz.id);
  const dur = service.duration_min;
  if (!staff.length) return genSlots(biz, dur, dateStr, excludeId, 0);
  let pool = staff;
  if (staffId) { pool = staff.filter((s) => s.id === staffId); if (!pool.length) fail(404, 'Usta topilmadi'); }
  const merged = new Map();
  for (const st of pool) {
    for (const sl of genSlots(biz, dur, dateStr, excludeId, st.id)) {
      const cur = merged.get(sl.ts) || { time: sl.time, ts: sl.ts, available: false, staff: [] };
      if (sl.available) { cur.available = true; cur.staff.push(st.id); }
      merged.set(sl.ts, cur);
    }
  }
  return [...merged.values()].sort((a, b) => a.ts - b.ts);
}

/* ---------------- Eng yaqin bo'sh vaqt ---------------- */
const nsCache = new Map();
export const bustNext = (bizId) => nsCache.delete(bizId);
export function nextSlot(biz) {
  const c = nsCache.get(biz.id);
  if (c && c.t > nowSec() - 60) return c.v;
  const m = db.prepare('SELECT MIN(duration_min) d FROM services WHERE business_id=? AND is_active=1').get(biz.id);
  let v = null;
  if (m && m.d) {
    for (let i = 0; i <= Math.min(biz.max_days_ahead, 7) && !v; i++) {
      const sl = computeSlots(biz, { duration_min: m.d }, addDays(todayStr(), i)).find((x) => x.available);
      if (sl) v = sl.ts;
    }
  }
  nsCache.set(biz.id, { t: nowSec(), v });
  return v;
}

/* ---------------- Abonement ---------------- */
function releasePackage(b) {
  if (!b.package_cp_id) return;
  db.prepare('UPDATE customer_packages SET remaining=remaining+1 WHERE id=?').run(b.package_cp_id);
  db.prepare('UPDATE bookings SET package_cp_id=NULL WHERE id=?').run(b.id);
}

export function activatePackage(cpId) {
  const cp = db.prepare('SELECT * FROM customer_packages WHERE id=?').get(cpId);
  if (!cp || cp.status === 'active') return null;
  db.prepare("UPDATE customer_packages SET status='active', expires_at=? WHERE id=?").run(nowSec() + cp.valid_days * 86400, cp.id);
  const biz = getBusiness(cp.business_id);
  send(cp.buyer_id, `🎟 <b>Abonement faollashdi!</b>\n🏢 ${esc(biz.name)}\n📦 ${esc(cp.name)} — ${cp.visits} ta tashrif${cp.gift ? `\n🎁 Sovg'a kodi: <code>${cp.code}</code>\nDo'stingizga yuboring: ilova → Profil → Abonementlarim → «Kod kiritish»` : ''}`, { reply_markup: appButton('🎟 Abonementlarim', '?packages=1') });
  return cp;
}

/* ---------------- Bron yaratish ---------------- */
export function createBooking(user, { business_id, service_id, service_ids, ts, note, staff_id, package_cp_id }) {
  const biz = getBusiness(business_id);
  if (!biz || !biz.is_active || biz.is_blocked) fail(404, 'Biznes topilmadi');
  if (!biz.sub_free && biz.sub_until <= nowSec()) fail(403, 'Bu biznes hozircha bron qabul qilmaydi');
  if (biz.owner_id === user.id) fail(400, "O'z biznesingizga bron qila olmaysiz");
  const ids = Array.isArray(service_ids) && service_ids.length ? [...new Set(service_ids.map(Number))].slice(0, 4) : [Number(service_id)];
  const list = ids.map((i) => db.prepare('SELECT * FROM services WHERE id=? AND business_id=? AND is_active=1').get(i, biz.id));
  if (!list.length || list.some((x) => !x)) fail(404, 'Xizmat topilmadi');
  const svc = { id: list[0].id, name: list.map((x) => x.name).join(' + ').slice(0, 160), price: list.reduce((n, x) => n + x.price, 0), duration_min: list.reduce((n, x) => n + x.duration_min, 0) };
  if (!Number.isInteger(ts)) fail(400, "Vaqt noto'g'ri");
  note = String(note || '').slice(0, 300);
  staff_id = Number(staff_id) || 0;

  const noShows = db.prepare("SELECT COUNT(*) c FROM bookings WHERE customer_id=? AND status='no_show' AND start_ts>?").get(user.id, nowSec() - 90 * 86400).c;
  if (noShows >= config.noShowLimit) fail(403, "Ketma-ket kelmaganingiz sababli bron vaqtincha cheklangan. Qo'llab-quvvatlashga murojaat qiling.");

  const booking = tx(() => {
    const slot = computeSlots(biz, svc, todayStr(ts), 0, staff_id).find((s) => s.ts === ts);
    if (!slot || !slot.available) fail(409, "Bu vaqt band bo'lib qoldi. Boshqa vaqtni tanlang.");
    const active = db.prepare(`SELECT COUNT(*) c FROM bookings WHERE customer_id=? AND ${holdSql()} AND end_ts>?`).get(user.id, nowSec()).c;
    if (active >= config.maxActiveBookings) fail(429, `Bir vaqtda ${config.maxActiveBookings} tadan ortiq faol bron qilib bo'lmaydi`);
    const end = ts + svc.duration_min * 60;
    const clash = db.prepare(`SELECT 1 FROM bookings WHERE customer_id=? AND ${holdSql()} AND start_ts<? AND end_ts>?`).get(user.id, end, ts);
    if (clash) fail(409, 'Bu vaqtda sizda boshqa bron bor');
    let st = null;
    if (activeStaff(biz.id).length) {
      const sid = staff_id || slot.staff[0];
      st = db.prepare('SELECT * FROM staff WHERE id=?').get(sid);
    }
    let pk = null;
    if (package_cp_id) {
      pk = db.prepare("SELECT * FROM customer_packages WHERE id=? AND customer_id=? AND business_id=? AND status='active' AND remaining>0 AND (expires_at=0 OR expires_at>?) AND (gift=0 OR redeemed=1)").get(Number(package_cp_id), user.id, biz.id, nowSec());
      if (!pk) fail(400, 'Abonement topilmadi yoki tugagan');
    }
    const price = pk ? 0 : priceFor(biz, svc, user.id).price;
    const deposit = pk ? 0 : config.paymentToken && isPro(biz.owner_id) && biz.deposit_percent > 0 && price > 0 ? Math.round((price * biz.deposit_percent) / 100) : 0;
    const status = deposit ? 'awaiting_payment' : (biz.auto_confirm ? 'confirmed' : 'pending');
    const r = db.prepare('INSERT INTO bookings(business_id,service_id,customer_id,service_name,price,price_orig,start_ts,end_ts,status,note,created_at,staff_id,staff_name,deposit,expires_at,package_cp_id,service_ids) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)')
      .run(biz.id, svc.id, user.id, svc.name, price, svc.price, ts, end, status, note, nowSec(), st ? st.id : null, st ? st.name : '', deposit, deposit ? nowSec() + 600 : 0, pk ? pk.id : null, ids.join(','));
    if (pk) db.prepare('UPDATE customer_packages SET remaining=remaining-1 WHERE id=?').run(pk.id);
    return db.prepare('SELECT * FROM bookings WHERE id=?').get(Number(r.lastInsertRowid));
  });
  bustNext(biz.id);
  if (booking.status !== 'awaiting_payment') notifyOwnerNew(biz, booking, user);
  return booking;
}

function notifyOwnerNew(biz, b, user) {
  const who = esc([user.first_name, user.last_name].filter(Boolean).join(' ')) + (user.username ? ` (@${esc(user.username)})` : '');
  send(biz.owner_id,
    `🔔 <b>Yangi bron${b.status === 'pending' ? ' (tasdiqlash kerak)' : ''}</b>\n🏢 ${esc(biz.name)}\n✂️ ${esc(b.service_name)}${b.staff_name ? `\n👤 Usta: ${esc(b.staff_name)}` : ''}\n🕒 ${fmtDateTime(b.start_ts)}\n👥 ${who}${user.phone ? `\n📞 ${esc(user.phone)}` : ''}${b.deposit ? `\n💳 Depozit to'langan: ${b.deposit.toLocaleString('ru-RU')} so'm` : ''}${b.note ? `\n💬 ${esc(b.note)}` : ''}`,
    { reply_markup: appButton('📋 Ochish', '?owner=1') });
}

/** Depozit to'langandan keyin */
export function markDepositPaid(bookingId, userId, amountTiyin) {
  const b = db.prepare('SELECT * FROM bookings WHERE id=? AND customer_id=?').get(bookingId, userId);
  if (!b || b.status !== 'awaiting_payment') return null;
  const biz = getBusiness(b.business_id);
  const status = biz.auto_confirm ? 'confirmed' : 'pending';
  db.prepare('UPDATE bookings SET status=?, expires_at=0 WHERE id=?').run(status, b.id);
  const nb = { ...b, status };
  notifyOwnerNew(biz, nb, db.prepare('SELECT * FROM users WHERE id=?').get(userId));
  return { b: nb, biz };
}

/* ---------------- Holat o'zgarishlari ---------------- */
const OWNER_TRANSITIONS = { pending: ['confirmed', 'cancelled'], confirmed: ['completed', 'no_show', 'cancelled'] };

export function ownerSetStatus(booking, biz, status) {
  if (!(OWNER_TRANSITIONS[booking.status] || []).includes(status)) fail(400, "Bu holatga o'tkazib bo'lmaydi");
  if ((status === 'completed' || status === 'no_show') && booking.start_ts > nowSec()) fail(400, 'Bron vaqti hali kelmagan');
  db.prepare('UPDATE bookings SET status=?, cancelled_by=? WHERE id=?').run(status, status === 'cancelled' ? 'business' : null, booking.id);
  const t = fmtDateTime(booking.start_ts);
  if (status === 'confirmed') send(booking.customer_id, `✅ Broningiz tasdiqlandi\n🏢 ${esc(biz.name)}\n✂️ ${esc(booking.service_name)}\n🕒 ${t}`, { reply_markup: appButton('📅 Bronlarim') });
  if (status === 'cancelled') {
    send(booking.customer_id, `❌ Afsus, bron bekor qilindi\n🏢 ${esc(biz.name)}\n🕒 ${t}${booking.deposit ? "\n💳 Depozit qaytarilishi uchun biznes bilan bog'laning." : ''}\nBoshqa vaqtni tanlashingiz mumkin.`, { reply_markup: appButton('🔁 Qayta bron', `?biz=${biz.id}`) });
    releasePackage(booking); bustNext(biz.id);
    notifyWaitlist(biz, todayStr(booking.start_ts));
  }
  if (status === 'completed') askRating(booking, biz);
}

export function customerCancel(user, id) {
  const b = db.prepare('SELECT * FROM bookings WHERE id=? AND customer_id=?').get(id, user.id);
  if (!b) fail(404, 'Bron topilmadi');
  if (![...LIVE, 'awaiting_payment'].includes(b.status)) fail(400, "Bu bronni bekor qilib bo'lmaydi");
  const biz = getBusiness(b.business_id);
  if (b.status !== 'awaiting_payment' && b.start_ts - nowSec() < biz.cancel_before_min * 60) fail(400, `Boshlanishiga ${biz.cancel_before_min} daqiqadan kam qolganda bekor qilib bo'lmaydi. Biznes bilan bog'laning.`);
  db.prepare("UPDATE bookings SET status='cancelled', cancelled_by='customer' WHERE id=?").run(id);
  releasePackage(b); bustNext(biz.id);
  if (b.status !== 'awaiting_payment') send(biz.owner_id, `❌ Mijoz bronni bekor qildi\n🏢 ${esc(biz.name)}\n✂️ ${esc(b.service_name)}\n🕒 ${fmtDateTime(b.start_ts)}`);
  notifyWaitlist(biz, todayStr(b.start_ts));
}

export function reschedule(user, id, ts) {
  if (!Number.isInteger(ts)) fail(400, "Vaqt noto'g'ri");
  const res = tx(() => {
    const b = db.prepare('SELECT * FROM bookings WHERE id=? AND customer_id=?').get(id, user.id);
    if (!b) fail(404, 'Bron topilmadi');
    if (!LIVE.includes(b.status)) fail(400, "Bu bronni ko'chirib bo'lmaydi");
    const biz = getBusiness(b.business_id);
    if (!biz.is_active || biz.is_blocked) fail(400, 'Biznes hozir bron qabul qilmaydi');
    if (b.start_ts - nowSec() < biz.cancel_before_min * 60) fail(400, `Boshlanishiga ${biz.cancel_before_min} daqiqadan kam qolganda ko'chirib bo'lmaydi`);
    const dur = Math.round((b.end_ts - b.start_ts) / 60);
    const slot = computeSlots(biz, { duration_min: dur }, todayStr(ts), b.id, b.staff_id || 0).find((s) => s.ts === ts);
    if (!slot || !slot.available) fail(409, 'Bu vaqt band. Boshqa vaqtni tanlang.');
    const end = ts + (b.end_ts - b.start_ts);
    const clash = db.prepare(`SELECT 1 FROM bookings WHERE customer_id=? AND id<>? AND ${holdSql()} AND start_ts<? AND end_ts>?`).get(user.id, b.id, end, ts);
    if (clash) fail(409, 'Bu vaqtda sizda boshqa bron bor');
    const status = biz.auto_confirm ? 'confirmed' : 'pending';
    db.prepare('UPDATE bookings SET start_ts=?, end_ts=?, status=?, reminded=0, ask_sent=0 WHERE id=?').run(ts, end, status, b.id);
    return { old: b, biz, status, ts };
  });
  send(res.biz.owner_id, `🔄 <b>Bron ko'chirildi</b>\n🏢 ${esc(res.biz.name)}\n✂️ ${esc(res.old.service_name)}\n❌ ${fmtDateTime(res.old.start_ts)}\n✅ ${fmtDateTime(res.ts)}${res.status === 'pending' ? '\n⏳ Tasdiqlash kerak' : ''}`, { reply_markup: appButton('📋 Ochish', '?owner=1') });
  bustNext(res.biz.id);
  notifyWaitlist(res.biz, todayStr(res.old.start_ts));
  return { status: res.status, start_ts: res.ts };
}

export function customerAttend(user, id, came) {
  const b = db.prepare('SELECT * FROM bookings WHERE id=? AND customer_id=?').get(id, user.id);
  if (!b) fail(404, 'Bron topilmadi');
  if (!LIVE.includes(b.status)) fail(400, 'Bu bron allaqachon yopilgan');
  if (b.start_ts > nowSec()) fail(400, 'Bron vaqti hali kelmagan');
  const biz = getBusiness(b.business_id);
  db.prepare('UPDATE bookings SET status=? WHERE id=?').run(came ? 'completed' : 'no_show', id);
  if (!came) send(biz.owner_id, `⚠️ Mijoz kelmadi deb belgilandi\n🏢 ${esc(biz.name)}\n🕒 ${fmtDateTime(b.start_ts)}`);
  return came;
}

/* ---------------- Kutish ro'yxati ---------------- */
export function joinWaitlist(user, bizId, date) {
  const biz = getBusiness(bizId);
  if (!biz || !biz.is_active || biz.is_blocked) fail(404, 'Biznes topilmadi');
  if (!validDate(date) || date < todayStr() || date > addDays(todayStr(), biz.max_days_ahead)) fail(400, "Sana noto'g'ri");
  db.prepare('INSERT OR IGNORE INTO waitlist(business_id,customer_id,date,created_at) VALUES(?,?,?,?)').run(biz.id, user.id, date, nowSec());
}
export function notifyWaitlist(biz, dateStr) {
  const rows = db.prepare('SELECT * FROM waitlist WHERE business_id=? AND date=?').all(biz.id, dateStr);
  for (const w of rows) {
    db.prepare('DELETE FROM waitlist WHERE id=?').run(w.id);
    send(w.customer_id, `🔔 <b>Bo'sh vaqt chiqdi!</b>\n🏢 ${esc(biz.name)}\n📅 ${dateStr.split('-').reverse().join('.')}\nTezroq band qiling 👇`, { reply_markup: appButton('📅 Bron qilish', `?biz=${biz.id}`) });
  }
}

/* ---------------- Baho ---------------- */
export function askRating(b, biz) {
  const kb = [[1, 2, 3, 4, 5].map((n) => ({ text: `${n}⭐`, callback_data: `rate:${b.id}:${n}` }))];
  send(b.customer_id, `⭐ <b>${esc(biz.name)}</b> xizmatini baholang\n✂️ ${esc(b.service_name)}`, { reply_markup: { inline_keyboard: kb } });
}

export function addReview(user, bookingId, rating, comment) {
  rating = Number(rating);
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) fail(400, "Baho 1 dan 5 gacha bo'lishi kerak");
  comment = String(comment || '').trim().slice(0, 500);
  return tx(() => {
    const b = db.prepare('SELECT * FROM bookings WHERE id=? AND customer_id=?').get(bookingId, user.id);
    if (!b) fail(404, 'Bron topilmadi');
    if (b.status !== 'completed') fail(400, 'Faqat xizmatdan foydalangandan keyin baholash mumkin');
    const ex = db.prepare('SELECT * FROM reviews WHERE booking_id=?').get(b.id);
    if (ex) {
      if (comment && !ex.comment) db.prepare('UPDATE reviews SET comment=? WHERE id=?').run(comment, ex.id);
      return ex.rating;
    }
    db.prepare('INSERT INTO reviews(booking_id,business_id,customer_id,rating,comment,created_at) VALUES(?,?,?,?,?,?)').run(b.id, b.business_id, user.id, rating, comment, nowSec());
    db.prepare('UPDATE businesses SET rating_sum=rating_sum+?, rating_count=rating_count+1 WHERE id=?').run(rating, b.business_id);
    const biz = getBusiness(b.business_id);
    send(biz.owner_id, `⭐ Yangi baho: <b>${rating}/5</b>\n🏢 ${esc(biz.name)}${b.staff_name ? `\n👤 ${esc(b.staff_name)}` : ''}${comment ? `\n💬 ${esc(comment)}` : ''}`);
    return rating;
  });
}

/** Admin sharhni yashirsa, reyting qayta hisoblanadi */
export function hideReview(reviewId) {
  tx(() => {
    const r = db.prepare('SELECT * FROM reviews WHERE id=? AND is_hidden=0').get(reviewId);
    if (!r) return;
    db.prepare('UPDATE reviews SET is_hidden=1 WHERE id=?').run(r.id);
    db.prepare('UPDATE businesses SET rating_sum=rating_sum-?, rating_count=rating_count-1 WHERE id=?').run(r.rating, r.business_id);
  });
}

/* ---------------- Rejalashtirilgan ishlar ---------------- */
export function runScheduler() {
  const now = nowSec();
  const soon = db.prepare("SELECT * FROM bookings WHERE status='confirmed' AND reminded=0 AND start_ts>? AND start_ts<=?").all(now, now + 3600);
  for (const b of soon) {
    db.prepare('UPDATE bookings SET reminded=1 WHERE id=?').run(b.id);
    const biz = getBusiness(b.business_id);
    send(b.customer_id, `⏰ <b>Eslatma:</b> 1 soat ichida broningiz bor\n🏢 ${esc(biz.name)}${biz.address ? `\n📍 ${esc(biz.address)}` : ''}\n🕒 ${fmtDateTime(b.start_ts)}`, { reply_markup: appButton('📅 Bronlarim') });
  }
  const unpaid = db.prepare("SELECT * FROM bookings WHERE status='awaiting_payment' AND expires_at<=?").all(now);
  for (const b of unpaid) {
    db.prepare("UPDATE bookings SET status='expired' WHERE id=?").run(b.id);
    releasePackage(b);
    send(b.customer_id, "⌛ Depozit to'lanmagani uchun bron bekor qilindi. Qayta urinib ko'ring.", { reply_markup: appButton('🔁 Qayta bron', `?biz=${b.business_id}`) });
  }
  for (const b of db.prepare("SELECT * FROM bookings WHERE status='pending' AND end_ts<?").all(now)) { db.prepare("UPDATE bookings SET status='expired' WHERE id=?").run(b.id); releasePackage(b); }
  const ended = db.prepare("SELECT * FROM bookings WHERE status='confirmed' AND ask_sent=0 AND end_ts<?").all(now);
  for (const b of ended) {
    db.prepare('UPDATE bookings SET ask_sent=1 WHERE id=?').run(b.id);
    const biz = getBusiness(b.business_id);
    send(b.customer_id, `❓ <b>${esc(biz.name)}</b>ga bordingizmi?\n✂️ ${esc(b.service_name)} · ${fmtDateTime(b.start_ts)}`, {
      reply_markup: { inline_keyboard: [[{ text: '✅ Ha, bordim', callback_data: `att:${b.id}:1` }, { text: "❌ Yo'q", callback_data: `att:${b.id}:0` }]] },
    });
  }
  db.prepare('DELETE FROM waitlist WHERE date<?').run(todayStr());
  runRebook(now);
  runSubReminders(now);
}

/** Oxirgi tashrifdan keyin "qayta bron qilasizmi?" eslatmasi (haftasiga ko'pi bilan 1 ta) */
export function runRebook(now = nowSec()) {
  const rows = db.prepare(`SELECT k.*, b.name AS biz_name, b.rebook_days FROM bookings k JOIN businesses b ON b.id=k.business_id JOIN users u ON u.id=k.customer_id
    WHERE k.status='completed' AND k.rebook_sent=0 AND b.rebook_days>0 AND b.is_active=1 AND b.is_blocked=0 AND (b.sub_free=1 OR b.sub_until>? ) AND u.notify_marketing=1 AND u.last_rebook_ts<?
    AND k.end_ts < ? - b.rebook_days*86400 AND k.end_ts > ? - 120*86400
    AND NOT EXISTS (SELECT 1 FROM bookings x WHERE x.customer_id=k.customer_id AND x.business_id=k.business_id AND x.end_ts>k.end_ts AND x.status IN ('pending','confirmed','awaiting_payment','completed'))
    ORDER BY k.end_ts DESC LIMIT 40`).all(now, now - 7 * 86400, now, now);
  const seen = new Set();
  for (const b of rows) {
    if (seen.has(b.customer_id)) continue;
    seen.add(b.customer_id);
    db.prepare('UPDATE bookings SET rebook_sent=1 WHERE customer_id=? AND business_id=?').run(b.customer_id, b.business_id);
    db.prepare('UPDATE users SET last_rebook_ts=? WHERE id=?').run(now, b.customer_id);
    const weeks = Math.max(1, Math.round((now - b.end_ts) / (7 * 86400)));
    send(b.customer_id, `💈 <b>${esc(b.biz_name)}</b>ga oxirgi marta ${weeks} hafta oldin borgan edingiz.\nQayta bron qilasizmi?`, { reply_markup: appButton('📅 Bo\'sh vaqtni ko\'rish', `?biz=${b.business_id}`) });
  }
  return seen.size;
}
