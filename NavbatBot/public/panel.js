'use strict';
const root = document.getElementById('p');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (n) => Number(n || 0).toLocaleString('ru-RU');
async function req(method, path, body) {
  const r = await fetch('/panel' + path, { method, headers: { 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined, credentials: 'same-origin' });
  const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || r.status); return j;
}
function chart(title, data, kind) {
  const W = 300, H = 120, max = Math.max(1, ...data.map((x) => x.v)), step = W / data.length;
  const bars = kind === 'bar' ? data.map((x, i) => `<rect x="${i * step + 1}" y="${H - (x.v / max) * H}" width="${step - 2}" height="${(x.v / max) * H}" rx="2" fill="url(#g)"/>`).join('')
    : `<polyline fill="none" stroke="url(#g)" stroke-width="2.5" stroke-linejoin="round" points="${data.map((x, i) => `${i * step + step / 2},${H - (x.v / max) * (H - 6) - 3}`).join(' ')}"/><polygon fill="url(#g2)" points="0,${H} ${data.map((x, i) => `${i * step + step / 2},${H - (x.v / max) * (H - 6) - 3}`).join(' ')} ${W},${H}"/>`;
  const total = data.reduce((n, x) => n + x.v, 0);
  return `<div class="card chart"><h3>${title} <span class="muted small">· jami ${fmt(total)}</span></h3><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7a5cff"/><stop offset="1" stop-color="#3d8bff"/></linearGradient><linearGradient id="g2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7a5cff" stop-opacity=".35"/><stop offset="1" stop-color="#7a5cff" stop-opacity="0"/></linearGradient></defs>${bars}</svg><div class="row between small muted"><span>${data[0].d}</span><span>${data[data.length - 1].d}</span></div></div>`;
}
function login(msg) {
  root.innerHTML = `<form class="card login" id="lf"><h1 class="gt">Navbat</h1><p class="muted">Admin panel</p><label>Parol</label><input type="password" name="password" autocomplete="current-password" required autofocus>${msg ? `<p style="color:var(--bad)">${esc(msg)}</p>` : ''}<button class="btn block" style="margin-top:14px">Kirish</button></form>`;
  document.getElementById('lf').onsubmit = async (e) => { e.preventDefault(); try { await req('POST', '/login', { password: e.target.password.value }); load(); } catch (er) { login(er.message); } };
}
async function load() {
  let d; try { d = await req('GET', '/api/overview'); } catch { return login(); }
  const t = d.totals;
  const kp = (b, s, cls = '') => `<div class="kpi ${cls}"><b>${b}</b><span>${s}</span></div>`;
  root.innerHTML = `<div class="pbar"><h1 class="gt" style="margin:0">Navbat · Admin</h1><button class="btn ghost sm" id="lo">Chiqish</button></div>
  <div class="pgrid">${kp(fmt(t.users), 'Foydalanuvchilar', 'b')}${kp(fmt(t.businesses), 'Faol bizneslar')}${kp(fmt(t.bookings), 'Jami bronlar')}${kp(fmt(t.completed), 'Yakunlangan')}
  ${kp(fmt(t.gmv30) + " so'm", 'Aylanma (30 kun)', 'g')}${kp(fmt(t.active_users_30d), 'Faol mijozlar (30 kun)')}${kp(fmt(t.active_biz_30d), 'Faol bizneslar (30 kun)')}${kp(fmt(t.pro), 'Pro obunachilar')}
  ${kp(fmt(t.promoted), 'Reklamadagilar')}${kp(fmt(t.stars) + ' ⭐', 'Stars tushum')}${kp(fmt(t.fees) + " so'm", 'Komissiya')}${kp(fmt(t.owed) + " so'm", "Bizneslarga to'lanishi kerak")}${kp(fmt(t.open_reports), 'Ochiq shikoyatlar')}${kp(t.cat_images + ' / ' + t.cat_images_total, 'Kategoriya rasmlari (AI)')}</div>
  <div class="p2">${chart('Yangi foydalanuvchilar (30 kun)', d.users, 'line')}${chart('Yangi bronlar (30 kun)', d.bookings, 'bar')}${chart("Aylanma, so'm (30 kun)", d.gmv, 'line')}
  <div class="card"><h3>Kategoriyalar bo'yicha bizneslar</h3><table class="tbl">${d.categories.map((c) => `<tr><td>${esc(c.emoji)} ${esc(c.name)}</td><td><b>${c.n}</b></td></tr>`).join('')}</table></div>
  <div class="card"><h3>Top bizneslar (30 kun)</h3><table class="tbl"><tr><th>Biznes</th><th>Bron</th><th>Summa</th></tr>${d.top.map((b) => `<tr><td>${esc(b.name)}</td><td>${b.n}</td><td>${fmt(b.s)}</td></tr>`).join('') || '<tr><td class="muted" colspan="3">Ma\'lumot yo\'q</td></tr>'}</table></div>
  <div class="card"><h3>Bron holatlari</h3><table class="tbl">${d.status.map((s) => `<tr><td>${esc(s.status)}</td><td><b>${s.n}</b></td></tr>`).join('')}</table><h3 style="margin-top:14px">Yangi foydalanuvchilar</h3><table class="tbl">${d.recent.map((u) => `<tr><td>${esc(u.first_name)} ${u.username ? '@' + esc(u.username) : ''}</td><td class="muted small">${new Date(u.created_at * 1000).toLocaleDateString('ru-RU')}</td></tr>`).join('')}</table></div></div>`;
  document.getElementById('lo').onclick = async () => { await req('POST', '/logout'); login(); };
}
load();
