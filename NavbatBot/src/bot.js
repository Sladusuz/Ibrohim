import { config } from './config.js';
import { db } from './db.js';
import { api, send, esc, appButton } from './tg.js';
import { touchUser, getUser, isAdmin } from './auth.js';
import { nowSec, fmtDateTime } from './time.js';
import { customerAttend, addReview, askRating, getBusiness, markDepositPaid, activatePackage, HttpError } from './booking.js';

export let botUsername = '';

export function applyPromotion(bizId, days, stars, chargeId, source = 'stars') {
  const biz = getBusiness(bizId);
  if (!biz) return null;
  const from = Math.max(nowSec(), biz.promoted_until);
  const until = from + days * 86400;
  db.prepare('INSERT INTO promotions(business_id,days,stars,charge_id,source,created_at) VALUES(?,?,?,?,?,?)').run(bizId, days, stars, chargeId, source, nowSec());
  db.prepare('UPDATE businesses SET promoted_until=? WHERE id=?').run(until, bizId);
  return until;
}

const LANG_KB = (payload) => ({ inline_keyboard: [[
  { text: "🇺🇿 O'zbekcha", callback_data: `lang:uz:${payload}` }, { text: '🇷🇺 Русский', callback_data: `lang:ru:${payload}` }, { text: '🇬🇧 English', callback_data: `lang:en:${payload}` }]] });
/** Tilni tanlash (uchala tilda, tarjimasiz) */
function langChooser(chatId, payload) {
  return send(chatId, "🌐 <b>Tilni tanlang · Выберите язык · Choose your language</b>", { noTr: true, reply_markup: LANG_KB(String(payload || '').slice(0, 30)) });
}
/** Salomlashuv: inline tugma + doimiy menyu tugmasi */
async function welcome(chatId, firstName, payload) {
  const biz = /^biz_(\d+)$/.exec(payload || '');
  const q = biz ? `?biz=${biz[1]}` : '';
  await send(chatId, `👋 Salom, <b>${esc(firstName)}</b>!\n\n<b>Navbat</b> — barcha xizmatlarga onlayn bron qiling: sartaroshxona, klinika, avto servis va boshqalar.\n\n📅 Vaqtni tanlang · ⭐ Baholang · 🏢 O'z biznesingizni qo'shing`, { reply_markup: appButton('🚀 Navbat ilovasini ochish', q) || undefined });
  if (config.webappUrl) await send(chatId, '👇 Ilova menyusi pastda doim turadi', { reply_markup: { keyboard: [[{ text: '📅 Navbat', web_app: { url: config.webappUrl } }]], resize_keyboard: true, is_persistent: true } });
}

async function onMessage(m) {
  if (!m.from || m.chat.type !== 'private') return;
  if (m.successful_payment) return onPayment(m);
  touchUser(m.from);
  const text = (m.text || '').trim();
  if (text.startsWith('/start')) {
    const payload = text.split(/\s+/)[1] || '';
    const ref = /^ref_(\d+)$/.exec(payload);
    if (ref && Number(ref[1]) !== m.from.id) {
      db.prepare('UPDATE users SET referred_by=? WHERE id=? AND referred_by IS NULL AND created_at>?').run(Number(ref[1]), m.from.id, nowSec() - 300);
    }
    const lastLang = db.prepare('SELECT lang_set FROM users WHERE id=?').get(m.from.id);
    if (!lastLang || !lastLang.lang_set) return langChooser(m.chat.id, payload);
    return welcome(m.chat.id, m.from.first_name, payload);
  }
  if (text === '/lang') return langChooser(m.chat.id, '');
  if (text === '/myid') return send(m.chat.id, `🆔 Sizning Telegram ID: <code>${m.from.id}</code>`);
  if (text === '/help') {
    return send(m.chat.id, "ℹ️ <b>Yordam</b>\n\n• Ilovani ochish uchun /start\n• Bronlaringiz: ilova → «Bronlarim»\n• Biznes qo'shish: ilova → Profil → «Biznes rejimi»\n• Reklama: Biznes → Reklama (Telegram Stars)\n\nMuammo bo'lsa, ilovadagi Profil bo'limidan yozing.");
  }
  if (text === '/admin' && isAdmin(m.from.id)) {
    const c = (sql) => db.prepare(sql).get().c;
    return send(m.chat.id, `🛡 <b>Admin</b>\n👤 Foydalanuvchilar: ${c('SELECT COUNT(*) c FROM users')}\n🏢 Bizneslar: ${c('SELECT COUNT(*) c FROM businesses')}\n📅 Bronlar: ${c('SELECT COUNT(*) c FROM bookings')}`, { reply_markup: appButton('🛡 Admin panel', '?admin=1') });
  }
  return send(m.chat.id, 'Ilovani ochish uchun /start ni bosing.', { reply_markup: appButton('🚀 Ochish') });
}

async function onPayment(m) {
  const p = m.successful_payment;
  const parts = String(p.invoice_payload).split(':');
  const dup = db.prepare('SELECT 1 FROM payments WHERE charge_id=?').get(p.telegram_payment_charge_id) || db.prepare('SELECT 1 FROM promotions WHERE charge_id=?').get(p.telegram_payment_charge_id);
  const bad = () => { console.error("[payment] shubhali to'lov", p); return send(m.chat.id, "⚠️ To'lovni qayta ishlashda muammo. Admin bilan bog'laning, to'lovingiz saqlangan."); };
  if (dup) return bad();
  const rec = (kind, ref, bizId = null) => {
    const amt = p.currency === 'UZS' ? Math.round(p.total_amount / 100) : p.total_amount;
    const fee = bizId ? Math.round((amt * config.commissionPercent) / 100) : 0;
    db.prepare('INSERT INTO payments(charge_id,kind,user_id,ref_id,amount,currency,created_at,fee,business_id) VALUES(?,?,?,?,?,?,?,?,?)').run(p.telegram_payment_charge_id, kind, m.from.id, ref, amt, p.currency, nowSec(), fee, bizId);
  };

  if (parts[0] === 'promo') {
    const plan = config.promoPlans.find((x) => x.id === parts[2]);
    if (!plan || p.currency !== 'XTR' || p.total_amount !== plan.stars) return bad();
    const until = applyPromotion(Number(parts[1]), plan.days, plan.stars, p.telegram_payment_charge_id);
    if (!until) return send(m.chat.id, "⚠️ Biznes topilmadi. Admin bilan bog'laning.");
    return send(m.chat.id, `🚀 <b>Reklama faollashtirildi!</b>\nBiznesingiz ${plan.days} kun davomida ro'yxat tepasida chiqadi.`);
  }
  if (parts[0] === 'pro') {
    const plan = config.proPlans.find((x) => x.id === parts[2]);
    if (!plan || p.currency !== 'XTR' || p.total_amount !== plan.stars || Number(parts[1]) !== m.from.id) return bad();
    rec('pro', plan.days);
    db.prepare('UPDATE users SET pro_until=MAX(pro_until,?)+? WHERE id=?').run(nowSec(), plan.days * 86400, m.from.id);
    return send(m.chat.id, `👑 <b>Navbat Pro faollashtirildi!</b>\n${plan.days} kun davomida barcha imkoniyatlar ochiq: cheksiz ustalar va rasmlar, aksiya, sodiqlik dasturi, depozit.`, { reply_markup: appButton('🚀 Ochish', '?owner=1') });
  }
  if (parts[0] === 'dep') {
    const b = db.prepare('SELECT * FROM bookings WHERE id=?').get(Number(parts[1]));
    if (!b || p.currency !== 'UZS' || b.deposit * 100 !== p.total_amount || b.customer_id !== m.from.id) return bad();
    rec('deposit', b.id, b.business_id);
    const r = markDepositPaid(b.id, m.from.id, p.total_amount);
    if (!r) return send(m.chat.id, "⚠️ Bron muddati tugagan, lekin to'lov qabul qilingan. Admin bilan bog'laning.");
    return send(m.chat.id, `✅ <b>Depozit qabul qilindi!</b>\n🏢 ${esc(r.biz.name)}\n🕒 ${fmtDateTime(r.b.start_ts)}${r.b.status === 'pending' ? '\n⏳ Biznes tasdiqlashini kuting' : ''}`, { reply_markup: appButton('📅 Bronlarim') });
  }
  if (parts[0] === 'pkg') {
    const cp = db.prepare('SELECT * FROM customer_packages WHERE id=?').get(Number(parts[1]));
    if (!cp || p.currency !== 'UZS' || cp.price * 100 !== p.total_amount || cp.buyer_id !== m.from.id) return bad();
    rec('package', cp.id, cp.business_id);
    const biz = getBusiness(cp.business_id);
    send(biz.owner_id, `💰 <b>Abonement sotildi:</b> ${esc(cp.name)} — ${cp.price.toLocaleString('ru-RU')} so'm`);
    activatePackage(cp.id);
    return send(m.chat.id, `✅ <b>To'lov qabul qilindi!</b>\n🎟 ${esc(cp.name)} faollashtirildi.`, { reply_markup: appButton('🎟 Abonementlarim', '?packages=1') });
  }
  return bad();
}

async function onCallback(q) {
  const [kind, id, val] = String(q.data || '').split(':');
  if (kind === 'lang' && ['uz', 'ru', 'en'].includes(id)) {
    touchUser(q.from);
    db.prepare('UPDATE users SET lang=?, lang_set=1 WHERE id=?').run(id, q.from.id);
    await api('answerCallbackQuery', { callback_query_id: q.id }).catch(() => {});
    if (q.message) await api('deleteMessage', { chat_id: q.message.chat.id, message_id: q.message.message_id }).catch(() => {});
    await send(q.from.id, { uz: "✅ Til: O'zbekcha", ru: '✅ Язык: Русский', en: '✅ Language: English' }[id], { noTr: true });
    return welcome(q.from.id, q.from.first_name, val || '');
  }
  const bid = Number(id);
  touchUser(q.from);
  const user = getUser.get(q.from.id);
  const msg = q.message;
  const edit = (text, markup) => msg && api('editMessageText', { chat_id: msg.chat.id, message_id: msg.message_id, text, parse_mode: 'HTML', reply_markup: markup || { inline_keyboard: [] } }).catch(() => {});
  try {
    if (kind === 'att' && Number.isInteger(bid)) {
      const came = val === '1';
      customerAttend(user, bid, came);
      const b = db.prepare('SELECT * FROM bookings WHERE id=?').get(bid);
      await api('answerCallbackQuery', { callback_query_id: q.id });
      if (came) { await edit('✅ Rahmat! Endi xizmatni baholang 👇'); askRating(b, getBusiness(b.business_id)); }
      else await edit("📝 Tushunarli, bu bron «kelmadi» deb belgilandi.");
    } else if (kind === 'rate' && Number.isInteger(bid)) {
      addReview(user, bid, Number(val), '');
      await api('answerCallbackQuery', { callback_query_id: q.id, text: 'Rahmat! Bahoyingiz qabul qilindi ⭐' });
      await edit(`🙏 Rahmat! Bahoyingiz: ${'⭐'.repeat(Number(val))}\nIzoh qoldirmoqchimisiz?`, appButton('💬 Izoh yozish', `?review=${bid}`));
    } else await api('answerCallbackQuery', { callback_query_id: q.id });
  } catch (e) {
    await api('answerCallbackQuery', { callback_query_id: q.id, text: e instanceof HttpError ? e.message : 'Xatolik', show_alert: true }).catch(() => {});
  }
}

async function onInline(q) {
  const term = String(q.query || '').trim().slice(0, 60);
  const l = `%${term.replace(/[\\%_]/g, (m) => '\\' + m)}%`;
  const rows = db.prepare(`SELECT b.id,b.name,b.city,b.address,b.emoji,b.rating_sum,b.rating_count,c.name AS cat,c.emoji AS cat_emoji,
    (SELECT file FROM photos p WHERE p.business_id=b.id ORDER BY p.sort,p.id LIMIT 1) AS cover FROM businesses b JOIN categories c ON c.id=b.category_id
    WHERE b.is_active=1 AND b.is_blocked=0 AND EXISTS(SELECT 1 FROM services s WHERE s.business_id=b.id AND s.is_active=1)
    ${term ? "AND (b.name LIKE ? ESCAPE '\\' OR c.name LIKE ? ESCAPE '\\' OR c.name_ru LIKE ? ESCAPE '\\' OR c.name_en LIKE ? ESCAPE '\\' OR b.city LIKE ? ESCAPE '\\' OR EXISTS(SELECT 1 FROM services s WHERE s.business_id=b.id AND s.is_active=1 AND s.name LIKE ? ESCAPE '\\'))" : ''}
    ORDER BY (b.rating_sum+3.5*5)/(b.rating_count+5) DESC, b.rating_count DESC LIMIT 12`).all(...(term ? [l, l, l, l, l, l] : []));
  const results = rows.map((b) => {
    const rate = b.rating_count ? `★ ${(b.rating_sum / b.rating_count).toFixed(1)} (${b.rating_count})` : 'Yangi';
    const thumb = b.cover ? (/^https?:/.test(b.cover) ? b.cover : (config.webappUrl ? `${config.webappUrl}/uploads/${encodeURIComponent(b.cover)}` : undefined)) : undefined;
    return {
      type: 'article', id: String(b.id), title: `${b.emoji || b.cat_emoji} ${b.name}`, description: `${b.cat}${b.city ? ' · ' + b.city : ''} · ${rate}`,
      ...(thumb ? { thumbnail_url: thumb } : {}),
      input_message_content: { message_text: `${b.emoji || b.cat_emoji} <b>${esc(b.name)}</b>\n${esc(b.cat)}${b.city ? ' · ' + esc(b.city) : ''}\n${b.address ? '📍 ' + esc(b.address) + '\n' : ''}${rate}`, parse_mode: 'HTML' },
      reply_markup: { inline_keyboard: [[{ text: '📅 Bron qilish', url: `https://t.me/${botUsername}?start=biz_${b.id}` }]] },
    };
  });
  await api('answerInlineQuery', { inline_query_id: q.id, results, cache_time: 30, is_personal: false });
}

async function onPreCheckout(q) {
  const parts = String(q.invoice_payload).split(':');
  let ok = false;
  if (parts[0] === 'promo') { const plan = config.promoPlans.find((x) => x.id === parts[2]); ok = plan && q.currency === 'XTR' && q.total_amount === plan.stars && getBusiness(Number(parts[1])) && Number(parts[3]) === q.from.id; }
  else if (parts[0] === 'pro') { const plan = config.proPlans.find((x) => x.id === parts[2]); ok = plan && q.currency === 'XTR' && q.total_amount === plan.stars && Number(parts[1]) === q.from.id; }
  else if (parts[0] === 'pkg') { const cp = db.prepare('SELECT * FROM customer_packages WHERE id=?').get(Number(parts[1])); ok = cp && cp.status === 'pending' && q.currency === 'UZS' && cp.price * 100 === q.total_amount && cp.buyer_id === q.from.id; }
  else if (parts[0] === 'dep') { const b = db.prepare('SELECT * FROM bookings WHERE id=?').get(Number(parts[1])); ok = b && b.status === 'awaiting_payment' && b.expires_at > nowSec() && q.currency === 'UZS' && b.deposit * 100 === q.total_amount && b.customer_id === q.from.id; }
  await api('answerPreCheckoutQuery', ok ? { pre_checkout_query_id: q.id, ok: true } : { pre_checkout_query_id: q.id, ok: false, error_message: "To'lov ma'lumotlari noto'g'ri yoki muddati tugagan" });
}

import crypto from 'node:crypto';

export const webhookSecret = () => crypto.createHash('sha256').update(`wh:${config.botToken}`).digest('hex').slice(0, 32);
const ALLOWED = ['message', 'callback_query', 'pre_checkout_query', 'inline_query'];

/** Bitta yangilanishni qayta ishlaydi (webhook va polling uchun umumiy) */
export async function handleUpdate(u) {
  try {
    if (u.message) await onMessage(u.message);
    else if (u.callback_query) await onCallback(u.callback_query);
    else if (u.pre_checkout_query) await onPreCheckout(u.pre_checkout_query);
    else if (u.inline_query) await onInline(u.inline_query);
  } catch (e) { console.error('[bot] handler xato:', e); }
}

/** Bot ma'lumotlari, buyruqlar va menyu tugmasi. webhookUrl berilsa webhook, aks holda polling uchun tayyorlanadi. */
export async function initBot({ webhookUrl = '' } = {}) {
  if (!config.botToken) { console.warn("[bot] BOT_TOKEN yo'q — bot o'chiq (faqat API ishlaydi)"); return false; }
  try {
    const me = await api('getMe');
    botUsername = me.username;
    console.log(`[bot] @${botUsername} ulandi`);
    const cmds = {
      uz: [{ command: 'start', description: 'Ilovani ochish' }, { command: 'lang', description: 'Tilni o\'zgartirish' }, { command: 'help', description: 'Yordam' }],
      ru: [{ command: 'start', description: 'Открыть приложение' }, { command: 'lang', description: 'Сменить язык' }, { command: 'help', description: 'Помощь' }],
      en: [{ command: 'start', description: 'Open the app' }, { command: 'lang', description: 'Change language' }, { command: 'help', description: 'Help' }],
    };
    await api('setMyCommands', { commands: cmds.uz });
    await api('setMyCommands', { commands: cmds.ru, language_code: 'ru' });
    await api('setMyCommands', { commands: cmds.en, language_code: 'en' });
    if (config.webappUrl) await api('setChatMenuButton', { menu_button: { type: 'web_app', text: '📅 Navbat', web_app: { url: config.webappUrl } } });
    else console.warn("[bot] WEBAPP_URL berilmagan — Mini App tugmasi qo'yilmadi");
    if (webhookUrl) await api('setWebhook', { url: webhookUrl, secret_token: webhookSecret(), allowed_updates: ALLOWED, max_connections: 20 });
    else await api('deleteWebhook', { drop_pending_updates: false });
    return true;
  } catch (e) { console.error('[bot] ishga tushmadi:', e.message); return false; }
}

/** Node.js: long polling */
export async function startBot() {
  if (!(await initBot())) return;
  let offset = 0;
  (async function poll() {
    for (;;) {
      try {
        const updates = await api('getUpdates', { offset, timeout: 30, allowed_updates: ALLOWED });
        for (const u of updates) { offset = u.update_id + 1; await handleUpdate(u); }
      } catch (e) {
        console.warn('[bot] polling xato:', e.message);
        await new Promise((r) => setTimeout(r, 5000));
      }
    }
  })();
}
