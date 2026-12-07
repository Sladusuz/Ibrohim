// AI yordamchi: ombor ma'lumotlari asosida javob beradi va amallarni taklif qiladi
import Anthropic from '@anthropic-ai/sdk';
import { buildReport, listWithBalance, partnerBalances } from './stock.js';
import { addDays, fmtQty, getSettings, today } from './util.js';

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
        required: ['kind', 'material_id', 'type', 'qty', 'price', 'note'],
        properties: {
          kind: { type: 'string', enum: ['movement', 'production'] },
          material_id: { type: 'integer', description: 'materials ro\'yxatidagi id' },
          type: { type: 'string', enum: ['in', 'out', 'return', 'adjust', 'none'], description: 'movement uchun; production uchun none' },
          qty: { type: 'number' },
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
  {"reply":"Shakar kirimi: 50 kg, 9 000 so'mdan. Tasdiqlang.","actions":[{"kind":"movement","material_id":<Shakar id>,"type":"in","qty":50,"price":9000,"note":""}]}
  Misol: "100 kg pechenye ishlab chiqardik" =>
  {"reply":"Pechenye 100 kg ishlab chiqarish tayyor — retsept bo'yicha xomashyo yechiladi. Tasdiqlang.","actions":[{"kind":"production","material_id":<Pechenye id>,"type":"none","qty":100,"price":null,"note":""}]}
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
  const actions = Array.isArray(out.actions) ? out.actions.filter((a) => a && a.material_id && Number(a.qty) > 0) : [];
  await env.DB.batch([
    env.DB.prepare('INSERT INTO ai_messages(user_id, role, content) VALUES (?,?,?)').bind(user.id, 'user', message.slice(0, 4000)),
    env.DB.prepare('INSERT INTO ai_messages(user_id, role, content) VALUES (?,?,?)').bind(user.id, 'assistant', reply.slice(0, 4000)),
  ]);
  return { reply, actions };
}
