// AI yordamchi: ombor ma'lumotlari asosida javob beradi va amallarni taklif qiladi
import Anthropic from '@anthropic-ai/sdk';
import { buildReport, listWithBalance, partnerBalances } from './stock.js';
import { addDays, fmtQty, getSettings, r6, today } from './util.js';
import { baseUnit, cleanName, convertQty, findMaterial } from './parse.js';

const SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['reply', 'actions'],
  properties: {
    reply: { type: 'string', description: 'Foydalanuvchiga javob (o\'zbek tilida, qisqa va aniq)' },
    actions: {
      type: 'array',
      description: 'Foydalanuvchi aniq amal so\'raganda tasdiqlash uchun taklif qilinadigan amallar. Aks holda bo\'sh.',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['kind', 'material_id', 'name', 'type', 'qty', 'unit_word', 'price', 'material_kind', 'note'],
        properties: {
          kind: { type: 'string', enum: ['movement', 'production', 'new_material'] },
          material_id: { type: 'integer', description: 'materials ro\'yxatidagi id; new_material uchun 0' },
          name: { type: 'string', description: 'Narsa nomi (faqat nomi, miqdorsiz)' },
          type: { type: 'string', enum: ['in', 'out', 'return', 'adjust', 'none'], description: 'movement uchun; production va new_material uchun none' },
          qty: { type: 'number', description: 'Foydalanuvchi aytgan son, o\'zgartirmasdan (1 tonna → 1)' },
          unit_word: { type: 'string', description: 'Foydalanuvchi aytgan birlik: tonna, kg, g, litr, ml, dona, qop yoki bo\'sh' },
          material_kind: { type: 'string', enum: ['raw', 'product'], description: 'new_material uchun: xomashyo yoki tayyor mahsulot' },
          price: { type: ['number', 'null'] },
          note: { type: 'string' },
        },
      },
    },
  },
};

async function buildContext(env) {
  const s = await getSettings(env);
  const d = today();
  const [mats, rep, week, partners, orders] = await Promise.all([
    listWithBalance(env),
    buildReport(env, d, d),
    env.DB.prepare(
      `SELECT p.date, m.name, SUM(p.qty) q, m.unit FROM productions p JOIN materials m ON m.id=p.product_id
       WHERE p.deleted=0 AND p.date>=? GROUP BY p.date, m.id ORDER BY p.date`,
    ).bind(addDays(d, -13)).all(),
    partnerBalances(env),
    env.DB.prepare(
      `SELECT o.id, o.status, o.total, o.currency, o.due_date, p.name FROM orders o LEFT JOIN partners p ON p.id=o.partner_id
       WHERE o.status NOT IN ('shipped','cancelled') ORDER BY o.id DESC LIMIT 30`,
    ).all(),
  ]);
  const { results: recipes } = await env.DB.prepare(
    'SELECT r.product_id, r.material_id, r.qty FROM recipes r',
  ).all();
  const matLines = mats.map(
    (m) => `#${m.id} | ${m.kind === 'raw' ? 'xomashyo' : 'mahsulot'} | ${m.name} | ${m.unit} | qoldiq ${fmtQty(m.balance)} | min ${fmtQty(m.min_stock)} | narx ${m.price} ${m.currency}`,
  );
  const todayLines = [...rep.raw.rows, ...rep.product.rows]
    .filter((r) => r.income || r.expense || r.ret)
    .map((r) => `${r.name}: kirim ${fmtQty(r.income)}, chiqim ${fmtQty(r.expense)}, qaytish ${fmtQty(r.ret)}, qoldiq ${fmtQty(r.closing)}`);
  return `Bugun: ${d}. Kompaniya: ${s.company}. Dollar kursi: ${s.usd_rate} so'm.
OMBOR (id | tur | nomi | birlik | qoldiq | minimum | narx):
${matLines.join('\n') || '(bo\'sh)'}

RETSEPTLAR (product_id -> material_id: 1 birlik uchun sarf):
${recipes.map((r) => `${r.product_id} -> ${r.material_id}: ${r.qty}`).join('\n') || '(yo\'q)'}

BUGUNGI HARAKATLAR:
${todayLines.join('\n') || '(harakat yo\'q)'}
Ombor qiymati: xomashyo ${Math.round(rep.raw.total.sum)} so'm, mahsulot ${Math.round(rep.product.total.sum)} so'm.

OXIRGI 14 KUN ISHLAB CHIQARISH:
${week.results.map((w) => `${w.date} ${w.name}: ${fmtQty(w.q)} ${w.unit}`).join('\n') || '(yo\'q)'}

OCHIQ BUYURTMALAR:
${orders.results.map((o) => `#${o.id} ${o.name || '-'} ${o.status} ${o.total} ${o.currency} muddat ${o.due_date || '-'}`).join('\n') || '(yo\'q)'}

HAMKORLAR BALANSI (musbat = bizga qarz, manfiy = biz qarzdormiz, so'mda):
${partners.filter((p) => Math.abs(p.balance) > 0.5).map((p) => `${p.name} (${p.type}): ${Math.round(p.balance)}`).join('\n') || '(qarz yo\'q)'}`;
}

const SYSTEM = `Sen ishlab chiqarish korxonasining CRM tizimidagi professional AI yordamchisan.
Vazifang: ombor (xomashyo va tayyor mahsulot), ishlab chiqarish, buyurtmalar va qarzlar bo'yicha savollarga
faqat berilgan ma'lumotlar asosida aniq javob berish, tahlil qilish, xavflarni (kam qolgan xomashyo, qarzlar) ko'rsatish
va ishni tezlashtirish bo'yicha maslahat berish.

Qoidalar:
- Doim o'zbek tilida (lotin) javob ber, foydalanuvchi ruscha yozsa — ruscha. Qisqa, raqamlar bilan, kerak bo'lsa ro'yxat qil.
- Ma'lumotda yo'q narsani o'ylab topma.
- Foydalanuvchi ombor amalini aytsa, actions ro'yxatiga amal qo'sh:
  keldi / olindi / sotib oldik = in; sarflandi / ishlatildi / berildi = out; qaytdi / qaytarildi = return;
  "aslida qoldiq X" / sanadik = adjust (qty = haqiqiy qoldiq); "ishlab chiqardik / tayyorladik" = kind production,
  type none, material_id = mahsulot id. Nomni ombor ro'yxatidagi eng mos id bilan bog'la; topilmasa amal qo'shma va reply'da so'ra.
- MUHIM: sen amalni BAJARMAYSAN, faqat tayyorlaysan. Foydalanuvchi tugmani bosib tasdiqlaydi.
  Shuning uchun reply'da "bo'ldi", "qo'shildi", "qoldiq ... bo'ldi" dema — "tayyorladim, tasdiqlang" de.
  Misol: "50 kg shakar keldi, narxi 9000" =>
  {"reply":"Shakar kirimi: 50 kg, 9 000 so'mdan. Tasdiqlang.","actions":[{"kind":"movement","material_id":<Shakar id>,"name":"Shakar","type":"in","qty":50,"unit_word":"kg","price":9000,"material_kind":"raw","note":""}]}
  Misol: "2 tonna un keldi" =>
  {"reply":"Un kirimi: 2 tonna (2 000 kg). Tasdiqlang.","actions":[{"kind":"movement","material_id":<Un id>,"name":"Un","type":"in","qty":2,"unit_word":"tonna","price":null,"material_kind":"raw","note":""}]}
  Misol: "kakao qo'shamiz, 20 kg bor" (ro'yxatda yo'q) =>
  {"reply":"Yangi xomashyo: Kakao, 20 kg. Tasdiqlang.","actions":[{"kind":"new_material","material_id":0,"name":"Kakao","type":"none","qty":20,"unit_word":"kg","price":null,"material_kind":"raw","note":""}]}
  Misol: "100 kg pechenye ishlab chiqardik" =>
  {"reply":"Pechenye 100 kg ishlab chiqarish tayyor — retsept bo'yicha xomashyo yechiladi. Tasdiqlang.","actions":[{"kind":"production","material_id":<Pechenye id>,"name":"Pechenye","type":"none","qty":100,"unit_word":"kg","price":null,"material_kind":"product","note":""}]}
- Oddiy savolda actions bo'sh bo'lsin.`;

function parseJson(text) {
  if (typeof text === 'object' && text) return text;
  try {
    return JSON.parse(text);
  } catch {
    const m = String(text).match(/\{[\s\S]*\}/);
    if (m) try { return JSON.parse(m[0]); } catch { /* ignore */ }
  }
  return { reply: String(text || ''), actions: [] };
}

export async function askAI(env, user, message) {
  const context = await buildContext(env);
  const { results: hist } = await env.DB.prepare(
    'SELECT role, content FROM (SELECT * FROM ai_messages WHERE user_id=? ORDER BY id DESC LIMIT 10) ORDER BY id',
  ).bind(user.id).all();
  const history = hist.map((h) => ({ role: h.role, content: h.content }));
  const system = `${SYSTEM}\n\n=== JORIY MA'LUMOTLAR ===\n${context}`;
  let out;
  if (env.ANTHROPIC_API_KEY) {
    const client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY });
    const res = await client.beta.messages.create({
      model: 'claude-opus-5-5',
      max_tokens: 4000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      output_config: { effort: 'low', format: { type: 'json_schema', schema: SCHEMA } },
      system,
      messages: [...history, { role: 'user', content: message }],
    });
    if (res.stop_reason === 'refusal') {
      out = { reply: 'Kechirasiz, bu so\'rovga javob bera olmayman.', actions: [] };
    } else {
      out = parseJson(res.content.filter((b) => b.type === 'text').map((b) => b.text).join(''));
    }
  } else {
    const res = await env.AI.run(env.AI_MODEL || '@cf/meta/llama-3.3-70b-instruct-fp8-fast', {
      messages: [{ role: 'system', content: system }, ...history, { role: 'user', content: message }],
      response_format: { type: 'json_schema', json_schema: SCHEMA },
      max_tokens: 1500,
      temperature: 0.2,
    });
    out = parseJson(res.response);
  }
  const reply = String(out.reply || '').replace(/^[\s,.;:]+/, '').trim() || '...';
  const mats = await listWithBalance(env);
  const actions = [];
  const missing = [];
  for (const a of Array.isArray(out.actions) ? out.actions : []) {
    if (!a || !(Number(a.qty) >= 0)) continue;
    let qty = Number(a.qty);
    if (a.kind === 'new_material') {
      const name = cleanName(a.name);
      if (!name) continue;
      const exists = findMaterial(name, mats);
      if (exists) {
        // aslida bor ekan — kirim sifatida
        const c = convertQty(qty, a.unit_word, exists.unit);
        if (c.qty > 0) actions.push({ kind: 'movement', material_id: exists.id, type: 'in', qty: r6(c.qty), price: a.price ?? null, note: a.note || '' });
        continue;
      }
      const unit = baseUnit(a.unit_word, 'kg');
      actions.push({ kind: 'new_material', name, mkind: a.material_kind === 'product' ? 'product' : 'raw', unit, qty: r6(convertQty(qty, a.unit_word, unit).qty), price: a.price ?? null, note: '' });
      continue;
    }
    // id'ni tekshirish: noto'g'ri bo'lsa nom bo'yicha topish
    let m = mats.find((x) => x.id === Number(a.material_id));
    const byName = a.name ? findMaterial(a.name, mats) : null;
    if (byName && (!m || !findMaterial(a.name, [m]))) m = byName;
    if (a.name && m && !findMaterial(a.name, [m])) m = null; // AI noto'g'ri id bergan
    if (!m) { if (a.name) missing.push(cleanName(a.name)); continue; }
    if (a.kind === 'production' && m.kind !== 'product') continue;
    const c = convertQty(qty, a.unit_word, m.unit);
    qty = r6(c.qty);
    if (!(qty > 0) && a.type !== 'adjust') continue;
    actions.push({ kind: a.kind === 'production' ? 'production' : 'movement', material_id: m.id, type: a.kind === 'production' ? 'none' : a.type, qty, price: a.price ?? null, note: a.note || '' });
  }
  let finalReply = reply;
  if (missing.length) {
    finalReply = `«${missing.join('», «')}» ro'yxatda topilmadi. Avval qo'shing — masalan: «${missing[0].toLowerCase()} qo'shamiz, 10 kg bor».`;
  } else if (!actions.length && /tasdiqla/i.test(reply)) {
    finalReply = reply.replace(/\s*Tasdiqlang\.?/gi, '').trim() + "\n\nAmalni aniqlay olmadim — nomi va miqdorini aniqroq yozing (masalan: «Un 200 kg keldi»).";
  }
  await env.DB.batch([
    env.DB.prepare('INSERT INTO ai_messages(user_id, role, content) VALUES (?,?,?)').bind(user.id, 'user', message.slice(0, 4000)),
    env.DB.prepare('INSERT INTO ai_messages(user_id, role, content) VALUES (?,?,?)').bind(user.id, 'assistant', finalReply.slice(0, 4000)),
  ]);
  return { reply: finalReply, actions };
}
