'use strict';
const root = document.getElementById('p');
document.documentElement.dataset.theme = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (n) => Number(n || 0).toLocaleString('ru-RU');
const som = (n) => `${fmt(n)} so'm`;
const p2 = (n) => String(n).padStart(2, '0');
const dt = (ts) => { if (!ts) return '—'; const d = new Date((ts + 5 * 3600) * 1000); return `${p2(d.getUTCDate())}.${p2(d.getUTCMonth() + 1)}.${d.getUTCFullYear()} ${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}`; };
const dd = (ts) => (ts ? dt(ts).slice(0, 10) : '—');
const S = { tab: 'home', q: '', filter: '', off: 0, data: null };
const STL = { trial: 'Bepul davr', active: "To'langan", expired: 'Tugagan', free: 'Admin: bepul' };
const BST = { pending: 'Kutilmoqda', confirmed: 'Tasdiqlangan', completed: 'Yakunlandi', no_show: 'Kelmadi', cancelled: 'Bekor', expired: "Muddati o'tdi", awaiting_payment: "To'lov kutmoqda" };

async function req(method, path, body) {
  const r = await fetch('/panel' + path, { method, headers: { 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined, credentials: 'same-origin' });
  const j = await r.json().catch(() => ({}));
  if (r.status === 401) { login(); throw new Error('login'); }
  if (!r.ok) throw new Error(j.error || r.status);
  return j;
}
const toast = (m) => { alert(m); };
function chart(title, data, kind, unit = '') {
  const W = 300, H = 120, max = Math.max(1, ...data.map((x) => x.v)), step = W / data.length;
  const pts = data.map((x, i) => `${i * step + step / 2},${H - (x.v / max) * (H - 6) - 3}`).join(' ');
  const body = kind === 'bar' ? data.map((x, i) => `<rect x="${i * step + 1}" y="${H - (x.v / max) * H}" width="${step - 2}" height="${(x.v / max) * H}" rx="2" fill="url(#g)"/>`).join('')
    : `<polyline fill="none" stroke="url(#g)" stroke-width="2.5" stroke-linejoin="round" points="${pts}"/><polygon fill="url(#g2)" points="0,${H} ${pts} ${W},${H}"/>`;
  return `<div class="card chart"><h3>${title} <span class="muted small">· jami ${fmt(data.reduce((n, x) => n + x.v, 0))}${unit}</span></h3><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7a5cff"/><stop offset="1" stop-color="#3d8bff"/></linearGradient><linearGradient id="g2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7a5cff" stop-opacity=".35"/><stop offset="1" stop-color="#7a5cff" stop-opacity="0"/></linearGradient></defs>${body}</svg><div class="row between small muted"><span>${data[0].d}</span><span>${data[data.length - 1].d}</span></div></div>`;
}
const kp = (b, s, cls = '') => `<div class="kpi ${cls}"><b>${b}</b><span>${s}</span></div>`;
const tg = (u, id) => (u ? `<a href="https://t.me/${esc(u)}" target="_blank" rel="noopener">@${esc(u)}</a>` : `<span class="muted">ID ${id}</span>`);

function login(msg) {
  root.innerHTML = `<form class="card login" id="lf"><h1 class="gt">Navbat</h1><p class="muted">Admin panel</p><label>Parol</label><input type="password" name="password" autocomplete="current-password" required autofocus>${msg ? `<p style="color:var(--bad)">${esc(msg)}</p>` : ''}<button class="btn block" style="margin-top:14px">Kirish</button></form>`;
  document.getElementById('lf').onsubmit = async (e) => { e.preventDefault(); try { await fetch('/panel/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ password: e.target.password.value }) }).then(async (r) => { if (!r.ok) throw new Error((await r.json()).error); }); boot(); } catch (er) { login(er.message); } };
}
const TABS = [['home', '📊 Umumiy'], ['biz', '🏢 Bizneslar'], ['users', '👥 Foydalanuvchilar'], ['book', '📅 Bronlar'], ['pay', "💳 To'lovlar"], ['rep', '🚩 Shikoyatlar'], ['set', '⚙️ Sozlamalar']];
function shell(inner, badges = {}) {
  root.innerHTML = `<div class="top"><h1 class="gt">Navbat · Admin</h1><button class="btn ghost sm" id="lo">Chiqish</button></div>
  <div class="nav">${TABS.map(([k, t]) => `<button data-t="${k}" class="${S.tab === k ? 'on' : ''}">${t}${badges[k] ? `<b>${badges[k]}</b>` : ''}</button>`).join('')}</div><div id="v">${inner}</div>`;
  root.querySelectorAll('.nav button').forEach((b) => { b.onclick = () => { S.tab = b.dataset.t; S.q = ''; S.filter = ''; S.off = 0; render(); }; });
  document.getElementById('lo').onclick = async () => { await fetch('/panel/logout', { method: 'POST' }); login(); };
}
async function boot() { try { await req('GET', '/api/me'); render(); } catch { login(); } }
let badgesCache = {};
async function render() {
  try { await VIEW[S.tab](); } catch (e) { if (e.message !== 'login') document.getElementById('v') ? (document.getElementById('v').innerHTML = `<div class="card">Xatolik: ${esc(e.message)}</div>`) : toast(e.message); }
}

/* ---------- Umumiy ---------- */
async function home() {
  const [d, s] = await Promise.all([req('GET', '/api/overview'), req('GET', '/api/subs')]);
  const t = d.totals;
  badgesCache = { biz: s.requests || '', rep: t.open_reports || '' };
  shell(`${(s.requests || s.expiring7 || t.open_reports) ? `<div class="card warn"><b>Diqqat:</b> ${s.requests ? `<a href="#" data-go="biz|request">${s.requests} ta to'lov so'rovi</a> · ` : ''}${s.expiring7 ? `<a href="#" data-go="biz|expiring">${s.expiring7} ta obuna 7 kun ichida tugaydi</a> · ` : ''}${t.open_reports ? `<a href="#" data-go="rep|">${t.open_reports} ta shikoyat</a>` : ''}</div>` : ''}
  <h2>💳 Obunalar <span class="small muted">Narx: ${som(s.price)} / oy · Bepul davr: ${s.trial_days} kun</span></h2>
  <div class="pgrid">${kp(fmt(s.trial), 'Bepul davrda', 'b')}${kp(fmt(s.active), "To'lovchi bizneslar", 'g')}${kp(fmt(s.expired), "Muddati tugagan")}${kp(fmt(s.free), 'Admin: bepul')}${kp(som(s.mrr), 'Oylik tushum (MRR)')}${kp(som(s.revenue_30d), 'Obuna tushumi (30 kun)')}${kp(som(s.revenue_total), 'Jami obuna tushumi')}</div>
  <h2>📈 Platforma</h2><div class="pgrid">${kp(fmt(t.users), 'Foydalanuvchilar', 'b')}${kp(fmt(t.businesses), 'Faol bizneslar')}${kp(fmt(t.bookings), 'Jami bronlar')}${kp(fmt(t.completed), 'Yakunlangan')}${kp(som(t.gmv30), 'Aylanma (30 kun)', 'g')}${kp(fmt(t.active_users_30d), 'Faol mijozlar (30 kun)')}${kp(fmt(t.active_biz_30d), 'Faol bizneslar (30 kun)')}${kp(som(t.fees), 'Komissiya')}${kp(som(t.owed), "Bizneslarga to'lanishi kerak")}${kp(fmt(t.stars) + ' ⭐', 'Reklama (Stars)')}${kp(t.cat_images + ' / ' + t.cat_images_total, 'Kategoriya rasmlari')}</div>
  <div class="p2">${chart('Yangi foydalanuvchilar (30 kun)', d.users, 'line')}${chart('Yangi bronlar (30 kun)', d.bookings, 'bar')}${chart("Aylanma, so'm (30 kun)", d.gmv, 'line')}${chart("Obuna tushumi, so'm (30 kun)", s.series, 'bar')}
  <div class="card"><h3>Kategoriyalar bo'yicha bizneslar</h3><table class="t" style="min-width:0">${d.categories.map((c) => `<tr><td>${esc(c.emoji)} ${esc(c.name)}</td><td><b>${c.n}</b></td></tr>`).join('')}</table></div>
  <div class="card"><h3>Top bizneslar (30 kun)</h3><table class="t" style="min-width:0"><tr><th>Biznes</th><th>Bron</th><th>Summa</th></tr>${d.top.map((b) => `<tr><td>${esc(b.name)}</td><td>${b.n}</td><td>${fmt(b.s)}</td></tr>`).join('') || '<tr><td colspan="3" class="muted">Ma\'lumot yo\'q</td></tr>'}</table></div>
  <div class="card"><h3>Bron holatlari</h3><table class="t" style="min-width:0">${d.status.map((x) => `<tr><td>${esc(BST[x.status] || x.status)}</td><td><b>${x.n}</b></td></tr>`).join('')}</table><h3 style="margin-top:14px">Yangi foydalanuvchilar</h3><table class="t" style="min-width:0">${d.recent.map((u) => `<tr><td>${esc(u.first_name)} ${u.username ? '@' + esc(u.username) : ''}</td><td class="muted small">${dd(u.created_at)}</td></tr>`).join('')}</table></div></div>`, badgesCache);
  root.querySelectorAll('[data-go]').forEach((a) => { a.onclick = (e) => { e.preventDefault(); const [t, f] = a.dataset.go.split('|'); S.tab = t; S.filter = f; S.off = 0; render(); }; });
}

/* ---------- Umumiy jadval yordamchilari ---------- */
const pager = (total, n) => `<div class="pager"><span>Jami: <b>${fmt(total)}</b></span><span>${S.off > 0 ? '<button class="btn ghost sm" data-pg="-1">‹ Oldingi</button> ' : ''}${S.off + n < total ? '<button class="btn ghost sm" data-pg="1">Keyingi ›</button>' : ''}</span></div>`;
function wirePager(n) { root.querySelectorAll('[data-pg]').forEach((b) => { b.onclick = () => { S.off = Math.max(0, S.off + Number(b.dataset.pg) * n); render(); }; }); }
function wireSearch(ph) { const i = document.getElementById('q'); if (!i) return; i.value = S.q; let t; i.oninput = () => { clearTimeout(t); t = setTimeout(() => { S.q = i.value; S.off = 0; render(); setTimeout(() => { const n = document.getElementById('q'); if (n) { n.focus(); n.setSelectionRange(n.value.length, n.value.length); } }, 50); }, 400); }; i.placeholder = ph; }
const chips = (list) => `<div class="chipbar">${list.map(([k, t]) => `<span class="chip ${S.filter === k ? 'on' : ''}" data-f="${k}">${t}</span>`).join('')}</div>`;
function wireChips() { root.querySelectorAll('[data-f]').forEach((c) => { c.onclick = () => { S.filter = c.dataset.f; S.off = 0; render(); }; }); }

/* ---------- Bizneslar ---------- */
async function biz() {
  const d = await req('GET', `/api/businesses?q=${encodeURIComponent(S.q)}&status=${S.filter}&offset=${S.off}&limit=30`);
  shell(`<div class="bar2"><input id="q"><a class="btn ghost sm" href="/panel/api/export/businesses.csv">⬇ CSV</a></div>
  ${chips([['', 'Hammasi'], ['trial', 'Bepul davr'], ['active', "To'langan"], ['expiring', 'Tez orada tugaydi'], ['expired', 'Tugagan'], ['request', "To'lov so'rovi"], ['free', 'Admin: bepul'], ['blocked', 'Bloklangan']])}
  <div class="tw"><table class="t"><tr><th>#</th><th>Biznes</th><th>Egasi</th><th>Obuna</th><th>Tugaydi</th><th>Bronlar</th><th>Daromad</th><th>Reyting</th><th>Yaratilgan</th></tr>
  ${d.rows.map((b) => `<tr class="rw" data-id="${b.id}"><td>${b.id}</td><td><b>${esc(b.emoji)} ${esc(b.name)}</b>${b.verified ? ' ✓' : ''}${b.is_blocked ? ' 🚫' : ''}<small>${esc(b.category)} · ${esc(b.city)} · ${b.services} xizmat · ${b.staff} usta</small></td>
  <td>${esc(b.o_name)}<small>${tg(b.o_user, b.owner_id)}${b.o_phone ? ' · ' + esc(b.o_phone) : ''}</small></td>
  <td><span class="tag ${b.state}">${STL[b.state]}</span>${b.sub_request ? ' <span class="tag pending">💳 so\'rov</span>' : ''}</td><td>${b.sub_free ? '∞' : dd(b.sub_until)}<small>${b.sub_free ? '' : b.days_left > 0 ? b.days_left + ' kun qoldi' : 'tugagan'}</small></td>
  <td>${b.bookings}<small>${b.completed} yakunlangan</small></td><td>${som(b.revenue)}</td><td>${b.rating ? '★ ' + b.rating + ' (' + b.rating_count + ')' : '—'}</td><td>${dd(b.created_at)}</td></tr>`).join('') || '<tr><td colspan="9" class="muted">Hech narsa topilmadi</td></tr>'}</table></div>${pager(d.total, 30)}`, badgesCache);
  wireSearch('Biznes, egasi, telefon, ID…'); wireChips(); wirePager(30);
  root.querySelectorAll('tr.rw').forEach((r) => { r.onclick = () => bizModal(Number(r.dataset.id)); });
}
async function bizModal(id) {
  const [d, st] = await Promise.all([req('GET', '/api/businesses/' + id), req('GET', '/api/settings')]);
  const b = d.business, sub = b.sub;
  const bg = document.createElement('div'); bg.className = 'mbg';
  bg.innerHTML = `<div class="modal"><div class="row between"><h2>${esc(b.emoji)} ${esc(b.name)} <span class="muted small">#${b.id}</span></h2><button class="btn ghost sm" id="x">✕</button></div>
  <div class="g2"><div class="card"><div class="kv"><span>Kategoriya</span><b>${esc(b.category)}</b><span>Manzil</span><b>${esc(b.address || '—')}, ${esc(b.city)}</b><span>Telefon</span><b>${esc(b.phone || '—')}</b><span>Egasi</span><b>${esc(b.o_name)} ${b.o_user ? '@' + esc(b.o_user) : ''} (ID ${b.owner_id})</b><span>Egasi tel.</span><b>${esc(b.o_phone || '—')}</b><span>Yaratilgan</span><b>${dt(b.created_at)}</b><span>Holat</span><b>${b.is_blocked ? '🚫 Bloklangan' : b.is_active ? 'Faol' : "O'chirilgan"}${b.verified ? ' · ✓ Tasdiqlangan' : ''}</b></div></div>
  <div class="card"><div class="kv"><span>Bronlar</span><b>${d.stats.total || 0} (yakunlangan ${d.stats.done || 0}, kelmagan ${d.stats.noshow || 0}, bekor ${d.stats.cancelled || 0})</b><span>Daromad</span><b>${som(d.stats.revenue)}</b><span>Xizmatlar</span><b>${d.services.length}: ${esc(d.services.map((x) => x.name).join(', ') || '—')}</b><span>Ustalar</span><b>${d.staff.length}: ${esc(d.staff.map((x) => x.name).join(', ') || '—')}</b></div></div></div>
  <div class="card ${sub.state === 'expired' ? 'warn' : ''}"><h3>💳 Obuna: <span class="tag ${sub.state}">${STL[sub.state]}</span> ${sub.state === 'free' ? '' : `· ${dt(b.sub_until)} gacha${sub.days_left > 0 ? ` (${sub.days_left} kun)` : ''}`} ${b.sub_request ? '<span class="tag pending">💳 egasi to\'lov qildim dedi</span>' : ''}</h3>
  <div class="acts"><button class="btn sm" data-ext="30" data-pay="1">✅ To'lov qabul qilindi (${som(st.sub_price)}) +30 kun</button><button class="btn ghost sm" data-ext="30">🎁 +30 kun (bepul)</button><button class="btn ghost sm" data-ext="90">+90 kun</button><button class="btn ghost sm" data-ext="365">+365 kun</button><button class="btn ghost sm" id="cust">Maxsus…</button><button class="btn ghost sm" id="free">${b.sub_free ? 'Bepullikni olib tashlash' : '♾ Doim bepul'}</button><button class="btn danger sm" id="exp">Hozir tugatish</button></div></div>
  <div class="acts"><button class="btn ghost sm" id="blk">${b.is_blocked ? 'Blokdan chiqarish' : '🚫 Bloklash'}</button><button class="btn ghost sm" id="ver">${b.verified ? '✓ Belgini olib tashlash' : '✓ Tasdiqlash'}</button><button class="btn ghost sm" id="pro">🚀 Reklama +7 kun</button><button class="btn ghost sm" id="msg">📢 Egasiga xabar</button>${b.o_user ? `<a class="btn ghost sm" target="_blank" rel="noopener" href="https://t.me/${esc(b.o_user)}">Telegramda ochish</a>` : ''}</div>
  <div class="g2"><div class="card"><h3>Obuna tarixi</h3><table class="t" style="min-width:0">${d.history.map((h) => `<tr><td>${dd(h.created_at)}</td><td>${esc(h.method)}</td><td>+${h.days} kun</td><td>${h.amount ? som(h.amount) : '—'}</td></tr>`).join('') || '<tr><td class="muted">Yo\'q</td></tr>'}</table></div>
  <div class="card"><h3>So'nggi bronlar</h3><table class="t" style="min-width:0">${d.bookings.map((k) => `<tr><td>${dt(k.start_ts)}</td><td>${esc(k.first_name)}</td><td>${esc(k.service_name)}</td><td><span class="tag ${k.status}">${BST[k.status] || k.status}</span></td></tr>`).join('') || '<tr><td class="muted">Yo\'q</td></tr>'}</table></div></div></div>`;
  document.body.appendChild(bg);
  const close = () => bg.remove(); bg.onclick = (e) => { if (e.target === bg) close(); }; bg.querySelector('#x').onclick = close;
  const act = async (name, body, msg) => { try { await req('POST', `/api/businesses/${id}/${name}`, body); close(); await render(); } catch (e) { toast(e.message); } };
  bg.querySelectorAll('[data-ext]').forEach((x) => { x.onclick = () => { const pay = x.dataset.pay; if (confirm(`${x.dataset.ext} kunga uzaytirilsinmi?${pay ? `\nTo'lov ${som(st.sub_price)} sifatida yoziladi.` : ''}`)) act('extend', { days: Number(x.dataset.ext), amount: pay ? st.sub_price : 0 }); }; });
  bg.querySelector('#cust').onclick = () => { const days = prompt('Necha kunga?', '30'); if (!days) return; const amount = prompt("To'lov summasi (so'm, bepul bo'lsa 0)", '0'); act('extend', { days: Number(days), amount: Number(amount || 0) }); };
  bg.querySelector('#free').onclick = () => act('free', { on: !b.sub_free });
  bg.querySelector('#exp').onclick = () => { if (confirm("Obuna hozir tugatilsinmi? Biznes mijozlarga ko'rinmay qoladi.")) act('expire'); };
  bg.querySelector('#blk').onclick = () => act('block', { blocked: !b.is_blocked });
  bg.querySelector('#ver').onclick = () => act('verify', { verified: !b.verified });
  bg.querySelector('#pro').onclick = () => act('promo', { days: 7 });
  bg.querySelector('#msg').onclick = () => { const text = prompt('Egasiga Telegram xabari:'); if (text) act('message', { text }); };
}

/* ---------- Foydalanuvchilar ---------- */
async function users() {
  const d = await req('GET', `/api/users?q=${encodeURIComponent(S.q)}&role=${S.filter}&offset=${S.off}&limit=30`);
  shell(`<div class="bar2"><input id="q"><a class="btn ghost sm" href="/panel/api/export/users.csv">⬇ CSV</a></div>${chips([['', 'Hammasi'], ['owner', 'Biznes egalari'], ['blocked', 'Bloklanganlar']])}
  <div class="tw"><table class="t"><tr><th>ID</th><th>Ism</th><th>Telefon</th><th>Til</th><th>Bizneslar</th><th>Bronlar</th><th>Kelmagan</th><th>Ro'yxatdan</th><th></th></tr>
  ${d.rows.map((u) => `<tr><td>${u.id}</td><td><b>${esc(u.first_name)} ${esc(u.last_name)}</b><small>${tg(u.username, u.id)}</small></td><td>${esc(u.phone || '—')}<small>${esc(u.city || '')}</small></td><td>${esc(u.lang)}</td><td>${u.businesses || '—'}</td><td>${u.bookings || '—'}</td><td>${u.no_shows || '—'}</td><td>${dd(u.created_at)}</td><td>${u.is_blocked ? '<span class="tag expired">Bloklangan</span> ' : ''}<button class="btn ghost sm" data-b="${u.id}" data-v="${u.is_blocked ? 0 : 1}">${u.is_blocked ? 'Ochish' : 'Bloklash'}</button></td></tr>`).join('') || '<tr><td colspan="9" class="muted">Hech narsa topilmadi</td></tr>'}</table></div>${pager(d.total, 30)}`, badgesCache);
  wireSearch('Ism, @username, telefon, ID…'); wireChips(); wirePager(30);
  root.querySelectorAll('[data-b]').forEach((b) => { b.onclick = async () => { if (!confirm(Number(b.dataset.v) ? 'Bloklansinmi?' : 'Blokdan chiqarilsinmi?')) return; try { await req('POST', `/api/users/${b.dataset.b}/block`, { blocked: !!Number(b.dataset.v) }); render(); } catch (e) { toast(e.message); } }; });
}

/* ---------- Bronlar ---------- */
async function book() {
  const d = await req('GET', `/api/bookings?q=${encodeURIComponent(S.q)}&status=${S.filter}&offset=${S.off}&limit=30`);
  shell(`<div class="bar2"><input id="q"><a class="btn ghost sm" href="/panel/api/export/bookings.csv">⬇ CSV</a></div>${chips([['', 'Hammasi'], ['pending', 'Kutilmoqda'], ['confirmed', 'Tasdiqlangan'], ['completed', 'Yakunlangan'], ['no_show', 'Kelmadi'], ['cancelled', 'Bekor']])}
  <div class="tw"><table class="t"><tr><th>#</th><th>Vaqt</th><th>Biznes</th><th>Mijoz</th><th>Xizmat</th><th>Narx</th><th>Holat</th><th>Yaratilgan</th></tr>
  ${d.rows.map((k) => `<tr><td>${k.id}</td><td><b>${dt(k.start_ts)}</b></td><td>${esc(k.biz)}</td><td>${esc(k.customer)}<small>${tg(k.username, k.uid)}${k.phone ? ' · ' + esc(k.phone) : ''}</small></td><td>${esc(k.service_name)}<small>${esc(k.staff_name || '')}</small></td><td>${som(k.price)}${k.deposit ? `<small>depozit ${fmt(k.deposit)}</small>` : ''}</td><td><span class="tag ${k.status}">${BST[k.status] || k.status}</span></td><td>${dt(k.created_at)}</td></tr>`).join('') || '<tr><td colspan="8" class="muted">Hech narsa topilmadi</td></tr>'}</table></div>${pager(d.total, 30)}`, badgesCache);
  wireSearch('Biznes, mijoz, xizmat…'); wireChips(); wirePager(30);
}

/* ---------- To'lovlar ---------- */
async function pay() {
  const d = await req('GET', `/api/payments?type=${encodeURIComponent(S.filter)}&offset=${S.off}&limit=40`);
  shell(`<div class="bar2"><a class="btn ghost sm" href="/panel/api/export/payments.csv">⬇ CSV</a></div>${chips([['', 'Hammasi'], ['Obuna', 'Obuna'], ['Depozit', 'Depozit'], ['Abonement', 'Abonement'], ['Reklama', 'Reklama']])}
  <div class="tw"><table class="t"><tr><th>Sana</th><th>Turi</th><th>Biznes</th><th>To'lovchi</th><th>Summa</th><th>Izoh</th></tr>
  ${d.rows.map((r) => `<tr><td>${dt(r.created_at)}</td><td><span class="tag ${r.type === 'Obuna' ? 'active' : 'confirmed'}">${esc(r.type)}</span></td><td>${esc(r.biz)}</td><td>${esc(r.who)}</td><td><b>${r.currency === 'XTR' ? fmt(r.amount) + ' ⭐' : som(r.amount)}</b>${r.type === 'Obuna' ? `<small>+${r.extra} kun</small>` : ''}</td><td>${esc(r.note)}</td></tr>`).join('') || '<tr><td colspan="6" class="muted">To\'lovlar hali yo\'q</td></tr>'}</table></div>${pager(d.total, 40)}`, badgesCache);
  wireChips(); wirePager(40);
}

/* ---------- Shikoyatlar ---------- */
async function rep() {
  const rows = await req('GET', '/api/reports');
  shell(`${rows.map((r) => `<div class="card"><b>${r.target_type === 'business' ? '🏢 ' + esc(r.target?.name || '#' + r.target_id) : '⭐ Sharh: ' + esc(r.target?.comment || (r.target ? r.target.rating + '★' : '—'))}</b><div class="muted small">Shikoyatchi: ${esc(r.reporter)} · ${dt(r.created_at)}</div><p>${esc(r.reason)}</p>
  <div class="acts"><button class="btn ghost sm" data-r="${r.id}" data-a="dismiss">Rad etish</button>${r.target_type === 'review' ? `<button class="btn danger sm" data-r="${r.id}" data-a="hide_review">Sharhni yashirish</button>` : `<button class="btn danger sm" data-r="${r.id}" data-a="block_business">Biznesni bloklash</button>`}</div></div>`).join('') || '<div class="card muted">Ochiq shikoyatlar yo\'q 🎉</div>'}`, badgesCache);
  root.querySelectorAll('[data-r]').forEach((b) => { b.onclick = async () => { try { await req('POST', '/api/reports/' + b.dataset.r, { action: b.dataset.a }); render(); } catch (e) { toast(e.message); } }; });
}

/* ---------- Sozlamalar ---------- */
async function set() {
  const s = await req('GET', '/api/settings');
  shell(`<form class="card" id="sf" style="max-width:640px"><h3>💳 Obuna sozlamalari</h3><p class="muted small">Mijozlar uchun platforma bepul. Faqat bizneslar to'laydi: birinchi biznesga bepul davr beriladi, keyin oylik obuna.</p>
  <label>Oylik obuna narxi (so'm)</label><input type="number" name="sub_price" min="1000" value="${s.sub_price}" required>
  <label>Bepul davr (kun) — egasining birinchi biznesi uchun</label><input type="number" name="trial_days" min="0" max="365" value="${s.trial_days}" required>
  <label>To'lov ko'rsatmasi (egalarga ko'rinadi: karta raqami, Click/Payme havolasi va h.k.)</label><textarea class="big" name="pay_instructions" maxlength="600" placeholder="Masalan: Karta 8600 **** **** 1234 (Ism Familiya). To'lovdan keyin «To'lov qildim» tugmasini bosing.">${esc(s.pay_instructions)}</textarea>
  <button class="btn block" style="margin-top:14px">💾 Saqlash</button></form>`, badgesCache);
  document.getElementById('sf').onsubmit = async (e) => { e.preventDefault(); const f = e.target; try { await req('PUT', '/api/settings', { sub_price: Number(f.sub_price.value), trial_days: Number(f.trial_days.value), pay_instructions: f.pay_instructions.value }); toast('Saqlandi ✅'); } catch (er) { toast(er.message); } };
}
const VIEW = { home, biz, users, book, pay, rep, set };
boot();
