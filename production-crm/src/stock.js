// Ombor hisob-kitoblari va asosiy biznes amallari
import { audit, notifyAll } from './telegram.js';
import {
  HttpError, MOVE_LABEL, MOVE_SIGN, UNIT_LABEL, can, esc, fmt, fmtQty, getSettings, isDate, num, requireRole, str,
  r6, toUZS, today,
} from './util.js';

/** Sana tekshiruvi: kelajak sanaga yozib bo'lmaydi */
export function entryDate(d) {
  const t = today();
  if (!isDate(d)) return t;
  if (d > t) throw new HttpError(400, "Kelajak sanasiga yozib bo'lmaydi");
  return d;
}

export async function getMaterial(env, id) {
  const m = await env.DB.prepare('SELECT * FROM materials WHERE id=?').bind(id).first();
  if (!m) throw new HttpError(404, 'Mahsulot/xomashyo topilmadi');
  return m;
}

/** Barcha materiallar va ularning joriy (yoki sanagacha) qoldig'i */
export async function listWithBalance(env, { kind = null, upto = null, includeInactive = false } = {}) {
  const where = [];
  const binds = [];
  if (kind) { where.push('m.kind=?'); binds.push(kind); }
  if (!includeInactive) where.push('m.active=1');
  const dateCond = upto ? 'AND mv.date<=?' : '';
  const sql = `
    SELECT m.*, COALESCE((SELECT SUM(mv.delta) FROM movements mv WHERE mv.material_id=m.id AND mv.deleted=0 ${dateCond}),0) AS balance
    FROM materials m ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
    ORDER BY m.kind DESC, m.sort, m.name`;
  const stmt = env.DB.prepare(sql);
  // upto bind subquery ichida birinchi keladi
  const all = upto ? [upto, ...binds] : binds;
  const { results } = await stmt.bind(...all).all();
  for (const r of results) r.balance = r6(r.balance);
  return results;
}

export async function balanceOf(env, materialId, upto = null) {
  const r = await env.DB.prepare(
    `SELECT COALESCE(SUM(delta),0) AS b FROM movements WHERE material_id=? AND deleted=0 ${upto ? 'AND date<=?' : ''}`,
  )
    .bind(...(upto ? [materialId, upto] : [materialId]))
    .first();
  return r6(r.b);
}

/**
 * Hisobot (PDF shabloni bo'yicha): boshlang'ich qoldiq, kirim, chiqim, qaytish, yakuniy qoldiq, summa.
 * from..to oralig'i uchun (bir kunlik hisobot uchun from=to).
 */
export async function buildReport(env, from, to) {
  const settings = await getSettings(env);
  const rate = Number(settings.usd_rate);
  const { results: allMats } = await env.DB.prepare('SELECT * FROM materials ORDER BY sort, name').all();
  const { results: agg } = await env.DB.prepare(`
    SELECT material_id,
      SUM(CASE WHEN date<? OR (date>=? AND date<=? AND type='opening') THEN delta ELSE 0 END) AS opening,
      SUM(CASE WHEN date>=? AND date<=? AND (type IN ('in','prod_in') OR (type='adjust' AND delta>0)) THEN ABS(delta) ELSE 0 END) AS income,
      SUM(CASE WHEN date>=? AND date<=? AND (type IN ('out','prod_out','sale') OR (type='adjust' AND delta<0)) THEN ABS(delta) ELSE 0 END) AS expense,
      SUM(CASE WHEN date>=? AND date<=? AND type='return' THEN delta ELSE 0 END) AS ret
    FROM movements WHERE deleted=0 AND date<=? GROUP BY material_id`)
    .bind(from, from, to, from, to, from, to, from, to, to)
    .all();
  const byId = Object.fromEntries(agg.map((a) => [a.material_id, a]));
  // Arxivlangan bo'lsa ham qoldig'i yoki harakati bor narsa hisobotdan tushib qolmasin
  const mats = allMats.filter((m) => {
    if (m.active) return true;
    const a = byId[m.id];
    return a && (Math.abs(a.opening) > 1e-9 || a.income || a.expense || a.ret);
  });
  const section = (kind) => {
    const rows = mats
      .filter((m) => m.kind === kind)
      .map((m, i) => {
        const a = byId[m.id] || {};
        const opening = r6(a.opening);
        const income = r6(a.income);
        const expense = r6(a.expense);
        const ret = r6(a.ret);
        const closing = r6(opening + income - expense + ret);
        const sumUZS = Math.round(toUZS(closing * m.price, m.currency, rate) * 100) / 100;
        return {
          n: i + 1, id: m.id, name: m.name + (m.active ? '' : ' (arxiv)'), unit: m.unit, price: m.price, currency: m.currency,
          opening, income, expense, ret, closing, sum: sumUZS, sum_usd: sumUZS / rate,
          low: m.min_stock > 0 && closing < m.min_stock, min_stock: m.min_stock,
        };
      });
    const total = rows.reduce(
      (t, r) => ({
        opening: r6(t.opening + r.opening), income: r6(t.income + r.income), expense: r6(t.expense + r.expense),
        ret: r6(t.ret + r.ret), closing: r6(t.closing + r.closing), sum: Math.round((t.sum + r.sum) * 100) / 100,
      }),
      { opening: 0, income: 0, expense: 0, ret: 0, closing: 0, sum: 0 },
    );
    total.sum_usd = total.sum / rate;
    return { rows, total };
  };
  return { from, to, rate, company: settings.company, raw: section('raw'), product: section('product') };
}

/** Bitta harakat (kirim/chiqim/qaytish/inventarizatsiya) yaratish */
export async function createMovement(env, ctx, user, body) {
  requireRole(user, 'worker');
  const type = body.type;
  if (!['in', 'out', 'return', 'adjust'].includes(type)) throw new HttpError(400, 'Harakat turi noto\'g\'ri');
  const m = await getMaterial(env, body.material_id);
  const date = entryDate(body.date);
  const note = str(body.note);
  const partnerId = body.partner_id ? Number(body.partner_id) : null;
  let qty, delta;
  const bal = await balanceOf(env, m.id);
  let adjBefore = null;
  if (type === 'adjust') {
    // inventarizatsiya: o'sha sanadagi hisobdagi qoldiq bilan haqiqiy sanalgan qoldiq farqi
    const actual = num(body.qty, 'Haqiqiy qoldiq', { min: 0 });
    adjBefore = date === today() ? bal : await balanceOf(env, m.id, date);
    delta = r6(actual - adjBefore);
    qty = Math.abs(delta);
    if (Math.abs(delta) < 1e-9) throw new HttpError(400, 'Qoldiq o\'zgarmadi — hisobdagi bilan bir xil');
  } else {
    qty = r6(num(body.qty, 'Miqdor', { min: 0, allowZero: false }));
    delta = r6(qty * MOVE_SIGN[type]);
    if (delta < 0 && bal + delta < -1e-9 && !(body.force && can(user, 'admin'))) {
      throw new HttpError(409, `Omborda yetarli emas: ${m.name} qoldig'i ${fmtQty(bal)} ${UNIT_LABEL[m.unit] || m.unit}`, { balance: bal });
    }
  }
  const price = body.price !== undefined && body.price !== '' && body.price !== null ? num(body.price, 'Narx', { min: 0 }) : null;
  const currency = body.currency === 'USD' ? 'USD' : body.currency === 'UZS' ? 'UZS' : m.currency;
  const r = await env.DB.prepare(
    `INSERT INTO movements(material_id,type,qty,delta,price,currency,date,partner_id,note,user_id)
     VALUES (?,?,?,?,?,?,?,?,?,?) RETURNING id`,
  )
    .bind(m.id, type, qty, delta, price, price !== null ? currency : null, date, partnerId, note, user.id)
    .first();
  // Kirimda yangi narx bo'lsa — kartochka narxini yangilash
  if (type === 'in' && price !== null && body.update_price !== false && price > 0) {
    await env.DB.prepare("UPDATE materials SET price=?, currency=?, updated_at=datetime('now') WHERE id=?")
      .bind(price, currency, m.id)
      .run();
  }
  const newBal = r6(bal + delta);
  const u = UNIT_LABEL[m.unit] || m.unit;
  const kindLabel = m.kind === 'raw' ? 'Xomashyo' : 'Mahsulot';
  const sign = delta >= 0 ? '+' : '−';
  await audit(
    env, ctx, user, 'create', 'movement', r.id,
    `<b>${MOVE_LABEL[type]}</b>: ${esc(m.name)} ${sign}${fmtQty(qty)} ${u}` +
      (price !== null ? ` · ${fmt(price)} ${currency === 'USD' ? '$' : "so'm"}` : '') +
      (adjBefore !== null ? `\nHisobda ${fmtQty(adjBefore)} edi, sanaldi ${fmtQty(r6(adjBefore + delta))} → ${delta < 0 ? 'kamomad' : 'ortiqcha'} ${fmtQty(qty)} ${u}` : '') +
      `\n${kindLabel} qoldig'i: ${fmtQty(newBal)} ${u}` + (date !== today() ? ` · sana ${date}` : '') +
      (note ? `\n📝 ${esc(note)}` : ''),
    { material_id: m.id, type, qty, delta, price, date },
    type === 'adjust',
  );
  await checkLow(env, ctx, m, newBal);
  return { id: r.id, balance: newBal };
}

async function checkLow(env, ctx, m, balance) {
  if (m.min_stock > 0 && balance < m.min_stock) {
    const p = notifyAll(
      env, null,
      `⚠️ <b>Kam qoldi!</b> ${esc(m.name)}: ${fmtQty(balance)} ${UNIT_LABEL[m.unit] || m.unit} (minimum ${fmtQty(m.min_stock)})`,
      true, { includeActor: true },
    );
    if (ctx) ctx.waitUntil(p); else await p;
  }
}

export async function getRecipe(env, productId) {
  const { results } = await env.DB.prepare(
    `SELECT r.material_id, r.qty, m.name, m.unit, m.price, m.currency, m.min_stock,
       COALESCE((SELECT SUM(delta) FROM movements WHERE material_id=m.id AND deleted=0),0) AS balance
     FROM recipes r JOIN materials m ON m.id=r.material_id WHERE r.product_id=? ORDER BY m.name`,
  )
    .bind(productId)
    .all();
  return results;
}

/** Ishlab chiqarish: retsept bo'yicha xomashyoni avtomatik yechib, tayyor mahsulotni omborga kiritadi */
export async function createProduction(env, ctx, user, body) {
  requireRole(user, 'worker');
  const p = await getMaterial(env, body.product_id);
  if (p.kind !== 'product') throw new HttpError(400, 'Faqat tayyor mahsulot ishlab chiqariladi');
  const qty = r6(num(body.qty, 'Miqdor', { min: 0, allowZero: false }));
  const date = entryDate(body.date);
  const recipe = await getRecipe(env, p.id);
  const needs = recipe.map((r) => ({ ...r, balance: r6(r.balance), need: r6(r.qty * qty) }));
  const short = needs.filter((n) => n.balance + 1e-9 < n.need);
  if (short.length && !(body.force && can(user, 'admin'))) {
    throw new HttpError(
      409,
      'Xomashyo yetarli emas: ' + short.map((s) => `${s.name} (kerak ${fmtQty(s.need)}, bor ${fmtQty(s.balance)})`).join('; '),
      { shortages: short },
    );
  }
  const prod = await env.DB.prepare(
    'INSERT INTO productions(product_id,qty,date,shift,note,user_id) VALUES (?,?,?,?,?,?) RETURNING id',
  )
    .bind(p.id, qty, date, str(body.shift, 30), str(body.note), user.id)
    .first();
  const stmts = [
    env.DB.prepare(
      'INSERT INTO movements(material_id,type,qty,delta,date,production_id,user_id,note) VALUES (?,?,?,?,?,?,?,?)',
    ).bind(p.id, 'prod_in', qty, qty, date, prod.id, user.id, `Ishlab chiqarish #${prod.id}`),
    ...needs.map((n) =>
      env.DB.prepare(
        'INSERT INTO movements(material_id,type,qty,delta,date,production_id,user_id,note) VALUES (?,?,?,?,?,?,?,?)',
      ).bind(n.material_id, 'prod_out', n.need, -n.need, date, prod.id, user.id, `${p.name} uchun #${prod.id}`),
    ),
  ];
  await env.DB.batch(stmts);
  const u = UNIT_LABEL[p.unit] || p.unit;
  const used = needs.map((n) => `  • ${esc(n.name)}: −${fmtQty(n.need)} ${UNIT_LABEL[n.unit] || n.unit}`).join('\n');
  await audit(
    env, ctx, user, 'create', 'production', prod.id,
    `🏭 <b>Ishlab chiqarildi</b>: ${esc(p.name)} +${fmtQty(qty)} ${u}` +
      (used ? `\nSarflangan xomashyo:\n${used}` : '\n(retsept kiritilmagan — xomashyo yechilmadi)'),
    { product_id: p.id, qty, date },
  );
  for (const n of needs) await checkLow(env, ctx, n, r6(n.balance - n.need));
  return { id: prod.id, used: needs };
}

export async function deleteProduction(env, ctx, user, id) {
  requireRole(user, 'admin');
  const pr = await env.DB.prepare('SELECT p.*, m.name, m.unit FROM productions p JOIN materials m ON m.id=p.product_id WHERE p.id=? AND p.deleted=0').bind(id).first();
  if (!pr) throw new HttpError(404, 'Topilmadi');
  await env.DB.batch([
    env.DB.prepare('UPDATE productions SET deleted=1 WHERE id=?').bind(id),
    env.DB.prepare('UPDATE movements SET deleted=1 WHERE production_id=?').bind(id),
  ]);
  await audit(env, ctx, user, 'delete', 'production', id,
    `<b>Ishlab chiqarish bekor qilindi</b> #${id}: ${esc(pr.name)} ${fmtQty(pr.qty)} ${UNIT_LABEL[pr.unit] || pr.unit} (xomashyo qaytarildi)`, pr, true);
}

/** Buyurtmani jo'natish: tayyor mahsulot omboridan avtomatik yechiladi */
export async function shipOrder(env, ctx, user, order) {
  const { results: items } = await env.DB.prepare(
    `SELECT oi.*, m.name, m.unit, COALESCE((SELECT SUM(delta) FROM movements WHERE material_id=m.id AND deleted=0),0) AS balance
     FROM order_items oi JOIN materials m ON m.id=oi.product_id WHERE oi.order_id=?`,
  ).bind(order.id).all();
  const short = items.filter((i) => i.balance + 1e-9 < i.qty);
  if (short.length) {
    throw new HttpError(409, 'Omborda mahsulot yetarli emas: ' + short.map((s) => `${s.name} (kerak ${fmtQty(s.qty)}, bor ${fmtQty(s.balance)})`).join('; '));
  }
  await env.DB.batch(items.map((i) =>
    env.DB.prepare(
      'INSERT INTO movements(material_id,type,qty,delta,price,currency,date,order_id,partner_id,user_id,note) VALUES (?,?,?,?,?,?,?,?,?,?,?)',
    ).bind(i.product_id, 'sale', i.qty, -i.qty, i.price, order.currency, today(), order.id, order.partner_id, user.id, `Buyurtma #${order.id}`),
  ));
  return items;
}

/** Mijoz / yetkazib beruvchi qarzdorligi (so'mda) */
export async function partnerBalances(env) {
  const rate = (await getSettings(env)).usd_rate;
  const { results: partners } = await env.DB.prepare('SELECT * FROM partners WHERE active=1 ORDER BY name').all();
  const { results: ord } = await env.DB.prepare(
    "SELECT partner_id, currency, SUM(total) AS t FROM orders WHERE status='shipped' GROUP BY partner_id, currency",
  ).all();
  const { results: pay } = await env.DB.prepare(
    'SELECT partner_id, direction, currency, SUM(amount) AS t FROM payments WHERE deleted=0 GROUP BY partner_id, direction, currency',
  ).all();
  const { results: sup } = await env.DB.prepare(
    "SELECT partner_id, currency, SUM(qty*price) AS t FROM movements WHERE type='in' AND deleted=0 AND partner_id IS NOT NULL AND price IS NOT NULL GROUP BY partner_id, currency",
  ).all();
  const map = Object.fromEntries(partners.map((p) => [p.id, { ...p, sold: 0, bought: 0, paid_in: 0, paid_out: 0 }]));
  for (const o of ord) if (map[o.partner_id]) map[o.partner_id].sold += toUZS(o.t, o.currency, rate);
  for (const s of sup) if (map[s.partner_id]) map[s.partner_id].bought += toUZS(s.t, s.currency, rate);
  for (const p of pay) if (map[p.partner_id]) map[p.partner_id][p.direction === 'in' ? 'paid_in' : 'paid_out'] += toUZS(p.t, p.currency, rate);
  return Object.values(map).map((p) => ({
    ...p,
    // musbat: bizga qarzdor (mijoz); manfiy: biz qarzdormiz (yetkazib beruvchi)
    balance: p.sold - p.paid_in - (p.bought - p.paid_out),
  }));
}
