// Telegram bot: buyruqlar, foydalanuvchilarni tasdiqlash, AI chat
import { askAI } from './ai.js';
import { buildReport, createMovement, createProduction, getMaterial, listWithBalance } from './stock.js';
import { appButton, notifyAdmins, send, sendDocument, tg } from './telegram.js';
import { MOVE_LABEL, ROLE_LABEL, UNIT_LABEL, can, esc, fmt, fmtQty, getSettings, today } from './util.js';
import { reportXlsx } from './xlsx.js';

const HELP = `<b>Buyruqlar</b>
/start — CRM ilovasini ochish
/qoldiq — ombor qoldiqlari
/hisobot — bugungi hisobot (Excel bilan)
/kam — kam qolgan xomashyo
/tozalash — AI suhbat tarixini tozalash

💬 Shunchaki yozing — AI yordamchi javob beradi.
Masalan: <i>"Bugun 200 kg un keldi, narxi 6500"</i> yoki <i>"Qaysi xomashyo tugayapti?"</i>`;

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
      `👋 Assalomu alaykum, <b>${esc(user.name)}</b>!\n\n🏭 <b>Ishlab chiqarish CRM</b>\nRolingiz: <b>${ROLE_LABEL[user.role]}</b>\n\n` +
        'Ombor, ishlab chiqarish, buyurtmalar, hisobotlar va AI yordamchi — hammasi ilova ichida. ' +
        'Har bir o\'zgarish haqida shu yerga xabar keladi.\n\n' + HELP,
      { reply_markup: appButton(env) });
  }
  if (text === '/help' || text === '/yordam') return send(env, from.id, HELP, { reply_markup: appButton(env) });
  if (text === '/qoldiq') return send(env, from.id, await stockText(env), { reply_markup: appButton(env, '📦 Omborni ochish') });
  if (text === '/kam') return send(env, from.id, await lowText(env) || '✅ Barcha xomashyo yetarli.');
  if (text === '/hisobot') {
    const d = today();
    const rep = await buildReport(env, d, d);
    await send(env, from.id, reportText(rep));
    return sendDocument(env, from.id, `Hisobot_${d}.xlsx`, reportXlsx(rep), `📊 Hisobot ${d}`);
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

function reportText(rep) {
  const rows = (sec) => sec.rows.filter((r) => r.income || r.expense || r.ret)
    .map((r) => `• ${esc(r.name)}: +${fmtQty(r.income)} / −${fmtQty(r.expense)}${r.ret ? ` / ↩${fmtQty(r.ret)}` : ''} → <b>${fmtQty(r.closing)}</b> ${UNIT_LABEL[r.unit] || r.unit}`)
    .join('\n') || '— harakat yo\'q';
  return `📊 <b>Kunlik hisobot — ${rep.from}</b>\nKurs: ${fmt(rep.rate)}\n\n<b>Xomashyo</b>\n${rows(rep.raw)}\nOmbor qiymati: <b>${fmt(rep.raw.total.sum)}</b> so'm\n\n` +
    `<b>Tayyor mahsulot</b>\n${rows(rep.product)}\nOmbor qiymati: <b>${fmt(rep.product.total.sum)}</b> so'm\n\n` +
    `💼 Jami: <b>${fmt(rep.raw.total.sum + rep.product.total.sum)}</b> so'm ($${fmt(rep.raw.total.sum_usd + rep.product.total.sum_usd)})`;
}

export async function sendDailyReport(env) {
  const s = await getSettings(env);
  if (s.daily_report === '0') return;
  const d = today();
  const rep = await buildReport(env, d, d);
  const bytes = reportXlsx(rep);
  const { results } = await env.DB.prepare("SELECT tg_id FROM users WHERE status='active' AND role IN ('owner','admin') AND notify!='off'").all();
  for (const u of results) {
    await send(env, u.tg_id, reportText(rep));
    await sendDocument(env, u.tg_id, `Hisobot_${d}.xlsx`, bytes, `📊 Kunlik hisobot ${d}`);
  }
}

export async function sendLowStock(env) {
  const text = await lowText(env);
  if (!text) return;
  const { results } = await env.DB.prepare("SELECT tg_id FROM users WHERE status='active' AND role IN ('owner','admin','manager') AND notify!='off'").all();
  for (const u of results) await send(env, u.tg_id, '🌅 Ertalabki eslatma\n\n' + text, { reply_markup: appButton(env) });
}
