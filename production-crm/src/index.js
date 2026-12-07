// Ishlab chiqarish CRM — Cloudflare Worker (API + Telegram bot + cron)
import { askAI } from './ai.js';
import { askApproval, handleUpdate, sendDailyReport, sendLowStock } from './bot.js';
import {
  balanceOf, buildReport, createMovement, createProduction, deleteProduction, getMaterial, getRecipe, listWithBalance,
  partnerBalances, shipOrder,
} from './stock.js';
import { audit, sendDocument } from './telegram.js';
import {
  HttpError, MOVE_LABEL, ROLE_LABEL, ROLE_RANK, UNIT_LABEL, addDays, can, esc, fmt, fmtQty, getSettings, isDate, json,
  num, r6, requireRole, str, today, verifyInitData,
} from './util.js';
import { buildAnalysis } from './analysis.js';
import { reportXlsx, tableXlsx } from './xlsx.js';
import STATIC from './static.gen.js';

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    try {
      if (url.pathname === '/tg' && request.method === 'POST') {
        if (request.headers.get('X-Telegram-Bot-Api-Secret-Token') !== env.WEBHOOK_SECRET) return new Response('forbidden', { status: 403 });
        const update = await request.json();
        ctx.waitUntil(handleUpdate(env, ctx, update).catch((e) => console.log('update error', e.stack)));
        return new Response('ok');
      }
      if (url.pathname.startsWith('/api/')) return await api(request, env, ctx, url);
      const file = STATIC[url.pathname];
      if (file) return new Response(file[0], { headers: { 'content-type': file[1], 'cache-control': 'no-cache' } });
      return new Response('Not found', { status: 404 });
    } catch (e) {
      if (e instanceof HttpError) return json({ error: e.message, ...(e.extra || {}) }, e.status);
      console.log('error', e.stack);
      return json({ error: 'Server xatosi: ' + e.message }, 500);
    }
  },

  async scheduled(event, env, ctx) {
    // 13:00 UTC = 18:00 Toshkent — kunlik hisobot + tahlil; 03:00 UTC = 08:00 — kam qolganlar
    if (event.cron === '0 13 * * *') ctx.waitUntil(sendDailyReport(env));
    else ctx.waitUntil(sendLowStock(env));
  },
};

async function authUser(request, env) {
  const tgUser = await verifyInitData(request.headers.get('X-Init-Data'), env.BOT_TOKEN);
  if (!tgUser) throw new HttpError(401, 'Ilovani Telegram bot orqali oching');
  let user = await env.DB.prepare('SELECT * FROM users WHERE tg_id=?').bind(tgUser.id).first();
  const name = [tgUser.first_name, tgUser.last_name].filter(Boolean).join(' ');
  if (!user) {
    const count = (await env.DB.prepare('SELECT COUNT(*) c FROM users').first()).c;
    user = await env.DB.prepare(
      'INSERT INTO users(tg_id,name,username,role,status) VALUES (?,?,?,?,?) RETURNING *',
    ).bind(tgUser.id, name, tgUser.username || null, count ? 'viewer' : 'owner', count ? 'pending' : 'active').first();
    if (user.status === 'pending') await askApproval(env, user).catch(() => null);
  } else if (user.name !== name || user.username !== (tgUser.username || null)) {
    await env.DB.prepare('UPDATE users SET name=?, username=? WHERE id=?').bind(name, tgUser.username || null, user.id).run();
    user.name = name;
  }
  return user;
}

const route = (method, pattern) => ({ method, re: new RegExp('^' + pattern.replace(/:(\w+)/g, '(?<$1>[^/]+)') + '$') });

async function api(request, env, ctx, url) {
  const user = await authUser(request, env);
  const path = url.pathname.slice(4);
  const m = request.method;
  const q = Object.fromEntries(url.searchParams);
  const body = m === 'GET' || m === 'DELETE' ? {} : await request.json().catch(() => ({}));

  if (path === '/me' && m === 'GET') {
    return json({ user, settings: await getSettings(env), roles: ROLE_LABEL });
  }
  if (user.status !== 'active') {
    throw new HttpError(403, user.status === 'blocked' ? 'Kirish bloklangan' : 'Administrator tasdiqlashini kuting');
  }

  for (const [r, fn] of ROUTES) {
    if (r.method !== m) continue;
    const match = path.match(r.re);
    if (match) return json(await fn({ env, ctx, user, q, body, p: match.groups || {} }));
  }
  throw new HttpError(404, 'Topilmadi');
}

// ---------------- Handlers ----------------

const ROUTES = [
  [route('PUT', '/me'), async ({ env, user, body }) => {
    const notify = ['all', 'important', 'off'].includes(body.notify) ? body.notify : user.notify;
    await env.DB.prepare('UPDATE users SET notify=? WHERE id=?').bind(notify, user.id).run();
    return { ok: true };
  }],

  [route('GET', '/dashboard'), async ({ env }) => {
    const d = today();
    const from = addDays(d, -13);
    const [rep, mats, prod, flow, orders, partners, recent] = await Promise.all([
      buildReport(env, d, d),
      listWithBalance(env),
      env.DB.prepare('SELECT date, SUM(qty) q FROM productions WHERE deleted=0 AND date>=? GROUP BY date').bind(from).all(),
      env.DB.prepare(
        `SELECT mv.date, m.kind, SUM(CASE WHEN mv.delta>0 AND mv.type!='opening' THEN mv.delta ELSE 0 END) inq,
           SUM(CASE WHEN mv.delta<0 THEN -mv.delta ELSE 0 END) outq
         FROM movements mv JOIN materials m ON m.id=mv.material_id WHERE mv.deleted=0 AND mv.date>=? GROUP BY mv.date, m.kind`,
      ).bind(from).all(),
      env.DB.prepare("SELECT status, COUNT(*) c FROM orders WHERE status NOT IN ('shipped','cancelled') GROUP BY status").all(),
      partnerBalances(env),
      env.DB.prepare(
        'SELECT a.*, u.name AS user_name FROM audit_log a LEFT JOIN users u ON u.id=a.user_id ORDER BY a.id DESC LIMIT 12',
      ).all(),
    ]);
    const days = [];
    for (let i = 13; i >= 0; i--) days.push(addDays(d, -i));
    const pmap = Object.fromEntries(prod.results.map((r) => [r.date, r.q]));
    const series = days.map((day) => {
      const f = flow.results.filter((r) => r.date === day);
      return {
        date: day,
        produced: pmap[day] || 0,
        raw_in: f.filter((r) => r.kind === 'raw').reduce((s, r) => s + r.inq, 0),
        raw_out: f.filter((r) => r.kind === 'raw').reduce((s, r) => s + r.outq, 0),
      };
    });
    return {
      date: d,
      rate: rep.rate,
      raw_value: rep.raw.total.sum,
      product_value: rep.product.total.sum,
      today: {
        raw_in: rep.raw.total.income, raw_out: rep.raw.total.expense,
        prod_in: rep.product.total.income, prod_out: rep.product.total.expense,
      },
      low: mats.filter((x) => x.min_stock > 0 && x.balance < x.min_stock),
      negative: mats.filter((x) => x.balance < -1e-9),
      counts: { raw: mats.filter((x) => x.kind === 'raw').length, product: mats.filter((x) => x.kind === 'product').length },
      orders: Object.fromEntries(orders.results.map((o) => [o.status, o.c])),
      receivable: partners.filter((p) => p.balance > 0).reduce((s, p) => s + p.balance, 0),
      payable: -partners.filter((p) => p.balance < 0).reduce((s, p) => s + p.balance, 0),
      series,
      recent: recent.results,
    };
  }],

  // ---- Materiallar ----
  [route('GET', '/materials'), async ({ env, q }) => ({
    items: await listWithBalance(env, { kind: q.kind || null, includeInactive: q.all === '1' }),
  })],

  [route('POST', '/materials'), async ({ env, ctx, user, body }) => {
    requireRole(user, 'admin');
    const name = str(body.name, 120);
    if (!name) throw new HttpError(400, 'Nomini kiriting');
    const kind = body.kind === 'product' ? 'product' : 'raw';
    const exists = await env.DB.prepare('SELECT id FROM materials WHERE kind=? AND lower(name)=lower(?) AND active=1').bind(kind, name).first();
    if (exists) throw new HttpError(409, 'Bu nom allaqachon mavjud');
    const r = await env.DB.prepare(
      'INSERT INTO materials(kind,name,unit,price,currency,min_stock,category,sku,note) VALUES (?,?,?,?,?,?,?,?,?) RETURNING *',
    ).bind(
      kind, name, UNIT_LABEL[body.unit] ? body.unit : 'kg', num(body.price || 0, 'Narx', { min: 0 }),
      body.currency === 'USD' ? 'USD' : 'UZS', num(body.min_stock || 0, 'Minimum', { min: 0 }),
      str(body.category, 60), str(body.sku, 40), str(body.note),
    ).first();
    const opening = Number(body.opening_qty || 0);
    if (opening) {
      await env.DB.prepare(
        "INSERT INTO movements(material_id,type,qty,delta,date,user_id,note) VALUES (?,'opening',?,?,?,?,?)",
      ).bind(r.id, Math.abs(opening), opening, isDate(body.date) ? body.date : today(), user.id, 'Boshlang\'ich qoldiq').run();
    }
    await audit(env, ctx, user, 'create', 'material', r.id,
      `<b>Yangi ${kind === 'raw' ? 'xomashyo' : 'mahsulot'}</b>: ${esc(name)} (${UNIT_LABEL[r.unit]}, ${fmt(r.price)} ${r.currency === 'USD' ? '$' : "so'm"})` +
        (opening ? `\nBoshlang'ich qoldiq: ${fmtQty(opening)}` : ''), r);
    return r;
  }],

  [route('GET', '/materials/:id'), async ({ env, p }) => {
    const mat = await getMaterial(env, p.id);
    const balance = await balanceOf(env, mat.id);
    const { results: moves } = await env.DB.prepare(
      `SELECT mv.*, u.name AS user_name, pa.name AS partner_name FROM movements mv
       LEFT JOIN users u ON u.id=mv.user_id LEFT JOIN partners pa ON pa.id=mv.partner_id
       WHERE mv.material_id=? AND mv.deleted=0 ORDER BY mv.date DESC, mv.id DESC LIMIT 150`,
    ).bind(mat.id).all();
    const recipe = mat.kind === 'product' ? await getRecipe(env, mat.id) : [];
    const { results: usedIn } = mat.kind === 'raw'
      ? await env.DB.prepare('SELECT r.qty, m.id, m.name, m.unit FROM recipes r JOIN materials m ON m.id=r.product_id WHERE r.material_id=?').bind(mat.id).all()
      : { results: [] };
    return { ...mat, balance, movements: moves, recipe, used_in: usedIn };
  }],

  [route('PUT', '/materials/:id'), async ({ env, ctx, user, p, body }) => {
    requireRole(user, 'admin');
    const old = await getMaterial(env, p.id);
    const next = {
      name: str(body.name, 120) || old.name,
      unit: UNIT_LABEL[body.unit] ? body.unit : old.unit,
      price: body.price !== undefined ? num(body.price, 'Narx', { min: 0 }) : old.price,
      currency: ['UZS', 'USD'].includes(body.currency) ? body.currency : old.currency,
      min_stock: body.min_stock !== undefined ? num(body.min_stock, 'Minimum', { min: 0 }) : old.min_stock,
      category: body.category !== undefined ? str(body.category, 60) : old.category,
      sku: body.sku !== undefined ? str(body.sku, 40) : old.sku,
      note: body.note !== undefined ? str(body.note) : old.note,
      sort: body.sort !== undefined ? Number(body.sort) || 0 : old.sort,
    };
    await env.DB.prepare(
      "UPDATE materials SET name=?,unit=?,price=?,currency=?,min_stock=?,category=?,sku=?,note=?,sort=?,updated_at=datetime('now') WHERE id=?",
    ).bind(next.name, next.unit, next.price, next.currency, next.min_stock, next.category, next.sku, next.note, next.sort, old.id).run();
    const changes = Object.keys(next)
      .filter((k) => String(next[k] ?? '') !== String(old[k] ?? ''))
      .map((k) => `${k}: ${esc(old[k] ?? '—')} → ${esc(next[k] ?? '—')}`);
    if (changes.length) {
      await audit(env, ctx, user, 'update', 'material', old.id, `<b>Tahrirlandi</b>: ${esc(old.name)}\n${changes.join('\n')}`, { old, next },
        changes.some((c) => c.startsWith('price')));
    }
    return { ok: true };
  }],

  [route('DELETE', '/materials/:id'), async ({ env, ctx, user, p }) => {
    requireRole(user, 'admin');
    const mat = await getMaterial(env, p.id);
    await env.DB.prepare('UPDATE materials SET active=0 WHERE id=?').bind(mat.id).run();
    await audit(env, ctx, user, 'delete', 'material', mat.id, `<b>Arxivlandi</b>: ${esc(mat.name)}`, mat, true);
    return { ok: true };
  }],

  [route('PUT', '/recipes/:id'), async ({ env, ctx, user, p, body }) => {
    requireRole(user, 'manager');
    const prod = await getMaterial(env, p.id);
    if (prod.kind !== 'product') throw new HttpError(400, 'Retsept faqat mahsulot uchun');
    const items = (body.items || []).filter((i) => i.material_id && Number(i.qty) > 0);
    await env.DB.batch([
      env.DB.prepare('DELETE FROM recipes WHERE product_id=?').bind(prod.id),
      ...items.map((i) => env.DB.prepare('INSERT INTO recipes(product_id,material_id,qty) VALUES (?,?,?)').bind(prod.id, Number(i.material_id), num(i.qty, 'Sarf', { min: 0 }))),
    ]);
    const rec = await getRecipe(env, prod.id);
    await audit(env, ctx, user, 'update', 'recipe', prod.id,
      `<b>Retsept yangilandi</b>: ${esc(prod.name)} (1 ${UNIT_LABEL[prod.unit]} uchun)\n` +
        rec.map((r) => `  • ${esc(r.name)}: ${fmtQty(r.qty)} ${UNIT_LABEL[r.unit] || r.unit}`).join('\n'), items, true);
    return { items: rec };
  }],

  // ---- Harakatlar ----
  [route('GET', '/movements'), async ({ env, q }) => {
    const where = ['mv.deleted=0'];
    const b = [];
    if (isDate(q.from)) { where.push('mv.date>=?'); b.push(q.from); }
    if (isDate(q.to)) { where.push('mv.date<=?'); b.push(q.to); }
    if (q.material_id) { where.push('mv.material_id=?'); b.push(Number(q.material_id)); }
    if (q.type) { where.push('mv.type=?'); b.push(q.type); }
    if (q.kind) { where.push('m.kind=?'); b.push(q.kind); }
    const { results } = await env.DB.prepare(
      `SELECT mv.*, m.name, m.unit, m.kind, u.name AS user_name, pa.name AS partner_name FROM movements mv
       JOIN materials m ON m.id=mv.material_id LEFT JOIN users u ON u.id=mv.user_id LEFT JOIN partners pa ON pa.id=mv.partner_id
       WHERE ${where.join(' AND ')} ORDER BY mv.date DESC, mv.id DESC LIMIT ?`,
    ).bind(...b, Math.min(Number(q.limit) || 200, 1000)).all();
    return { items: results };
  }],

  [route('POST', '/movements'), async ({ env, ctx, user, body }) => createMovement(env, ctx, user, body)],

  [route('POST', '/movements/bulk'), async ({ env, ctx, user, body }) => {
    const done = [];
    const errors = [];
    for (const it of body.items || []) {
      try {
        done.push(await createMovement(env, ctx, user, { ...it, date: body.date, type: it.type || body.type, partner_id: body.partner_id }));
      } catch (e) {
        errors.push({ material_id: it.material_id, error: e.message });
      }
    }
    return { done: done.length, errors };
  }],

  [route('DELETE', '/movements/:id'), async ({ env, ctx, user, p }) => {
    const mv = await env.DB.prepare(
      'SELECT mv.*, m.name, m.unit FROM movements mv JOIN materials m ON m.id=mv.material_id WHERE mv.id=? AND mv.deleted=0',
    ).bind(p.id).first();
    if (!mv) throw new HttpError(404, 'Topilmadi');
    if (!(can(user, 'admin') || (mv.user_id === user.id && mv.date === today() && can(user, 'worker')))) {
      throw new HttpError(403, 'Faqat administrator yoki shu kuni kiritgan xodim o\'chira oladi');
    }
    if (['prod_in', 'prod_out', 'sale'].includes(mv.type)) {
      throw new HttpError(400, 'Bu harakat ishlab chiqarish/buyurtmaga bog\'liq — o\'shani bekor qiling');
    }
    await env.DB.prepare('UPDATE movements SET deleted=1 WHERE id=?').bind(mv.id).run();
    await audit(env, ctx, user, 'delete', 'movement', mv.id,
      `<b>O'chirildi</b>: ${MOVE_LABEL[mv.type]} — ${esc(mv.name)} ${fmtQty(mv.qty)} ${UNIT_LABEL[mv.unit] || mv.unit} (${mv.date})`, mv, true);
    return { ok: true };
  }],

  // ---- Ishlab chiqarish ----
  [route('GET', '/productions'), async ({ env, q }) => {
    const from = isDate(q.from) ? q.from : addDays(today(), -30);
    const to = isDate(q.to) ? q.to : today();
    const { results } = await env.DB.prepare(
      `SELECT p.*, m.name, m.unit, u.name AS user_name FROM productions p JOIN materials m ON m.id=p.product_id
       LEFT JOIN users u ON u.id=p.user_id WHERE p.deleted=0 AND p.date BETWEEN ? AND ? ORDER BY p.date DESC, p.id DESC LIMIT 500`,
    ).bind(from, to).all();
    return { items: results };
  }],

  [route('POST', '/productions/preview'), async ({ env, body }) => {
    const qty = Number(body.qty) || 0;
    const rec = await getRecipe(env, body.product_id);
    const rate = (await getSettings(env)).usd_rate;
    const items = rec.map((r) => ({ ...r, balance: r6(r.balance), need: r6(r.qty * qty), ok: r.balance + 1e-9 >= r.qty * qty, cost: (r.currency === 'USD' ? rate : 1) * r.price * r.qty * qty }));
    const maxQty = rec.length ? Math.min(...rec.map((r) => (r.qty > 0 ? Math.max(0, r.balance) / r.qty : Infinity))) : null;
    return { items, cost: items.reduce((s, i) => s + i.cost, 0), max_qty: maxQty };
  }],

  [route('POST', '/productions'), async ({ env, ctx, user, body }) => createProduction(env, ctx, user, body)],
  [route('DELETE', '/productions/:id'), async ({ env, ctx, user, p }) => { await deleteProduction(env, ctx, user, Number(p.id)); return { ok: true }; }],

  // ---- Hamkorlar ----
  [route('GET', '/partners'), async ({ env, q }) => {
    const items = await partnerBalances(env);
    return { items: q.type ? items.filter((x) => x.type === q.type) : items };
  }],

  [route('POST', '/partners'), async ({ env, ctx, user, body }) => {
    requireRole(user, 'manager');
    const name = str(body.name, 120);
    if (!name) throw new HttpError(400, 'Nomini kiriting');
    const r = await env.DB.prepare('INSERT INTO partners(type,name,phone,address,note) VALUES (?,?,?,?,?) RETURNING *')
      .bind(body.type === 'supplier' ? 'supplier' : 'client', name, str(body.phone, 40), str(body.address), str(body.note)).first();
    await audit(env, ctx, user, 'create', 'partner', r.id, `<b>Yangi ${r.type === 'client' ? 'mijoz' : 'yetkazib beruvchi'}</b>: ${esc(name)}${r.phone ? ' · ' + esc(r.phone) : ''}`, r);
    return r;
  }],

  [route('PUT', '/partners/:id'), async ({ env, ctx, user, p, body }) => {
    requireRole(user, 'manager');
    const old = await env.DB.prepare('SELECT * FROM partners WHERE id=?').bind(p.id).first();
    if (!old) throw new HttpError(404, 'Topilmadi');
    await env.DB.prepare('UPDATE partners SET name=?, phone=?, address=?, note=?, active=? WHERE id=?')
      .bind(str(body.name, 120) || old.name, str(body.phone, 40), str(body.address), str(body.note), body.active === 0 ? 0 : 1, old.id).run();
    await audit(env, ctx, user, body.active === 0 ? 'delete' : 'update', 'partner', old.id, `<b>Hamkor ${body.active === 0 ? 'arxivlandi' : 'tahrirlandi'}</b>: ${esc(old.name)}`, body);
    return { ok: true };
  }],

  [route('GET', '/partners/:id'), async ({ env, p }) => {
    const all = await partnerBalances(env);
    const partner = all.find((x) => x.id === Number(p.id));
    if (!partner) throw new HttpError(404, 'Topilmadi');
    const [orders, payments, supplies] = await Promise.all([
      env.DB.prepare('SELECT * FROM orders WHERE partner_id=? ORDER BY id DESC LIMIT 100').bind(p.id).all(),
      env.DB.prepare('SELECT pm.*, u.name AS user_name FROM payments pm LEFT JOIN users u ON u.id=pm.user_id WHERE partner_id=? AND deleted=0 ORDER BY date DESC, id DESC LIMIT 100').bind(p.id).all(),
      env.DB.prepare("SELECT mv.*, m.name, m.unit FROM movements mv JOIN materials m ON m.id=mv.material_id WHERE mv.partner_id=? AND mv.type='in' AND mv.deleted=0 ORDER BY mv.date DESC LIMIT 100").bind(p.id).all(),
    ]);
    return { ...partner, orders: orders.results, payments: payments.results, supplies: supplies.results };
  }],

  // ---- To'lovlar ----
  [route('POST', '/payments'), async ({ env, ctx, user, body }) => {
    requireRole(user, 'manager');
    const partner = await env.DB.prepare('SELECT * FROM partners WHERE id=?').bind(body.partner_id).first();
    if (!partner) throw new HttpError(400, 'Hamkorni tanlang');
    const amount = num(body.amount, 'Summa', { min: 0, allowZero: false });
    const direction = body.direction === 'out' ? 'out' : 'in';
    const currency = body.currency === 'USD' ? 'USD' : 'UZS';
    const r = await env.DB.prepare(
      'INSERT INTO payments(partner_id,order_id,direction,amount,currency,method,date,note,user_id) VALUES (?,?,?,?,?,?,?,?,?) RETURNING id',
    ).bind(partner.id, body.order_id || null, direction, amount, currency, str(body.method, 20) || 'naqd', isDate(body.date) ? body.date : today(), str(body.note), user.id).first();
    await audit(env, ctx, user, 'create', 'payment', r.id,
      `💰 <b>${direction === 'in' ? 'To\'lov olindi' : 'To\'lov berildi'}</b>: ${esc(partner.name)} — ${fmt(amount)} ${currency === 'USD' ? '$' : "so'm"} (${esc(body.method || 'naqd')})`, body, true);
    return { id: r.id };
  }],

  [route('DELETE', '/payments/:id'), async ({ env, ctx, user, p }) => {
    requireRole(user, 'admin');
    const pm = await env.DB.prepare('SELECT pm.*, pa.name FROM payments pm JOIN partners pa ON pa.id=pm.partner_id WHERE pm.id=? AND pm.deleted=0').bind(p.id).first();
    if (!pm) throw new HttpError(404, 'Topilmadi');
    await env.DB.prepare('UPDATE payments SET deleted=1 WHERE id=?').bind(pm.id).run();
    await audit(env, ctx, user, 'delete', 'payment', pm.id, `<b>To'lov o'chirildi</b>: ${esc(pm.name)} ${fmt(pm.amount)} ${pm.currency}`, pm, true);
    return { ok: true };
  }],

  // ---- Buyurtmalar ----
  [route('GET', '/orders'), async ({ env, q }) => {
    const where = q.status ? 'WHERE o.status=?' : '';
    const { results } = await env.DB.prepare(
      `SELECT o.*, p.name AS partner_name, (SELECT COUNT(*) FROM order_items WHERE order_id=o.id) AS items_count
       FROM orders o LEFT JOIN partners p ON p.id=o.partner_id ${where} ORDER BY o.id DESC LIMIT 300`,
    ).bind(...(q.status ? [q.status] : [])).all();
    return { items: results };
  }],

  [route('GET', '/orders/:id'), async ({ env, p }) => {
    const o = await env.DB.prepare('SELECT o.*, p.name AS partner_name, p.phone FROM orders o LEFT JOIN partners p ON p.id=o.partner_id WHERE o.id=?').bind(p.id).first();
    if (!o) throw new HttpError(404, 'Topilmadi');
    const { results: items } = await env.DB.prepare(
      `SELECT oi.*, m.name, m.unit, COALESCE((SELECT SUM(delta) FROM movements WHERE material_id=m.id AND deleted=0),0) AS balance
       FROM order_items oi JOIN materials m ON m.id=oi.product_id WHERE oi.order_id=?`,
    ).bind(o.id).all();
    const { results: payments } = await env.DB.prepare('SELECT * FROM payments WHERE order_id=? AND deleted=0').bind(o.id).all();
    return { ...o, items, payments };
  }],

  [route('POST', '/orders'), async ({ env, ctx, user, body }) => {
    requireRole(user, 'manager');
    const items = (body.items || []).filter((i) => i.product_id && Number(i.qty) > 0);
    if (!items.length) throw new HttpError(400, 'Kamida bitta mahsulot qo\'shing');
    const partner = body.partner_id ? await env.DB.prepare('SELECT * FROM partners WHERE id=?').bind(body.partner_id).first() : null;
    const total = items.reduce((s, i) => s + Number(i.qty) * Number(i.price || 0), 0);
    const o = await env.DB.prepare(
      'INSERT INTO orders(partner_id,date,due_date,status,currency,total,note,user_id) VALUES (?,?,?,?,?,?,?,?) RETURNING *',
    ).bind(partner?.id || null, today(), isDate(body.due_date) ? body.due_date : null, 'new', body.currency === 'USD' ? 'USD' : 'UZS', total, str(body.note), user.id).first();
    await env.DB.batch(items.map((i) => env.DB.prepare('INSERT INTO order_items(order_id,product_id,qty,price) VALUES (?,?,?,?)').bind(o.id, Number(i.product_id), num(i.qty, 'Miqdor', { min: 0 }), Number(i.price || 0))));
    await audit(env, ctx, user, 'create', 'order', o.id,
      `🧾 <b>Yangi buyurtma #${o.id}</b>: ${esc(partner?.name || 'mijozsiz')} — ${fmt(total)} ${o.currency === 'USD' ? '$' : "so'm"}${o.due_date ? `\nMuddat: ${o.due_date}` : ''}`, body, true);
    return o;
  }],

  [route('PUT', '/orders/:id/status'), async ({ env, ctx, user, p, body }) => {
    requireRole(user, 'manager');
    const o = await env.DB.prepare('SELECT o.*, p.name AS partner_name FROM orders o LEFT JOIN partners p ON p.id=o.partner_id WHERE o.id=?').bind(p.id).first();
    if (!o) throw new HttpError(404, 'Topilmadi');
    const status = body.status;
    const LABEL = { new: 'Yangi', in_progress: 'Jarayonda', ready: 'Tayyor', shipped: 'Jo\'natildi', cancelled: 'Bekor qilindi' };
    if (!LABEL[status] || status === o.status) throw new HttpError(400, 'Holat noto\'g\'ri');
    if (o.status === 'cancelled') throw new HttpError(400, 'Bekor qilingan buyurtma o\'zgarmaydi');
    if (status === 'shipped') await shipOrder(env, ctx, user, o);
    if (o.status === 'shipped' && status !== 'shipped') {
      requireRole(user, 'admin');
      await env.DB.prepare('UPDATE movements SET deleted=1 WHERE order_id=? AND type=\'sale\'').bind(o.id).run();
    }
    await env.DB.prepare("UPDATE orders SET status=?, updated_at=datetime('now') WHERE id=?").bind(status, o.id).run();
    await audit(env, ctx, user, 'update', 'order', o.id,
      `🧾 <b>Buyurtma #${o.id}</b> (${esc(o.partner_name || '-')}): ${LABEL[o.status]} → <b>${LABEL[status]}</b>` +
        (status === 'shipped' ? '\nMahsulot ombordan avtomatik yechildi' : ''), { from: o.status, to: status }, true);
    return { ok: true };
  }],

  // ---- Hisobot ----
  [route('GET', '/analysis'), async ({ env, q }) => {
    const d = isDate(q.date) && q.date <= today() ? q.date : today();
    const an = await buildAnalysis(env, d);
    delete an.report;
    return an;
  }],

  [route('POST', '/analysis/send'), async ({ env, user, body }) => {
    const d = isDate(body.date) && body.date <= today() ? body.date : today();
    await sendDailyReport(env, { date: d, to: [user.tg_id], force: true });
    return { ok: true };
  }],

  [route('GET', '/report'), async ({ env, q }) => {
    const from = isDate(q.from) ? q.from : today();
    const to = isDate(q.to) ? q.to : from;
    return buildReport(env, from, to);
  }],

  [route('POST', '/report/send'), async ({ env, user, body }) => {
    const from = isDate(body.from) ? body.from : today();
    const to = isDate(body.to) ? body.to : from;
    const rep = await buildReport(env, from, to);
    const name = from === to ? `Hisobot_${from}.xlsx` : `Hisobot_${from}_${to}.xlsx`;
    await sendDocument(env, user.tg_id, name, reportXlsx(rep),
      `📊 <b>Ombor hisoboti</b> ${from === to ? from : from + ' — ' + to}\nJami: ${fmt(rep.raw.total.sum + rep.product.total.sum)} so'm`);
    return { ok: true };
  }],

  [route('POST', '/export/movements'), async ({ env, user, body }) => {
    const from = isDate(body.from) ? body.from : addDays(today(), -30);
    const to = isDate(body.to) ? body.to : today();
    const { results } = await env.DB.prepare(
      `SELECT mv.*, m.name, m.unit, m.kind, u.name AS user_name, pa.name AS partner_name FROM movements mv
       JOIN materials m ON m.id=mv.material_id LEFT JOIN users u ON u.id=mv.user_id LEFT JOIN partners pa ON pa.id=mv.partner_id
       WHERE mv.deleted=0 AND mv.date BETWEEN ? AND ? ORDER BY mv.date, mv.id`,
    ).bind(from, to).all();
    const bytes = tableXlsx('Harakatlar',
      ['Sana', 'Turi', 'Nomi', 'Toifa', 'Miqdor', 'Birlik', 'Narx', 'Valyuta', 'Hamkor', 'Izoh', 'Xodim'],
      results.map((r) => [r.date, MOVE_LABEL[r.type] || r.type, r.name, r.kind === 'raw' ? 'Xomashyo' : 'Mahsulot', r.delta, r.unit, r.price ?? '', r.currency ?? '', r.partner_name ?? '', r.note ?? '', r.user_name ?? '']),
      [12, 22, 30, 12, 12, 8, 12, 8, 20, 30, 18]);
    await sendDocument(env, user.tg_id, `Harakatlar_${from}_${to}.xlsx`, bytes, `📑 Harakatlar ${from} — ${to} (${results.length} ta)`);
    return { ok: true };
  }],

  // ---- Tarix (audit) ----
  [route('GET', '/audit'), async ({ env, q }) => {
    const where = [];
    const b = [];
    if (q.before) { where.push('a.id<?'); b.push(Number(q.before)); }
    if (q.entity) { where.push('a.entity=?'); b.push(q.entity); }
    if (q.user_id) { where.push('a.user_id=?'); b.push(Number(q.user_id)); }
    const { results } = await env.DB.prepare(
      `SELECT a.id, a.user_id, a.action, a.entity, a.entity_id, a.summary, a.important, a.created_at, u.name AS user_name, u.role AS user_role
       FROM audit_log a LEFT JOIN users u ON u.id=a.user_id ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY a.id DESC LIMIT 60`,
    ).bind(...b).all();
    return { items: results };
  }],

  [route('GET', '/changes'), async ({ env, q }) => {
    const since = Number(q.since) || 0;
    const { results } = await env.DB.prepare(
      `SELECT a.id, a.action, a.entity, a.summary, a.user_id, a.created_at, u.name AS user_name FROM audit_log a
       LEFT JOIN users u ON u.id=a.user_id WHERE a.id>? ORDER BY a.id DESC LIMIT 20`,
    ).bind(since).all();
    const last = (await env.DB.prepare('SELECT COALESCE(MAX(id),0) m FROM audit_log').first()).m;
    return { last_id: last, items: since ? results : [] };
  }],

  // ---- Foydalanuvchilar / sozlamalar ----
  [route('GET', '/users'), async ({ env, user }) => {
    requireRole(user, 'admin');
    const { results } = await env.DB.prepare('SELECT * FROM users ORDER BY status=\'pending\' DESC, id').all();
    return { items: results };
  }],

  [route('PUT', '/users/:id'), async ({ env, ctx, user, p, body }) => {
    requireRole(user, 'admin');
    const target = await env.DB.prepare('SELECT * FROM users WHERE id=?').bind(p.id).first();
    if (!target) throw new HttpError(404, 'Topilmadi');
    if (target.role === 'owner' && user.role !== 'owner') throw new HttpError(403, 'Egasini o\'zgartirib bo\'lmaydi');
    if (target.id === user.id && body.role && body.role !== user.role) throw new HttpError(400, 'O\'z rolingizni o\'zgartira olmaysiz');
    const role = ROLE_RANK[body.role] !== undefined && body.role !== 'owner' ? body.role : target.role;
    if (ROLE_RANK[role] > ROLE_RANK[user.role]) throw new HttpError(403, 'O\'zingizdan yuqori rol bera olmaysiz');
    const status = ['active', 'blocked', 'pending'].includes(body.status) ? body.status : target.status;
    await env.DB.prepare('UPDATE users SET role=?, status=? WHERE id=?').bind(role, status, target.id).run();
    await audit(env, ctx, user, 'update', 'user', target.id,
      `👥 <b>Foydalanuvchi</b>: ${esc(target.name)} — ${ROLE_LABEL[role]}, ${status === 'active' ? 'faol' : status === 'blocked' ? 'bloklangan' : 'kutmoqda'}`, { role, status }, true);
    if (target.status !== 'active' && status === 'active') {
      const { send, appButton } = await import('./telegram.js');
      ctx.waitUntil(send(env, target.tg_id, `✅ Sizga CRM'ga kirish ruxsati berildi. Rolingiz: <b>${ROLE_LABEL[role]}</b>`, { reply_markup: appButton(env) }));
    }
    return { ok: true };
  }],

  [route('PUT', '/settings'), async ({ env, ctx, user, body }) => {
    requireRole(user, 'admin');
    const old = await getSettings(env);
    const allowed = ['usd_rate', 'company', 'daily_report'];
    const changes = [];
    for (const k of allowed) {
      if (body[k] === undefined) continue;
      const v = k === 'usd_rate' ? String(num(body[k], 'Kurs', { min: 1 })) : String(str(body[k], 100) ?? '');
      if (String(old[k]) !== v) {
        await env.DB.prepare('INSERT OR REPLACE INTO settings(key,value) VALUES (?,?)').bind(k, v).run();
        changes.push(`${k}: ${esc(old[k])} → ${esc(v)}`);
      }
    }
    if (changes.length) await audit(env, ctx, user, 'update', 'settings', null, `⚙️ <b>Sozlamalar</b>\n${changes.join('\n')}`, body, true);
    return { ok: true };
  }],

  // ---- AI ----
  [route('POST', '/ai'), async ({ env, user, body }) => {
    const message = str(body.message, 3000);
    if (!message) throw new HttpError(400, 'Savol yozing');
    return askAI(env, user, message);
  }],
  [route('GET', '/ai/history'), async ({ env, user }) => {
    const { results } = await env.DB.prepare(
      'SELECT role, content, created_at FROM (SELECT * FROM ai_messages WHERE user_id=? ORDER BY id DESC LIMIT 40) ORDER BY id',
    ).bind(user.id).all();
    return { items: results };
  }],
  [route('DELETE', '/ai/history'), async ({ env, user }) => {
    await env.DB.prepare('DELETE FROM ai_messages WHERE user_id=?').bind(user.id).run();
    return { ok: true };
  }],
];
