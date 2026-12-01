import { config } from './config.js';
import { db } from './db.js';
import { translate, translateMarkup } from './i18n.js';

const base = () => `https://api.telegram.org/bot${config.botToken}`;

export async function api(method, params = {}) {
  const r = await fetch(`${base()}/${method}`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(params),
    signal: AbortSignal.timeout(method === 'getUpdates' ? 45000 : 15000),
  });
  const j = await r.json().catch(() => ({}));
  if (!j.ok) throw new Error(`Telegram ${method}: ${j.description || r.status}`);
  return j.result;
}

export const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Xabar yuborish; bloklagan foydalanuvchilarda xatoni yutadi. */
export async function send(chatId, text, extra = {}) {
  if (!config.botToken) return null;
  const { noTr, ...rest } = extra; extra = rest;
  const u = noTr ? null : db.prepare('SELECT lang FROM users WHERE id=?').get(chatId);
  if (u && (u.lang === 'ru' || u.lang === 'en')) { text = translate(text, u.lang); if (extra.reply_markup) extra = { ...extra, reply_markup: translateMarkup(extra.reply_markup, u.lang) }; }
  try { return await api('sendMessage', { chat_id: chatId, text, parse_mode: 'HTML', link_preview_options: { is_disabled: true }, ...extra }); }
  catch (e) { console.warn('[tg] send xato:', e.message); return null; }
}

export const appButton = (text, query = '') => config.webappUrl
  ? { inline_keyboard: [[{ text, web_app: { url: `${config.webappUrl}/${query}` } }]] } : undefined;

export async function notifyAdmins(text) {
  const ids = new Set([...config.adminIds, ...db.prepare('SELECT user_id FROM admins').all().map((r) => r.user_id)]);
  for (const id of ids) await send(id, text);
}
