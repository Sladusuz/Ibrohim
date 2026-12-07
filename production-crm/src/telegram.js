// Telegram Bot API yordamchilari, audit va bildirishnomalar
import { esc, nowTime, ROLE_LABEL } from './util.js';

export async function tg(env, method, body) {
  const res = await fetch(`https://api.telegram.org/bot${env.BOT_TOKEN}/${method}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!data.ok) console.log('TG error', method, JSON.stringify(data).slice(0, 300));
  return data;
}

export function send(env, chatId, text, extra = {}) {
  return tg(env, 'sendMessage', {
    chat_id: chatId,
    text: text.slice(0, 4000),
    parse_mode: 'HTML',
    disable_web_page_preview: true,
    ...extra,
  });
}

export async function sendDocument(env, chatId, filename, bytes, caption = '') {
  const fd = new FormData();
  fd.append('chat_id', String(chatId));
  if (caption) {
    fd.append('caption', caption.slice(0, 1000));
    fd.append('parse_mode', 'HTML');
  }
  fd.append(
    'document',
    new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
    filename,
  );
  const res = await fetch(`https://api.telegram.org/bot${env.BOT_TOKEN}/sendDocument`, { method: 'POST', body: fd });
  return res.json();
}

export function appButton(env, text = '📊 CRM ni ochish') {
  return { inline_keyboard: [[{ text, web_app: { url: env.APP_URL } }]] };
}

const ACTION_ICON = { create: '🟢', update: '🟡', delete: '🔴', system: '⚙️' };

/**
 * Har bir o'zgarishni yozib qo'yadi va kerakli foydalanuvchilarga Telegram orqali xabar beradi.
 */
export async function audit(env, ctx, user, action, entity, entityId, summary, data = null, important = false) {
  const r = await env.DB.prepare(
    'INSERT INTO audit_log(user_id, action, entity, entity_id, summary, data, important) VALUES (?,?,?,?,?,?,?) RETURNING id',
  )
    .bind(user?.id ?? null, action, entity, entityId ?? null, summary, data ? JSON.stringify(data) : null, important ? 1 : 0)
    .first();
  const p = notifyAll(env, user, `${ACTION_ICON[action] || '•'} ${summary}`, important);
  if (ctx) ctx.waitUntil(p);
  else await p;
  return r?.id;
}

export async function notifyAll(env, actor, text, important = false, { includeActor = false } = {}) {
  const { results } = await env.DB.prepare(
    "SELECT tg_id FROM users WHERE status='active' AND (notify='all' OR (notify='important' AND ?=1))",
  )
    .bind(important ? 1 : 0)
    .all();
  const who = actor ? `👤 <b>${esc(actor.name || actor.username || 'Foydalanuvchi')}</b> (${ROLE_LABEL[actor.role] || ''})` : '🤖 Tizim';
  const msg = `${text}\n${who} · 🕒 ${nowTime()}`;
  await Promise.all(
    results
      .filter((u) => includeActor || !actor || u.tg_id !== actor.tg_id)
      .map((u) => send(env, u.tg_id, msg).catch(() => null)),
  );
}

export async function notifyAdmins(env, text, extra = {}) {
  const { results } = await env.DB.prepare(
    "SELECT tg_id FROM users WHERE status='active' AND role IN ('owner','admin')",
  ).all();
  await Promise.all(results.map((u) => send(env, u.tg_id, text, extra).catch(() => null)));
}
