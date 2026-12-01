'use strict';
/* Navbat — Telegram Mini App (vanilla JS, build talab qilinmaydi) */
const tg = window.Telegram && Telegram.WebApp;
if (tg) { tg.ready(); tg.expand(); try { tg.setHeaderColor('secondary_bg_color'); } catch {} }
const applyTheme = () => { const d = tg && tg.colorScheme ? tg.colorScheme === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches; document.documentElement.dataset.theme = d ? 'dark' : 'light'; try { tg && tg.setHeaderColor(d ? '#000000' : '#f2f2f7'); tg && tg.setBackgroundColor(d ? '#000000' : '#f2f2f7'); } catch {} };
applyTheme(); if (tg) tg.onEvent('themeChanged', applyTheme);
const QS = new URLSearchParams(location.search);
const $ = (s) => document.querySelector(s);
const app = $('#app'), tabsEl = $('#tabs'), sheetEl = $('#sheet');

const S = { me: null, mode: 'client', tab: 'home', stack: [], tz: 300, today: '', cats: [], plans: [], pending: 0 };
const ST = { pending: 'Kutilmoqda', confirmed: 'Tasdiqlangan', completed: 'Yakunlandi', no_show: 'Kelmadi', awaiting_payment: "To'lov kutilmoqda", cancelled: 'Bekor qilindi', expired: "Muddati o'tdi" };
const SORTS = [['rating', '🏆 Reyting'], ['reviews', '💬 Sharhlar'], ['price', '💰 Arzon'], ['new', '🆕 Yangi']];

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = (n) => (n ? `${Number(n).toLocaleString('ru-RU')} so'm` : 'Bepul');
const p2 = (n) => String(n).padStart(2, '0');
const loc = (ts) => new Date((ts + S.tz * 60) * 1000);
const hhmm = (ts) => { const d = loc(ts); return `${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}`; };
const dmy = (ts) => { const d = loc(ts); return `${p2(d.getUTCDate())}.${p2(d.getUTCMonth() + 1)}.${d.getUTCFullYear()}`; };
const ymd = (ts) => { const d = loc(ts); return `${d.getUTCFullYear()}-${p2(d.getUTCMonth() + 1)}-${p2(d.getUTCDate())}`; };
const addDay = (s, n) => new Date(Date.parse(s + 'T12:00:00Z') + n * 86400000).toISOString().slice(0, 10);
const dayParts = (s) => { const d = new Date(s + 'T12:00:00Z'); return { n: d.getUTCDate(), w: DS[(d.getUTCDay() + 6) % 7], m: d.getUTCMonth() + 1 }; };
const initials = (u) => esc((u.first_name || '?')[0].toUpperCase());
const stars = (r) => (r ? `<span class="rating">★ ${r.toFixed(1)}</span>` : '<span class="muted small">Yangi</span>');

function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('show'), 2600); }
const haptic = (t = 'light') => { try { tg && tg.HapticFeedback.impactOccurred(t); } catch {} };

/* ---------- Til (uz / ru) ---------- */
let LANG = 'uz';
const NAMES = {
  uz: { days: ['Dushanba', 'Seshanba', 'Chorshanba', 'Payshanba', 'Juma', 'Shanba', 'Yakshanba'], ds: ['Du', 'Se', 'Chor', 'Pay', 'Ju', 'Sha', 'Yak'], mon: ['Yan', 'Fev', 'Mar', 'Apr', 'May', 'Iyn', 'Iyl', 'Avg', 'Sen', 'Okt', 'Noy', 'Dek'] },
  en: { days: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'], ds: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'], mon: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] },
  ru: { days: ['Понедельник', 'Вторник', 'Среда', 'Четверг', 'Пятница', 'Суббота', 'Воскресенье'], ds: ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'], mon: ['Янв', 'Фев', 'Мар', 'Апр', 'Май', 'Июн', 'Июл', 'Авг', 'Сен', 'Окт', 'Ноя', 'Дек'] },
};
let DAYS = NAMES.uz.days, DS = NAMES.uz.ds, MON = NAMES.uz.mon;
const dict = () => (LANG === 'ru' ? window.RU : LANG === 'en' ? window.EN : null);
const tr = (s) => { const d = dict(); return d ? d.tr(s) : s; };
function setLang(l) { LANG = l === 'ru' || l === 'en' ? l : 'uz'; document.documentElement.lang = LANG; ({ days: DAYS, ds: DS, mon: MON } = NAMES[LANG]); }
function trTree(root) {
  const D = dict(); if (!D) return;
  const attrs = (el) => { for (const a of ['placeholder', 'aria-label', 'title']) { const v = el.getAttribute && el.getAttribute(a); if (v) { const t = D.tr(v); if (t !== v) el.setAttribute(a, t); } } };
  if (root.nodeType === 1) attrs(root);
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  let n;
  while ((n = w.nextNode())) {
    if (n.nodeType === 3) { if (n.parentElement && n.parentElement.closest('[translate=no]')) continue; const v = n.nodeValue; if (v.trim()) { const t = D.tr(v); if (t !== v) n.nodeValue = t; } } else attrs(n);
  }
}
new MutationObserver((recs) => {
  const D = dict(); if (!D) return;
  for (const r of recs) {
    if (r.type === 'characterData') { if (r.target.parentElement && r.target.parentElement.closest('[translate=no]')) continue; const t = D.tr(r.target.nodeValue); if (t !== r.target.nodeValue) r.target.nodeValue = t; }
    else r.addedNodes.forEach((n) => { if (n.nodeType === 1) { if (!n.closest('[translate=no]')) trTree(n); } else if (n.nodeType === 3 && n.nodeValue.trim()) { const t = D.tr(n.nodeValue); if (t !== n.nodeValue) n.nodeValue = t; } });
  }
}).observe(document.body, { childList: true, subtree: true, characterData: true });

/* ---------- Joylashuv va rasm yuklash ---------- */
function getPos() {
  return new Promise((res, rej) => {
    if (!navigator.geolocation) return rej(new Error("Joylashuv qo'llab-quvvatlanmaydi"));
    navigator.geolocation.getCurrentPosition((p) => res({ lat: p.coords.latitude, lng: p.coords.longitude }), () => rej(new Error('Joylashuvga ruxsat berilmadi')), { timeout: 9000, maximumAge: 60000 });
  });
}
async function resizeJpeg(file) {
  const bmp = await createImageBitmap(file);
  const sc = Math.min(1, 1280 / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas'); c.width = Math.round(bmp.width * sc); c.height = Math.round(bmp.height * sc);
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height); // qayta chizish EXIF/GPS ma'lumotlarini olib tashlaydi
  return new Promise((r) => c.toBlob(r, 'image/jpeg', 0.85));
}
async function uploadBlob(path, blob) {
  const headers = { 'content-type': 'image/jpeg', 'x-lang': LANG };
  if (tg && tg.initData) headers.authorization = 'tma ' + tg.initData; else if (QS.get('dev')) headers['x-dev-user'] = QS.get('dev');
  const r = await fetch('/api' + path, { method: 'POST', headers, body: blob });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || 'Xatolik');
  return j;
}
const uploadPhoto = async (bizId, file) => uploadBlob(`/owner/businesses/${bizId}/photos`, await resizeJpeg(file));
const photoUrl = (f) => (/^https?:\/\//.test(f) ? f : `/uploads/${encodeURIComponent(f)}`);
function reportErr(message, stack) { if (reportErr.n++ > 5) return; api('POST', '/client-error', { message, stack, url: location.pathname }).catch(() => {}); }
reportErr.n = 0;
addEventListener('error', (e) => reportErr(e.message, e.error && e.error.stack));
addEventListener('unhandledrejection', (e) => reportErr(String((e.reason && e.reason.message) || e.reason), e.reason && e.reason.stack));
function fmtNext(ts) { const d = ymd(ts), t = hhmm(ts); if (d === S.today) return `Bugun ${t}`; if (d === addDay(S.today, 1)) return `Ertaga ${t}`; return `${DS[(new Date(d + 'T12:00:00Z').getUTCDay() + 6) % 7]} ${t}`; }
function loadLeaflet() {
  if (window.L) return Promise.resolve();
  return new Promise((res, rej) => {
    const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = '/vendor/leaflet/leaflet.css'; document.head.appendChild(l);
    const s = document.createElement('script'); s.src = '/vendor/leaflet/leaflet.js'; s.onload = res; s.onerror = () => rej(new Error('Xarita yuklanmadi')); document.head.appendChild(s);
  });
}

async function api(method, path, body) {
  const headers = { 'content-type': 'application/json' };
  if (S.langReady) headers['x-lang'] = LANG;
  if (tg && tg.initData) headers.authorization = 'tma ' + tg.initData;
  else if (QS.get('dev')) { headers['x-dev-user'] = QS.get('dev'); if (QS.get('name')) headers['x-dev-name'] = QS.get('name'); }
  let r;
  try { r = await fetch('/api' + path, { method, headers, body: body ? JSON.stringify(body) : undefined }); }
  catch { throw new Error("Internet bilan muammo. Qayta urinib ko'ring."); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || `Xatolik (${r.status})`);
  return j;
}
const guard = (fn) => async (...a) => { try { return await fn(...a); } catch (e) { toast(e.message); haptic('heavy'); } };
const loading = () => { app.innerHTML = '<div class="sk" style="height:44px;width:55%"></div><div class="sk" style="height:130px"></div><div class="sk" style="height:84px"></div><div class="sk" style="height:84px"></div><div class="sk" style="height:84px"></div>'; };
const CATG = { sartarosh: ['#5e5ce6', '#0a84ff'], guzallik: ['#ff6bb5', '#ff2d6f'], spa: ['#30d5c8', '#34c759'], klinika: ['#ff6b6b', '#ff375f'], stomatolog: ['#64d2ff', '#0a84ff'], veterinar: ['#ffb340', '#ff7a00'], avto: ['#8e8e93', '#48484a'], avtoyuvish: ['#5ac8fa', '#007aff'], fitnes: ['#ff9f0a', '#ff453a'], talim: ['#bf5af2', '#5e5ce6'], yurist: ['#5a5a85', '#1c1c3a'], restoran: ['#ff8a3d', '#ff2d55'], foto: ['#af52de', '#ff2d92'], tikuv: ['#c4a27a', '#8a6540'], psixolog: ['#32ade6', '#5e5ce6'], xizmat: ['#34c759', '#1f9a47'], boshqa: ['#a2a2ff', '#6c6cff'] };
const gs = (cat) => { const [a, b] = CATG[cat] || CATG.boshqa; return `style="--g:linear-gradient(135deg,${a},${b});--sh:${b}59"`; };
const gsx = (cat, extra = '') => gs(cat).replace(/"$/, ';' + extra + '"');
const catPhoto = (id) => { const c = S.cats && S.cats.find((x) => x.id === id); return c && c.photo ? `/uploads/cat-${id}.jpg` : null; };
const bgImg = (url, shade = '') => `background-image:${shade ? shade + ',' : ''}url(${url});background-size:cover;background-position:center`;
const ICON = {
  home: '<path d="M3 11.5 12 4l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  bookings: '<rect x="3.5" y="5" width="17" height="15.5" rx="3.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  favs: '<path d="M12 20s-7.5-4.6-9-9.6C2 6.9 4.3 4.5 7 4.5c1.9 0 3.4 1 5 3 1.6-2 3.1-3 5-3 2.7 0 5 2.4 4 5.9-1.5 5-9 9.6-9 9.6z"/>',
  profile: '<circle cx="12" cy="8" r="4"/><path d="M4 20.5c1-4 4-6 8-6s7 2 8 6"/>',
  o_today: '<rect x="4" y="3.5" width="16" height="17" rx="3.5"/><path d="M8 9h8M8 13h8M8 17h5"/>',
  o_biz: '<path d="M4 20V6a1 1 0 0 1 1-1h8a1 1 0 0 1 1 1v14M14 10h5a1 1 0 0 1 1 1v9M2.5 20h19M8 9h2M8 13h2M8 17h2"/>',
  o_stats: '<path d="M4 20V10M10 20V4M16 20v-7M21 20H3"/>',
};
/* ---------- Animatsiyalar va mikro-interaksiyalar ---------- */
function reveal(root = app) {
  let i = 0;
  root.querySelectorAll(':scope > *:not(.blist):not(.cats):not(.car):not(.car2):not(.grid2), .blist > *, .cats > *, .car > *, .car2 > *, .grid2 > .kpi').forEach((el) => {
    if (el.classList.contains('rv') || el.classList.contains('sk')) return;
    el.classList.add('rv'); el.style.setProperty('--i', Math.min(i++, 14));
  });
  countUps(root);
}
function countUps(root) {
  root.querySelectorAll('.kpi b, .stat3 b').forEach((el) => {
    const t = el.textContent;
    if (/\d\.\d/.test(t)) return;
    const m = t.match(/^(\D*?)(\d[\d\s]*)(\D*)$/); if (!m) return;
    const to = parseInt(m[2].replace(/\s/g, ''), 10); if (!to || to > 1e9) return;
    let t0 = null;
    const step = (ts) => {
      if (t0 === null) t0 = ts;
      const p = Math.min(1, (ts - t0) / 900), e = 1 - Math.pow(1 - p, 3);
      el.textContent = m[1] + (p < 1 ? Math.round(to * e).toLocaleString('ru-RU') : m[2]) + m[3];
      if (p < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
}
function confetti(n = 56) {
  const w = document.createElement('div'); w.className = 'cfw';
  const cols = ['#7a5cff', '#3d8bff', '#14cfc0', '#ffc53d', '#ff5fa2', '#22c55e'];
  for (let i = 0; i < n; i++) {
    const p = document.createElement('i'); p.className = 'cf';
    p.style.cssText = `--x:${Math.random() * 100}%;--dx:${(Math.random() - 0.5) * 180}px;--r:${Math.random() * 720 - 360}deg;--d:${1.5 + Math.random() * 1.2}s;--c:${cols[i % cols.length]};animation-delay:${Math.random() * 0.25}s`;
    w.appendChild(p);
  }
  document.body.appendChild(w); setTimeout(() => w.remove(), 3200);
}
function burst(el) {
  const r = el.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
  el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop');
  for (let i = 0; i < 8; i++) {
    const h = document.createElement('i'); h.className = 'hb'; h.textContent = '❤️'; const a = (i / 8) * Math.PI * 2;
    h.style.cssText = `left:${cx - 8}px;top:${cy - 8}px;--dx:${Math.cos(a) * 46}px;--dy:${Math.sin(a) * 46}px`;
    document.body.appendChild(h); setTimeout(() => h.remove(), 850);
  }
}
document.addEventListener('pointerdown', (e) => {
  const el = e.target.closest('.btn,.chip,.slot,.act'); if (!el || el.disabled) return;
  const r = el.getBoundingClientRect(), s = Math.max(r.width, r.height) * 2, i = document.createElement('i'); i.className = 'rip';
  i.style.cssText = `width:${s}px;height:${s}px;left:${e.clientX - r.left - s / 2}px;top:${e.clientY - r.top - s / 2}px`;
  el.appendChild(i); setTimeout(() => i.remove(), 700);
});
let _tick = false;
addEventListener('scroll', () => {
  if (_tick) return; _tick = true;
  requestAnimationFrame(() => { const bg = document.querySelector('.cvbg'); if (bg) { const y = Math.min(scrollY, 420); bg.style.transform = `translate3d(0,${y * 0.35}px,0) scale(${1 + y * 0.0004})`; } _tick = false; });
}, { passive: true });
let _drag = null;
sheetEl.addEventListener('touchstart', (e) => { const sh = e.target.closest('.sheet'); if (!sh || (sh.scrollTop > 0 && !e.target.closest('.grab'))) return; _drag = { y: e.touches[0].clientY, sh, dy: 0 }; }, { passive: true });
sheetEl.addEventListener('touchmove', (e) => { if (!_drag) return; const dy = e.touches[0].clientY - _drag.y; if (dy <= 0) { _drag.dy = 0; _drag.sh.style.transform = ''; return; } _drag.dy = dy; _drag.sh.classList.add('drag'); _drag.sh.style.transform = `translateY(${dy}px)`; }, { passive: true });
sheetEl.addEventListener('touchend', () => { if (!_drag) return; const { sh, dy } = _drag; _drag = null; sh.classList.remove('drag'); if (dy > 120) closeSheet(); else sh.style.transform = ''; });

/* ---------- Sheet ---------- */
function openSheet(html) { sheetEl.innerHTML = `<div class="sheet"><div class="grab"></div>${html}</div>`; sheetEl.hidden = false; reveal(sheetEl.firstChild); }
function closeSheet() { sheetEl.hidden = true; sheetEl.innerHTML = ''; }
sheetEl.addEventListener('click', (e) => { if (e.target === sheetEl) closeSheet(); });
function ask(text) { return new Promise((res) => { if (tg && tg.showConfirm) tg.showConfirm(text, res); else res(confirm(text)); }); }

/* ---------- Navigatsiya ---------- */
const TABS = {
  client: [['home', 'Asosiy'], ['bookings', 'Bronlarim'], ['favs', 'Sevimli'], ['profile', 'Profil']],
  owner: [['o_today', 'Bronlar'], ['o_biz', 'Biznesim'], ['o_stats', 'Statistika'], ['profile', 'Profil']],
};
function drawTabs() {
  tabsEl.hidden = S.stack.length > 0;
  const list = TABS[S.mode];
  if (tabsEl.dataset.mode !== S.mode) {
    tabsEl.dataset.mode = S.mode;
    tabsEl.innerHTML = '<i class="ind"></i>' + list.map(([id, t]) => `<button data-a="tab" data-id="${id}"><svg viewBox="0 0 24 24">${ICON[id]}</svg>${t}<span class="dot" hidden></span></button>`).join('');
  }
  const idx = Math.max(0, list.findIndex((x) => x[0] === S.tab));
  tabsEl.style.setProperty('--idx', idx);
  tabsEl.querySelectorAll('button').forEach((b, i) => {
    b.classList.toggle('on', i === idx);
    const d = b.querySelector('.dot'), on = list[i][0] === 'o_today' && S.pending;
    d.hidden = !on; d.textContent = on ? S.pending : '';
  });
  if (tg) { if (S.stack.length) tg.BackButton.show(); else tg.BackButton.hide(); }
}
async function show(view, params = {}, push = false) {
  if (push) S.stack.push({ view: S.cur?.view, params: S.cur?.params });
  S.cur = { view, params };
  drawTabs(); loading(); window.scrollTo(0, 0);
  try { await V[view](params); } catch (e) { app.innerHTML = `<div class="empty"><span class="e">😕</span>${esc(e.message)}<br><br><button class="btn" data-a="reload">Qayta urinish</button></div>`; }
  drawTabs(); reveal();
}
const push = (view, params) => show(view, params, true);
function back() {
  const p = S.stack.pop();
  if (p && p.view) show(p.view, p.params); else show(TABS[S.mode][0][0]);
}
if (tg) tg.BackButton.onClick(back);

/* ---------- Umumiy komponentlar ---------- */
const openPill = (b) => (b.open_now ? '<span class="pill open">● Hozir ochiq</span>' : '<span class="pill closed">Yopiq</span>');
const vf = (b) => (b.verified ? ' <span class="vf" title="Tasdiqlangan">✓</span>' : '');
const bizAv = (b, cls = '') => (b.cover ? `<div class="avatar img ${cls}" style="background-image:url(${photoUrl(b.cover)})"></div>` : `<div class="avatar ${cls}" ${gs(b.category_id)}>${esc(b.emoji || b.cat_emoji)}</div>`);
const blist = (rows, id = '') => `<div class="blist" ${id ? `id="${id}"` : ''}>${rows}</div>`;
function bizCard(b) {
  return `<div class="bcard clickable" data-a="biz" data-id="${b.id}">
    <div class="bc-cover" ${b.cover ? `style="${bgImg(photoUrl(b.cover))}"` : catPhoto(b.category_id) ? gsx(b.category_id, bgImg(catPhoto(b.category_id))) : gs(b.category_id)}>${b.cover || catPhoto(b.category_id) ? '' : `<span class="big">${esc(b.emoji || b.cat_emoji)}</span>`}
      <div class="bc-tags">${b.promoted ? '<span class="badge">Reklama</span>' : ''}${b.promo_percent ? `<span class="pill sale">−${b.promo_percent}%</span>` : ''}</div>
      <button class="fav glassb" data-a="fav" data-id="${b.id}" aria-label="Sevimli">${b.is_fav ? '❤️' : '🤍'}</button>
      <span class="bc-rate">${b.rating ? '★ ' + b.rating.toFixed(1) + (b.rating_count ? ` · ${b.rating_count}` : '') : '✨ Yangi'}</span></div>
    <div class="bc-body"><div class="row between"><h3>${esc(b.name)}${vf(b)}</h3>${openPill(b)}</div>
      <div class="small muted" style="margin-top:3px">${esc(b.cat_name)}${b.city ? ' · ' + esc(b.city) : ''}${b.distance_km != null ? ` · 📍 ${b.distance_km} km` : ''}</div>
      <div class="row small wrap" style="margin-top:8px;gap:8px">${b.min_price !== null ? `<span class="muted">${money(b.min_price)} dan</span>` : ''}${b.next_ts ? `<span class="pill soon">⚡ ${fmtNext(b.next_ts)}</span>` : ''}</div></div></div>`;
}
const promoCard = (b) => { const cp = !b.cover && catPhoto(b.category_id); const shade = 'linear-gradient(180deg,rgba(0,0,0,.05),rgba(0,0,0,.6))'; return `<div class="promo" data-a="biz" data-id="${b.id}" ${b.cover ? `style="${bgImg(photoUrl(b.cover), shade)}"` : cp ? gsx(b.category_id, bgImg(cp, shade)) : gs(b.category_id)}><span class="big">${b.cover || cp ? '' : esc(b.emoji || b.cat_emoji)}</span><span class="badge">Reklama</span><b>${esc(b.name)}${vf(b)}</b><span>${b.rating ? '★ ' + b.rating.toFixed(1) + ' · ' : ''}${b.min_price !== null ? money(b.min_price) + ' dan' : esc(b.cat_name)}</span></div>`; };
const grp = (rows, id = '') => `<div class="group" ${id ? `id="${id}"` : ''}>${rows}</div>`;
const empty = (e, t) => `<div class="empty"><span class="e">${e}</span>${t}</div>`;
const backBtn = () => '<button class="back" data-a="back">Orqaga</button>';

/* ---------- Mijoz ko'rinishlari ---------- */
const V = {};
V.home = async () => {
  const [cats, top] = await Promise.all([api('GET', '/categories'), api('GET', '/businesses?limit=12')]);
  S.cats = cats;
  const ads = top.filter((b) => b.promoted), rest = top.filter((b) => !b.promoted);
  const hr = (((new Date().getUTCHours() + S.tz / 60) % 24) + 24) % 24;
  const greet = hr < 5 ? 'Xayrli tun' : hr < 12 ? 'Xayrli tong' : hr < 18 ? 'Xayrli kun' : 'Xayrli kech';
  app.innerHTML = `<div class="hero"><i class="orb o1"></i><i class="orb o2"></i><i class="orb o3"></i><div class="fl"><span>💈</span><span>🩺</span></div><div class="hero-in"><p>${greet}</p><h1>${esc(S.me.user.first_name)} 👋</h1><p>Qaysi xizmat kerak? Bir necha soniyada bron qiling.</p>
  <form class="search" data-form="search"><input name="q" placeholder="Xizmat yoki biznes qidirish" maxlength="60" autocomplete="off" enterkeyhint="search" data-sug></form></div></div>
  <div id="sug"></div>
  <div class="quick"><div class="qk" data-a="openMap"><span class="qi">🗺</span><b>Xarita</b></div><div class="qk" data-a="nearHome"><span class="qi">📍</span><b>Yaqin</b></div><div class="qk" data-a="myPkgs"><span class="qi">🎟</span><b>Abonementlar</b></div></div>
  <h2>Kategoriyalar</h2><div class="cats" id="cats">${cats.map((c, i) => { const ph = c.photo ? `/uploads/cat-${c.id}.jpg` : ''; return `<div class="cat ph ${ph ? '' : 'noph'}" data-a="cat" data-id="${esc(c.id)}" ${i > 4 ? 'data-more hidden' : ''} ${gsx(c.id, ph ? bgImg(ph) : '')}><span class="ce">${c.emoji}</span><b>${esc(c.name.split(' / ')[0])}</b></div>`; }).join('')}<div class="cat ph noph all" data-a="allcats"><span class="ce">⋯</span><b>Barchasi</b></div></div>
  ${ads.length ? `<h2>🚀 Tavsiya etiladi</h2><div class="car">${ads.map(promoCard).join('')}</div>` : ''}
  <h2>🏆 Reytingda yetakchilar</h2>${rest.length ? blist(rest.map(bizCard).join('')) : empty('🏪', "Hozircha bizneslar yo'q.<br>Birinchi bo'lib o'z biznesingizni qo'shing:<br>Profil → Biznes rejimi")}`;
};
const listQS = (l, offset) => { const p = new URLSearchParams({ sort: l.sort, offset, limit: 20 }); if (l.category) p.set('category', l.category); if (l.q) p.set('q', l.q); if (l.fav) p.set('fav', '1'); if (l.open) p.set('open', '1'); if (l.minrating) p.set('minrating', l.minrating); if (S.pos) { p.set('lat', S.pos.lat); p.set('lng', S.pos.lng); } return p; };
V.list = async (l) => {
  l = { sort: 'rating', offset: 0, open: 0, minrating: 0, ...l };
  const rows = await api('GET', '/businesses?' + listQS(l, 0));
  const cat = S.cats.find((c) => c.id === l.category);
  const title = l.fav ? 'Sevimlilar' : l.q ? `«${esc(l.q)}»` : cat ? esc(cat.name) : 'Bizneslar';
  app.innerHTML = `${l.fav ? '' : backBtn()}<h1>${cat ? cat.emoji + ' ' : ''}${title}</h1>
  <div class="chips">${[['open', '🟢 Hozir ochiq', l.open], ['rate', '⭐ 4+', l.minrating], ['sort:near', '📍 Yaqin', l.sort === 'near'], ...SORTS.map(([k, t]) => ['sort:' + k, t, l.sort === k])].map(([k, t, on]) => `<span class="chip ${on ? 'on' : ''}" data-a="filt" data-k="${k}">${t}</span>`).join('')}</div>
  ${rows.length ? blist(rows.map(bizCard).join(''), 'glist') : empty(l.fav ? '💔' : '🔎', l.fav ? "Sevimli bizneslar yo'q" : 'Hech narsa topilmadi')}
  ${rows.length === 20 ? `<button class="btn ghost block" data-a="more">Yana ko'rsatish</button>` : ''}`;
  S.list = l;
};
V.favs = () => V.list({ fav: true });

V.biz = async ({ id, tab = 'svc' }) => {
  const b = await api('GET', '/businesses/' + id);
  S.biz = b;
  const total = b.dist.reduce((n, d) => n + d.c, 0);
  const tel = b.phone ? esc(b.phone.replace(/[^\d+]/g, '')) : '';
  const priceHtml = (s) => (s.discount === 'loyalty' ? '<span class="price" style="color:var(--ok)">🎁 Bepul</span>' : s.final_price !== s.price ? `<div style="text-align:right"><div class="old">${money(s.price)}</div><div class="price" style="color:var(--bad)">${money(s.final_price)}</div></div>` : `<div class="price">${money(s.price)}</div>`);
  const banner = `${b.promo_percent ? `<div class="deal"><b>🔥 ${esc(b.promo_title || 'Aksiya')} · −${b.promo_percent}%</b><div class="small">${b.promo_first_only ? 'Birinchi tashrif uchun' : 'Barcha xizmatlarga'}${b.promo_until ? ` · ${dmy(b.promo_until - 1)} gacha` : ''}</div></div>` : ''}
    ${b.loyalty ? `<div class="card"><b>🎁 Sodiqlik dasturi</b><div class="small muted">Har ${b.loyalty.every}-tashrif bepul</div><div class="dots">${Array.from({ length: b.loyalty.every }, (_, i) => `<i class="${i < b.loyalty.done ? 'on' : ''}"></i>`).join('')}</div></div>` : ''}
    ${b.my_packages.length ? `<div class="card" style="border-color:var(--acc)"><b>🎟 Sizda abonement bor</b><div class="small muted">${esc(b.my_packages[0].name)} — ${b.my_packages[0].remaining} ta tashrif qoldi</div></div>` : ''}`;
  const staffRow = b.staff.length ? `<h2>👤 Ustalar</h2><div class="car2">${b.staff.map((s) => `<div class="stf"><div class="avatar" style="--g:linear-gradient(135deg,#5e5ce6,#0a84ff);color:#fff;font-weight:800">${esc(s.emoji || (s.name[0] || '?').toUpperCase())}</div><b>${esc(s.name)}</b><span class="small muted">${esc(s.role)}</span>${s.rating_count ? `<span class="rating small">★ ${(s.rating).toFixed(1)}</span>` : '<span class="small muted">Yangi</span>'}</div>`).join('')}</div>` : '';
  const pkgRow = b.packages.length ? `<h2>🎟 Abonementlar</h2>${grp(b.packages.map((p) => `<div class="item"><div class="row"><div class="grow"><b>${esc(p.name)}</b><div class="small muted">${p.visits} ta tashrif · ${p.valid_days} kun amal qiladi · ${money(Math.round(p.price / p.visits))} / tashrif</div></div><div class="price">${money(p.price)}</div></div>
    <div class="row" style="margin-top:10px;gap:8px"><button class="btn sm" data-a="buyPkg" data-id="${p.id}">Sotib olish</button><button class="btn ghost sm" data-a="buyPkg" data-id="${p.id}" data-gift="1">🎁 Sovg'a qilish</button></div></div>`).join(''))}` : '';
  const body = tab === 'svc'
    ? `${banner}${staffRow}<h2>✂️ Xizmatlar</h2>${b.services.length ? grp(b.services.map((s) => `<div class="item svc"><div class="grow"><b>${esc(s.name)}</b><div class="small muted">⏱ ${s.duration_min} daqiqa</div></div>${priceHtml(s)}<button class="btn sm" data-a="book" data-id="${s.id}">Bron</button></div>`).join('')) : '<div class="card muted">Xizmatlar hali qo\'shilmagan</div>'}${pkgRow}${b.deposit_percent ? `<p class="small muted">💳 Bron uchun ${b.deposit_percent}% depozit olinadi</p>` : ''}`
    : tab === 'rev'
      ? `<div class="card">${total ? `<div class="row" style="gap:18px;margin-bottom:10px"><div style="text-align:center"><div style="font-size:44px;font-weight:800;line-height:1">${b.rating.toFixed(1)}</div><div class="rating">${'★'.repeat(Math.round(b.rating))}</div><div class="small muted">${total} baho</div></div><div class="grow">${[5, 4, 3, 2, 1].map((n) => { const c = (b.dist.find((d) => d.rating === n) || { c: 0 }).c; return `<div class="row small" style="margin-bottom:3px;gap:6px"><span style="width:12px">${n}</span><div class="bar"><i style="width:${(c / total) * 100}%"></i></div></div>`; }).join('')}</div></div>` : ''}
        ${b.reviews.map((r) => `<div style="padding:12px 0;border-top:.5px solid var(--sep)"><div class="row between"><b>${esc(r.first_name)}</b><span class="rating">${'★'.repeat(r.rating)}<span style="opacity:.25">${'★'.repeat(5 - r.rating)}</span></span></div>${r.staff_name ? `<div class="small muted">👤 ${esc(r.staff_name)}</div>` : ''}${r.comment ? `<div style="margin-top:2px">${esc(r.comment)}</div>` : ''}${r.photo ? `<img class="rvph" src="${photoUrl(r.photo)}" loading="lazy" alt="" data-a="rphoto" data-f="${esc(r.photo)}">` : ''}${r.reply ? `<div class="small" style="margin:8px 0 0;padding:8px 10px;border-radius:12px;background:var(--card2)"><b>Biznes javobi</b><br>${esc(r.reply)}</div>` : ''}<div class="row between small muted" style="margin-top:2px"><span>${dmy(r.created_at)}</span><button class="fav" style="font-size:14px" data-a="report" data-t="review" data-id="${r.id}" aria-label="Shikoyat">🚩</button></div></div>`).join('') || empty('💬', "Hali sharhlar yo'q. Birinchi bo'ling!")}</div>`
      : `<div class="card">${b.description ? `<p style="margin-top:0">${esc(b.description)}</p>` : ''}${b.address ? `<div>📍 ${esc(b.address)}</div>` : ''}${tel ? `<div style="margin-top:6px">📞 <a href="tel:${tel}">${esc(b.phone)}</a></div>` : ''}
        <h2 style="margin-top:18px">🕒 Ish vaqti</h2><table class="hours">${b.hours.map((h) => `<tr><td>${DAYS[h.weekday]}</td><td>${h.is_off ? 'Dam olish' : `<b>${h.open} – ${h.close}</b>${h.break_start ? ` <span class="muted">· tanaffus ${h.break_start}–${h.break_end}</span>` : ''}`}</td></tr>`).join('')}</table>
        <p class="small muted">${b.auto_confirm ? '⚡ Bron darhol tasdiqlanadi' : '⏳ Bron biznes tasdiqlagandan keyin kuchga kiradi'}<br>↩️ Boshlanishiga ${b.cancel_before_min} daqiqa qolguncha bekor qilish yoki ko'chirish mumkin</p>
        <button class="btn danger sm" data-a="report" data-t="business" data-id="${b.id}">🚩 Shikoyat qilish</button></div>`;
  const hasPh = b.photos.length;
  app.innerHTML = `${backBtn()}<div class="cover" ${gs(b.category_id)}><div class="cvbg" ${hasPh ? `style="background-image:url(${photoUrl(b.photos[0].file)})"` : catPhoto(b.category_id) ? `style="background-image:url(${catPhoto(b.category_id)})"` : ''}></div>${hasPh || catPhoto(b.category_id) ? '' : `<span class="big">${esc(b.emoji || b.cat_emoji)}</span>`}<button class="fav favb" data-a="fav" data-id="${b.id}" aria-label="Sevimli">${b.is_fav ? '❤️' : '🤍'}</button>
    <div>${b.verified ? '<span class="glass">✓ Tasdiqlangan</span>' : ''}${b.promoted ? '<span class="glass">🚀 Reklama</span>' : ''}${b.distance_km != null ? `<span class="glass">📍 ${b.distance_km} km</span>` : ''}</div>
    <h1>${esc(b.name)}</h1><div class="sub">${esc(b.cat_name)}${b.city ? ' · ' + esc(b.city) : ''}</div></div>
  <div class="pull"><div class="stat3"><div><b>${b.rating ? b.rating.toFixed(1) : '—'}</b><span>Reyting</span></div><div><b>${total}</b><span>Sharhlar</span></div><div><b>${b.open_now ? '🟢' : '⚪'}</b><span>${b.open_now ? 'Ochiq' : 'Yopiq'}</span></div></div>
  <div class="actions"><button class="act" data-a="share" data-id="${b.id}"><i>📤</i>Ulashish</button>${tel ? `<a class="act" href="tel:${tel}"><i>📞</i>Qo'ng'iroq</a>` : ''}${b.address ? `<a class="act" target="_blank" rel="noopener" href="${b.lat != null ? `https://yandex.com/maps/?pt=${b.lng},${b.lat}&z=16&l=map` : `https://yandex.com/maps/?text=${encodeURIComponent(b.address + ' ' + b.city)}`}"><i>📍</i>Xarita</a>` : ''}</div></div>
  ${b.next_ts ? `<div class="nextc clickable" data-a="bookNext"><div><div class="small muted">⚡ Eng yaqin bo'sh vaqt</div><b style="font-size:18px">${fmtNext(b.next_ts)}</b></div><span class="btn sm">Bron</span></div>` : ''}
  ${b.photos.length > 1 ? `<div class="gal">${b.photos.map((p, i) => `<img src="${photoUrl(p.file)}" loading="lazy" alt="" data-a="photo" data-i="${i}">`).join('')}</div>` : ''}
  <div class="tabs2">${[['svc', 'Xizmatlar'], ['rev', `Sharhlar${total ? ' (' + total + ')' : ''}`], ['info', "Ma'lumot"]].map(([k, t]) => `<button class="${tab === k ? 'on' : ''}" data-a="bizTab" data-k="${k}">${t}</button>`).join('')}</div>${body}`;
  S.cur.params = { id, tab };
};

/* --- Bron qilish --- */
function bkTotals() {
  const bk = S.bk, dur = bk.svcs.reduce((n, s) => n + s.duration_min, 0);
  const price = bk.pkg ? 0 : bk.svcs[0].discount === 'loyalty' ? 0 : bk.svcs.reduce((n, s) => n + (s.final_price !== undefined ? s.final_price : s.price), 0);
  return { dur, price };
}
function updSum() {
  const t = bkTotals(), el = $('#bkSum'); if (!el) return;
  el.textContent = `${S.bk.svcs.map((s) => s.name).join(' + ')} · ⏱ ${t.dur} daq · ${t.price ? money(t.price) : '🎁 Bepul'}`;
}
function bookSheet(svc, date, resId = 0, staff0 = 0) {
  const b = S.biz;
  const bk = (S.bk = { svc, svcs: [svc], date: date || S.today, ts: null, slots: [], res: resId, staff: staff0, pkg: 0 });
  const dates = Array.from({ length: Math.min(b.max_days_ahead, 30) + 1 }, (_, i) => addDay(S.today, i));
  const wd = (d) => (new Date(d + 'T12:00:00Z').getUTCDay() + 6) % 7;
  const isOff = (d) => (b.hours.find((h) => h.weekday === wd(d)) || {}).is_off || (b.closed || []).includes(d);
  if (isOff(bk.date)) bk.date = dates.find((d) => !isOff(d)) || bk.date;
  const pk = b.my_packages && b.my_packages[0];
  openSheet(`<h2>${resId ? "🔄 Vaqtni o'zgartirish" : 'Bron qilish'}</h2><div class="small muted"><b>${esc(b.name)}</b></div><div class="small muted" id="bkSum"></div>
  ${!resId && b.services.length > 1 ? `<label>Yana xizmat qo'shish</label><div class="chips" id="extraChips">${b.services.filter((s) => s.id !== svc.id).map((s) => `<span class="chip" data-a="toggleSvc" data-id="${s.id}">➕ ${esc(s.name)}</span>`).join('')}</div>` : ''}
  ${!resId && pk ? `<label class="switch"><span>🎟 Abonementdan foydalanish (${pk.remaining} ta qoldi)</span><input type="checkbox" data-a="togglePkg"></label>` : ''}
  ${b.staff.length && !resId ? `<label>Usta</label><div class="chips" id="staffChips"><span class="chip on" data-a="pickStaff" data-id="0">Istalgan usta</span>${b.staff.map((s) => `<span class="chip" data-a="pickStaff" data-id="${s.id}">${esc(s.emoji || '👤')} ${esc(s.name)}</span>`).join('')}</div>` : ''}
  <label>Sana</label><div class="days">${dates.map((d) => { const p = dayParts(d); return `<div class="day ${d === bk.date ? 'on' : ''} ${isOff(d) ? 'off' : ''}" data-a="pickDate" data-d="${d}"><span>${DS[(new Date(d + 'T12:00:00Z').getUTCDay() + 6) % 7]}</span><b>${p.n}</b><span>${MON[p.m - 1]}</span></div>`; }).join('')}</div>
  <label>Bo'sh vaqtlar</label><div id="slots" class="muted">Yuklanmoqda…</div>
  ${resId ? '' : `<label>Izoh (ixtiyoriy)</label><input id="note" maxlength="300" placeholder="Masalan: 2 kishi bo'lamiz">`}
  ${!resId && b.deposit_percent ? `<p class="small muted" id="depNote">💳 Tasdiqlash uchun ${b.deposit_percent}% depozit to'lanadi</p>` : ''}
  <button class="btn hero block" id="confirmBtn" data-a="confirmBook" disabled style="margin-top:16px">Vaqtni tanlang</button>`);
  updSum();
  document.querySelector('.day.on')?.scrollIntoView({ inline: 'center', block: 'nearest' });
  loadSlots();
}
const loadSlots = guard(async () => {
  const bk = S.bk;
  const box = $('#slots'); if (!box) return;
  box.innerHTML = '<div class="sk" style="height:48px"></div>';
  const slots = await api('GET', `/businesses/${S.biz.id}/slots?services=${bk.svcs.map((s) => s.id).join(',')}&date=${bk.date}${bk.res ? '&exclude=' + bk.res : ''}${bk.staff ? '&staff=' + bk.staff : ''}`);
  if (S.bk !== bk || !$('#slots')) return;
  bk.slots = slots; bk.ts = null;
  const free = slots.some((s) => s.available);
  $('#slots').innerHTML = slots.length
    ? `<div class="slots">${slots.map((s) => `<button class="slot" data-a="pickSlot" data-ts="${s.ts}" ${s.available ? '' : 'disabled'}>${s.time}</button>`).join('')}</div>${free ? '' : `<button class="btn ghost block" style="margin-top:12px" data-a="waitlist">🔔 Bo'sh joy chiqsa xabar bering</button>`}`
    : '<div class="card muted" style="text-align:center">Bu kunga bo\'sh vaqt yo\'q 😔<br>Boshqa kunni tanlang</div>';
  const btn = $('#confirmBtn'); btn.disabled = true; btn.textContent = 'Vaqtni tanlang';
});
const gcal = (r) => { const f = (t) => new Date(t * 1000).toISOString().replace(/[-:]|\.\d{3}/g, ''); return `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(r.service_name + ' — ' + r.biz_name)}&dates=${f(r.start_ts)}/${f(r.end_ts)}&location=${encodeURIComponent(r.address || '')}`; };

/* --- Bronlarim --- */
V.bookings = async ({ tab = 'up' } = {}) => {
  const rows = await api('GET', '/bookings');
  S.bkRows = rows;
  const now = Math.floor(Date.now() / 1000);
  const LIVE = ['pending', 'confirmed', 'awaiting_payment'];
  const up = rows.filter((r) => LIVE.includes(r.status) && r.end_ts > now && !(r.status === 'awaiting_payment' && r.expires_at <= now)).reverse();
  const past = rows.filter((r) => !up.includes(r));
  const list = tab === 'up' ? up : past;
  const card = (r) => {
    const awaiting = r.status === 'awaiting_payment';
    const over = r.start_ts <= now && ['pending', 'confirmed'].includes(r.status);
    const live = !over && ['pending', 'confirmed'].includes(r.status);
    const left = r.start_ts - now; const when = left > 0 && left < 86400 * 2 ? (left < 3600 ? `${Math.max(1, Math.round(left / 60))} daqiqadan keyin` : left < 86400 ? `${Math.round(left / 3600)} soatdan keyin` : 'Ertaga') : '';
    return `<div class="card ticket"><div class="bar2 ${r.status}"></div><div class="in"><div class="row between"><b class="clickable" data-a="biz" data-id="${r.business_id}">${esc(r.biz_emoji)} ${esc(r.biz_name)}</b><span class="st ${r.status}">${ST[r.status] || r.status}</span></div>
    <div class="bigtime" style="margin-top:8px">${hhmm(r.start_ts)} <span class="small muted" style="font-weight:500">· ${dmy(r.start_ts)}</span></div>${when && live ? `<div class="small" style="color:var(--acc);font-weight:600">⏰ ${when}</div>` : ''}
    <div style="margin-top:4px">✂️ ${esc(r.service_name)} · <b>${r.price ? money(r.price) : '🎁 Bepul'}</b>${r.price_orig > r.price ? ` <span class="old">${money(r.price_orig)}</span>` : ''}</div>${r.staff_name ? `<div class="small">👤 ${esc(r.staff_name)}</div>` : ''}${r.address ? `<div class="small muted">📍 ${esc(r.address)}</div>` : ''}${r.deposit && !awaiting ? `<div class="small muted">💳 Depozit to'langan: ${money(r.deposit)}</div>` : ''}
    <div class="tk-div"></div><div class="row wrap" style="margin-top:14px;gap:8px">
    ${awaiting ? `<button class="btn sm" data-a="payDep" data-id="${r.id}">💳 Depozitni to'lash (${money(r.deposit)})</button><button class="btn danger sm" data-a="cancelB" data-id="${r.id}">Bekor</button>` : ''}
    ${over ? `<span class="small">Bordingizmi?</span><button class="btn ok sm" data-a="attend" data-id="${r.id}" data-v="1">✅ Ha</button><button class="btn danger sm" data-a="attend" data-id="${r.id}" data-v="0">❌ Yo'q</button>` : ''}
    ${live ? `<button class="btn ghost sm" data-a="resch" data-id="${r.id}">🔄 Ko'chirish</button><button class="btn ghost sm" data-a="cal" data-id="${r.id}">📆 Kalendar</button><button class="btn danger sm" data-a="cancelB" data-id="${r.id}">Bekor</button>` : ''}
    ${r.status === 'completed' ? (r.my_rating ? `<span class="rating">${'★'.repeat(r.my_rating)}</span>${r.my_comment ? '' : `<button class="btn ghost sm" data-a="review" data-id="${r.id}" data-r="${r.my_rating}">💬 Izoh</button>`}` : `<button class="btn sm" data-a="review" data-id="${r.id}">⭐ Baholash</button>`) : ''}
    ${['completed', 'cancelled', 'expired'].includes(r.status) ? `<button class="btn ghost sm" data-a="biz" data-id="${r.business_id}">🔁 Qayta bron</button>` : ''}</div></div></div>`;
  };
  app.innerHTML = `<h1>Bronlarim</h1><div class="tabs2"><button class="${tab === 'up' ? 'on' : ''}" data-a="bkTab" data-k="up">Kelgusi (${up.length})</button><button class="${tab === 'past' ? 'on' : ''}" data-a="bkTab" data-k="past">Tarix</button></div>
  ${list.map(card).join('') || empty('🗓', tab === 'up' ? "Faol bronlar yo'q.<br>Asosiy sahifadan xizmat tanlang!" : "Tarix bo'sh")}`;
  S.cur.params = { tab };
};
function reviewSheet(id, rating = 0) {
  S.rv = { id, rating }; S.rvFile = null;
  openSheet(`<h2 style="margin-top:0;text-align:center">Xizmatni baholang</h2><div class="stars">${[1, 2, 3, 4, 5].map((n) => `<button data-a="star" data-n="${n}" class="${n <= rating ? 'on' : ''}">⭐</button>`).join('')}</div>
  <textarea id="comment" maxlength="500" placeholder="Fikringizni yozing (ixtiyoriy)"></textarea>
  <label class="btn ghost block" style="margin-top:10px">📷 Rasm qo'shish<input type="file" accept="image/*" hidden data-a="rvph"></label><div class="small muted" id="rvPhName" style="text-align:center;margin-top:4px"></div>
  <button class="btn block" style="margin-top:12px" data-a="sendReview">Yuborish</button>`);
}

/* ---------- Profil ---------- */
V.map = async () => {
  const qs = S.pos ? `&lat=${S.pos.lat}&lng=${S.pos.lng}` : '';
  const rows = await api('GET', '/businesses?geo=1&limit=150' + qs);
  app.innerHTML = `${backBtn()}<h1>🗺 Xarita</h1><div class="row" style="margin-bottom:12px"><span class="chip" data-a="mapNear">📍 Mening joylashuvim</span><span class="muted small">${rows.length} ta biznes</span></div><div id="map" class="mapbox"></div><div id="mapcard"></div>`;
  if (!rows.length) { $('#map').outerHTML = empty('🗺', "Hali hech bir biznes joylashuvini belgilamagan"); return; }
  await loadLeaflet();
  const m = L.map('map', { zoomControl: false }).setView(S.pos ? [S.pos.lat, S.pos.lng] : [rows[0].lat, rows[0].lng], 12);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(m);
  const pts = [];
  rows.forEach((b) => {
    L.marker([b.lat, b.lng], { icon: L.divIcon({ className: 'pin', html: `<span class="${b.promoted ? 'pr' : ''}"><i>${esc(b.emoji || b.cat_emoji)}</i></span>`, iconSize: [44, 52], iconAnchor: [22, 52] }) }).addTo(m)
      .on('click', () => { $('#mapcard').innerHTML = blist(bizCard(b)); reveal($('#mapcard')); haptic(); });
    pts.push([b.lat, b.lng]);
  });
  if (S.pos) L.circleMarker([S.pos.lat, S.pos.lng], { radius: 9, color: '#fff', weight: 3, fillColor: '#3d8bff', fillOpacity: 1 }).addTo(m);
  else if (pts.length > 1) m.fitBounds(pts, { padding: [36, 36], maxZoom: 15 });
  setTimeout(() => m.invalidateSize(), 350);
};

const pkgCard = (r) => {
  const left = r.expires_at ? Math.max(0, Math.ceil((r.expires_at - Math.floor(Date.now() / 1000)) / 86400)) : null;
  return `<div class="card"><div class="row between"><b class="clickable" data-a="biz" data-id="${r.business_id}">${esc(r.emoji)} ${esc(r.biz_name)}</b>${r.status === 'pending' ? `<span class="st pending">To'lov kutilmoqda</span>` : r.gift && !r.redeemed ? '<span class="badge">Sovg\'a</span>' : `<span class="st confirmed">${r.remaining}/${r.visits}</span>`}</div>
    <div style="margin-top:4px">🎟 ${esc(r.name)}</div>
    <div class="dots">${Array.from({ length: Math.min(r.visits, 12) }, (_, i) => `<i class="${i < r.visits - r.remaining ? 'on' : ''}"></i>`).join('')}</div>
    <div class="small muted" style="margin-top:6px">${r.status === 'active' ? `${r.remaining} ta tashrif qoldi${left !== null ? ` · ${left} kun amal qiladi` : ''}` : "Biznes to'lovni tasdiqlashini kuting"}</div>
    ${r.code ? `<div class="codebox"><div class="small muted">🎁 Sovg'a kodi — do'stingizga yuboring</div><b>${esc(r.code)}</b><div class="row" style="gap:8px;margin-top:8px"><button class="btn sm" data-a="shareCode" data-c="${esc(r.code)}" data-n="${esc(r.name)}">📤 Yuborish</button><button class="btn ghost sm" data-a="copyRef" data-l="${esc(r.code)}">Nusxalash</button></div></div>` : ''}
    ${r.status === 'active' && (!r.gift || r.redeemed) ? `<button class="btn ghost sm" style="margin-top:10px" data-a="biz" data-id="${r.business_id}">📅 Bron qilish</button>` : ''}</div>`;
};
V.packages = async () => {
  const rows = await api('GET', '/my/packages');
  app.innerHTML = `${backBtn()}<h1>🎟 Abonementlarim</h1>
  <form class="card" data-form="redeem"><b>🎁 Sovg'a kodini kiritish</b><div class="row" style="margin-top:10px"><input name="code" placeholder="8 belgili kod" maxlength="12" autocomplete="off" style="text-transform:uppercase;letter-spacing:2px;font-weight:700"><button class="btn sm">Kiritish</button></div></form>
  ${rows.map(pkgCard).join('') || empty('🎟', "Abonementlaringiz yo'q.<br>Bizneslar sahifasida «Abonementlar» bo'limidan sotib oling")}`;
};

const FAQ = [
  ['Navbat narxi qancha?', () => `Mijozlar uchun Navbat butunlay bepul. Biznes egalari uchun birinchi oy bepul, keyin obuna — oyiga ${Number(S.me.sub.price).toLocaleString('ru-RU')} so'm. Obuna tugasa biznes mijozlarga ko'rinmaydi va to'lovdan keyin yana faollashadi.`],
  ['Bron qanday qilinadi?', 'Biznesni tanlang → xizmat (kerak bo\'lsa bir nechta) → sana va vaqt → «Bron qilish». Tasdiqlangach bot sizga xabar yuboradi va 1 soat oldin eslatadi.'],
  ['Bronni bekor qilish yoki ko\'chirish mumkinmi?', 'Ha. «Bronlarim» bo\'limida «Ko\'chirish» yoki «Bekor» tugmasini bosing. Biznes belgilagan muddatdan keyin (masalan, boshlanishiga 60 daqiqa qolganda) bekor qilib bo\'lmaydi.'],
  ['Kerakli vaqt band bo\'lsa nima qilaman?', '«Bo\'sh joy chiqsa xabar bering» tugmasini bosing. Kimdir bronni bekor qilsa, bot sizga darhol yozadi.'],
  ['Depozit nima?', 'Ba\'zi bizneslar bron uchun avans oladi. U xizmat narxidan ushlab qolinadi. To\'lov 10 daqiqa ichida qilinishi kerak, aks holda bron bekor bo\'ladi. Bekor qilinganda qaytarish biznes bilan kelishiladi.'],
  ['Abonement va sovg\'a sertifikati nima?', 'Abonement — bir necha tashrifni oldindan, arzonroq narxda sotib olish. «Sovg\'a qilish» ni tanlasangiz, kod olasiz — uni do\'stingizga yuboring, u Profil → Abonementlarim bo\'limida kiritadi.'],
  ['Biznesimni qanday qo\'shaman?', 'Profil → «Biznes rejimiga o\'tish» → «Yangi biznes». Ma\'lumot, xizmat va ish vaqtini kiriting — shundan so\'ng mijozlarga ko\'rinadi.'],
  ['Pro obuna nima beradi?', 'Ko\'proq biznes, usta va rasm, hamda aksiya, sodiqlik dasturi va depozit imkoniyatlari. To\'lov Telegram Stars orqali.'],
  ['Reklama qanday ishlaydi?', 'Reklama biznesingizni kategoriya va bosh sahifada eng tepada ko\'rsatadi. Biznes → Reklama bo\'limida muddatni tanlab, Telegram Stars bilan to\'laysiz. Do\'st taklif qilsangiz bonus kunlar ham olasiz.'],
  ['Ma\'lumotlarim xavfsizmi?', 'Telefon raqamingiz faqat bron qilgan biznesga ko\'rinadi. Rasmlar tozalanadi (joylashuv ma\'lumoti o\'chiriladi). Hisobingizni o\'chirish uchun qo\'llab-quvvatlashga yozing.'],
];
V.help = async () => {
  app.innerHTML = `${backBtn()}<h1>❓ Yordam</h1>${FAQ.map(([q, a]) => `<details><summary>${q}</summary><div>${typeof a === 'function' ? a() : a}</div></details>`).join('')}
  ${S.me.support ? `<a class="btn block" style="margin-top:6px" target="_blank" rel="noopener" href="https://t.me/${esc(S.me.support)}">💬 Qo'llab-quvvatlashga yozish</a>` : ''}`;
};

V.o_ledger = async () => {
  const d = await api('GET', '/owner/ledger');
  const so = (n) => `${Number(n).toLocaleString('ru-RU')} so'm`;
  app.innerHTML = `${backBtn()}<h1>💰 Hisob</h1><div class="grid2" style="margin-bottom:12px"><div class="kpi g"><b>${so(d.balance)}</b><span>Hisobingizda</span></div><div class="kpi"><b>${so(d.gross)}</b><span>Jami tushum</span></div><div class="kpi"><b>${so(d.fees)}</b><span>Komissiya (${d.commission}%)</span></div><div class="kpi"><b>${so(d.paid)}</b><span>O'tkazib berilgan</span></div></div>
  <p class="small muted">Depozit va abonement to'lovlari platforma orqali qabul qilinadi. Komissiya ushlab qolingach, qoldiq sizga o'tkazib beriladi.</p>
  <h2>Oxirgi to'lovlar</h2>${d.items.length ? grp(d.items.map((i) => `<div class="item row between"><div><b>${i.kind === 'deposit' ? '💳 Depozit' : '🎟 Abonement'}</b><div class="small muted">${esc(i.biz_name)} · ${dmy(i.created_at)}</div></div><div style="text-align:right"><b>${so(i.amount)}</b>${i.refunded ? '<div class="small" style="color:var(--bad)">Qaytarilgan</div>' : i.fee ? `<div class="small muted">−${so(i.fee)}</div>` : ''}</div></div>`).join('')) : empty('💳', "To'lovlar hali yo'q")}
  ${d.payouts.length ? `<h2>O'tkazmalar</h2>${grp(d.payouts.map((p) => `<div class="item row between"><div><b>💸 ${so(p.amount)}</b><div class="small muted">${esc(p.biz_name)}${p.note ? ' · ' + esc(p.note) : ''}</div></div><span class="small muted">${dmy(p.created_at)}</span></div>`).join(''))}` : ''}`;
};

const proUntil = () => dmy(S.me.user.pro_until);
V.profile = async () => {
  S.me = await api('GET', '/me');
  const u = S.me.user;
  const refLink = `https://t.me/${S.me.bot}?start=ref_${u.id}`;
  app.innerHTML = `<div class="card row"><div class="avatar lg ring" style="--g:linear-gradient(135deg,#7a5cff,#3d8bff);color:#fff;font-weight:800">${initials(u)}</div><div><h1 style="margin:0;font-size:24px">${esc([u.first_name, u.last_name].filter(Boolean).join(' '))}${S.me.pro ? ' <span class="badge">PRO</span>' : ''}</h1><div class="muted">${u.username ? '@' + esc(u.username) : ''}</div></div></div>
  <div class="card"><h3>${S.mode === 'owner' ? '🏢 Biznes rejimi' : '👤 Mijoz rejimi'}</h3><p class="small muted">${S.mode === 'owner' ? 'Hozir biznesingizni boshqaryapsiz.' : "Biznesingiz bormi? Bronlarni qabul qilish uchun biznes rejimiga o'ting."}</p>
  <button class="btn block" data-a="mode" data-m="${S.mode === 'owner' ? 'client' : 'owner'}">${S.mode === 'owner' ? '👤 Mijoz rejimiga qaytish' : "🏢 Biznes rejimiga o'tish"}</button></div>
  ${S.mode === 'owner' ? proCard() : ''}
  <form class="card" data-form="profile"><h3>Ma'lumotlarim</h3><label>Telefon</label><input name="phone" value="${esc(u.phone)}" maxlength="20" inputmode="tel" placeholder="+998 90 123 45 67"><label>Shahar</label><input name="city" value="${esc(u.city)}" maxlength="60" placeholder="Toshkent">
  <label>Til / Language / Язык</label><div class="tabs2" style="margin:0 0 12px" translate="no"><button type="button" class="${LANG === 'uz' ? 'on' : ''}" data-a="lang" data-l="uz">🇺🇿 O'zbek</button><button type="button" class="${LANG === 'ru' ? 'on' : ''}" data-a="lang" data-l="ru">🇷🇺 Рус</button><button type="button" class="${LANG === 'en' ? 'on' : ''}" data-a="lang" data-l="en">🇬🇧 Eng</button></div><button class="btn block">Saqlash</button></form>
  <div class="card"><h3>🎁 Do'stlarni taklif qiling</h3><p class="small muted">Taklif qilgan do'stingiz o'z biznesini qo'shsa, sizga <b>+7 kun</b> bepul reklama bonusi beriladi.</p>
  <div class="row small" style="margin-bottom:10px"><span>👥 Taklif qilinganlar: <b>${S.me.referrals}</b></span><span>🎁 Bonus kunlar: <b>${u.bonus_days}</b></span></div>
  <button class="btn ghost block" data-a="shareRef">📤 Havolani ulashish</button></div>
  <div class="group"><div class="item clickable row between" data-a="myPkgs"><span>🎟 Abonementlarim</span><span class="muted">›</span></div><div class="item clickable row between" data-a="help"><span>❓ Yordam va savollar</span><span class="muted">›</span></div>${S.me.support ? `<a class="item row between" target="_blank" rel="noopener" href="https://t.me/${esc(S.me.support)}"><span>💬 Qo'llab-quvvatlash</span><span class="muted">›</span></a>` : ''}<label class="item switch" style="margin:0"><span>🔔 Qayta bron eslatmalari</span><input type="checkbox" data-a="mkt" ${u.notify_marketing ? 'checked' : ''}></label></div>
  ${u.is_admin ? '<button class="btn ghost block" data-a="admin" style="margin-bottom:10px">🛡 Admin panel</button>' : ''}
  <div class="card small muted">🔒 Ma'lumotlaringiz faqat bron qilgan biznesga ko'rinadi. Navbat v3.0 · <a href="#" data-a="copyRef" data-l="${esc(refLink)}">taklif havolasini nusxalash</a></div>`;
};
const SUBL = { trial: 'Bepul davr', active: 'Faol', expired: 'Muddati tugagan', free: 'Bepul' };
const subTag = (sub) => (sub ? `<span class="st ${sub.state === 'expired' ? 'cancelled' : sub.state === 'trial' ? 'pending' : 'completed'}">${sub.state === 'trial' ? '🎁' : sub.state === 'active' ? '✅' : sub.state === 'free' ? '♾' : '⛔'} ${SUBL[sub.state]}${sub.days_left > 0 && sub.state !== 'free' ? ` · ${sub.days_left} kun qoldi` : ''}</span>` : '');
const subPriceTxt = () => `${Number(S.me.sub.price).toLocaleString('ru-RU')} so'm / oy`;
function proCard() {
  return `<div class="card pro"><h3>💳 Obuna</h3><p class="small" style="margin:4px 0 0">Mijozlar uchun butunlay bepul. Biznes: birinchi oy bepul, keyin ${subPriceTxt()}.</p></div>`;
}
function subBanner(list) {
  const need = (list || []).filter((b) => b.sub && (b.sub.state === 'expired' || (b.sub.state !== 'free' && b.sub.days_left <= 7)));
  return need.map((b) => `<div class="card" style="border:1px solid var(--${b.sub.state === 'expired' ? 'bad' : 'warn'})"><b>${b.sub.state === 'expired' ? '⛔ Obunangiz tugagan — biznes mijozlarga ko‘rinmaydi' : `⏳ Obunangiz tugashiga ${b.sub.days_left} kun qoldi`}</b><div class="small muted">${esc(b.name)}</div><button class="btn sm" style="margin-top:10px" data-a="subSheet" data-id="${b.id}">💳 Obunani yangilash</button></div>`).join('');
}
/* ---------- Biznes egasi ---------- */
V.o_today = async ({ bizId, date } = {}) => {
  const list = await api('GET', '/owner/businesses');
  S.owned = list;
  if (!list.length) { app.innerHTML = `<h1>📋 Bronlar</h1>${empty('🏢', "Siz hali biznes qo'shmagansiz.")}<button class="btn block" data-a="newBiz">➕ Biznes qo'shish</button>`; return; }
  const b = list.find((x) => x.id === bizId) || list[0];
  date = date || S.today;
  const [rows, pend] = await Promise.all([api('GET', `/owner/businesses/${b.id}/bookings?date=${date}`), api('GET', '/owner/pending')]);
  S.pending = pend.length; drawTabs();
  const now = Math.floor(Date.now() / 1000);
  const who = (r) => esc([r.first_name, r.last_name].filter(Boolean).join(' ')) + (r.username ? ` <a href="https://t.me/${esc(r.username)}" target="_blank" rel="noopener">@${esc(r.username)}</a>` : '');
  const btns = (r) => {
    const a = (st, t, cls) => `<button class="btn ${cls} sm" data-a="ostatus" data-id="${r.id}" data-s="${st}">${t}</button>`;
    if (r.status === 'pending') return a('confirmed', '✅ Tasdiqlash', 'ok') + a('cancelled', '❌ Rad etish', 'danger');
    if (r.status === 'confirmed') return (r.start_ts <= now ? a('completed', '✅ Keldi', 'ok') + a('no_show', '🚫 Kelmadi', 'danger') : '') + a('cancelled', 'Bekor', 'danger');
    return '';
  };
  const p = dayParts(date);
  app.innerHTML = `<h1>📋 Bronlar</h1>${subBanner(list)}
  ${list.length > 1 ? `<select data-a="obiz">${list.map((x) => `<option value="${x.id}" ${x.id === b.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select><div style="height:10px"></div>` : ''}
  ${pend.length ? `<div class="card" style="border:1px solid var(--warn)">⏳ <b>${pend.length} ta</b> bron tasdiqlashni kutmoqda</div>` : ''}
  <div class="row between card"><button class="btn ghost sm" data-a="odate" data-d="${addDay(date, -1)}">‹</button><div style="text-align:center"><b>${p.n}.${p2(p.m)}</b> · ${DAYS[(new Date(date + 'T12:00:00Z').getUTCDay() + 6) % 7]}${date === S.today ? ' <span class="badge">Bugun</span>' : ''}</div><button class="btn ghost sm" data-a="odate" data-d="${addDay(date, 1)}">›</button></div>
  ${rows.map((r) => `<div class="card ticket"><div class="bar2 ${r.status}"></div><div class="in"><div class="row between"><b class="bigtime">${hhmm(r.start_ts)}<span class="small muted" style="font-weight:500"> – ${hhmm(r.end_ts)}</span></b><span class="st ${r.status}">${ST[r.status]}</span></div>
    <div style="margin-top:4px">✂️ ${esc(r.service_name)} · ${money(r.price)}</div><div>👤 ${who(r)}${r.phone ? ` · <a href="tel:${esc(r.phone.replace(/[^\d+]/g, ''))}">${esc(r.phone)}</a>` : ''}</div>
    ${r.no_shows ? `<div class="small" style="color:var(--bad)">⚠️ Mijoz ${r.no_shows} marta kelmagan</div>` : ''}${r.note ? `<div class="small muted">💬 ${esc(r.note)}</div>` : ''}
    <div class="row wrap" style="margin-top:10px;gap:8px">${btns(r)}</div></div></div>`).join('') || empty('🗓', "Bu kunga bronlar yo'q")}`;
  S.cur.params = { bizId: b.id, date };
};

V.o_biz = async () => {
  const list = await api('GET', '/owner/businesses');
  app.innerHTML = `<h1>🏢 Biznesim</h1>${subBanner(list)}${proCard()}<div class="card clickable row between" data-a="ledger"><b>💰 To'lovlar va hisob</b><span class="muted">›</span></div>${list.map((b) => `<div class="card clickable" data-a="editBiz" data-id="${b.id}"><div class="row"><div class="avatar" ${gs(b.category_id)}>${esc(b.emoji || b.cat_emoji)}</div><div class="grow"><h3>${esc(b.name)}</h3><div class="small muted">${esc(b.cat_name)} · ${b.is_active ? 'Faol' : "O'chirilgan"}${b.is_blocked ? ' · 🚫 Bloklangan' : ''}</div><div class="small" style="margin:2px 0">${subTag(b.sub)}</div><div class="small">${stars(b.rating)} <span class="muted">(${b.rating_count})</span> ${b.promoted ? '<span class="badge">Reklama</span>' : ''}${b.pending_count ? ` <span class="st pending">${b.pending_count} kutmoqda</span>` : ''}</div></div>›</div></div>`).join('') || empty('🏢', "Biznes yo'q")}
  <button class="btn block" data-a="newBiz">➕ Yangi biznes qo'shish</button>`;
};

function hoursForm(hours, kind, id) {
  return `<form data-form="hours" data-kind="${kind}" data-id="${id}"><div class="hrow small muted"><span></span><span>Ochilish</span><span>Yopilish</span><span>Tanaffus</span><span></span><span>Dam</span></div>
  ${hours.map((h) => `<div class="hrow"><b>${DS[h.weekday]}</b><input type="time" name="open${h.weekday}" value="${h.open}"><input type="time" name="close${h.weekday}" value="${h.close}"><input type="time" name="bs${h.weekday}" value="${h.break_start || ''}"><input type="time" name="be${h.weekday}" value="${h.break_end || ''}"><input type="checkbox" name="off${h.weekday}" ${h.is_off ? 'checked' : ''} style="justify-self:center"></div>`).join('')}
  <button class="btn block" style="margin-top:10px">💾 Saqlash</button></form>`;
}
function bizForm(b = {}, cats = S.cats) {
  const o = (v, t, cur) => `<option value="${v}" ${String(cur) === String(v) ? 'selected' : ''}>${t}</option>`;
  const pro = S.me.pro;
  return `<form data-form="bizSave" data-id="${b.id || ''}">
  <input type="hidden" name="lat" value="${b.lat ?? ''}"><input type="hidden" name="lng" value="${b.lng ?? ''}">
  <div class="grid2"><div><label>Belgi (emoji)</label><input name="emoji" value="${esc(b.emoji)}" maxlength="4" placeholder="💈"></div>
  <div><label>Kategoriya</label><select name="category_id">${cats.map((c) => o(c.id, `${c.emoji} ${c.name}`, b.category_id)).join('')}</select></div></div>
  <label>Biznes nomi *</label><input name="name" value="${esc(b.name)}" required minlength="2" maxlength="60">
  <label>Tavsif</label><textarea name="description" maxlength="600">${esc(b.description)}</textarea>
  <label>Manzil</label><input name="address" value="${esc(b.address)}" maxlength="200">
  <button type="button" class="btn ghost sm" data-a="setLoc" style="margin-top:8px"><span id="locTxt">${b.lat != null ? '📍 Joylashuv belgilangan ✓ (yangilash)' : '📍 Joriy joylashuvni belgilash'}</span></button>
  <div class="grid2"><div><label>Shahar</label><input name="city" value="${esc(b.city)}" maxlength="60"></div><div><label>Telefon</label><input name="phone" value="${esc(b.phone)}" maxlength="20" inputmode="tel"></div></div>
  <div class="grid2"><div><label>Vaqt qadami</label><select name="slot_step">${[10, 15, 20, 30, 45, 60].map((n) => o(n, n + ' daq', b.slot_step || 30)).join('')}</select></div>
  <div><label>Ish joylari (ustasiz)</label><input type="number" name="capacity" min="1" max="50" value="${b.capacity || 1}"></div></div>
  <div class="grid2"><div><label>Eng kam oldindan (daq)</label><input type="number" name="min_notice_min" min="0" max="2880" value="${b.min_notice_min ?? 30}"></div><div><label>Necha kun oldinga</label><input type="number" name="max_days_ahead" min="1" max="90" value="${b.max_days_ahead || 30}"></div></div>
  <label>Mijoz bekor qila olish muddati (boshlanishidan necha daq oldin)</label><input type="number" name="cancel_before_min" min="0" max="2880" value="${b.cancel_before_min ?? 60}">
  <label>Qayta bron eslatmasi (kunlar, 0 = o'chiq)</label><input type="number" name="rebook_days" min="0" max="365" value="${b.rebook_days ?? 28}">
  <label class="switch"><span>Bronlarni avtomatik tasdiqlash</span><input type="checkbox" name="auto_confirm" ${b.auto_confirm !== 0 ? 'checked' : ''}></label>
  ${b.id ? `<label class="switch"><span>Mijozlarga ko'rinsin</span><input type="checkbox" name="is_active" ${b.is_active ? 'checked' : ''}></label>` : ''}
  <h3 style="margin-top:18px">👑 Aksiya, sodiqlik, depozit ${pro ? '' : '<span class="badge">PRO</span>'}</h3>
  ${pro ? `<label>Aksiya nomi</label><input name="promo_title" value="${esc(b.promo_title)}" maxlength="60" placeholder="Qishki chegirma">
  <div class="grid2"><div><label>Chegirma (%)</label><input type="number" name="promo_percent" min="0" max="90" value="${b.promo_percent || 0}"></div><div><label>Tugash sanasi</label><input type="date" name="promo_until" value="${b.promo_until ? new Date((b.promo_until - 1 + S.tz * 60) * 1000).toISOString().slice(0, 10) : ''}"></div></div>
  <label class="switch"><span>Faqat birinchi tashrif uchun</span><input type="checkbox" name="promo_first_only" ${b.promo_first_only ? 'checked' : ''}></label>
  <label>Sodiqlik: har necha tashrif bepul (0 = o'chiq)</label><input type="number" name="loyalty_every" min="0" max="30" value="${b.loyalty_every || 0}">
  <label>Depozit (%, 0 = o'chiq)${S.me.payments ? '' : ' — to\'lov tizimi sozlanmagan'}</label><input type="number" name="deposit_percent" min="0" max="100" value="${b.deposit_percent || 0}"><p class="small muted">100% = to'liq oldindan to'lov</p>`
  : `<p class="small muted">Chegirmalar, "har 5-tashrif bepul" dasturi va bron depoziti Pro obunada ochiladi.</p><button type="button" class="btn ghost sm" data-a="proSheet">👑 Pro'ga o'tish</button>`}
  <button class="btn block" style="margin-top:16px">💾 Saqlash</button></form>`;
}
V.o_new = async () => { if (!S.cats.length) S.cats = await api('GET', '/categories'); app.innerHTML = `${backBtn()}<h1>➕ Yangi biznes</h1><div class="card">${bizForm()}</div><p class="small muted">Saqlagandan keyin xizmatlar va ish vaqtini qo'shing — shundan so'ng biznes mijozlarga ko'rinadi.</p>`; };

V.o_edit = async ({ id }) => {
  if (!S.cats.length) S.cats = await api('GET', '/categories');
  const [f, me, pend] = await Promise.all([api('GET', `/owner/businesses/${id}/full`), api('GET', '/me'), api('GET', '/owner/cpackages')]);
  S.me = me;
  const b = f.business; S.edit = f;
  const hasSvc = f.services.length;
  app.innerHTML = `${backBtn()}<h1>${esc(b.emoji)} ${esc(b.name)}${b.verified ? ' <span class="vf">✓</span>' : ''}</h1>
  <div class="card row between wrap"><div><b>💳 Obuna</b><div style="margin-top:4px">${subTag(b.sub)}</div></div><button class="btn sm" data-a="subSheet" data-id="${b.id}">${b.sub.state === 'expired' ? 'To\'lash' : 'Uzaytirish'}</button></div>
  ${!hasSvc ? '<div class="card" style="border:1px solid var(--warn)">⚠️ Xizmat qo\'shilmaguncha biznes mijozlarga ko\'rinmaydi.</div>' : ''}
  <details open><summary>✂️ Xizmatlar (${f.services.length})</summary><div>${f.services.map((s) => `<div class="svc" style="padding:8px 0"><div class="grow"><b>${esc(s.name)}</b><div class="small muted">⏱ ${s.duration_min} daq · ${money(s.price)}</div></div><button class="btn ghost sm" data-a="svcEdit" data-id="${s.id}">✏️</button><button class="btn danger sm" data-a="svcDel" data-id="${s.id}">🗑</button></div>`).join('')}<button class="btn block" style="margin-top:10px" data-a="svcEdit" data-id="0">➕ Xizmat qo'shish</button></div></details>
  <details><summary>👤 Ustalar (${f.staff.length})</summary><div><p class="small muted" style="margin-top:0">Ustalar qo'shilsa, mijoz ustani tanlaydi va har birining alohida jadvali bo'ladi. ${me.pro ? '' : `Bepul tarifda ${me.limits.freeStaff} tagacha.`}</p>
  ${f.staff.map((s) => `<div class="svc" style="padding:8px 0"><div class="avatar" style="width:44px;height:44px;font-size:22px;--g:linear-gradient(135deg,#5e5ce6,#0a84ff);color:#fff">${esc(s.emoji || (s.name[0] || '?').toUpperCase())}</div><div class="grow"><b>${esc(s.name)}</b><div class="small muted">${esc(s.role)}</div></div><button class="btn ghost sm" data-a="staffHours" data-id="${s.id}">🕒</button><button class="btn ghost sm" data-a="staffEdit" data-id="${s.id}">✏️</button><button class="btn danger sm" data-a="staffDel" data-id="${s.id}">🗑</button></div>`).join('')}
  <button class="btn block" style="margin-top:10px" data-a="staffEdit" data-id="0">➕ Usta qo'shish</button></div></details>
  <details><summary>📷 Rasmlar (${f.photos.length})</summary><div><p class="small muted" style="margin-top:0">Birinchi rasm muqova bo'ladi. ${me.pro ? '' : `Bepul tarifda ${me.limits.freePhotos} tagacha.`}</p>
  <div class="phgrid">${f.photos.map((p, i) => `<div class="ph"><img src="${photoUrl(p.file)}" alt=""><div class="row" style="gap:4px;margin-top:4px">${i ? `<button class="btn ghost sm" style="flex:1;padding:6px" data-a="phCover" data-id="${p.id}">⭐</button>` : '<span class="small muted" style="flex:1;text-align:center">Muqova</span>'}<button class="btn danger sm" style="padding:6px" data-a="phDel" data-id="${p.id}">🗑</button></div></div>`).join('')}</div>
  <input type="file" id="phIn" accept="image/jpeg,image/png,image/webp" hidden multiple><button class="btn block" style="margin-top:10px" data-a="phAdd" data-id="${b.id}">➕ Rasm qo'shish</button></div></details>
  <details><summary>🎟 Abonementlar (${f.packages.length})${pend.length ? ` · <span class="st pending">${pend.length} kutmoqda</span>` : ''}</summary><div><p class="small muted" style="margin-top:0">Bir necha tashrifni oldindan sotish — mijozlar doimiy qaytadi. Sovg'a sertifikati sifatida ham sotiladi.</p>
  ${pend.map((x) => `<div class="card" style="border-color:var(--warn)"><b>${esc(x.name)}</b> — ${money(x.price)}${x.gift ? ' 🎁' : ''}<div class="small muted">${esc(x.first_name)}${x.username ? ' @' + esc(x.username) : ''} · ${esc(x.biz_name)}</div><button class="btn ok sm" style="margin-top:8px" data-a="cpAct" data-id="${x.id}">✅ To'lov olindi — faollashtirish</button></div>`).join('')}
  ${f.packages.map((p) => `<div class="svc" style="padding:8px 0"><div class="grow"><b>${esc(p.name)}</b><div class="small muted">${p.visits} ta · ${p.valid_days} kun · ${money(p.price)}</div></div><button class="btn danger sm" data-a="pkgDel" data-id="${p.id}">🗑</button></div>`).join('')}
  <button class="btn block" style="margin-top:10px" data-a="pkgAdd">➕ Abonement qo'shish</button></div></details>
  <details><summary>🕒 Ish vaqti</summary><div>${hoursForm(f.hours, 'biz', b.id)}</div></details>
  <details><summary>🏖 Dam olish kunlari (${f.closed.length})</summary><div><p class="small muted" style="margin-top:0">Bayram yoki ta'til kunlarini yoping — shu kuni bron qabul qilinmaydi.</p>${f.closed.map((d) => `<div class="row between" style="padding:6px 0"><b>${d.split('-').reverse().join('.')}</b><button class="btn danger sm" data-a="closedDel" data-d="${d}">Olib tashlash</button></div>`).join('')}
  <form data-form="closed" class="row" style="margin-top:8px"><input type="date" name="date" min="${S.today}" required><button class="btn sm">Yopish</button></form></div></details>
  <details><summary>⚙️ Biznes ma'lumotlari va Pro imkoniyatlar</summary><div>${bizForm(b)}<button class="btn danger block" style="margin-top:10px" data-a="bizDel" data-id="${b.id}">🗑 Biznesni o'chirish</button></div></details>
  <details><summary>⭐ Sharhlar (${f.reviews.length})</summary><div>${f.reviews.map((r) => `<div style="padding:8px 0;border-bottom:.5px solid var(--sep)"><div class="row between"><b>${esc(r.first_name)}</b><span class="rating">${'★'.repeat(r.rating)}</span></div>${r.comment ? `<div>${esc(r.comment)}</div>` : ''}${r.reply ? `<div class="small muted">↳ ${esc(r.reply)}</div>` : ''}<button class="btn ghost sm" data-a="reply" data-id="${r.id}">${r.reply ? "Javobni o'zgartirish" : '💬 Javob yozish'}</button></div>`).join('') || '<div class="muted">Sharhlar yo\'q</div>'}</div></details>
  <details><summary>🚀 Reklama ${b.promoted ? '(faol)' : ''}</summary><div><p class="small muted" style="margin-top:0">Reklama biznesingizni kategoriya va bosh sahifada <b>eng tepada</b> «Reklama» belgisi bilan ko'rsatadi. To'lov Telegram Stars orqali.</p>
  ${b.promoted ? `<p>✅ Faol: <b>${dmy(b.promoted_until)}</b> gacha</p>` : ''}${me.user.bonus_days ? `<div class="plan best"><div><b>🎁 Bonus kunlar: ${me.user.bonus_days}</b><div class="small muted">Taklif uchun berilgan</div></div><button class="btn sm" data-a="useBonus" data-id="${b.id}" data-d="${me.user.bonus_days}">Ishlatish</button></div>` : ''}
  ${S.plans.map((p) => `<div class="plan"><div><b>${p.days} kun</b><div class="small muted">${p.stars} ⭐ Stars</div></div><button class="btn sm" data-a="promo" data-id="${b.id}" data-plan="${p.id}">Sotib olish</button></div>`).join('')}</div></details>
  <details><summary>✅ Tasdiqlangan belgi</summary><div><p class="small muted" style="margin-top:0">Tasdiqlangan bizneslar «✓» belgisi bilan ko'rinadi va mijozlar ishonchi oshadi. Admin tekshiradi.</p>${b.verified ? '<p>✅ Biznesingiz tasdiqlangan</p>' : b.verify_requested ? '<p>⏳ So\'rov yuborilgan, admin ko\'rib chiqadi</p>' : `<button class="btn ghost block" data-a="verifyReq" data-id="${b.id}">So'rov yuborish</button>`}</div></details>
  <div class="card small muted">🔗 Havola: <code>t.me/${esc(S.me.bot)}?start=biz_${b.id}</code></div>`;
};

V.o_stats = async ({ bizId } = {}) => {
  const list = await api('GET', '/owner/businesses'); S.owned = list;
  if (!list.length) { app.innerHTML = `<h1>📊 Statistika</h1>${empty('📊', 'Avval biznes qo\'shing')}`; return; }
  const b = list.find((x) => x.id === bizId) || list[0];
  const s = await api('GET', `/owner/businesses/${b.id}/stats`);
  const max = Math.max(1, ...s.days.map((d) => d.count));
  app.innerHTML = `<h1>📊 Statistika</h1>${list.length > 1 ? `<select data-a="sbiz">${list.map((x) => `<option value="${x.id}" ${x.id === b.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select><div style="height:10px"></div>` : ''}
  <div class="grid2" style="margin-bottom:10px"><div class="kpi b"><b>${s.today}</b><span>Bugungi bronlar</span></div><div class="kpi"><b>${s.upcoming}</b><span>Kelgusi bronlar</span></div>
  <div class="kpi"><b>${s.completed30}</b><span>Xizmat ko'rsatildi (30 kun)</span></div><div class="kpi g"><b style="font-size:21px">${s.revenue30 ? money(s.revenue30) : "0 so'm"}</b><span>Daromad (30 kun)</span></div>
  <div class="kpi"><b>${s.rating ? '★ ' + s.rating : '—'}</b><span>${s.rating_count} ta baho</span></div><div class="kpi"><b>${s.noShow30}</b><span>Kelmaganlar (30 kun)</span></div></div>
  <div class="card"><h3>So'nggi 7 kun</h3><div class="spark" style="margin-top:22px">${s.days.map((d) => `<div style="height:${(d.count / max) * 100}%"><small>${d.count}</small></div>`).join('')}</div><div class="spark" style="height:auto;margin-top:4px">${s.days.map((d) => `<span class="small muted" style="flex:1;text-align:center">${DS[(new Date(d.date + 'T12:00:00Z').getUTCDay() + 6) % 7]}</span>`).join('')}</div></div>
  <div class="card"><h3>🔝 Mashhur xizmatlar</h3>${s.top_services.map((t) => `<div class="row between" style="padding:4px 0"><span>${esc(t.name)}</span><b>${t.c}</b></div>`).join('') || '<div class="muted small">Hali ma\'lumot yo\'q</div>'}<div class="small muted" style="margin-top:6px">Noyob mijozlar: ${s.unique_clients}</div></div>`;
  S.cur.params = { bizId: b.id };
};

/* ---------- Admin ---------- */
V.admin = async ({ q = '' } = {}) => {
  const [st, list, reps, fin] = await Promise.all([api('GET', '/admin/stats'), api('GET', '/admin/businesses?q=' + encodeURIComponent(q)), api('GET', '/admin/reports'), api('GET', '/admin/finance')]);
  const so = (n) => `${Number(n).toLocaleString('ru-RU')} so'm`;
  app.innerHTML = `${backBtn()}<h1>🛡 Admin</h1><div class="grid2" style="margin-bottom:10px">${[['👤', st.users, 'Foydalanuvchi'], ['🏢', st.businesses, 'Biznes'], ['📅', st.bookings, 'Bron'], ['🆕', st.bookings_today, 'Bugungi bron'], ['🚀', st.promoted, 'Reklamadagi'], ['⭐', st.stars, 'Stars tushum']].map(([e, n, t]) => `<div class="kpi"><b>${e} ${n}</b><span>${t}</span></div>`).join('')}</div>
  <h2>💰 Moliya</h2><div class="grid2" style="margin-bottom:10px"><div class="kpi g"><b>${so(fin.fees)}</b><span>Komissiya (${fin.commission}%)</span></div><div class="kpi"><b>${so(fin.owed)}</b><span>Bizneslarga to'lanishi kerak</span></div></div>
  ${fin.businesses.filter((x) => x.balance > 0).map((x) => `<div class="card row between"><div><b>${esc(x.name)}</b><div class="small muted">Qoldiq: ${so(x.balance)}</div></div><button class="btn sm" data-a="aPayout" data-id="${x.id}" data-b="${x.balance}">To'lov o'tkazildi</button></div>`).join('')}
  ${reps.length ? `<h2>🚩 Shikoyatlar (${reps.length})</h2>${reps.map((r) => `<div class="card"><b>${r.target_type === 'business' ? '🏢 ' + esc(r.target?.name || '#' + r.target_id) : '⭐ Sharh: ' + esc(r.target?.comment || (r.target ? r.target.rating + '★' : '—'))}</b><div class="small muted">${esc(r.reason)}</div>
  <div class="row wrap" style="margin-top:8px;gap:8px"><button class="btn ghost sm" data-a="aRep" data-id="${r.id}" data-x="dismiss">Rad etish</button>${r.target_type === 'review' ? `<button class="btn danger sm" data-a="aRep" data-id="${r.id}" data-x="hide_review">Sharhni yashirish</button>` : `<button class="btn danger sm" data-a="aRep" data-id="${r.id}" data-x="block_business">Bloklash</button>`}</div></div>`).join('')}` : ''}
  <h2>🏢 Bizneslar</h2><form class="search" data-form="adminSearch"><input name="q" value="${esc(q)}" placeholder="Biznes nomi"></form>
  ${list.map((b) => `<div class="card"><div class="row between"><b>${esc(b.emoji)} ${esc(b.name)}${b.verified ? ' <span class="vf">✓</span>' : ''}</b><span class="small muted">#${b.id} · egasi ${b.owner_id}</span></div><div class="small muted">${esc(b.city)} · ${b.rating_count} baho${b.is_blocked ? ' · 🚫 bloklangan' : ''}${b.promoted_until * 1000 > Date.now() ? ' · 🚀 reklama' : ''}${b.verify_requested ? ' · ⏳ tasdiqlash so\'raldi' : ''}</div>
  <div class="row wrap" style="margin-top:8px;gap:8px"><button class="btn ${b.is_blocked ? 'ok' : 'danger'} sm" data-a="aBlock" data-id="${b.id}" data-v="${b.is_blocked ? 0 : 1}">${b.is_blocked ? 'Blokdan chiqarish' : 'Bloklash'}</button><button class="btn ghost sm" data-a="aVerify" data-id="${b.id}" data-v="${b.verified ? 0 : 1}">${b.verified ? '✓ Olib tashlash' : '✓ Tasdiqlash'}</button><button class="btn ghost sm" data-a="aPromo" data-id="${b.id}">🚀 Reklama</button><button class="btn ghost sm" data-a="aPro" data-id="${b.owner_id}">👑 Pro berish</button><button class="btn danger sm" data-a="aUser" data-id="${b.owner_id}">Egasini bloklash</button></div></div>`).join('') || empty('🔎', 'Topilmadi')}`;
};

/* ---------- Harakatlar ---------- */
const A = {
  tab: ({ id }) => { S.stack = []; S.tab = id; show(id); },
  back, reload: () => show(S.cur.view, S.cur.params),
  cat: ({ id }) => push('list', { category: id }),
  allcats: (_d, el) => { document.querySelectorAll('#cats [data-more]').forEach((x) => { x.hidden = false; }); el.remove(); },
  lang: guard(async ({ l }) => {
    const u = S.me.user;
    await api('PUT', '/me', { phone: u.phone || '', city: u.city || '', lang: l });
    setLang(l); u.lang = l; tabsEl.dataset.mode = '';
    S.cats = await api('GET', '/categories');
    haptic(); show('profile');
  }),
  shareRef: () => { const url = `https://t.me/${S.me.bot}?start=ref_${S.me.user.id}`; const text = "Navbat — onlayn bron ilovasi 📅"; if (tg) tg.openTelegramLink(`https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text)}`); else navigator.clipboard?.writeText(url).then(() => toast('Havola nusxalandi')); },
  copyRef: ({ l }) => { navigator.clipboard?.writeText(l).then(() => toast('Havola nusxalandi')); },
  proSheet: () => A.subSheet({ id: String((S.edit && S.edit.business && S.edit.business.id) || (S.owned && S.owned[0] && S.owned[0].id) || '') }),
  subSheet: guard(async ({ id }) => {
    const list = await api('GET', '/owner/businesses'); S.owned = list;
    const b = list.find((x) => x.id === Number(id)) || list[0];
    if (!b) return toast("Avval biznes qo'shing");
    S.me = await api('GET', '/me');
    const sub = b.sub, price = S.me.sub.price, online = S.me.sub.online;
    openSheet(`<h2>💳 Obuna</h2><div class="card"><b>${esc(b.name)}</b><div style="margin-top:6px">${subTag(sub)}</div>${sub.until ? `<div class="small muted" style="margin-top:6px">${dmy(sub.until)} gacha</div>` : ''}</div>
    <div class="card"><b>Obunaga nimalar kiradi</b><div>✅ Mijozlarga ko'rinish va cheksiz bron</div><div>✅ Ustalar, rasmlar, abonementlar</div><div>✅ Aksiya, sodiqlik dasturi, depozit</div><div>✅ Statistika va hisob</div><div>✅ Bot orqali eslatmalar</div><div class="small muted" style="margin-top:8px">Mijozlar uchun Navbat butunlay bepul.</div></div>
    ${online ? [1, 3, 12].map((m) => `<div class="plan"><div><b>${m} oy</b><div class="small muted">${(price * m).toLocaleString('ru-RU')} so'm</div></div><button class="btn sm" data-a="paySub" data-id="${b.id}" data-m="${m}">To'lash</button></div>`).join('')
      : `<div class="card"><b>To'lov</b><p class="small" style="white-space:pre-line">${esc(S.me.sub.instructions || "To'lov usuli uchun administrator bilan bog'laning.")}</p><div class="small muted">Summa: ${price.toLocaleString('ru-RU')} so'm / oy</div>
      ${S.me.support ? `<a class="btn ghost block" style="margin-top:10px" target="_blank" rel="noopener" href="https://t.me/${esc(S.me.support)}">💬 Administratorga yozish</a>` : ''}
      ${b.sub.request ? '<p class="small">⏳ So\'rovingiz adminga yuborilgan. To\'lov tasdiqlangach obuna faollashadi.</p>' : `<button class="btn block" style="margin-top:10px" data-a="subReq" data-id="${b.id}">✅ To'lov qildim</button>`}</div>`}`);
  }),
  paySub: guard(async ({ id, m }) => {
    const { link } = await api('POST', `/owner/businesses/${id}/subscribe`, { months: Number(m) });
    if (tg && tg.openInvoice) tg.openInvoice(link, (st) => { if (st === 'paid') { closeSheet(); confetti(); toast('✅ Obuna faollashtirilmoqda…'); setTimeout(() => A.reload(), 1800); } }); else window.open(link, '_blank');
  }),
  subReq: guard(async ({ id }) => { await api('POST', `/owner/businesses/${id}/sub-request`); closeSheet(); toast("So'rov adminga yuborildi ✅"); A.reload(); }),
  proSheetOld: () => openSheet(`<h2>👑 Navbat Pro</h2><div class="card"><div>✅ Cheksiz ustalar (${S.me.limits.proStaff} tagacha)</div><div>✅ ${S.me.limits.proPhotos} tagacha rasm</div><div>✅ ${S.me.limits.proBusinesses} tagacha biznes</div><div>✅ Aksiya va chegirmalar</div><div>✅ Sodiqlik dasturi («har 5-tashrif bepul»)</div><div>✅ Depozit olish ${S.me.payments ? '' : '(to\'lov tizimi ulangandan keyin)'}</div></div>
    ${S.me.pro_plans.map((p) => `<div class="plan"><div><b>${p.days} kun</b><div class="small muted">${p.stars} ⭐ Stars</div></div><button class="btn sm" data-a="buyPro" data-plan="${p.id}">Sotib olish</button></div>`).join('')}`),
  buyPro: guard(async ({ plan }) => {
    const { link } = await api('POST', '/pro/buy', { plan });
    const done = () => { closeSheet(); toast('👑 Pro faollashtirilmoqda…'); setTimeout(async () => { S.me = await api('GET', '/me'); A.reload(); }, 1800); };
    if (tg && tg.openInvoice) tg.openInvoice(link, (st) => { if (st === 'paid') done(); }); else window.open(link, '_blank');
  }),
  setLoc: guard(async (_d, el) => { const p = await getPos(); const f = el.closest('form'); f.lat.value = p.lat.toFixed(6); f.lng.value = p.lng.toFixed(6); $('#locTxt').textContent = '📍 Joylashuv belgilandi ✓ (saqlashni unutmang)'; haptic(); }),
  pickStaff: ({ id }, el) => { S.bk.staff = Number(id); document.querySelectorAll('#staffChips .chip').forEach((c) => c.classList.toggle('on', c === el)); loadSlots(); },
  waitlist: guard(async () => { await api('POST', '/waitlist', { business_id: S.biz.id, date: S.bk.date }); toast("Rahmat! Bo'sh joy chiqsa xabar beramiz 🔔"); haptic(); }),
  photo: ({ i }) => openSheet(`<div class="viewer">${S.biz.photos.map((p) => `<img src="${photoUrl(p.file)}" alt="">`).join('')}</div>`) || document.querySelector('.viewer')?.children[Number(i)]?.scrollIntoView({ inline: 'center' }),
  report: ({ t, id }) => openSheet(`<h2>🚩 Shikoyat</h2><form data-form="report" data-t="${esc(t)}" data-id="${esc(id)}"><textarea name="reason" minlength="3" maxlength="300" required placeholder="Nima bo'ldi? Qisqacha yozing"></textarea><button class="btn danger block" style="margin-top:12px">Yuborish</button></form>`),
  payDep: guard(async ({ id }) => {
    const { link } = await api('POST', `/bookings/${id}/pay`);
    if (tg && tg.openInvoice) tg.openInvoice(link, (st) => { if (st === 'paid') { toast("✅ To'lov qabul qilindi"); setTimeout(A.reload, 1500); } }); else window.open(link, '_blank');
  }),
  staffEdit: ({ id }) => { const s = S.edit.staff.find((x) => x.id === Number(id)) || {}; openSheet(`<h2>${s.id ? 'Ustani tahrirlash' : 'Yangi usta'}</h2><form data-form="staff" data-id="${s.id || ''}"><label>Ism</label><input name="name" value="${esc(s.name)}" required minlength="2" maxlength="40"><label>Lavozim</label><input name="role" value="${esc(s.role)}" maxlength="40" placeholder="Barber, Stilist, Shifokor…"><label>Belgi (emoji)</label><input name="emoji" value="${esc(s.emoji)}" maxlength="4" placeholder="💇"><button class="btn block" style="margin-top:14px">Saqlash</button></form>`); },
  staffDel: guard(async ({ id }) => { if (!(await ask("Usta o'chirilsinmi?"))) return; await api('DELETE', '/owner/staff/' + id); A.reload(); }),
  staffHours: ({ id }) => { const s = S.edit.staff.find((x) => x.id === Number(id)); openSheet(`<h2>🕒 ${esc(s.name)} — ish vaqti</h2>${hoursForm(s.hours, 'staff', s.id)}`); },
  phAdd: ({ id }) => { const inp = $('#phIn'); inp.onchange = guard(async () => { for (const f of inp.files) await uploadPhoto(Number(id), f); toast('Rasm qo\'shildi ✅'); A.reload(); }); inp.click(); },
  phDel: guard(async ({ id }) => { if (!(await ask("Rasm o'chirilsinmi?"))) return; await api('DELETE', '/owner/photos/' + id); A.reload(); }),
  phCover: guard(async ({ id }) => { await api('POST', `/owner/photos/${id}/cover`); A.reload(); }),
  useBonus: guard(async ({ id, d }) => { await api('POST', `/owner/businesses/${id}/promote-bonus`, { days: Number(d) }); toast('🚀 Reklama faollashtirildi'); A.reload(); }),
  verifyReq: guard(async ({ id }) => { await api('POST', `/owner/businesses/${id}/verify-request`); toast("So'rov yuborildi ✅"); A.reload(); }),
  aRep: guard(async ({ id, x }) => { await api('POST', '/admin/reports/' + id, { action: x }); A.reload(); }),
  aVerify: guard(async ({ id, v }) => { await api('POST', `/admin/businesses/${id}/verify`, { verified: v === '1' }); A.reload(); }),
  aPro: guard(async ({ id }) => { const d = prompt('Necha kun Pro?', '30'); if (!d) return; await api('POST', `/admin/users/${id}/pro`, { days: Number(d) }); toast('Berildi'); }),
  openMap: () => push('map'),
  searchQ: ({ q }) => push('list', { q }),
  nearHome: guard(async () => { S.pos = await getPos(); push('list', { sort: 'near' }); }),
  mapNear: guard(async () => { S.pos = await getPos(); show('map'); }),
  bookNext: () => { const svc = [...S.biz.services].sort((a, b) => a.duration_min - b.duration_min)[0]; bookSheet(svc, ymd(S.biz.next_ts)); },
  toggleSvc: ({ id }, el) => {
    const bk = S.bk, s = S.biz.services.find((x) => x.id === Number(id)), i = bk.svcs.findIndex((x) => x.id === s.id);
    if (i >= 0) { bk.svcs.splice(i, 1); el.classList.remove('on'); } else { if (bk.svcs.length >= 4) return toast("Eng ko'pi bilan 4 ta xizmat"); bk.svcs.push(s); el.classList.add('on'); }
    haptic(); updSum(); loadSlots();
  },
  togglePkg: (_d, el) => { S.bk.pkg = el.checked ? S.biz.my_packages[0].id : 0; updSum(); const dn = $('#depNote'); if (dn) dn.hidden = !!S.bk.pkg; },
  buyPkg: guard(async ({ id, gift }) => {
    const r = await api('POST', `/packages/${id}/buy`, { gift: !!gift });
    if (r.link) { if (tg && tg.openInvoice) tg.openInvoice(r.link, (st) => { if (st === 'paid') { confetti(); toast('✅ To\'lov qabul qilindi'); setTimeout(() => push('packages'), 1500); } }); else window.open(r.link, '_blank'); }
    else { toast("Buyurtma biznesga yuborildi. To'lovni biznesda amalga oshiring, keyin abonement faollashadi."); setTimeout(() => push('packages'), 1800); }
  }),
  myPkgs: () => push('packages'),
  help: () => push('help'),
  ledger: () => push('o_ledger'),
  shareCode: ({ c, n }) => { const url = `https://t.me/${S.me.bot}`; const text = `🎁 Sizga sovg'a: ${n}! Kod: ${c}\nNavbat ilovasida Profil → Abonementlarim → «Kod kiritish»`; if (tg) tg.openTelegramLink(`https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text)}`); else navigator.clipboard?.writeText(text).then(() => toast('Nusxalandi')); },
  rphoto: ({ f }) => openSheet(`<div class="viewer"><img src="${photoUrl(f)}" alt=""></div>`),
  rvph: (_d, el) => { S.rvFile = el.files[0] || null; $('#rvPhName').textContent = S.rvFile ? '✓ ' + S.rvFile.name.slice(0, 24) : ''; },
  mkt: guard(async (_d, el) => { const u = S.me.user; await api('PUT', '/me', { phone: u.phone || '', city: u.city || '', notify_marketing: el.checked }); u.notify_marketing = el.checked ? 1 : 0; toast('Saqlandi ✅'); }),
  pkgAdd: () => openSheet(`<h2>🎟 Yangi abonement</h2><form data-form="pkg"><label>Nomi</label><input name="name" required minlength="2" maxlength="60" placeholder="5 ta soch olish"><div class="grid2"><div><label>Tashriflar soni</label><input type="number" name="visits" min="2" max="100" value="5" required></div><div><label>Amal qilish (kun)</label><input type="number" name="valid_days" min="7" max="730" value="90" required></div></div><label>Narxi (so'm)</label><input type="number" name="price" min="1000" required><button class="btn block" style="margin-top:14px">Saqlash</button></form>`),
  pkgDel: guard(async ({ id }) => { if (!(await ask("Abonement o'chirilsinmi? Sotib olinganlar saqlanadi."))) return; await api('DELETE', '/owner/packages/' + id); A.reload(); }),
  cpAct: guard(async ({ id }) => { await api('POST', `/owner/cpackages/${id}/activate`); toast('🎟 Abonement faollashdi'); A.reload(); }),
  aPayout: guard(async ({ id, b }) => { const a = prompt("Qancha so'm o'tkazildi?", b); if (!a) return; await api('POST', `/admin/businesses/${id}/payout`, { amount: Number(a) }); toast('Yozildi'); A.reload(); }),
  filt: guard(async ({ k }) => { const l = { ...S.list, offset: 0 }; if (k === 'sort:near') { S.pos = await getPos(); l.sort = 'near'; } else if (k === 'open') l.open = l.open ? 0 : 1; else if (k === 'rate') l.minrating = l.minrating ? 0 : 4; else l.sort = k.slice(5); haptic(); show('list', l); }),
  filt_old: ({ k }) => { const l = { ...S.list, offset: 0 }; if (k === 'open') l.open = l.open ? 0 : 1; else if (k === 'rate') l.minrating = l.minrating ? 0 : 4; else l.sort = k.slice(5); haptic(); show('list', l); },
  resch: guard(async ({ id }) => { const r = S.bkRows.find((x) => x.id === Number(id)); S.biz = await api('GET', '/businesses/' + r.business_id); bookSheet({ id: r.service_id, name: r.service_name, price: r.price, duration_min: Math.round((r.end_ts - r.start_ts) / 60) }, null, r.id); }),
  cal: ({ id }) => { const url = gcal(S.bkRows.find((x) => x.id === Number(id))); if (tg) tg.openLink(url); else window.open(url, '_blank'); },
  closedDel: guard(async ({ d }) => { await api('DELETE', `/owner/businesses/${S.edit.business.id}/closed/${d}`); A.reload(); }),
  more: guard(async () => { const l = S.list; l.offset += 20; const rows = await api('GET', '/businesses?' + listQS(l, l.offset)); const btn = $('[data-a=more]'); $('#glist').insertAdjacentHTML('beforeend', rows.map(bizCard).join('')); if (rows.length < 20) btn.remove(); }),
  biz: ({ id }) => push('biz', { id: Number(id) }),
  bizTab: ({ k }) => show('biz', { id: S.biz.id, tab: k }),
  fav: guard(async ({ id }, el, ev) => { ev.stopPropagation(); const r = await api('POST', '/favorites/' + id); haptic(); document.querySelectorAll(`[data-a=fav][data-id="${id}"]`).forEach((b) => { b.textContent = r.fav ? '❤️' : '🤍'; }); if (r.fav) burst(el); if (S.cur.view === 'favs' && !r.fav) A.reload(); }),
  share: ({ id }) => { const url = `https://t.me/${S.me.bot}?start=biz_${id}`; if (tg) tg.openTelegramLink(`https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(S.biz.name + ' — onlayn bron')}`); else navigator.clipboard?.writeText(url).then(() => toast('Havola nusxalandi')); },
  book: ({ id }) => bookSheet(S.biz.services.find((s) => s.id === Number(id))),
  pickDate: ({ d }) => { S.bk.date = d; document.querySelectorAll('.day').forEach((x) => x.classList.toggle('on', x.dataset.d === d)); loadSlots(); },
  pickSlot: ({ ts }, el) => { S.bk.ts = Number(ts); document.querySelectorAll('.slot').forEach((x) => x.classList.toggle('on', x === el)); const b = $('#confirmBtn'); b.disabled = false; b.textContent = `✅ ${hhmm(S.bk.ts)} ga bron qilish`; haptic(); },
  confirmBook: guard(async (_d, el) => {
    el.disabled = true;
    try {
      const bk = S.bk;
      const r = bk.res ? await api('POST', `/bookings/${bk.res}/reschedule`, { ts: bk.ts }) : (await api('POST', '/bookings', { business_id: S.biz.id, service_ids: bk.svcs.map((x) => x.id), ts: bk.ts, note: $('#note').value, staff_id: bk.staff || 0, package_cp_id: bk.pkg || undefined })).booking;
      haptic('medium'); try { tg && tg.HapticFeedback.notificationOccurred('success'); } catch {}
      if (r.status === 'awaiting_payment') {
        S.payBk = r.id;
        openSheet(`<div class="empty" style="padding-bottom:14px"><span class="e">💳</span><h2 style="justify-content:center;margin:0 0 6px">Depozitni to'lang</h2><b style="color:var(--text)">${esc(S.biz.name)}</b><div class="bigtime" style="color:var(--text);margin-top:6px">${hhmm(r.start_ts)} · ${dmy(r.start_ts)}</div><div class="small" style="margin-top:6px">Joy 10 daqiqa ushlab turiladi. Depozit: <b>${money(r.deposit)}</b></div></div><button class="btn hero block" data-a="payNow">💳 To'lash</button>`);
        return;
      }
      confetti();
      openSheet(`<div class="empty" style="padding-bottom:14px"><svg class="check" viewBox="0 0 52 52"><circle cx="26" cy="26" r="25"/><path d="M14 27l8 8 16-17"/></svg><h2 style="justify-content:center;margin:0 0 6px">${r.status === 'confirmed' ? (bk.res ? "Vaqt o'zgartirildi!" : 'Bron tasdiqlandi!') : "So'rov yuborildi"}</h2><b style="color:var(--text)">${esc(S.biz.name)}</b><div class="bigtime" style="color:var(--text);margin-top:6px">${hhmm(r.start_ts)} · ${dmy(r.start_ts)}</div><div class="small" style="margin-top:6px">${r.status === 'confirmed' ? '1 soat oldin eslatma yuboramiz ⏰' : 'Biznes tasdiqlagach xabar beramiz'}</div></div><button class="btn hero block" data-a="goBookings">📅 Bronlarim</button>`);
    } catch (e) { el.disabled = false; throw e; }
  }),
  payNow: guard(async () => {
    const { link } = await api('POST', `/bookings/${S.payBk}/pay`);
    if (tg && tg.openInvoice) tg.openInvoice(link, (st) => { if (st === 'paid') { closeSheet(); toast("✅ To'lov qabul qilindi"); A.goBookings(); } else toast("To'lov bekor qilindi"); }); else window.open(link, '_blank');
  }),
  goBookings: () => { closeSheet(); S.stack = []; S.tab = 'bookings'; show('bookings'); },
  bkTab: ({ k }) => show('bookings', { tab: k }),
  cancelB: guard(async ({ id }) => { if (!(await ask('Bronni bekor qilasizmi?'))) return; await api('POST', `/bookings/${id}/cancel`); toast('Bron bekor qilindi'); A.reload(); }),
  attend: guard(async ({ id, v }) => { const r = await api('POST', `/bookings/${id}/attend`, { came: v === '1' }); await show('bookings', S.cur.params); if (r.came) reviewSheet(Number(id)); }),
  review: ({ id, r }) => reviewSheet(Number(id), Number(r || 0)),
  star: ({ n }) => { S.rv.rating = Number(n); document.querySelectorAll('.stars button').forEach((b) => b.classList.toggle('on', Number(b.dataset.n) <= S.rv.rating)); haptic(); },
  sendReview: guard(async () => { if (!S.rv.rating) return toast('Bahoni tanlang'); await api('POST', `/bookings/${S.rv.id}/review`, { rating: S.rv.rating, comment: $('#comment').value }); if (S.rvFile) { try { await uploadBlob(`/bookings/${S.rv.id}/review-photo`, await resizeJpeg(S.rvFile)); } catch (e) { toast(e.message); } } closeSheet(); toast('Rahmat! Bahoyingiz qabul qilindi ⭐'); if (S.cur.view === 'bookings') A.reload(); }),
  mode: ({ m }) => { S.mode = m; S.stack = []; S.tab = TABS[m][0][0]; show(S.tab); },
  admin: () => push('admin'),
  newBiz: () => push('o_new'),
  editBiz: ({ id }) => push('o_edit', { id: Number(id) }),
  obiz: (_d, el) => show('o_today', { bizId: Number(el.value) }),
  sbiz: (_d, el) => show('o_stats', { bizId: Number(el.value) }),
  odate: ({ d }) => { if (d < S.today) return; show('o_today', { ...S.cur.params, date: d }); },
  ostatus: guard(async ({ id, s }) => { if (['cancelled', 'no_show'].includes(s) && !(await ask('Aniqmi?'))) return; await api('POST', `/owner/bookings/${id}/status`, { status: s }); haptic(); A.reload(); }),
  svcEdit: ({ id }) => {
    const s = S.edit.services.find((x) => x.id === Number(id)) || {};
    openSheet(`<h2 style="margin-top:0">${s.id ? 'Xizmatni tahrirlash' : 'Yangi xizmat'}</h2><form data-form="svc" data-id="${s.id || ''}"><label>Nomi</label><input name="name" value="${esc(s.name)}" required minlength="2" maxlength="80" placeholder="Soch olish">
    <div class="grid2"><div><label>Narxi (so'm)</label><input type="number" name="price" min="0" value="${s.price ?? ''}" required></div><div><label>Davomiyligi (daq)</label><input type="number" name="duration_min" min="5" max="600" value="${s.duration_min || 30}" required></div></div><button class="btn block" style="margin-top:14px">Saqlash</button></form>`);
  },
  svcDel: guard(async ({ id }) => { if (!(await ask("Xizmat o'chirilsinmi?"))) return; await api('DELETE', `/owner/businesses/${S.edit.business.id}/services/${id}`); A.reload(); }),
  bizDel: guard(async ({ id }) => { if (!(await ask("Biznes o'chirilsinmi? Mijozlarga ko'rinmay qoladi."))) return; await api('DELETE', '/owner/businesses/' + id); toast("O'chirildi"); S.stack = []; show('o_biz'); }),
  reply: guard(async ({ id }) => { const r = S.edit.reviews.find((x) => x.id === Number(id)); openSheet(`<h2 style="margin-top:0">Sharhga javob</h2><form data-form="reply" data-id="${id}"><textarea name="reply" maxlength="400" placeholder="Javobingiz">${esc(r.reply)}</textarea><button class="btn block" style="margin-top:12px">Yuborish</button></form>`); }),
  promo: guard(async ({ id, plan }) => {
    const { link } = await api('POST', `/owner/businesses/${id}/promote`, { plan });
    if (tg && tg.openInvoice) tg.openInvoice(link, (st) => { if (st === 'paid') { toast('🚀 Reklama faollashtirilmoqda…'); setTimeout(A.reload, 1500); } });
    else window.open(link, '_blank');
  }),
  aBlock: guard(async ({ id, v }) => { await api('POST', `/admin/businesses/${id}/block`, { blocked: v === '1' }); A.reload(); }),
  aUser: guard(async ({ id }) => { if (!(await ask('Egasini bloklaysizmi?'))) return; await api('POST', `/admin/users/${id}/block`, { blocked: true }); toast('Bloklandi'); }),
  aPromo: guard(async ({ id }) => { const d = prompt('Necha kun reklama?', '7'); if (!d) return; await api('POST', `/admin/businesses/${id}/promo`, { days: Number(d) }); toast('Berildi'); A.reload(); }),
};
document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-a]');
  if (!el || ['SELECT', 'OPTION', 'INPUT'].includes(el.tagName)) return;
  const fn = A[el.dataset.a];
  if (fn) { if (el.dataset.a !== 'fav') e.preventDefault(); fn(el.dataset, el, e); }
});
document.addEventListener('change', (e) => { const el = e.target.closest('select[data-a], input[data-a]'); if (el) A[el.dataset.a](el.dataset, el, e); });

const F = {
  search: ({ q }) => q.trim() && push('list', { q: q.trim() }),
  adminSearch: ({ q }) => show('admin', { q }),
  profile: guard(async (d) => { await api('PUT', '/me', { phone: d.phone, city: d.city }); S.me.user.phone = d.phone; S.me.user.city = d.city; toast('Saqlandi ✅'); }),
  bizSave: guard(async (d, form) => {
    const id = form.dataset.id;
    const body = { ...d, auto_confirm: form.auto_confirm.checked, is_active: form.is_active ? form.is_active.checked : true, promo_first_only: form.promo_first_only ? form.promo_first_only.checked : false };
    if (id) { await api('PUT', '/owner/businesses/' + id, body); toast('Saqlandi ✅'); A.reload(); }
    else { const r = await api('POST', '/owner/businesses', body); toast(r.trial && r.trial.trial ? `🎁 ${r.trial.days} kun bepul davr boshlandi! Endi xizmat qo'shing` : "Biznes yaratildi. Mijozlarga ko'rinishi uchun obunani to'lang"); S.stack.pop(); push('o_edit', { id: r.id }); }
  }),
  svc: guard(async (d, form) => { const id = form.dataset.id; const base = `/owner/businesses/${S.edit.business.id}/services`; await api(id ? 'PUT' : 'POST', id ? `${base}/${id}` : base, d); closeSheet(); A.reload(); }),
  hours: guard(async (_d, form) => {
    const hours = Array.from({ length: 7 }, (_, i) => ({ is_off: form['off' + i].checked, open: form['open' + i].value, close: form['close' + i].value, break_start: form['bs' + i].value || null, break_end: form['be' + i].value || null }));
    await api('PUT', form.dataset.kind === 'staff' ? `/owner/staff/${form.dataset.id}/hours` : `/owner/businesses/${form.dataset.id}/hours`, { hours });
    toast('Ish vaqti saqlandi ✅'); if (form.dataset.kind === 'staff') { closeSheet(); A.reload(); }
  }),
  pkg: guard(async (d) => { await api('POST', `/owner/businesses/${S.edit.business.id}/packages`, d); closeSheet(); A.reload(); }),
  redeem: guard(async (d) => { await api('POST', '/packages/redeem', { code: d.code }); confetti(); toast("🎁 Sovg'a qabul qilindi!"); A.reload(); }),
  staff: guard(async (d, form) => { const id = form.dataset.id; const base = `/owner/businesses/${S.edit.business.id}/staff`; await api(id ? 'PUT' : 'POST', id ? `/owner/staff/${id}` : base, d); closeSheet(); A.reload(); }),
  report: guard(async (d, form) => { await api('POST', '/reports', { type: form.dataset.t, id: Number(form.dataset.id), reason: d.reason }); closeSheet(); toast("Shikoyat yuborildi. Rahmat! 🙏"); }),
  reply: guard(async (d, form) => { await api('POST', `/owner/reviews/${form.dataset.id}/reply`, { reply: d.reply }); closeSheet(); A.reload(); }),
};
document.addEventListener('submit', (e) => {
  const form = e.target.closest('form[data-form]'); if (!form) return;
  e.preventDefault();
  F[form.dataset.form](Object.fromEntries(new FormData(form)), form);
});

/* ---------- Qidiruv takliflari ---------- */
let _sugT = null, _sugN = 0;
document.addEventListener('input', (e) => {
  if (!e.target.matches || !e.target.matches('input[data-sug]')) return;
  clearTimeout(_sugT);
  const v = e.target.value.trim(), n = ++_sugN;
  if (v.length < 2) { const b = $('#sug'); if (b) b.innerHTML = ''; return; }
  _sugT = setTimeout(async () => {
    try {
      const r = await api('GET', '/search/suggest?q=' + encodeURIComponent(v));
      const box = $('#sug'); if (!box || n !== _sugN) return;
      const rows = [
        ...r.categories.map((c) => `<div class="item clickable row" data-a="cat" data-id="${esc(c.id)}"><span class="sg-i" ${gs(c.id)}>${c.emoji}</span><div class="grow"><b>${esc(c.name)}</b><div class="small muted">Kategoriya</div></div></div>`),
        ...r.businesses.map((b) => `<div class="item clickable row" data-a="biz" data-id="${b.id}"><span class="sg-i" style="background:var(--acc-soft)">${esc(b.emoji || b.cat_emoji)}</span><div class="grow"><b>${esc(b.name)}</b><div class="small muted">${esc(b.cat_name)}</div></div></div>`),
        ...r.services.map((x) => `<div class="item clickable row" data-a="searchQ" data-q="${esc(x)}"><span class="sg-i" style="background:var(--acc-soft)">🔎</span><b>${esc(x)}</b></div>`),
        `<div class="item clickable row" data-a="searchQ" data-q="${esc(v)}"><span class="sg-i" style="background:var(--acc-soft)">🔍</span><div class="grow"><b>${esc(v)}</b><div class="small muted">Barcha natijalarni ko'rish</div></div></div>`,
      ];
      box.innerHTML = `<div class="group sugbox">${rows.join('')}</div>`;
    } catch { /* takliflar ixtiyoriy */ }
  }, 220);
});

function pickLang() {
  return new Promise((resolve) => {
    tabsEl.hidden = true;
    app.innerHTML = `<div class="langp" translate="no"><div class="lp-ic">🌐</div><h1>Tilni tanlang</h1><p class="muted">Выберите язык · Choose your language</p>
      ${[['uz', '🇺🇿', "O'zbekcha"], ['ru', '🇷🇺', 'Русский'], ['en', '🇬🇧', 'English']].map(([c, f, n]) => `<button class="lcard" data-lang="${c}"><span>${f}</span><b>${n}</b><i>›</i></button>`).join('')}</div>`;
    reveal();
    app.querySelectorAll('[data-lang]').forEach((b) => { b.onclick = guard(async () => {
      const l = b.dataset.lang;
      await api('PUT', '/me', { phone: S.me.user.phone || '', city: S.me.user.city || '', lang: l });
      setLang(l); S.me.user.lang = l; S.me.user.lang_set = 1; haptic(); resolve();
    }); });
  });
}

/* ---------- Ishga tushirish ---------- */
(async function init() {
  try {
    S.me = await api('GET', '/me');
    setLang(S.me.user.lang); S.langReady = true;
    S.tz = S.me.tz; S.today = S.me.today; S.plans = S.me.plans;
    S.cats = await api('GET', '/categories');
    if (!S.me.user.lang_set) { await pickLang(); S.cats = await api('GET', '/categories'); }
  } catch (e) {
    app.innerHTML = `<div class="empty"><span class="e">🔒</span>${esc(e.message)}<br><br><small>Bu ilova Telegram ichida ochilishi kerak.</small></div>`; return;
  }
  const sp = (tg && tg.initDataUnsafe && tg.initDataUnsafe.start_param) || '';
  const biz = QS.get('biz') || (/^biz_(\d+)$/.exec(sp) || [])[1];
  if (QS.get('owner')) { S.mode = 'owner'; S.tab = 'o_today'; }
  if (QS.get('sub')) { S.mode = 'owner'; S.tab = 'o_biz'; }
  await show(S.mode === 'owner' ? (S.tab === 'o_biz' ? 'o_biz' : 'o_today') : 'home');
  if (biz && S.mode === 'client') push('biz', { id: Number(biz) });
  else if (QS.get('review')) { S.tab = 'bookings'; show('bookings').then(() => reviewSheet(Number(QS.get('review')))); }
  else if (QS.get('admin') && S.me.user.is_admin) push('admin');
  else if (QS.get('packages')) push('packages');
  else if (QS.get('sub')) A.subSheet({ id: '' });
})();
