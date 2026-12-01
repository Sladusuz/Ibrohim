'use strict';
/* Navbat admin panel — telefon va kompyuter uchun */
const root = document.getElementById('p');
const TG = window.Telegram && Telegram.WebApp && Telegram.WebApp.initData ? Telegram.WebApp : null;
if (TG) { try { TG.ready(); TG.expand(); TG.setHeaderColor && TG.setHeaderColor('#0b0d1c'); TG.setBackgroundColor && TG.setBackgroundColor('#0b0d1c'); } catch {} }
document.documentElement.dataset.theme = TG ? (TG.colorScheme || 'dark') : (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (n) => Number(n || 0).toLocaleString('ru-RU');
const som = (n) => `${fmt(n)} so'm`;
const p2 = (n) => String(n).padStart(2, '0');
const dt = (ts) => { if (!ts) return '—'; const d = new Date((ts + 5 * 3600) * 1000); return `${p2(d.getUTCDate())}.${p2(d.getUTCMonth() + 1)}.${d.getUTCFullYear()} ${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}`; };
const dd = (ts) => (ts ? dt(ts).slice(0, 10) : '—');
const S = { tab: 'home', q: '', filter: '', off: 0 };
let TOKEN = ''; try { TOKEN = sessionStorage.getItem('navbat_pt') || ''; } catch {}
const saveToken = (t) => { TOKEN = t || ''; try { t ? sessionStorage.setItem('navbat_pt', t) : sessionStorage.removeItem('navbat_pt'); } catch {} };
const STL = { trial: 'Bepul davr', active: "To'langan", expired: 'Tugagan', free: 'Admin: bepul' };
const BST = { pending: 'Kutilmoqda', confirmed: 'Tasdiqlangan', completed: 'Yakunlandi', no_show: 'Kelmadi', cancelled: 'Bekor', expired: "Muddati o'tdi", awaiting_payment: "To'lov kutmoqda" };

class LoginErr extends Error {}
async function req(method, path, body) {
  const headers = { 'content-type': 'application/json' }; if (TOKEN) headers['x-panel-token'] = TOKEN;
  let r;
  try { r = await fetch('/panel' + path, { method, headers, body: body ? JSON.stringify(body) : undefined, credentials: 'same-origin' }); } catch { throw new Error("Tarmoq xatosi. Internetni tekshiring."); }
  const j = await r.json().catch(() => ({}));
  if (r.status === 401) { saveToken(''); throw new LoginErr('login'); }
  if (!r.ok) throw new Error(j.error || `Xatolik ${r.status}`);
  return j;
}
let tt;
function toast(m, bad) { const t = document.getElementById('toast'); t.textContent = m; t.style.color = bad ? 'var(--bad)' : ''; t.classList.add('show'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('show'), 2800); }
const fail = (e) => { if (e instanceof LoginErr) return login(); toast(e.message, true); };

/* ---- ichki dialog (alert/confirm/prompt o'rniga) ---- */
function ask({ title, text = '', input, value = '', type = 'text', ok = 'Tasdiqlash', danger = false, multiline = false }) {
  return new Promise((res) => {
    const bg = document.createElement('div'); bg.className = 'mbg'; bg.style.zIndex = 120;
    const field = input ? (multiline ? `<textarea id="dv" rows="4" placeholder="${esc(input)}">${esc(value)}</textarea>` : `<input id="dv" type="${type}" inputmode="${type === 'number' ? 'numeric' : 'text'}" value="${esc(value)}" placeholder="${esc(input)}">`) : '';
    bg.innerHTML = `<div class="modal dlg"><div class="mhd"><h2>${esc(title)}</h2></div>${text ? `<p>${esc(text)}</p>` : ''}${field}<div class="acts" style="margin-top:14px"><button class="btn ghost" id="dn">Bekor qilish</button><button class="btn ${danger ? 'danger' : ''}" id="dy">${esc(ok)}</button></div></div>`;
    document.body.appendChild(bg);
    const done = (v) => { bg.remove(); res(v); };
    bg.onclick = (e) => { if (e.target === bg) done(null); };
    bg.querySelector('#dn').onclick = () => done(null);
    bg.querySelector('#dy').onclick = () => { if (!input) return done(true); const v = bg.querySelector('#dv').value.trim(); if (!v) return bg.querySelector('#dv').focus(); done(v); };
    const f = bg.querySelector('#dv'); if (f) { f.focus(); f.onkeydown = (e) => { if (e.key === 'Enter' && !multiline) bg.querySelector('#dy').click(); }; }
  });
}

function chart(title, data, kind, unit = '') {
  if (!data || !data.length) return '';
  const W = 300, H = 120, max = Math.max(1, ...data.map((x) => x.v)), step = W / data.length, id = 'g' + Math.random().toString(36).slice(2, 7);
  const pts = data.map((x, i) => `${i * step + step / 2},${H - (x.v / max) * (H - 6) - 3}`).join(' ');
  const body = kind === 'bar' ? data.map((x, i) => `<rect x="${i * step + 1}" y="${H - (x.v / max) * H}" width="${Math.max(1, step - 2)}" height="${(x.v / max) * H}" rx="2" fill="url(#${id})"/>`).join('')
    : `<polyline fill="none" stroke="url(#${id})" stroke-width="2.5" stroke-linejoin="round" vector-effect="non-scaling-stroke" points="${pts}"/><polygon fill="url(#${id}b)" points="0,${H} ${pts} ${W},${H}"/>`;
  return `<div class="card chart"><h3>${title} <span class="muted small">· jami ${fmt(data.reduce((n, x) => n + x.v, 0))}${unit}</span></h3><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none"><defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7a5cff"/><stop offset="1" stop-color="#3d8bff"/></linearGradient><linearGradient id="${id}b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7a5cff" stop-opacity=".35"/><stop offset="1" stop-color="#7a5cff" stop-opacity="0"/></linearGradient></defs>${body}</svg><div class="row between small muted"><span>${esc(data[0].d)}</span><span>${esc(data[data.length - 1].d)}</span></div></div>`;
}
const kp = (b, s, cls = '') => `<div class="kpi ${cls}"><b>${b}</b><span>${s}</span></div>`;
const tgl = (u, id) => (u ? `<a href="https://t.me/${esc(u)}" target="_blank" rel="noopener">@${esc(u)}</a>` : `<span class="muted">ID ${id}</span>`);
const tag = (cls, t) => `<span class="tag ${cls}">${esc(t)}</span>`;
const dual = (table, cards, empty) => (empty ? `<div class="card empty2">${empty}</div>` : `<div class="desk tw">${table}</div><div class="mob">${cards}</div>`);

/* ---- kirish ---- */
function login(msg) {
  root.innerHTML = `<form class="card login" id="lf"><h1 class="gt" style="margin:0">Navbat</h1><p class="muted">Admin panel</p>
  <label>Parol</label><input type="password" name="password" autocomplete="current-password" required>${msg ? `<p style="color:var(--bad)">${esc(msg)}</p>` : ''}
  <button class="btn block" style="margin-top:14px">Kirish</button>
  <p class="muted small" style="margin-top:14px">Yoki botda <b>/admin parol</b> yuboring — admin huquqi beriladi va panel Telegram ichida ochiladi.</p></form>`;
  const f = document.getElementById('lf');
  f.onsubmit = async (e) => {
    e.preventDefault(); const b = f.querySelector('button'); b.disabled = true;
    try { const r = await fetch('/panel/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ password: f.password.value }) }); const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || 'Xatolik'); saveToken(j.token); boot(); } catch (er) { login(er.message); }
  };
  setTimeout(() => f.password && f.password.focus(), 50);
}

const TABS = [['home', '📊', 'Umumiy'], ['biz', '🏢', 'Bizneslar'], ['users', '👥', 'Foydalanuvchilar'], ['book', '📅', 'Bronlar'], ['pay', '💳', "To'lovlar"], ['rep', '🚩', 'Shikoyatlar'], ['set', '⚙️', 'Sozlamalar']];
const BOT = ['home', 'biz', 'book', 'pay']; // telefondagi pastki menyu
let badges = {};
const titleOf = () => (TABS.find((t) => t[0] === S.tab) || [])[2] || '';
function shell(inner) {
  const nb = (k) => (badges[k] ? `<b>${badges[k]}</b>` : '');
  const more = TABS.filter((t) => !BOT.includes(t[0]));
  const moreOn = !BOT.includes(S.tab);
  root.innerHTML = `<div class="layout"><aside class="side"><div class="brand">Navbat<small>Admin panel</small></div>
  ${TABS.map(([k, i, t]) => `<button class="ni ${S.tab === k ? 'on' : ''}" data-t="${k}"><i>${i}</i>${t}${nb(k)}</button>`).join('')}<div class="sp"></div><button class="ni" id="lo"><i>🚪</i>Chiqish</button></aside>
  <main><div class="mh"><h1>${titleOf()}</h1><div style="display:flex;gap:8px"><button class="btn ghost sm" id="rf" aria-label="Yangilash">↻ Yangilash</button><button class="btn ghost sm mobonly" id="lo2">🚪</button></div></div><div id="v">${inner}</div></main></div>
  <nav class="bnav">${TABS.filter((t) => BOT.includes(t[0])).map(([k, i, t]) => `<button class="bn ${S.tab === k ? 'on' : ''}" data-t="${k}"><i>${i}</i>${t}${nb(k)}</button>`).join('')}<button class="bn ${moreOn ? 'on' : ''}" id="mo"><i>☰</i>Yana${(badges.rep || 0) ? `<b>${badges.rep}</b>` : ''}</button></nav>`;
  root.querySelectorAll('[data-t]').forEach((b) => { b.onclick = () => go(b.dataset.t); });
  root.querySelector('#rf').onclick = () => { toast('Yangilanmoqda…'); render(); };
  const out = async () => { try { await fetch('/panel/logout', { method: 'POST' }); } catch {} saveToken(''); login(); };
  root.querySelector('#lo').onclick = out; root.querySelector('#lo2').onclick = out;
  root.querySelector('#mo').onclick = () => {
    const bg = document.createElement('div'); bg.className = 'mbg';
    bg.innerHTML = `<div class="modal"><div class="mhd"><h2>Menyu</h2><button class="btn ghost sm" id="x">✕</button></div><div class="sheetmenu">${more.map(([k, i, t]) => `<button data-k="${k}"><span style="font-size:22px">${i}</span>${t}${badges[k] ? `<b class="tag expired" style="margin-left:auto">${badges[k]}</b>` : ''}</button>`).join('')}</div></div>`;
    document.body.appendChild(bg); bg.onclick = (e) => { if (e.target === bg) bg.remove(); }; bg.querySelector('#x').onclick = () => bg.remove();
    bg.querySelectorAll('[data-k]').forEach((b) => { b.onclick = () => { bg.remove(); go(b.dataset.k); }; });
  };
}
function go(t, f = '') { S.tab = t; S.q = ''; S.filter = f; S.off = 0; scrollTo(0, 0); render(); }
const loading = () => { const v = document.getElementById('v'); if (v) v.innerHTML = '<div class="skeleton skl"></div><div class="skeleton skl"></div><div class="skeleton skl"></div>'; else root.innerHTML = '<div class="layout"><main><div class="skeleton skl"></div><div class="skeleton skl"></div></main></div>'; };
async function boot() {
  try { const me = await req('GET', '/api/me'); if (me.ok) { render(); return; } } catch (e) { if (!(e instanceof LoginErr)) return login(e.message); }
  if (TG) {
    try { const r = await fetch('/panel/tg-login', { method: 'POST', headers: { authorization: 'tma ' + TG.initData } }); const j = await r.json().catch(() => ({})); if (r.ok) { saveToken(j.token); return render(); } return login(j.error); } catch { /* parol bilan */ }
  }
  login();
}
let seq = 0;
async function render() {
  const my = ++seq; document.getElementById('v') || loading();
  try { await VIEW[S.tab](my); } catch (e) { if (my !== seq) return; if (e instanceof LoginErr) return login(); const v = document.getElementById('v'); const msg = `<div class="card warn"><b>Xatolik:</b> ${esc(e.message)}<div class="acts"><button class="btn sm" id="rt">Qayta urinish</button></div></div>`; if (v) { v.innerHTML = msg; v.querySelector('#rt').onclick = render; } else { root.innerHTML = msg; } }
}

/* ---- Umumiy ---- */
async function home(my) {
  const [d, s] = await Promise.all([req('GET', '/api/overview'), req('GET', '/api/subs')]);
  if (my !== seq) return;
  const t = d.totals; badges = { biz: s.requests || '', rep: t.open_reports || '' };
  const alerts = [s.requests ? `<a href="#" data-go="biz|request">${s.requests} ta to'lov so'rovi</a>` : '', s.expiring7 ? `<a href="#" data-go="biz|expiring">${s.expiring7} ta obuna 7 kun ichida tugaydi</a>` : '', t.open_reports ? `<a href="#" data-go="rep|">${t.open_reports} ta shikoyat</a>` : ''].filter(Boolean);
  shell(`${alerts.length ? `<div class="card warn"><b>Diqqat:</b> ${alerts.join(' · ')}</div>` : ''}
  <div class="sec"><h2>💳 Obunalar</h2><span>${som(s.price)} / oy · bepul davr ${s.trial_days} kun</span></div>
  <div class="pgrid">${kp(fmt(s.trial), 'Bepul davrda', 'b')}${kp(fmt(s.active), "To'lovchi bizneslar", 'g')}${kp(fmt(s.expired), 'Muddati tugagan')}${kp(fmt(s.free), 'Admin: bepul')}${kp(som(s.mrr), 'Oylik tushum (MRR)')}${kp(som(s.revenue_30d), 'Tushum (30 kun)')}${kp(som(s.revenue_total), 'Jami tushum')}</div>
  <div class="sec"><h2>📈 Platforma</h2></div>
  <div class="pgrid">${kp(fmt(t.users), 'Foydalanuvchilar', 'b')}${kp(fmt(t.businesses), 'Faol bizneslar')}${kp(fmt(t.bookings), 'Jami bronlar')}${kp(fmt(t.completed), 'Yakunlangan')}${kp(som(t.gmv30), 'Aylanma (30 kun)', 'g')}${kp(fmt(t.active_users_30d), 'Faol mijozlar (30 k.)')}${kp(fmt(t.active_biz_30d), 'Faol bizneslar (30 k.)')}${kp(som(t.fees), 'Komissiya')}${kp(som(t.owed), "Bizneslarga to'lanadi")}${kp(fmt(t.stars) + ' ⭐', 'Reklama (Stars)')}${kp(`${t.cat_images} / ${t.cat_images_total}`, 'Kategoriya rasmlari')}</div>
  <div class="p2">${chart('Yangi foydalanuvchilar (30 kun)', d.users, 'line')}${chart('Yangi bronlar (30 kun)', d.bookings, 'bar')}${chart("Aylanma, so'm (30 kun)", d.gmv, 'line')}${chart("Obuna tushumi, so'm (30 kun)", s.series, 'bar')}
  <div class="card"><h3>Kategoriyalar bo'yicha bizneslar</h3><table class="t">${d.categories.map((c) => `<tr><td>${esc(c.emoji)} ${esc(c.name)}</td><td><b>${c.n}</b></td></tr>`).join('') || '<tr><td class="muted">Yo\'q</td></tr>'}</table></div>
  <div class="card"><h3>Top bizneslar (30 kun)</h3><table class="t"><tr><th>Biznes</th><th>Bron</th><th>Summa</th></tr>${d.top.map((b) => `<tr><td>${esc(b.name)}</td><td>${b.n}</td><td>${fmt(b.s)}</td></tr>`).join('') || '<tr><td colspan="3" class="muted">Ma\'lumot yo\'q</td></tr>'}</table></div>
  <div class="card"><h3>Bron holatlari</h3><table class="t">${d.status.map((x) => `<tr><td>${esc(BST[x.status] || x.status)}</td><td><b>${x.n}</b></td></tr>`).join('')}</table></div>
  <div class="card"><h3>Yangi foydalanuvchilar</h3><table class="t">${d.recent.map((u) => `<tr><td>${esc(u.first_name)} ${u.username ? '@' + esc(u.username) : ''}</td><td class="muted small">${dd(u.created_at)}</td></tr>`).join('')}</table></div></div>`);
  root.querySelectorAll('[data-go]').forEach((a) => { a.onclick = (e) => { e.preventDefault(); const [t2, f] = a.dataset.go.split('|'); go(t2, f); }; });
}

/* ---- umumiy yordamchilar ---- */
const pager = (total, n) => `<div class="pager"><span>Jami: <b>${fmt(total)}</b></span><span style="display:flex;gap:8px">${S.off > 0 ? '<button class="btn ghost sm" data-pg="-1">‹ Oldingi</button>' : ''}${S.off + n < total ? '<button class="btn ghost sm" data-pg="1">Keyingi ›</button>' : ''}</span></div>`;
function wirePager(n) { root.querySelectorAll('[data-pg]').forEach((b) => { b.onclick = () => { S.off = Math.max(0, S.off + Number(b.dataset.pg) * n); scrollTo(0, 0); render(); }; }); }
function wireSearch(ph) {
  const i = document.getElementById('q'); if (!i) return; i.value = S.q; i.placeholder = ph; let t;
  i.oninput = () => { clearTimeout(t); t = setTimeout(async () => { S.q = i.value; S.off = 0; await render(); const n = document.getElementById('q'); if (n) { n.focus(); n.setSelectionRange(n.value.length, n.value.length); } }, 400); };
}
const chips = (list) => `<div class="chipbar">${list.map(([k, t]) => `<span class="chip ${S.filter === k ? 'on' : ''}" data-f="${k}">${t}</span>`).join('')}</div>`;
function wireChips() { root.querySelectorAll('[data-f]').forEach((c) => { c.onclick = () => { S.filter = c.dataset.f; S.off = 0; render(); }; }); }
async function csvDl(what) {
  const url = `/panel/api/export/${what}.csv?t=${encodeURIComponent(TOKEN)}`;
  if (TG && TG.openLink) TG.openLink(location.origin + url); else location.href = url;
}
const csvBtn = (w) => `<button class="btn ghost sm" data-csv="${w}">⬇ CSV</button>`;
const wireCsv = () => root.querySelectorAll('[data-csv]').forEach((b) => { b.onclick = () => csvDl(b.dataset.csv); });
const lg = (k, v) => `<div><small>${k}</small>${v}</div>`;

/* ---- Bizneslar ---- */
async function biz(my) {
  const d = await req('GET', `/api/businesses?q=${encodeURIComponent(S.q)}&status=${S.filter}&offset=${S.off}&limit=30`);
  if (my !== seq) return;
  const subTag = (b) => `${tag(b.state, STL[b.state])}${b.sub_request ? ' ' + tag('pending', "💳 so'rov") : ''}`;
  const table = `<table class="t"><tr><th>#</th><th>Biznes</th><th>Egasi</th><th>Obuna</th><th>Tugaydi</th><th>Bronlar</th><th>Daromad</th><th>Reyting</th><th>Yaratilgan</th></tr>${d.rows.map((b) => `<tr class="rw" data-id="${b.id}"><td>${b.id}</td><td><b>${esc(b.emoji)} ${esc(b.name)}</b>${b.verified ? ' ✓' : ''}${b.is_blocked ? ' 🚫' : ''}<small>${esc(b.category)} · ${esc(b.city)} · ${b.services} xizmat · ${b.staff} usta</small></td><td>${esc(b.o_name)}<small>${tgl(b.o_user, b.owner_id)}${b.o_phone ? ' · ' + esc(b.o_phone) : ''}</small></td><td>${subTag(b)}</td><td>${b.sub_free ? '∞' : dd(b.sub_until)}<small>${b.sub_free ? '' : b.days_left > 0 ? b.days_left + ' kun qoldi' : 'tugagan'}</small></td><td>${b.bookings}<small>${b.completed} yakunlangan</small></td><td>${som(b.revenue)}</td><td>${b.rating ? '★ ' + b.rating + ' (' + b.rating_count + ')' : '—'}</td><td>${dd(b.created_at)}</td></tr>`).join('')}</table>`;
  const cards = d.rows.map((b) => `<div class="lc rw" data-id="${b.id}"><div class="lc-h"><b>${esc(b.emoji)} ${esc(b.name)}${b.verified ? ' ✓' : ''}${b.is_blocked ? ' 🚫' : ''}</b><span>${subTag(b)}</span></div><div class="lc-s">${esc(b.category)} · ${esc(b.city)} · #${b.id}</div><div class="lc-g">${lg('Egasi', `${esc(b.o_name)} ${b.o_user ? '@' + esc(b.o_user) : ''}`)}${lg('Tugaydi', b.sub_free ? '∞' : `${dd(b.sub_until)} · ${b.days_left > 0 ? b.days_left + ' kun' : 'tugagan'}`)}${lg('Bronlar', `${b.bookings} (${b.completed} yak.)`)}${lg('Reyting', b.rating ? '★ ' + b.rating + ' (' + b.rating_count + ')' : '—')}</div></div>`).join('');
  shell(`<div class="bar2"><input id="q" type="search" enterkeyhint="search">${csvBtn('businesses')}</div>${chips([['', 'Hammasi'], ['trial', 'Bepul davr'], ['active', "To'langan"], ['expiring', 'Tez tugaydi'], ['expired', 'Tugagan'], ['request', "To'lov so'rovi"], ['free', 'Admin: bepul'], ['blocked', 'Bloklangan']])}
  ${dual(table, cards, d.rows.length ? '' : 'Hech narsa topilmadi')}${pager(d.total, 30)}`);
  wireSearch('Biznes, egasi, telefon, ID…'); wireChips(); wirePager(30); wireCsv();
  root.querySelectorAll('.rw[data-id]').forEach((r) => { r.onclick = (e) => { if (e.target.closest('a')) return; bizModal(Number(r.dataset.id)).catch(fail); }; });
}
async function bizModal(id) {
  const [d, st] = await Promise.all([req('GET', '/api/businesses/' + id), req('GET', '/api/settings')]);
  const b = d.business, sub = b.sub;
  const bg = document.createElement('div'); bg.className = 'mbg';
  bg.innerHTML = `<div class="modal"><div class="mhd"><h2>${esc(b.emoji)} ${esc(b.name)} <span class="muted small">#${b.id}</span></h2><button class="btn ghost sm" id="x" aria-label="Yopish">✕</button></div>
  <div class="g2"><div class="card"><div class="kv"><span>Kategoriya</span><b>${esc(b.category)}</b><span>Manzil</span><b>${esc(b.address || '—')}, ${esc(b.city)}</b><span>Telefon</span><b>${esc(b.phone || '—')}</b><span>Egasi</span><b>${esc(b.o_name)} ${b.o_user ? '@' + esc(b.o_user) : ''} (ID ${b.owner_id})</b><span>Egasi tel.</span><b>${esc(b.o_phone || '—')}</b><span>Yaratilgan</span><b>${dt(b.created_at)}</b><span>Holat</span><b>${b.is_blocked ? '🚫 Bloklangan' : b.is_active ? 'Faol' : "O'chirilgan"}${b.verified ? ' · ✓ Tasdiqlangan' : ''}</b></div></div>
  <div class="card"><div class="kv"><span>Bronlar</span><b>${d.stats.total || 0} (yakunlangan ${d.stats.done || 0}, kelmagan ${d.stats.noshow || 0}, bekor ${d.stats.cancelled || 0})</b><span>Daromad</span><b>${som(d.stats.revenue)}</b><span>Xizmatlar</span><b>${d.services.length}: ${esc(d.services.map((x) => x.name).join(', ') || '—')}</b><span>Ustalar</span><b>${d.staff.length}: ${esc(d.staff.map((x) => x.name).join(', ') || '—')}</b></div></div></div>
  <div class="card ${sub.state === 'expired' ? 'warn' : ''}"><h3>💳 Obuna: ${tag(sub.state, STL[sub.state])} ${sub.state === 'free' ? '' : `· ${dt(b.sub_until)} gacha${sub.days_left > 0 ? ` (${sub.days_left} kun)` : ''}`} ${b.sub_request ? tag('pending', "💳 egasi to'lov qildim dedi") : ''}</h3>
  <div class="acts"><button class="btn sm" data-ext="30" data-pay="1">✅ To'lov qabul qilindi (${som(st.sub_price)}) +30 kun</button><button class="btn ghost sm" data-ext="30">🎁 +30 kun (bepul)</button><button class="btn ghost sm" data-ext="90">+90 kun</button><button class="btn ghost sm" data-ext="365">+365 kun</button><button class="btn ghost sm" id="cust">Maxsus…</button><button class="btn ghost sm" id="free">${b.sub_free ? 'Bepullikni olib tashlash' : '♾ Doim bepul'}</button><button class="btn danger sm" id="exp">Hozir tugatish</button></div></div>
  <div class="acts"><button class="btn ghost sm" id="blk">${b.is_blocked ? 'Blokdan chiqarish' : '🚫 Bloklash'}</button><button class="btn ghost sm" id="ver">${b.verified ? '✓ Belgini olib tashlash' : '✓ Tasdiqlash'}</button><button class="btn ghost sm" id="pro">🚀 Reklama +7 kun</button><button class="btn ghost sm" id="msg">📢 Egasiga xabar</button>${b.o_user ? `<a class="btn ghost sm" target="_blank" rel="noopener" href="https://t.me/${esc(b.o_user)}">Telegramda ochish</a>` : ''}</div>
  <div class="g2"><div class="card"><h3>Obuna tarixi</h3><table class="t">${d.history.map((h) => `<tr><td>${dd(h.created_at)}</td><td>${esc(h.method)}</td><td>+${h.days} kun</td><td>${h.amount ? som(h.amount) : '—'}</td></tr>`).join('') || '<tr><td class="muted">Yo\'q</td></tr>'}</table></div>
  <div class="card"><h3>So'nggi bronlar</h3><table class="t">${d.bookings.map((k) => `<tr><td>${dt(k.start_ts)}</td><td>${esc(k.first_name)}</td><td>${esc(k.service_name)}</td><td>${tag(k.status, BST[k.status] || k.status)}</td></tr>`).join('') || '<tr><td class="muted">Yo\'q</td></tr>'}</table></div></div></div>`;
  document.body.appendChild(bg);
  const close = () => bg.remove(); bg.onclick = (e) => { if (e.target === bg) close(); }; bg.querySelector('#x').onclick = close;
  const act = async (name, body, okMsg = 'Bajarildi ✅') => { try { await req('POST', `/api/businesses/${id}/${name}`, body); close(); toast(okMsg); await render(); } catch (e) { fail(e); } };
  bg.querySelectorAll('[data-ext]').forEach((x) => { x.onclick = async () => { const pay = x.dataset.pay; if (await ask({ title: `${x.dataset.ext} kunga uzaytirish`, text: pay ? `To'lov ${som(st.sub_price)} sifatida yoziladi.` : 'Bepul uzaytiriladi.', ok: 'Ha, uzaytirish' })) act('extend', { days: Number(x.dataset.ext), amount: pay ? st.sub_price : 0 }); }; });
  bg.querySelector('#cust').onclick = async () => { const days = await ask({ title: 'Necha kunga?', input: 'Kunlar soni', value: '30', type: 'number' }); if (!days || !(Number(days) > 0)) return; const amount = await ask({ title: "To'lov summasi", text: "So'mda (bepul bo'lsa 0).", input: 'Summa', value: '0', type: 'number' }); if (amount === null) return; act('extend', { days: Number(days), amount: Number(amount || 0) }); };
  bg.querySelector('#free').onclick = () => act('free', { on: !b.sub_free });
  bg.querySelector('#exp').onclick = async () => { if (await ask({ title: 'Obuna tugatilsinmi?', text: "Biznes mijozlarga ko'rinmay qoladi.", ok: 'Tugatish', danger: true })) act('expire'); };
  bg.querySelector('#blk').onclick = async () => { if (b.is_blocked || await ask({ title: 'Biznes bloklansinmi?', ok: 'Bloklash', danger: true })) act('block', { blocked: !b.is_blocked }); };
  bg.querySelector('#ver').onclick = () => act('verify', { verified: !b.verified });
  bg.querySelector('#pro').onclick = () => act('promo', { days: 7 });
  bg.querySelector('#msg').onclick = async () => { const text = await ask({ title: 'Egasiga xabar', input: 'Telegram xabari…', multiline: true, ok: 'Yuborish' }); if (text) act('message', { text }, 'Xabar yuborildi ✅'); };
}

/* ---- Foydalanuvchilar ---- */
async function users(my) {
  const d = await req('GET', `/api/users?q=${encodeURIComponent(S.q)}&role=${S.filter}&offset=${S.off}&limit=30`);
  if (my !== seq) return;
  const btn = (u) => `<button class="btn ${u.is_blocked ? 'ghost' : 'danger'} sm" data-b="${u.id}" data-v="${u.is_blocked ? 0 : 1}">${u.is_blocked ? 'Blokdan chiqarish' : 'Bloklash'}</button>`;
  const table = `<table class="t"><tr><th>ID</th><th>Ism</th><th>Telefon</th><th>Til</th><th>Bizneslar</th><th>Bronlar</th><th>Kelmagan</th><th>Ro'yxatdan</th><th></th></tr>${d.rows.map((u) => `<tr><td>${u.id}</td><td><b>${esc(u.first_name)} ${esc(u.last_name)}</b><small>${tgl(u.username, u.id)}</small></td><td>${esc(u.phone || '—')}<small>${esc(u.city || '')}</small></td><td>${esc(u.lang)}</td><td>${u.businesses || '—'}</td><td>${u.bookings || '—'}</td><td>${u.no_shows || '—'}</td><td>${dd(u.created_at)}</td><td>${u.is_blocked ? tag('expired', 'Bloklangan') + ' ' : ''}${btn(u)}</td></tr>`).join('')}</table>`;
  const cards = d.rows.map((u) => `<div class="lc"><div class="lc-h"><b>${esc(u.first_name)} ${esc(u.last_name)}</b>${u.is_blocked ? tag('expired', 'Bloklangan') : ''}</div><div class="lc-s">${tgl(u.username, u.id)} · ID ${u.id}</div><div class="lc-g">${lg('Telefon', esc(u.phone || '—'))}${lg('Shahar / til', `${esc(u.city || '—')} · ${esc(u.lang)}`)}${lg('Bizneslar', u.businesses || '—')}${lg('Bronlar / kelmagan', `${u.bookings || 0} / ${u.no_shows || 0}`)}</div><div class="lc-a">${btn(u)}</div></div>`).join('');
  shell(`<div class="bar2"><input id="q" type="search" enterkeyhint="search">${csvBtn('users')}</div>${chips([['', 'Hammasi'], ['owner', 'Biznes egalari'], ['blocked', 'Bloklanganlar']])}${dual(table, cards, d.rows.length ? '' : 'Hech narsa topilmadi')}${pager(d.total, 30)}`);
  wireSearch('Ism, @username, telefon, ID…'); wireChips(); wirePager(30); wireCsv();
  root.querySelectorAll('[data-b]').forEach((b) => { b.onclick = async () => { const on = !!Number(b.dataset.v); if (!(await ask({ title: on ? 'Foydalanuvchi bloklansinmi?' : 'Blokdan chiqarilsinmi?', ok: on ? 'Bloklash' : 'Ha', danger: on }))) return; try { await req('POST', `/api/users/${b.dataset.b}/block`, { blocked: on }); toast('Bajarildi ✅'); render(); } catch (e) { fail(e); } }; });
}

/* ---- Bronlar ---- */
async function book(my) {
  const d = await req('GET', `/api/bookings?q=${encodeURIComponent(S.q)}&status=${S.filter}&offset=${S.off}&limit=30`);
  if (my !== seq) return;
  const table = `<table class="t"><tr><th>#</th><th>Vaqt</th><th>Biznes</th><th>Mijoz</th><th>Xizmat</th><th>Narx</th><th>Holat</th><th>Yaratilgan</th></tr>${d.rows.map((k) => `<tr><td>${k.id}</td><td><b>${dt(k.start_ts)}</b></td><td>${esc(k.biz)}</td><td>${esc(k.customer)}<small>${tgl(k.username, k.uid)}${k.phone ? ' · ' + esc(k.phone) : ''}</small></td><td>${esc(k.service_name)}<small>${esc(k.staff_name || '')}</small></td><td>${som(k.price)}${k.deposit ? `<small>depozit ${fmt(k.deposit)}</small>` : ''}</td><td>${tag(k.status, BST[k.status] || k.status)}</td><td>${dt(k.created_at)}</td></tr>`).join('')}</table>`;
  const cards = d.rows.map((k) => `<div class="lc"><div class="lc-h"><b>${dt(k.start_ts)}</b>${tag(k.status, BST[k.status] || k.status)}</div><div class="lc-s">${esc(k.biz)} · #${k.id}</div><div class="lc-g">${lg('Mijoz', esc(k.customer))}${lg('Xizmat', esc(k.service_name))}${lg('Narx', som(k.price))}${lg('Usta', esc(k.staff_name || '—'))}</div></div>`).join('');
  shell(`<div class="bar2"><input id="q" type="search" enterkeyhint="search">${csvBtn('bookings')}</div>${chips([['', 'Hammasi'], ['pending', 'Kutilmoqda'], ['confirmed', 'Tasdiqlangan'], ['completed', 'Yakunlangan'], ['no_show', 'Kelmadi'], ['cancelled', 'Bekor']])}${dual(table, cards, d.rows.length ? '' : 'Hech narsa topilmadi')}${pager(d.total, 30)}`);
  wireSearch('Biznes, mijoz, xizmat…'); wireChips(); wirePager(30); wireCsv();
}

/* ---- To'lovlar ---- */
async function pay(my) {
  const d = await req('GET', `/api/payments?type=${encodeURIComponent(S.filter)}&offset=${S.off}&limit=40`);
  if (my !== seq) return;
  const amt = (r) => (r.currency === 'XTR' ? fmt(r.amount) + ' ⭐' : som(r.amount));
  const table = `<table class="t"><tr><th>Sana</th><th>Turi</th><th>Biznes</th><th>To'lovchi</th><th>Summa</th><th>Izoh</th></tr>${d.rows.map((r) => `<tr><td>${dt(r.created_at)}</td><td>${tag(r.type === 'Obuna' ? 'active' : 'confirmed', r.type)}</td><td>${esc(r.biz)}</td><td>${esc(r.who)}</td><td><b>${amt(r)}</b>${r.type === 'Obuna' ? `<small>+${r.extra} kun</small>` : ''}</td><td>${esc(r.note)}</td></tr>`).join('')}</table>`;
  const cards = d.rows.map((r) => `<div class="lc"><div class="lc-h"><b>${amt(r)}</b>${tag(r.type === 'Obuna' ? 'active' : 'confirmed', r.type)}</div><div class="lc-s">${dt(r.created_at)}</div><div class="lc-g">${lg('Biznes', esc(r.biz))}${lg("To'lovchi", esc(r.who))}${r.type === 'Obuna' ? lg('Muddat', `+${r.extra} kun`) : ''}${r.note ? lg('Izoh', esc(r.note)) : ''}</div></div>`).join('');
  shell(`<div class="bar2">${csvBtn('payments')}</div>${chips([['', 'Hammasi'], ['Obuna', 'Obuna'], ['Depozit', 'Depozit'], ['Abonement', 'Abonement'], ['Reklama', 'Reklama']])}${dual(table, cards, d.rows.length ? '' : "To'lovlar hali yo'q")}${pager(d.total, 40)}`);
  wireChips(); wirePager(40); wireCsv();
}

/* ---- Shikoyatlar ---- */
async function rep(my) {
  const rows = await req('GET', '/api/reports');
  if (my !== seq) return;
  badges.rep = rows.length || '';
  shell(`<div class="mob" style="display:grid;gap:12px">${rows.map((r) => `<div class="card"><b>${r.target_type === 'business' ? '🏢 ' + esc(r.target?.name || '#' + r.target_id) : '⭐ Sharh: ' + esc(r.target?.comment || (r.target ? r.target.rating + '★' : '—'))}</b><div class="muted small">Shikoyatchi: ${esc(r.reporter)} · ${dt(r.created_at)}</div><p>${esc(r.reason)}</p><div class="acts"><button class="btn ghost sm" data-r="${r.id}" data-a="dismiss">Rad etish</button>${r.target_type === 'review' ? `<button class="btn danger sm" data-r="${r.id}" data-a="hide_review">Sharhni yashirish</button>` : `<button class="btn danger sm" data-r="${r.id}" data-a="block_business">Biznesni bloklash</button>`}</div></div>`).join('') || '<div class="card empty2">Ochiq shikoyatlar yo\'q 🎉</div>'}</div>`);
  document.querySelector('#v .mob').style.display = 'grid'; // ikkala ekranda ham ko'rinsin
  root.querySelectorAll('[data-r]').forEach((b) => { b.onclick = async () => { const danger = b.dataset.a !== 'dismiss'; if (danger && !(await ask({ title: 'Tasdiqlaysizmi?', text: b.textContent, ok: 'Ha', danger: true }))) return; try { await req('POST', '/api/reports/' + b.dataset.r, { action: b.dataset.a }); toast('Bajarildi ✅'); render(); } catch (e) { fail(e); } }; });
}

/* ---- Sozlamalar ---- */
async function set(my) {
  const s = await req('GET', '/api/settings');
  if (my !== seq) return;
  shell(`<form class="card" id="sf" style="max-width:680px"><h3>💳 Obuna sozlamalari</h3><p class="muted small">Mijozlar uchun platforma bepul. Faqat bizneslar to'laydi: birinchi biznesga bepul davr beriladi, keyin oylik obuna.</p>
  <label>Oylik obuna narxi (so'm)</label><input type="number" inputmode="numeric" name="sub_price" min="1000" value="${s.sub_price}" required>
  <label>Bepul davr (kun) — egasining birinchi biznesi uchun</label><input type="number" inputmode="numeric" name="trial_days" min="0" max="365" value="${s.trial_days}" required>
  <label>To'lov ko'rsatmasi (karta raqami, Click/Payme havolasi…)</label><textarea class="big" name="pay_instructions" maxlength="600" placeholder="Masalan: Karta 8600 **** **** 1234 (Ism Familiya). To'lovdan keyin «To'lov qildim» tugmasini bosing.">${esc(s.pay_instructions)}</textarea>
  <button class="btn block" style="margin-top:14px">💾 Saqlash</button></form>`);
  document.getElementById('sf').onsubmit = async (e) => { e.preventDefault(); const f = e.target, b = f.querySelector('button'); b.disabled = true; try { await req('PUT', '/api/settings', { sub_price: Number(f.sub_price.value), trial_days: Number(f.trial_days.value), pay_instructions: f.pay_instructions.value }); toast('Saqlandi ✅'); } catch (er) { fail(er); } b.disabled = false; };
}
const VIEW = { home, biz, users, book, pay, rep, set };
boot();
