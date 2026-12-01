import { db } from './db.js';
import { config } from './config.js';
import { nowSec, fmtDateTime } from './time.js';
import { send, esc, appButton, notifyAdmins } from './tg.js';

/* ---------- Sozlamalar (admin paneldan o'zgartiriladi) ---------- */
export const getSetting = (k, d = '') => { const r = db.prepare('SELECT value FROM settings WHERE key=?').get(k); return r ? r.value : d; };
export const setSetting = (k, v) => db.prepare('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').run(k, String(v));
export const subPrice = () => Math.max(1000, Number(getSetting('sub_price', config.subPrice)) || config.subPrice);
export const trialDays = () => Math.max(0, Number(getSetting('trial_days', config.trialDays)) || 0);
export const payInstructions = () => getSetting('pay_instructions', '');

/** Biznes mijozlarga ko'rinadimi (bepul davr / to'langan / admin bergan) */
export const subLiveSql = (now = nowSec()) => `(b.sub_free=1 OR b.sub_until>${now})`;
export const isLive = (biz) => !!biz && (!!biz.sub_free || biz.sub_until > nowSec());

export function subStatus(biz) {
  const now = nowSec();
  if (biz.sub_free) return { state: 'free', until: 0, days_left: null };
  const days_left = Math.ceil((biz.sub_until - now) / 86400);
  if (biz.sub_until <= now) return { state: 'expired', until: biz.sub_until, days_left: 0 };
  const paid = db.prepare("SELECT 1 FROM sub_payments WHERE business_id=? AND method<>'trial' AND amount>=0 LIMIT 1").get(biz.id);
  return { state: paid ? 'active' : 'trial', until: biz.sub_until, days_left };
}

/** Yangi biznes: egasining birinchi biznesiga bepul davr beriladi (boshqalariga — faqat to'lovdan keyin) */
export function startTrialFor(ownerId, bizId) {
  const u = db.prepare('SELECT trial_used FROM users WHERE id=?').get(ownerId);
  const days = trialDays();
  const now = nowSec();
  if (u && !u.trial_used && days > 0) {
    const until = now + days * 86400;
    db.prepare('UPDATE businesses SET sub_until=?, sub_notified=99 WHERE id=?').run(until, bizId);
    db.prepare("INSERT INTO sub_payments(business_id,owner_id,method,days,amount,note,paid_until,created_at) VALUES(?,?,'trial',?,0,'Birinchi oy bepul',?,?)").run(bizId, ownerId, days, until, now);
    db.prepare('UPDATE users SET trial_used=1 WHERE id=?').run(ownerId);
    return { trial: true, days, until };
  }
  return { trial: false, days: 0, until: 0 };
}

/** Obunani uzaytiradi (to'lov, admin yoki qo'lda) */
export function extendSub(bizId, days, { amount = 0, method = 'manual', note = '', charge = null } = {}) {
  const biz = db.prepare('SELECT * FROM businesses WHERE id=?').get(bizId);
  if (!biz) return null;
  const now = nowSec();
  const until = Math.max(now, biz.sub_until) + days * 86400;
  db.prepare('UPDATE businesses SET sub_until=?, sub_notified=99, sub_request=0 WHERE id=?').run(until, bizId);
  db.prepare('INSERT INTO sub_payments(business_id,owner_id,method,days,amount,note,charge_id,paid_until,created_at) VALUES(?,?,?,?,?,?,?,?,?)').run(bizId, biz.owner_id, method, days, amount, String(note).slice(0, 200), charge, until, now);
  send(biz.owner_id, `✅ <b>Obuna faollashtirildi!</b>\n🏢 ${esc(biz.name)}\n📅 ${fmtDateTime(until).slice(0, 10)} gacha${amount ? `\n💳 To'lov: ${Number(amount).toLocaleString('ru-RU')} so'm` : ''}\nBiznesingiz mijozlarga ko'rinadi.`, { reply_markup: appButton('🏢 Biznesim', '?owner=1') });
  return until;
}

/** Obuna muddati haqida eslatmalar (7, 3, 1 kun qolganda va tugaganda) */
export function runSubReminders(now = nowSec()) {
  const rows = db.prepare('SELECT * FROM businesses WHERE sub_free=0 AND sub_until>0 AND is_blocked=0').all();
  const price = subPrice().toLocaleString('ru-RU');
  for (const b of rows) {
    const left = Math.ceil((b.sub_until - now) / 86400);
    let stage = null;
    if (b.sub_until <= now) { if (b.sub_notified > 0) stage = 0; }
    else if (left <= 1 && b.sub_notified > 1) stage = 1;
    else if (left <= 3 && b.sub_notified > 3) stage = 3;
    else if (left <= 7 && b.sub_notified > 7) stage = 7;
    if (stage === null) continue;
    db.prepare('UPDATE businesses SET sub_notified=? WHERE id=?').run(stage, b.id);
    if (stage === 0) {
      send(b.owner_id, `⛔ <b>Obuna muddati tugadi</b>\n🏢 ${esc(b.name)}\nBiznesingiz mijozlarga ko'rinmaydi va yangi bron qabul qilinmaydi. Davom ettirish: ${price} so'm / oy.`, { reply_markup: appButton('💳 Obunani yangilash', '?sub=1') });
      notifyAdmins(`⛔ Obuna tugadi: <b>${esc(b.name)}</b> (#${b.id})`);
    } else {
      send(b.owner_id, `⏳ <b>Obunangiz tugashiga ${left} kun qoldi</b>\n🏢 ${esc(b.name)}\nUzilishsiz ishlash uchun obunani yangilang: ${price} so'm / oy.`, { reply_markup: appButton('💳 Obunani yangilash', '?sub=1') });
    }
  }
}
