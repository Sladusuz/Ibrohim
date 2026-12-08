// Material yaratish, matndan import va AI amallarini bajarish — bitta joyda (ilova, bot, AI uchun)
import { baseUnit, cleanName, convertQty, findMaterial, parseText } from './parse.js';
import { createMovement, createProduction, getMaterial, listWithBalance } from './stock.js';
import { audit } from './telegram.js';
import { HttpError, UNIT_LABEL, esc, fmt, fmtQty, isDate, num, r6, requireRole, str, today } from './util.js';

/** Yangi xomashyo/mahsulot. Nom tozalanadi, o'xshash nom bo'lsa — rad etiladi (dublikat bo'lmasin). */
export async function createMaterial(env, ctx, user, body) {
  requireRole(user, 'admin');
  const name = cleanName(str(body.name, 120));
  if (!name) throw new HttpError(400, 'Nomini kiriting');
  const kind = body.kind === 'product' ? 'product' : 'raw';
  const same = findMaterial(name, await listWithBalance(env));
  if (same) throw new HttpError(409, `«${same.name}» allaqachon ro'yxatda bor`, { existing_id: same.id });
  const unit = UNIT_LABEL[body.unit] ? body.unit : 'kg';
  const r = await env.DB.prepare(
    'INSERT INTO materials(kind,name,unit,price,currency,min_stock,category,sku,note) VALUES (?,?,?,?,?,?,?,?,?) RETURNING *',
  ).bind(
    kind, name, unit, num(body.price || 0, 'Narx', { min: 0 }),
    body.currency === 'USD' ? 'USD' : 'UZS', num(body.min_stock || 0, 'Minimum', { min: 0 }),
    str(body.category, 60), str(body.sku, 40), str(body.note),
  ).first();
  const opening = r6(Number(String(body.opening_qty || 0).replace(',', '.')) || 0);
  if (opening < 0) throw new HttpError(400, "Qoldiq manfiy bo'lishi mumkin emas");
  if (opening) {
    await env.DB.prepare(
      "INSERT INTO movements(material_id,type,qty,delta,date,user_id,note) VALUES (?,'opening',?,?,?,?,?)",
    ).bind(r.id, opening, opening, isDate(body.date) && body.date <= today() ? body.date : today(), user.id, "Boshlang'ich qoldiq").run();
  }
  await audit(env, ctx, user, 'create', 'material', r.id,
    `<b>Yangi ${kind === 'raw' ? 'xomashyo' : 'mahsulot'}</b>: ${esc(name)} (${UNIT_LABEL[unit]}${r.price ? `, ${fmt(r.price)} ${r.currency === 'USD' ? '$' : "so'm"}` : ''})` +
      (opening ? `\nBoshlang'ich qoldiq: ${fmtQty(opening)} ${UNIT_LABEL[unit]}` : ''), r);
  return { ...r, balance: opening };
}

// ---------------- Matndan ro'yxat (AI + qoidalar) ----------------
const ITEMS_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['items'],
  properties: {
    items: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['name', 'qty', 'unit_word', 'price', 'currency'],
        properties: {
          name: { type: 'string', description: "Faqat mahsulot nomi, miqdor va birliksiz, o'zbek lotinida (masalan: Shakar, Un, Yog')" },
          qty: { type: 'number', description: 'Foydalanuvchi yozgan son, o\'zgartirmasdan (1 tonna → 1)' },
          unit_word: { type: 'string', description: "Yozilgan birlik so'zi: tonna, kg, g, litr, ml, dona, qop, metr yoki bo'sh" },
          price: { type: ['number', 'null'] },
          currency: { type: 'string', enum: ['UZS', 'USD'] },
        },
      },
    },
  },
};

async function aiItems(env, text) {
  try {
    const res = await env.AI.run(env.AI_MODEL || '@cf/meta/llama-3.3-70b-instruct-fp8-fast', {
      messages: [
        {
          role: 'system',
          content: `Ombor ro'yxatini matndan ajratib ol. Har bir narsa uchun: name (faqat nomi, bosh harf bilan, imlosi to'g'rilangan: "yoğ"→"Yog'", "shakr"→"Shakar"; ruscha nomni o'zbekchaga o'girma), qty (yozilgan son; "yarim"=0.5, "bir"=1), unit_word (tonna/kg/g/litr/ml/dona/qop/metr, yozilmagan bo'lsa ""), price (narx yozilgan bo'lsa), currency (UZS yoki USD).
Misol: "shakar 1 tonna, un 500kg narxi 6500, yoğ 50" => {"items":[{"name":"Shakar","qty":1,"unit_word":"tonna","price":null,"currency":"UZS"},{"name":"Un","qty":500,"unit_word":"kg","price":6500,"currency":"UZS"},{"name":"Yog'","qty":50,"unit_word":"","price":null,"currency":"UZS"}]}`,
        },
        { role: 'user', content: text.slice(0, 3000) },
      ],
      response_format: { type: 'json_schema', json_schema: ITEMS_SCHEMA },
      max_tokens: 1500,
      temperature: 0,
    });
    const out = typeof res.response === 'object' ? res.response : JSON.parse(res.response);
    return Array.isArray(out.items) ? out.items : [];
  } catch (e) {
    console.log('aiItems', e.message);
    return [];
  }
}

/**
 * Matnni tahlil qiladi va oldindan ko'rish uchun ro'yxat qaytaradi.
 * Sonlar qoidalar bo'yicha (aniq), nomlar AI bilan to'g'rilanadi; mavjud nomlar bilan solishtiriladi.
 */
export async function parseMaterials(env, { text, kind = 'raw', unit = 'kg' }) {
  const rule = parseText(text);
  const ai = await aiItems(env, text);
  const mats = await listWithBalance(env);
  const items = [];
  const used = new Set();
  const pick = (r, i) => {
    // AI'dagi mos nom (tartib bo'yicha yoki o'xshashligi bo'yicha)
    const a = ai.find((x, j) => !used.has(j) && findMaterial(x.name, [{ name: r.name }])) || (ai.length === rule.length ? ai[i] : null);
    if (a) used.add(ai.indexOf(a));
    return a;
  };
  rule.forEach((r, i) => {
    const a = pick(r, i);
    const name = cleanName(a?.name && findMaterial(a.name, [{ name: r.name }]) ? a.name : r.name);
    const qty = r.qty || (a ? Number(a.qty) || 0 : 0);
    const word = r.unit_word || a?.unit_word || null;
    const price = r.price ?? a?.price ?? null;
    const currency = r.price !== null ? r.currency : a?.currency || 'UZS';
    items.push({ name, qty, word, price, currency });
  });
  // AI topgan, qoidalar topmagan narsalar
  ai.forEach((a, j) => { if (!used.has(j) && !items.some((x) => findMaterial(a.name, [{ name: x.name }]))) items.push({ name: cleanName(a.name), qty: Number(a.qty) || 0, word: a.unit_word || null, price: a.price ?? null, currency: a.currency || 'UZS' }); });

  return items.filter((x) => x.name).map((x) => {
    const existing = findMaterial(x.name, mats);
    const targetUnit = existing ? existing.unit : baseUnit(x.word, unit);
    const c = convertQty(x.qty, x.word, targetUnit);
    return {
      name: existing ? existing.name : x.name,
      kind: existing ? existing.kind : kind,
      unit: targetUnit,
      qty: r6(c.qty),
      said: x.word ? `${fmtQty(x.qty)} ${x.word}` : null,
      price: x.price,
      currency: x.currency,
      existing: existing ? { id: existing.id, name: existing.name, unit: existing.unit, balance: existing.balance } : null,
      warn: c.ok ? null : `«${x.word}» → ${UNIT_LABEL[targetUnit]} ga o'girib bo'lmaydi, tekshiring`,
    };
  });
}

/** Ko'rib chiqilgan ro'yxatni saqlash: yangilari yaratiladi, borlariga "Keldi" yoziladi */
export async function importMaterials(env, ctx, user, items) {
  requireRole(user, 'admin');
  const done = [];
  const errors = [];
  for (const it of (items || []).slice(0, 100)) {
    try {
      if (it.existing_id) {
        if (Number(it.qty) > 0) {
          await createMovement(env, ctx, user, { material_id: it.existing_id, type: 'in', qty: it.qty, price: it.price ?? undefined, currency: it.currency, note: "Ro'yxatdan" });
        }
        done.push({ name: it.name, action: 'in' });
      } else {
        await createMaterial(env, ctx, user, { name: it.name, kind: it.kind, unit: it.unit, opening_qty: it.qty, price: it.price || 0, currency: it.currency });
        done.push({ name: it.name, action: 'create' });
      }
    } catch (e) {
      errors.push({ name: it.name, error: e.message });
    }
  }
  return { done: done.length, created: done.filter((d) => d.action === 'create').length, added: done.filter((d) => d.action === 'in').length, errors };
}

// ---------------- AI amallarini bajarish ----------------
export async function describeAction(env, a) {
  if (a.kind === 'new_material') {
    return `Yangi ${a.mkind === 'product' ? 'mahsulot' : 'xomashyo'}: ${a.name}${a.qty ? ` — ${fmtQty(a.qty)} ${UNIT_LABEL[a.unit] || a.unit}` : ''}`;
  }
  const m = await getMaterial(env, a.material_id);
  const u = UNIT_LABEL[m.unit] || m.unit;
  const LBL = { in: 'Keldi', out: 'Ishlatildi', return: 'Qaytdi', adjust: 'Sanab to\'g\'rilash' };
  if (a.kind === 'production') return `Ishlab chiqarish: ${m.name} ${fmtQty(a.qty)} ${u}`;
  return `${LBL[a.type] || a.type}: ${m.name} ${fmtQty(a.qty)} ${u}${a.price ? ' · ' + fmt(a.price) : ''}`;
}

export async function executeAction(env, ctx, user, a) {
  if (a.kind === 'new_material') {
    return createMaterial(env, ctx, user, { name: a.name, kind: a.mkind, unit: a.unit, opening_qty: a.qty || 0, price: a.price || 0 });
  }
  if (a.kind === 'production') {
    return createProduction(env, ctx, user, { product_id: a.material_id, qty: a.qty, note: a.note || 'AI orqali' });
  }
  return createMovement(env, ctx, user, { material_id: a.material_id, type: a.type, qty: a.qty, price: a.price ?? undefined, note: a.note || 'AI orqali' });
}
