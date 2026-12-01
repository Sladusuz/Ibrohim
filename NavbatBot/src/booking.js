import { config } from './config.js';
import { db, tx } from './db.js';
import { nowSec, dayStart, validDate, todayStr, addDays, weekday, toMin, fmtDateTime } from './time.js';
import { send, esc, appButton } from './tg.js';

export class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
const fail = (status, msg) => { throw new HttpError(status, msg); };
const pad = (n) => String(n).padStart(2, '0');
const ACTIVE = "('pending','confirmed')";

export function getBusiness(id) {
  return db.prepare('SELECT * FROM businesses WHERE id=?').get(id);
}

/** Bo'sh vaqtlar ro'yxati */
export function computeSlots(biz, service, dateStr, excludeId = 0) {
  if (!validDate(dateStr)) fail(400, "Sana noto'g'ri");
  const today = todayStr();
  if (dateStr < today || dateStr > addDays(today, biz.max_days_ahead)) return [];
  if (db.prepare('SELECT 1 FROM closed_dates WHERE business_id=? AND date=?').get(biz.id, dateStr)) return [];
  const wh = db.prepare('SELECT * FROM work_hours WHERE business_id=? AND weekday=?').get(biz.id, weekday(dateStr));
  if (!wh || wh.is_off) return [];
  const base = dayStart(dateStr);
  const dayEnd = base + 86400;
  const booked = db.prepare(`SELECT start_ts,end_ts FROM bookings WHERE business_id=? AND status IN ${ACTIVE} AND id<>? AND start_ts<? AND end_ts>?`)
    .all(biz.id, excludeId, dayEnd, base);
  const openM = toMin(wh.open), closeM = toMin(wh.close);
  const bs = wh.break_start ? toMin(wh.break_start) : null, be = wh.break_end ? toMin(wh.break_end) : null;
  const minStart = nowSec() + biz.min_notice_min * 60;
  const dur = service.duration_min;
  const out = [];
  for (let m = openM; m + dur <= closeM; m += biz.slot_step) {
    if (bs !== null && be !== null && m < be && m + dur > bs) continue;
    const start = base + m * 60, end = start + dur * 60;
    if (start < minStart) continue;
    const busy = booked.reduce((n, b) => n + (b.start_ts < end && b.end_ts > start ? 1 : 0), 0);
    out.push({ time: `${pad(Math.floor(m / 60))}:${pad(m % 60)}`, ts: start, available: busy < biz.capacity });
  }
  return out;
}

export function createBooking(user, { business_id, service_id, ts, note }) {
  const biz = getBusiness(business_id);
  if (!biz || !biz.is_active || biz.is_blocked) fail(404, 'Biznes topilmadi');
  if (biz.owner_id === user.id) fail(400, "O'z biznesingizga bron qila olmaysiz");
  const svc = db.prepare('SELECT * FROM services WHERE id=? AND business_id=? AND is_active=1').get(service_id, biz.id);
  if (!svc) fail(404, 'Xizmat topilmadi');
  if (!Number.isInteger(ts)) fail(400, "Vaqt noto'g'ri");
  note = String(note || '').slice(0, 300);

  const noShows = db.prepare("SELECT COUNT(*) c FROM bookings WHERE customer_id=? AND status='no_show' AND start_ts>?")
    .get(user.id, nowSec() - 90 * 86400).c;
  if (noShows >= config.noShowLimit) fail(403, "Ketma-ket kelmaganingiz sababli bron vaqtincha cheklangan. Qo'llab-quvvatlashga murojaat qiling.");

  const booking = tx(() => {
    const dateStr = todayStr(ts);
    const slot = computeSlots(biz, svc, dateStr).find((s) => s.ts === ts);
    if (!slot || !slot.available) fail(409, 'Bu vaqt band bo\'lib qoldi. Boshqa vaqtni tanlang.');
    const active = db.prepare(`SELECT COUNT(*) c FROM bookings WHERE customer_id=? AND status IN ${ACTIVE} AND end_ts>?`).get(user.id, nowSec()).c;
    if (active >= config.maxActiveBookings) fail(429, `Bir vaqtda ${config.maxActiveBookings} tadan ortiq faol bron qilib bo'lmaydi`);
    const end = ts + svc.duration_min * 60;
    const clash = db.prepare(`SELECT 1 FROM bookings WHERE customer_id=? AND status IN ${ACTIVE} AND start_ts<? AND end_ts>?`).get(user.id, end, ts);
    if (clash) fail(409, 'Bu vaqtda sizda boshqa bron bor');
    const status = biz.auto_confirm ? 'confirmed' : 'pending';
    const r = db.prepare('INSERT INTO bookings(business_id,service_id,customer_id,service_name,price,start_ts,end_ts,status,note,created_at) VALUES(?,?,?,?,?,?,?,?,?,?)')
      .run(biz.id, svc.id, user.id, svc.name, svc.price, ts, end, status, note, nowSec());
    return db.prepare('SELECT * FROM bookings WHERE id=?').get(Number(r.lastInsertRowid));
  });

  const who = esc([user.first_name, user.last_name].filter(Boolean).join(' ')) + (user.username ? ` (@${esc(user.username)})` : '');
  send(biz.owner_id,
    `🔔 <b>Yangi bron${booking.status === 'pending' ? ' (tasdiqlash kerak)' : ''}</b>\n🏢 ${esc(biz.name)}\n✂️ ${esc(svc.name)}\n🕒 ${fmtDateTime(ts)}\n👤 ${who}${user.phone ? `\n📞 ${esc(user.phone)}` : ''}${note ? `\n💬 ${esc(note)}` : ''}`,
    { reply_markup: appButton('📋 Ochish', '?owner=1') });
  return booking;
}

const OWNER_TRANSITIONS = {
  pending: ['confirmed', 'cancelled'],
  confirmed: ['completed', 'no_show', 'cancelled'],
};

export function ownerSetStatus(booking, biz, status) {
  if (!(OWNER_TRANSITIONS[booking.status] || []).includes(status)) fail(400, `Holatni "${status}" ga o'zgartirib bo'lmaydi`);
  if ((status === 'completed' || status === 'no_show') && booking.start_ts > nowSec()) fail(400, 'Bron vaqti hali kelmagan');
  db.prepare('UPDATE bookings SET status=?, cancelled_by=? WHERE id=?').run(status, status === 'cancelled' ? 'business' : null, booking.id);
  const t = fmtDateTime(booking.start_ts);
  if (status === 'confirmed') send(booking.customer_id, `✅ Broningiz tasdiqlandi\n🏢 ${esc(biz.name)}\n✂️ ${esc(booking.service_name)}\n🕒 ${t}`, { reply_markup: appButton('📅 Bronlarim') });
  if (status === 'cancelled') send(booking.customer_id, `❌ Afsus, bron bekor qilindi\n🏢 ${esc(biz.name)}\n🕒 ${t}\nBoshqa vaqtni tanlashingiz mumkin.`, { reply_markup: appButton('🔁 Qayta bron', `?biz=${biz.id}`) });
  if (status === 'completed') askRating(booking, biz);
}

export function customerCancel(user, id) {
  const b = db.prepare('SELECT * FROM bookings WHERE id=? AND customer_id=?').get(id, user.id);
  if (!b) fail(404, 'Bron topilmadi');
  if (!['pending', 'confirmed'].includes(b.status)) fail(400, 'Bu bronni bekor qilib bo\'lmaydi');
  const biz = getBusiness(b.business_id);
  if (b.start_ts - nowSec() < biz.cancel_before_min * 60) fail(400, `Boshlanishiga ${biz.cancel_before_min} daqiqadan kam qolganda bekor qilib bo'lmaydi. Biznes bilan bog'laning.`);
  db.prepare("UPDATE bookings SET status='cancelled', cancelled_by='customer' WHERE id=?").run(id);
  send(biz.owner_id, `❌ Mijoz bronni bekor qildi\n🏢 ${esc(biz.name)}\n✂️ ${esc(b.service_name)}\n🕒 ${fmtDateTime(b.start_ts)}`);
}

/** Bronni boshqa vaqtga ko'chirish */
export function reschedule(user, id, ts) {
  if (!Number.isInteger(ts)) fail(400, "Vaqt noto'g'ri");
  const res = tx(() => {
    const b = db.prepare('SELECT * FROM bookings WHERE id=? AND customer_id=?').get(id, user.id);
    if (!b) fail(404, 'Bron topilmadi');
    if (!['pending', 'confirmed'].includes(b.status)) fail(400, "Bu bronni ko'chirib bo'lmaydi");
    const biz = getBusiness(b.business_id);
    if (!biz.is_active || biz.is_blocked) fail(400, 'Biznes hozir bron qabul qilmaydi');
    if (b.start_ts - nowSec() < biz.cancel_before_min * 60) fail(400, `Boshlanishiga ${biz.cancel_before_min} daqiqadan kam qolganda ko'chirib bo'lmaydi`);
    const svc = db.prepare('SELECT * FROM services WHERE id=?').get(b.service_id);
    const slot = computeSlots(biz, { ...svc, duration_min: Math.round((b.end_ts - b.start_ts) / 60) }, todayStr(ts), b.id).find((s) => s.ts === ts);
    if (!slot || !slot.available) fail(409, "Bu vaqt band. Boshqa vaqtni tanlang.");
    const end = ts + (b.end_ts - b.start_ts);
    const clash = db.prepare(`SELECT 1 FROM bookings WHERE customer_id=? AND id<>? AND status IN ${ACTIVE} AND start_ts<? AND end_ts>?`).get(user.id, b.id, end, ts);
    if (clash) fail(409, 'Bu vaqtda sizda boshqa bron bor');
    const status = biz.auto_confirm ? 'confirmed' : 'pending';
    db.prepare('UPDATE bookings SET start_ts=?, end_ts=?, status=?, reminded=0, ask_sent=0 WHERE id=?').run(ts, end, status, b.id);
    return { old: b, biz, status, ts };
  });
  send(res.biz.owner_id, `🔄 <b>Bron ko'chirildi</b>\n🏢 ${esc(res.biz.name)}\n✂️ ${esc(res.old.service_name)}\n❌ ${fmtDateTime(res.old.start_ts)}\n✅ ${fmtDateTime(res.ts)}${res.status === 'pending' ? '\n⏳ Tasdiqlash kerak' : ''}`, { reply_markup: appButton('📋 Ochish', '?owner=1') });
  return { status: res.status, start_ts: res.ts };
}

/** Mijoz "bordim / bormadim" javobi */
export function customerAttend(user, id, came) {
  const b = db.prepare('SELECT * FROM bookings WHERE id=? AND customer_id=?').get(id, user.id);
  if (!b) fail(404, 'Bron topilmadi');
  if (!['pending', 'confirmed'].includes(b.status)) fail(400, 'Bu bron allaqachon yopilgan');
  if (b.start_ts > nowSec()) fail(400, 'Bron vaqti hali kelmagan');
  const biz = getBusiness(b.business_id);
  db.prepare('UPDATE bookings SET status=? WHERE id=?').run(came ? 'completed' : 'no_show', id);
  if (!came) send(biz.owner_id, `⚠️ Mijoz kelmadi deb belgilandi\n🏢 ${esc(biz.name)}\n🕒 ${fmtDateTime(b.start_ts)}`);
  return came;
}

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
    if (ex) { // Baho o'zgarmaydi, faqat izoh qo'shish mumkin
      if (comment && !ex.comment) db.prepare('UPDATE reviews SET comment=? WHERE id=?').run(comment, ex.id);
      return ex.rating;
    }
    db.prepare('INSERT INTO reviews(booking_id,business_id,customer_id,rating,comment,created_at) VALUES(?,?,?,?,?,?)')
      .run(b.id, b.business_id, user.id, rating, comment, nowSec());
    db.prepare('UPDATE businesses SET rating_sum=rating_sum+?, rating_count=rating_count+1 WHERE id=?').run(rating, b.business_id);
    const biz = getBusiness(b.business_id);
    send(biz.owner_id, `⭐ Yangi baho: <b>${rating}/5</b>\n🏢 ${esc(biz.name)}${comment ? `\n💬 ${esc(comment)}` : ''}`);
    return rating;
  });
}

/** Cron: eslatma, "bordingizmi?" so'rovi, muddati o'tgan kutilayotgan bronlar */
export function runScheduler() {
  const now = nowSec();
  const soon = db.prepare("SELECT * FROM bookings WHERE status='confirmed' AND reminded=0 AND start_ts>? AND start_ts<=?").all(now, now + 3600);
  for (const b of soon) {
    db.prepare('UPDATE bookings SET reminded=1 WHERE id=?').run(b.id);
    const biz = getBusiness(b.business_id);
    send(b.customer_id, `⏰ <b>Eslatma:</b> 1 soat ichida broningiz bor\n🏢 ${esc(biz.name)}${biz.address ? `\n📍 ${esc(biz.address)}` : ''}\n🕒 ${fmtDateTime(b.start_ts)}`, { reply_markup: appButton('📅 Bronlarim') });
  }
  db.prepare("UPDATE bookings SET status='expired' WHERE status='pending' AND end_ts<?").run(now);
  const ended = db.prepare("SELECT * FROM bookings WHERE status='confirmed' AND ask_sent=0 AND end_ts<?").all(now);
  for (const b of ended) {
    db.prepare('UPDATE bookings SET ask_sent=1 WHERE id=?').run(b.id);
    const biz = getBusiness(b.business_id);
    send(b.customer_id, `❓ <b>${esc(biz.name)}</b>ga bordingizmi?\n✂️ ${esc(b.service_name)} · ${fmtDateTime(b.start_ts)}`, {
      reply_markup: { inline_keyboard: [[{ text: '✅ Ha, bordim', callback_data: `att:${b.id}:1` }, { text: "❌ Yo'q", callback_data: `att:${b.id}:0` }]] },
    });
  }
}
