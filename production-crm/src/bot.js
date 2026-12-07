// Telegram bot: buyruqlar, foydalanuvchilarni tasdiqlash, AI chat
import { askAI } from './ai.js';
import { buildReport, createMovement, createProduction, getMaterial, listWithBalance } from './stock.js';
import { appButton, notifyAdmins, send, sendDocument, tg } from './telegram.js';
import { MOVE_LABEL, ROLE_LABEL, UNIT_LABEL, can, esc, fmt, fmtQty, getSettings, today } from './util.js';
import { analysisXlsx } from './xlsx.js';
import { analysisMessages, buildAnalysis, saveSnapshot } from './analysis.js';

const HELP = `<b>Qanday ishlatiladi?</b>
1️⃣ Pastdagi <b>«📊 CRM»</b> tugmasini bosing
2️⃣ <b>Keldi</b> / <b>Ishlatildi</b> / <b>Ishlab chiqardik</b> — birini bosing
3️⃣ Nimaligini tanlang, qanchaligini yozing — <b>Saqlash</b>

Yoki shu yerga oddiy yozing, masalan:
<i>"200 kg un keldi"</i> — men tayyorlab, tasdiqlash tugmasini chiqaraman.

/qoldiq — omborda nima bor
/hisobot — bugungi hisobot va tahlil (Excel)
/tahlil — noaniqliklarni tekshirish

Har kuni 18:00 da kunlik hisobot avtomatik keladi.`;

export async function handleUpdate(env, ctx, update) {
  if (update.callback_query) return handleCallback(env, ctx, update.callback_query);
  const msg = update.message;
  if (!msg || !msg.from || msg.chat.type !== 'private') return;
  const from = msg.from;
  const name = [from.first_name, from.last_name].filter(Boolean).join(' ');
  let user = await env.DB.prepare('SELECT * FROM users WHERE tg_id=?').bind(from.id).first();
  const text = (msg.text || '').trim();

  if (!user) {
    const count = (await env.DB.prepare('SELECT COUNT(*) c FROM users').first()).c;
    user = await env.DB.prepare('INSERT INTO users(tg_id,name,username,role,status) VALUES (?,?,?,?,?) RETURNING *')
      .bind(from.id, name, from.username || null, count ? 'viewer' : 'owner', count ? 'pending' : 'active').first();
    if (user.status === 'pending') await askApproval(env, user);
  }

  if (user.status === 'pending') {
    if (text === '/start') await askApproval(env, user);
    return send(env, from.id, '⏳ So\'rovingiz administratorga yuborildi. Tasdiqlangandan so\'ng xabar keladi.');
  }
  if (user.status === 'blocked') return send(env, from.id, '⛔ Kirish bloklangan.');

  if (text.startsWith('/start')) {
    return send(env, from.id,
      `👋 Assalomu alaykum, <b>${esc(user.name)}</b>!\n\n` + HELP,
      { reply_markup: appButton(env) });
  }
  if (text === '/help' || text === '/yordam') return send(env, from.id, HELP, { reply_markup: appButton(env) });
  if (text === '/qoldiq') return send(env, from.id, await stockText(env), { reply_markup: appButton(env, '📦 Omborni ochish') });
  if (text === '/kam') return send(env, from.id, await lowText(env) || '✅ Barcha xomashyo yetarli.');
  if (text === '/hisobot') return sendDailyReport(env, { to: [from.id], force: true });
  if (text === '/tahlil') {
    const an = await buildAnalysis(env, today());
    const msgs = analysisMessages(an);
    for (const m of msgs.slice(1)) await send(env, from.id, m, { reply_markup: appButton(env, '🔎 Tahlilni ochish') });
    return;
  }
  if (text === '/tozalash') {
    await env.DB.prepare('DELETE FROM ai_messages WHERE user_id=?').bind(user.id).run();
    return send(env, from.id, '🧹 AI suhbat tarixi tozalandi.');
  }
  if (!text) return;

  // AI yordamchi
  await tg(env, 'sendChatAction', { chat_id: from.id, action: 'typing' });
  try {
    const { reply, actions } = await askAI(env, user, text);
    const kb = [];
    for (const a of actions.slice(0, 5)) {
      const label = await actionLabel(env, a);
      if (!label) continue;
      const pa = await env.DB.prepare('INSERT INTO pending_actions(user_id,data) VALUES (?,?) RETURNING id').bind(user.id, JSON.stringify(a)).first();
      kb.push([{ text: `✅ ${label}`, callback_data: `act:${pa.id}` }]);
    }
    if (kb.length) kb.push([{ text: '❌ Bekor qilish', callback_data: 'act:no' }]);
    return send(env, from.id, esc(reply), kb.length ? { reply_markup: { inline_keyboard: kb } } : {});
  } catch (e) {
    console.log('AI error', e.stack);
    return send(env, from.id, '⚠️ AI vaqtincha javob bera olmadi. Keyinroq urinib ko\'ring.');
  }
}

async function actionLabel(env, a) {
  try {
    const m = await getMaterial(env, a.material_id);
    const u = UNIT_LABEL[m.unit] || m.unit;
    if (a.kind === 'production') return `Ishlab chiqarish: ${m.name} ${fmtQty(a.qty)} ${u}`;
    return `${MOVE_LABEL[a.type] || a.type}: ${m.name} ${fmtQty(a.qty)} ${u}${a.price ? ' · ' + fmt(a.price) : ''}`.slice(0, 60);
  } catch {
    return null;
  }
}

export async function askApproval(env, user) {
  const roles = ['worker', 'manager', 'admin'];
  await notifyAdmins(env,
    `🆕 <b>Yangi foydalanuvchi so'rovi</b>\n${esc(user.name)}${user.username ? ' (@' + esc(user.username) + ')' : ''}\nID: <code>${user.tg_id}</code>\n\nQaysi rol bilan ruxsat berasiz?`,
    {
      reply_markup: {
        inline_keyboard: [
          roles.map((r) => ({ text: ROLE_LABEL[r], callback_data: `ap:${user.id}:${r}` })),
          [{ text: '👁 Kuzatuvchi', callback_data: `ap:${user.id}:viewer` }, { text: '⛔ Rad etish', callback_data: `rj:${user.id}` }],
        ],
      },
    });
}

async function handleCallback(env, ctx, cq) {
  const user = await env.DB.prepare('SELECT * FROM users WHERE tg_id=?').bind(cq.from.id).first();
  const answer = (text) => tg(env, 'answerCallbackQuery', { callback_query_id: cq.id, text, show_alert: text.length > 60 });
  const edit = (text) => tg(env, 'editMessageText', { chat_id: cq.message.chat.id, message_id: cq.message.message_id, text, parse_mode: 'HTML' });
  const [kind, a, b] = (cq.data || '').split(':');

  if (kind === 'ap' || kind === 'rj') {
    if (!can(user, 'admin')) return answer('Faqat administrator');
    const target = await env.DB.prepare('SELECT * FROM users WHERE id=?').bind(a).first();
    if (!target) return answer('Topilmadi');
    if (target.status === 'active') { await edit(`ℹ️ ${esc(target.name)} allaqachon faol (${ROLE_LABEL[target.role]})`); return answer('Allaqachon hal qilingan'); }
    if (kind === 'rj') {
      await env.DB.prepare("UPDATE users SET status='blocked' WHERE id=?").bind(target.id).run();
      await edit(`⛔ ${esc(target.name)} rad etildi (${esc(user.name)})`);
      await send(env, target.tg_id, '⛔ So\'rovingiz rad etildi.');
      return answer('Rad etildi');
    }
    const role = ['worker', 'manager', 'admin', 'viewer'].includes(b) ? b : 'viewer';
    await env.DB.prepare("UPDATE users SET status='active', role=? WHERE id=?").bind(role, target.id).run();
    await env.DB.prepare("INSERT INTO audit_log(user_id,action,entity,entity_id,summary,important) VALUES (?,'update','user',?,?,1)")
      .bind(user.id, target.id, `👥 <b>Ruxsat berildi</b>: ${esc(target.name)} — ${ROLE_LABEL[role]}`).run();
    await edit(`✅ ${esc(target.name)} — <b>${ROLE_LABEL[role]}</b> sifatida qo'shildi (${esc(user.name)})`);
    await send(env, target.tg_id, `✅ Sizga CRM'ga kirish ruxsati berildi!\nRolingiz: <b>${ROLE_LABEL[role]}</b>`, { reply_markup: appButton(env) });
    return answer('Tasdiqlandi');
  }

  if (kind === 'act') {
    if (a === 'no') { await edit(cq.message.text + '\n\n❌ Bekor qilindi'); return answer('Bekor qilindi'); }
    if (!can(user, 'worker')) return answer('Huquq yetarli emas');
    const pa = await env.DB.prepare('SELECT * FROM pending_actions WHERE id=? AND user_id=? AND done=0').bind(a, user.id).first();
    if (!pa) return answer('Bu amal allaqachon bajarilgan yoki eskirgan');
    const act = JSON.parse(pa.data);
    try {
      let res;
      if (act.kind === 'production') {
        res = await createProduction(env, ctx, user, { product_id: act.material_id, qty: act.qty, note: act.note || 'AI orqali' });
      } else {
        res = await createMovement(env, ctx, user, { material_id: act.material_id, type: act.type, qty: act.qty, price: act.price ?? undefined, note: act.note || 'AI orqali' });
      }
      await env.DB.prepare('UPDATE pending_actions SET done=1 WHERE id=?').bind(pa.id).run();
      const label = await actionLabel(env, act);
      await send(env, cq.from.id, `✅ Bajarildi: ${esc(label)}${res.balance !== undefined ? `\nYangi qoldiq: ${fmtQty(res.balance)}` : ''}`);
      return answer('Bajarildi ✅');
    } catch (e) {
      return answer('⚠️ ' + e.message.slice(0, 190));
    }
  }
  return answer('');
}

async function stockText(env) {
  const mats = await listWithBalance(env);
  const line = (m) => `${m.min_stock > 0 && m.balance < m.min_stock ? '🔴' : '▫️'} ${esc(m.name)}: <b>${fmtQty(m.balance)}</b> ${UNIT_LABEL[m.unit] || m.unit}`;
  const raw = mats.filter((m) => m.kind === 'raw').map(line);
  const prod = mats.filter((m) => m.kind === 'product').map(line);
  return `📦 <b>Ombor qoldig'i</b> (${today()})\n\n<b>Xomashyo:</b>\n${raw.join('\n') || '—'}\n\n<b>Tayyor mahsulot:</b>\n${prod.join('\n') || '—'}`;
}

async function lowText(env) {
  const mats = await listWithBalance(env);
  const low = mats.filter((m) => m.min_stock > 0 && m.balance < m.min_stock);
  if (!low.length) return null;
  return '⚠️ <b>Kam qolgan / buyurtma qilish kerak:</b>\n' +
    low.map((m) => `🔴 ${esc(m.name)}: ${fmtQty(m.balance)} / min ${fmtQty(m.min_stock)} ${UNIT_LABEL[m.unit] || m.unit}`).join('\n');
}

/**
 * Kunlik hisobot (18:00): omborda nima qancha, bugun nima ishlab chiqarildi, kecha/7 kun bilan solishtirish,
 * noaniqliklar va Excel fayl. Avtomatik ishga tushganda yakuniy qoldiqlar saqlanadi (ertangi nazorat uchun).
 */
export async function sendDailyReport(env, { date = today(), to = null, force = false } = {}) {
  const s = await getSettings(env);
  if (s.daily_report === '0' && !force) return;
  const an = await buildAnalysis(env, date);
  if (!to) await saveSnapshot(env, an);
  const msgs = analysisMessages(an);
  const bytes = analysisXlsx(an, an.report);
  let ids = to;
  if (!ids) {
    const { results } = await env.DB.prepare(
      "SELECT tg_id FROM users WHERE status='active' AND role IN ('owner','admin','manager') AND notify!='off'",
    ).all();
    ids = results.map((u) => u.tg_id);
  }
  for (const id of ids) {
    try {
      for (const [k, m] of msgs.entries()) await send(env, id, m, k === msgs.length - 1 ? { reply_markup: appButton(env, '📊 Batafsil') } : {});
      await sendDocument(env, id, `Hisobot_${date}.xlsx`, bytes, `📎 Hisobot va tahlil · ${date.split('-').reverse().join('.')}`);
    } catch (e) { console.log('daily report send', id, e.message); }
  }
}

export async function sendLowStock(env) {
  const text = await lowText(env);
  if (!text) return;
  const { results } = await env.DB.prepare("SELECT tg_id FROM users WHERE status='active' AND role IN ('owner','admin','manager') AND notify!='off'").all();
  for (const u of results) await send(env, u.tg_id, '🌅 Ertalabki eslatma\n\n' + text, { reply_markup: appButton(env) });
}
