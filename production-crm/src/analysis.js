// Kunlik tahlil: kechagi va o'tgan kunlar bilan solishtirish, noaniqliklarni topish
import { buildReport, listWithBalance } from './stock.js';
import { MOVE_LABEL, UNIT_LABEL, addDays, esc, fmt, fmtQty, r6, toUZS, today } from './util.js';

const U = (u) => UNIT_LABEL[u] || u;
const pct = (now, before) => (before > 1e-9 ? ((now - before) / before) * 100 : null);
const median = (a) => {
  const s = [...a].sort((x, y) => x - y);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

/**
 * date kuni uchun to'liq tahlil.
 * Qaytaradi: report (PDF jadvali), production (bugun vs kecha vs 7 kun o'rtacha),
 * consumption, cover (necha kunga yetadi), issues (noaniqliklar), totals.
 */
export async function buildAnalysis(env, date = today()) {
  const d1 = addDays(date, -1);
  const d7 = addDays(date, -7);
  const d30 = addDays(date, -30);
  const [rep, prevRep, mats, daily, todayMoves, recipes, backdated, deletions, snapDate, broken] = await Promise.all([
    buildReport(env, date, date),
    buildReport(env, d1, d1),
    listWithBalance(env, { upto: date, includeInactive: true }),
    // har bir material/kun/tur bo'yicha yig'indi (oxirgi 30 kun)
    env.DB.prepare(
      `SELECT material_id, date, type, SUM(qty) q, SUM(delta) dl, COUNT(*) c FROM movements
       WHERE deleted=0 AND date BETWEEN ? AND ? GROUP BY material_id, date, type`,
    ).bind(d30, date).all(),
    env.DB.prepare(
      `SELECT mv.*, m.name, m.unit, m.kind, m.price AS m_price, m.currency AS m_currency, u.name AS user_name
       FROM movements mv JOIN materials m ON m.id=mv.material_id LEFT JOIN users u ON u.id=mv.user_id
       WHERE mv.deleted=0 AND mv.date=? ORDER BY mv.id`,
    ).bind(date).all(),
    env.DB.prepare('SELECT product_id, material_id FROM recipes').all(),
    // o'sha kuni kiritilgan, lekin o'tgan sanaga yozilgan yozuvlar
    env.DB.prepare(
      `SELECT mv.*, m.name, m.unit, u.name AS user_name FROM movements mv JOIN materials m ON m.id=mv.material_id
       LEFT JOIN users u ON u.id=mv.user_id
       WHERE mv.deleted=0 AND mv.date<? AND mv.type!='opening' AND date(mv.created_at,'+5 hours')=? ORDER BY mv.id`,
    ).bind(date, date).all(),
    env.DB.prepare(
      `SELECT a.*, u.name AS user_name FROM audit_log a LEFT JOIN users u ON u.id=a.user_id
       WHERE a.action='delete' AND date(a.created_at,'+5 hours')=? ORDER BY a.id`,
    ).bind(date).all(),
    env.DB.prepare('SELECT MAX(date) d FROM daily_snapshots WHERE date<?').bind(date).first().catch(() => null),
    // ma'lumotlar butunligi: tur va ishora mos kelmaydigan yozuvlar
    env.DB.prepare(
      `SELECT mv.id, mv.type, mv.qty, mv.delta, mv.date, m.name FROM movements mv JOIN materials m ON m.id=mv.material_id
       WHERE mv.deleted=0 AND ((mv.type IN ('in','prod_in','return','opening') AND mv.delta<0)
         OR (mv.type IN ('out','prod_out','sale') AND mv.delta>0) OR ABS(ABS(mv.delta)-mv.qty)>0.000001) LIMIT 20`,
    ).all(),
  ]);

  const byMat = Object.fromEntries(mats.map((m) => [m.id, m]));
  const rate = rep.rate;
  const valOf = (m, q) => toUZS(q * (m.price || 0), m.currency, rate);

  // ---- kunlik qatorlar: q[material][date][type]
  const Q = {};
  const D = {};
  for (const r of daily.results) {
    ((Q[r.material_id] ||= {})[r.date] ||= {})[r.type] = r6(r.q);
    (D[r.material_id] ||= {})[r.date] = (D[r.material_id][r.date] || 0) + r.dl;
  }
  const dayQty = (id, d, types) => types.reduce((s, t) => s + (Q[id]?.[d]?.[t] || 0), 0);
  const avgPrev = (id, types, days = 7) => {
    let s = 0;
    for (let i = 1; i <= days; i++) s += dayQty(id, addDays(date, -i), types);
    return r6(s / days);
  };

  // ---- Ishlab chiqarish: bugun / kecha / 7 kun o'rtacha
  const products = mats.filter((m) => m.kind === 'product');
  const production = products
    .map((m) => {
      const q = r6(dayQty(m.id, date, ['prod_in']));
      const y = r6(dayQty(m.id, d1, ['prod_in']));
      const avg = avgPrev(m.id, ['prod_in']);
      return { id: m.id, name: m.name, unit: m.unit, qty: q, yesterday: y, avg7: avg, change: pct(q, avg), value: valOf(m, q) };
    })
    .filter((p) => p.qty || p.yesterday || p.avg7);
  const prodTotal = {
    value: production.reduce((s, p) => s + p.value, 0),
    yesterday: production.reduce((s, p) => s + valOf(byMat[p.id], p.yesterday), 0),
    avg7: production.reduce((s, p) => s + valOf(byMat[p.id], p.avg7), 0),
  };

  // ---- Xomashyo sarfi va necha kunga yetishi
  const raws = mats.filter((m) => m.kind === 'raw' && m.active);
  const CONS = ['out', 'prod_out'];
  const consumption = raws
    .map((m) => {
      const q = r6(dayQty(m.id, date, CONS));
      const avg = avgPrev(m.id, CONS);
      let s14 = 0;
      for (let i = 0; i < 14; i++) s14 += dayQty(m.id, addDays(date, -i), CONS);
      const perDay = s14 / 14;
      const days = perDay > 1e-9 ? m.balance / perDay : null;
      return { id: m.id, name: m.name, unit: m.unit, qty: q, avg7: avg, change: pct(q, avg), balance: m.balance, per_day: r6(perDay), days_left: days === null ? null : Math.max(0, Math.floor(days)) };
    });

  // ---- NOANIQLIKLAR
  const issues = [];
  const add = (level, title, items) => items.length && issues.push({ level, title, items });

  // 1. Minus qoldiq — jismonan mumkin emas
  add('danger', "Qoldiq minusga tushgan (bo'lishi mumkin emas)",
    mats.filter((m) => m.balance < -1e-9).map((m) => `${m.name}: ${fmtQty(m.balance)} ${U(m.unit)} — kirim yozilmagan yoki chiqim ortiqcha yozilgan`));

  // 1b. O'tgan 30 kunda qoldiq minus bo'lgan kunlar (kirim kechroq sanaga yozilgan yoki chiqim noto'g'ri sanada)
  const negPast = [];
  for (const m of mats) {
    if (m.balance < -1e-9) continue; // hozir minus — yuqorida ko'rsatildi
    let bal = m.balance;
    let worst = null;
    for (let i = 0; i < 30; i++) {
      const d = addDays(date, -i);
      bal = r6(bal - (D[m.id]?.[d] || 0)); // d kunining boshidagi = oldingi kun oxiridagi qoldiq
      const prevDay = addDays(d, -1);
      if (bal < -1e-9 && (!worst || bal < worst.bal)) worst = { d: prevDay, bal };
    }
    if (worst) negPast.push(`${m.name}: ${dmy(worst.d)} kuni oxirida ${fmtQty(worst.bal)} ${U(m.unit)} bo'lgan — kirim kechroq sanaga yozilgan yoki chiqim sanasi noto'g'ri`);
  }
  add('warn', "O'tgan kunlarda qoldiq minus bo'lgan", negPast);

  // 2. Inventarizatsiya farqlari (kamomad / ortiqcha)
  const adj = todayMoves.results.filter((x) => x.type === 'adjust');
  add('danger', 'Sanaganda farq chiqdi (inventarizatsiya)',
    adj.map((x) => `${x.name}: ${x.delta < 0 ? 'kamomad' : 'ortiqcha'} ${fmtQty(Math.abs(x.delta))} ${U(x.unit)} ≈ ${fmt(Math.abs(valOf({ price: x.m_price, currency: x.m_currency }, x.delta)), 0)} so'm (${x.user_name || '—'})`));

  // 3. Ikki marta ayirish xavfi: retsept bo'yicha avtomatik ayirilgan xomashyo qo'lda ham "Ishlatildi" qilingan
  const producedToday = new Set(todayMoves.results.filter((x) => x.type === 'prod_in').map((x) => x.material_id));
  const autoRaw = new Set(recipes.results.filter((r) => producedToday.has(r.product_id)).map((r) => r.material_id));
  const manualOut = {};
  for (const x of todayMoves.results) if (x.type === 'out' && autoRaw.has(x.material_id)) manualOut[x.material_id] = (manualOut[x.material_id] || 0) + x.qty;
  add('warn', "Ikki marta ayirilgan bo'lishi mumkin",
    Object.entries(manualOut).map(([id, q]) => `${byMat[id].name}: retsept bo'yicha avtomatik ayirildi va qo'lda yana −${fmtQty(q)} ${U(byMat[id].unit)} yozildi`));

  // 4. Retseptsiz ishlab chiqarish — xomashyo ayirilmagan
  const withRecipe = new Set(recipes.results.map((r) => r.product_id));
  add('warn', 'Retseptsiz ishlab chiqarildi — xomashyo ayirilmadi',
    [...producedToday].filter((id) => !withRecipe.has(id)).map((id) => `${byMat[id].name}: retsept kiriting, aks holda xomashyo qoldig'i noto'g'ri bo'ladi`));

  // 5. G'ayrioddiy katta miqdor (ehtimoliy xato: 50 o'rniga 500)
  const odd = [];
  for (const x of todayMoves.results) {
    if (!['in', 'out', 'return', 'sale'].includes(x.type)) continue;
    const hist = [];
    for (let i = 1; i <= 30; i++) { const v = Q[x.material_id]?.[addDays(date, -i)]?.[x.type]; if (v) hist.push(v); }
    if (hist.length < 3) continue;
    const med = median(hist);
    if (med > 0 && x.qty >= med * 4) odd.push(`${x.name}: ${MOVE_LABEL[x.type]} ${fmtQty(x.qty)} ${U(x.unit)} — odatda ~${fmtQty(r6(med))}. Xato yozilmaganmi? (${x.user_name || '—'})`);
  }
  add('warn', "G'ayrioddiy katta miqdor", odd);

  // 6. O'tgan sanaga kiritilgan yozuvlar — kechagi hisobot o'zgaradi
  add('warn', "O'tgan sanaga yozildi (eski hisobot o'zgardi)",
    backdated.results.map((x) => `${x.name}: ${MOVE_LABEL[x.type]} ${x.delta >= 0 ? '+' : '−'}${fmtQty(Math.abs(x.delta))} ${U(x.unit)} → ${x.date.split('-').reverse().join('.')} sanasiga (${x.user_name || '—'})`));

  // 7. Oldingi yuborilgan hisobot bilan solishtirish (saqlangan qoldiq ↔ hozir qayta hisoblangan)
  if (snapDate?.d) {
    const [{ results: snap }, then] = await Promise.all([
      env.DB.prepare('SELECT * FROM daily_snapshots WHERE date=?').bind(snapDate.d).all(),
      listWithBalance(env, { upto: snapDate.d, includeInactive: true }),
    ]);
    const nowById = Object.fromEntries(then.map((m) => [m.id, m.balance]));
    const diffs = snap
      .filter((s) => Math.abs(r6((nowById[s.material_id] || 0) - s.qty)) > 1e-6)
      .map((s) => {
        const m = byMat[s.material_id] || { name: '#' + s.material_id, unit: '' };
        const nv = nowById[s.material_id] || 0;
        return `${m.name}: ${s.date.split('-').reverse().join('.')} hisobotida ${fmtQty(s.qty)} edi, hozir ${fmtQty(nv)} ${U(m.unit)} (${nv - s.qty > 0 ? '+' : '−'}${fmtQty(Math.abs(r6(nv - s.qty)))})`;
      });
    add('danger', 'Yuborilgan hisobotdan keyin eski ma\'lumot o\'zgartirilgan', diffs);
  }

  // 8. O'chirilgan yozuvlar
  add('info', "Bugun o'chirilgan / bekor qilingan",
    deletions.results.map((a) => `${a.summary.replace(/<[^>]+>/g, '')} (${a.user_name || '—'})`));

  // 9. Narxi kiritilmagan — summa 0 chiqadi
  add('info', "Narxi kiritilmagan (summa hisoblanmaydi)",
    mats.filter((m) => m.active && !(m.price > 0) && Math.abs(m.balance) > 1e-9).map((m) => `${m.name}: ${fmtQty(m.balance)} ${U(m.unit)}`));

  // 10. Tez orada tugaydi
  add('warn', 'Tez orada tugaydi (3 kundan kam)',
    consumption.filter((c) => c.days_left !== null && c.days_left < 3 && c.balance > 0).map((c) => `${c.name}: ${fmtQty(c.balance)} ${U(c.unit)} — kuniga ~${fmtQty(c.per_day)}, ${c.days_left} kunga yetadi`));
  add('warn', 'Minimumdan kam',
    mats.filter((m) => m.active && m.min_stock > 0 && m.balance < m.min_stock && m.balance >= 0).map((m) => `${m.name}: ${fmtQty(m.balance)} / min ${fmtQty(m.min_stock)} ${U(m.unit)}`));

  // 11. Hisob tekshiruvi: boshlang'ich qoldiq = kechagi yakuniy qoldiq (har bir qator)
  const prevClose = Object.fromEntries([...prevRep.raw.rows, ...prevRep.product.rows].map((r) => [r.id, r.closing]));
  const brk = [...rep.raw.rows, ...rep.product.rows]
    .filter((r) => prevClose[r.id] !== undefined && Math.abs(r6(r.opening - prevClose[r.id])) > 1e-6 && !todayMoves.results.some((x) => x.material_id === r.id && x.type === 'opening'))
    .map((r) => `${r.name}: boshlang'ich ${fmtQty(r.opening)} ≠ kechagi yakuniy ${fmtQty(prevClose[r.id])}`);
  add('danger', 'Hisob uzilishi', [
    ...brk,
    ...broken.results.map((x) => `Yozuv #${x.id} (${x.name}, ${dmy(x.date)}): ${MOVE_LABEL[x.type]} ishorasi noto'g'ri (${fmtQty(x.delta)})`),
  ]);

  // Har bir noaniqlik uchun oddiy tilda: nima qilish kerak
  const HINT = {
    "Qoldiq minusga tushgan (bo'lishi mumkin emas)": "Kelgan narsa yozilmay qolgan bo'lishi mumkin. «Keldi»ni yozing yoki omborni sanab, «Sanash» orqali to'g'rilang.",
    "O'tgan kunlarda qoldiq minus bo'lgan": "Kirim sanasini tekshiring: narsa ishlatilgan kundan oldin kelgan bo'lishi kerak.",
    'Sanaganda farq chiqdi (inventarizatsiya)': "Kamomad bo'lsa — yo'qolgan yoki yozilmay ishlatilgan. Mas'ul xodimdan so'rang.",
    "Ikki marta ayirilgan bo'lishi mumkin": "Ishlab chiqarishda xomashyo o'zi ayiriladi. Qo'lda yozilgan «Ishlatildi» ortiqcha bo'lsa — o'chiring.",
    'Retseptsiz ishlab chiqarildi — xomashyo ayirilmadi': "Ishlab chiqarish → Retseptlar bo'limida 1 birlik uchun sarfni kiriting.",
    "G'ayrioddiy katta miqdor": "Raqam to'g'ri yozilganini tekshiring. Xato bo'lsa — o'chirib, qayta yozing.",
    "O'tgan sanaga yozildi (eski hisobot o'zgardi)": "Bu oddiy holat bo'lishi mumkin. Faqat sana to'g'ri tanlanganini tekshiring.",
    "Yuborilgan hisobotdan keyin eski ma'lumot o'zgartirilgan": "Kim va nima uchun o'zgartirganini «Kim nima qildi» bo'limidan tekshiring.",
    "Bugun o'chirilgan / bekor qilingan": "Ma'lumot uchun. Kerak bo'lsa «Kim nima qildi»dan ko'ring.",
    'Narxi kiritilmagan (summa hisoblanmaydi)': "Ombor → mahsulotni oching → «Ma'lumotlarini o'zgartirish» → narxni kiriting.",
    'Tez orada tugaydi (3 kundan kam)': "Ta'minotchiga hoziroq buyurtma bering.",
    'Minimumdan kam': "Ta'minotchiga buyurtma bering.",
    'Hisob uzilishi': "Texnik xato. Administratorga xabar bering.",
  };
  for (const i of issues) i.hint = HINT[i.title] || '';

  const order = { danger: 0, warn: 1, info: 2 };
  issues.sort((a, b) => order[a.level] - order[b.level]);

  const stockValue = rep.raw.total.sum + rep.product.total.sum;
  const prevValue = prevRep.raw.total.sum + prevRep.product.total.sum;
  return {
    date, rate, company: rep.company, report: rep,
    production, prod_total: prodTotal,
    consumption: consumption.filter((c) => c.qty || c.avg7),
    cover: consumption.filter((c) => c.days_left !== null).sort((a, b) => a.days_left - b.days_left),
    issues,
    counts: { danger: issues.filter((i) => i.level === 'danger').reduce((s, i) => s + i.items.length, 0), warn: issues.filter((i) => i.level === 'warn').reduce((s, i) => s + i.items.length, 0) },
    totals: {
      stock_value: stockValue, prev_value: prevValue, value_change: pct(stockValue, prevValue),
      raw_value: rep.raw.total.sum, product_value: rep.product.total.sum,
      moves: todayMoves.results.length,
    },
  };
}

/** Yakuniy qoldiqlarni saqlab qo'yish — ertaga "eski ma'lumot o'zgartirilganmi?" tekshiruvi uchun */
export async function saveSnapshot(env, an) {
  const rows = [...an.report.raw.rows, ...an.report.product.rows];
  if (!rows.length) return;
  await env.DB.batch([
    env.DB.prepare('DELETE FROM daily_snapshots WHERE date=?').bind(an.date),
    ...rows.map((r) => env.DB.prepare('INSERT INTO daily_snapshots(date, material_id, qty, value) VALUES (?,?,?,?)').bind(an.date, r.id, r.closing, r.sum)),
  ]);
}

const arrow = (p) => (p === null ? '' : Math.abs(p) < 0.5 ? ' · ≈ o\'zgarmadi' : ` · ${p > 0 ? '▲ +' : '▼ −'}${fmt(Math.abs(p), 0)}%`);
const dmy = (d) => d.split('-').reverse().join('.');

/** Telegram uchun matn (bir nechta xabarga bo'lingan, 4096 belgi chegarasi) */
export function analysisMessages(an, { title = 'KUNLIK HISOBOT' } = {}) {
  const out = [];
  const L = [];
  L.push(`📊 <b>${title} · ${dmy(an.date)}</b>`);
  if (an.company) L.push(esc(an.company));
  L.push('');

  // Ishlab chiqarish
  const made = an.production.filter((p) => p.qty);
  L.push('🏭 <b>Bugun ishlab chiqarildi</b>');
  if (made.length) {
    for (const p of made) L.push(`• ${esc(p.name)}: <b>${fmtQty(p.qty)}</b> ${U(p.unit)}${p.avg7 ? ` <i>(o'rtacha ${fmtQty(p.avg7)}${arrow(p.change)})</i>` : ''}`);
    L.push(`Qiymati: <b>${fmt(an.prod_total.value, 0)}</b> so'm${an.prod_total.yesterday ? ` · kecha ${fmt(an.prod_total.yesterday, 0)}${arrow(pct(an.prod_total.value, an.prod_total.yesterday))}` : ''}`);
  } else L.push('— bugun ishlab chiqarish yozilmagan');
  const missed = an.production.filter((p) => !p.qty && p.avg7);
  if (missed.length) L.push(`<i>Odatda chiqariladi, bugun yo'q: ${missed.map((p) => esc(p.name)).join(', ')}</i>`);
  L.push('');

  // Ombor
  const rows = (sec) => sec.rows.map((r) => {
    const mv = r6(r.closing - r.opening);
    const c = an.cover.find((x) => x.id === r.id);
    return `${r.closing < 0 ? '🔴' : r.low ? '🟠' : '▫️'} ${esc(r.name)}: <b>${fmtQty(r.closing)}</b> ${U(r.unit)}${Math.abs(mv) > 1e-9 ? ` (${mv > 0 ? '+' : '−'}${fmtQty(Math.abs(mv))})` : ''}${c && c.days_left !== null && c.days_left < 60 ? ` · ~${c.days_left} kun` : ''}`;
  });
  L.push('📦 <b>Omborda bor — xomashyo</b>');
  L.push(...(rows(an.report.raw).length ? rows(an.report.raw) : ['—']));
  L.push('');
  L.push('📦 <b>Omborda bor — tayyor mahsulot</b>');
  L.push(...(rows(an.report.product).length ? rows(an.report.product) : ['—']));
  L.push('');
  L.push(`💼 Ombor qiymati: <b>${fmt(an.totals.stock_value, 0)}</b> so'm ($${fmt(an.totals.stock_value / an.rate, 0)})${an.totals.prev_value ? `\nKecha: ${fmt(an.totals.prev_value, 0)}${arrow(an.totals.value_change)}` : ''}`);
  L.push(`Xomashyo ${fmt(an.totals.raw_value, 0)} · mahsulot ${fmt(an.totals.product_value, 0)} · kurs ${fmt(an.rate, 0)}`);
  out.push(L.join('\n'));

  // Nazorat
  const N = [];
  N.push(`🔎 <b>NAZORAT · ${dmy(an.date)}</b>`);
  if (!an.issues.filter((i) => i.level !== 'info').length) N.push('✅ Noaniqlik topilmadi — hisob to\'g\'ri.');
  else N.push(`🔴 Jiddiy: <b>${an.counts.danger}</b> · 🟡 Diqqat: <b>${an.counts.warn}</b>`);
  for (const i of an.issues) {
    N.push('');
    N.push(`${i.level === 'danger' ? '🔴' : i.level === 'warn' ? '🟡' : 'ℹ️'} <b>${esc(i.title)}</b>`);
    for (const t of i.items.slice(0, 12)) N.push('• ' + esc(t));
    if (i.items.length > 12) N.push(`… yana ${i.items.length - 12} ta`);
    if (i.hint) N.push(`👉 <i>${esc(i.hint)}</i>`);
  }
  out.push(N.join('\n'));

  // 4096 chegarasi
  return out.flatMap((m) => {
    if (m.length <= 4000) return [m];
    const parts = [];
    let cur = '';
    for (const line of m.split('\n')) {
      if ((cur + '\n' + line).length > 4000) { parts.push(cur); cur = line; } else cur = cur ? cur + '\n' + line : line;
    }
    if (cur) parts.push(cur);
    return parts;
  });
}
