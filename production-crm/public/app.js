/* Ishlab chiqarish CRM — Telegram Mini App (premium UI) */
(() => {
  const tg = window.Telegram?.WebApp;
  tg?.ready();
  tg?.expand();
  try { tg?.disableVerticalSwipes?.(); } catch (_) {}
  try { tg?.setHeaderColor?.('#0b1220'); tg?.setBackgroundColor?.('#0b1220'); } catch (_) {}
  if (tg?.colorScheme === 'dark') document.documentElement.dataset.theme = 'dark';

  // ---------------- Icons (chiziqli, Lucide uslubida) ----------------
  const P = {
    in: 'M12 3v13M6 10l6 6 6-6M5 21h14',
    out: 'M12 21V8M6 14l6-6 6 6M5 3h14',
    factory: 'M2 20a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V8l-7 5V8l-7 5V4a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2ZM17 18h1M12 18h1M7 18h1',
    box: 'M11 21.73a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73zM12 22V12M3.3 7l8.7 5 8.7-5M7.5 4.27l9 5.15',
    chart: 'M3 3v18h18M18 17V9M13 17V5M8 17v-3',
    grid: 'M3 3h7v7H3zM14 3h7v7h-7zM14 14h7v7h-7zM3 14h7v7H3z',
    home: 'M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z',
    bell: 'M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10.3 21a1.94 1.94 0 0 0 3.4 0',
    spark: 'M9.94 15.5A2 2 0 0 0 8.5 14.06l-6.13-1.58a.5.5 0 0 1 0-.96L8.5 9.94A2 2 0 0 0 9.94 8.5l1.58-6.13a.5.5 0 0 1 .96 0L14.06 8.5A2 2 0 0 0 15.5 9.94l6.13 1.58a.5.5 0 0 1 0 .96L15.5 14.06a2 2 0 0 0-1.44 1.44l-1.58 6.13a.5.5 0 0 1-.96 0zM20 3v4M22 5h-4',
    users: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M5 7a4 4 0 1 0 8 0a4 4 0 1 0-8 0M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75',
    user: 'M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2M8 7a4 4 0 1 0 8 0a4 4 0 1 0-8 0',
    receipt: 'M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1ZM16 8h-6M16 12h-6M13 16h-3',
    sliders: 'M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6',
    history: 'M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8M3 3v5h5M12 7v5l4 2',
    search: 'M3 11a8 8 0 1 0 16 0a8 8 0 1 0-16 0M21 21l-4.3-4.3',
    plus: 'M12 5v14M5 12h14',
    x: 'M18 6 6 18M6 6l12 12',
    check: 'M20 6 9 17l-5-5',
    trash: 'M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2',
    right: 'M9 18l6-6-6-6',
    left: 'M15 18l-6-6 6-6',
    undo: 'M9 14 4 9l5-5M4 9h10.5a5.5 5.5 0 0 1 0 11H11',
    count: 'M9 2h6v4H9zM16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2M9 14l2 2 4-4',
    truck: 'M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2M15 18H9M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.62l-3.48-4.35A1 1 0 0 0 17.52 8H14M5 18a2 2 0 1 0 4 0a2 2 0 1 0-4 0M15 18a2 2 0 1 0 4 0a2 2 0 1 0-4 0',
    trend: 'M22 7 13.5 15.5 8.5 10.5 2 17M16 7h6v6',
    alert: 'M21.73 18l-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3M12 9v4M12 17h.01',
    send: 'M22 2 11 13M22 2l-7 20-4-9-9-4Z',
    edit: 'M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z',
    wallet: 'M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4',
    flask: 'M9 3h6M10 9V3M14 9V3M14 9l5.5 9.5A2 2 0 0 1 17.8 21H6.2a2 2 0 0 1-1.7-3L10 9M7 15h10',
    sheet: 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6M8 13h2M14 13h2M8 17h2M14 17h2',
    cal: 'M8 2v4M16 2v4M3 10h18M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z',
    del: 'M20 5H9l-7 7 7 7h11a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2ZM18 9l-6 6M12 9l6 6',
    list: 'M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01',
    clock: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM12 6v6l4 2',
    layers: 'M12 2 2 7l10 5 10-5-10-5ZM2 17l10 5 10-5M2 12l10 5 10-5',
    shield: 'M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z',
    msg: 'M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z',
  };
  const ic = (n, cls = '') => `<svg class="i ${cls}" viewBox="0 0 24 24"><path d="${P[n] || ''}"/></svg>`;

  const $ = (s, r = document) => r.querySelector(s);
  const S = {
    me: null, settings: {}, view: 'today', last: 0, unread: 0, mats: [], partners: [],
    stockKind: 'raw', stockFilter: 'all', stockQ: '', salesTab: 'orders', repFrom: today(), repTo: today(), repMode: 'cards', repCustom: false,
    histEntity: '', sheetOpen: false, dirty: false, ai: [], aiBusy: false,
  };

  // ---------------- helpers ----------------
  function today(offset = 0) { return new Date(Date.now() + 5 * 3600e3 + offset * 86400e3).toISOString().slice(0, 10); }
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  function fmt(n, d = 0) {
    const v = Number(n || 0);
    const [i, f] = Math.abs(v).toFixed(d).split('.');
    return (v < 0 ? '−' : '') + i.replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + (f && Number(f) ? ',' + f.replace(/0+$/, '') : '');
  }
  const q2 = (n) => fmt(n, 2);
  const short = (n) => {
    const a = Math.abs(n);
    if (a >= 1e9) return fmt(n / 1e9, 2) + ' mlrd';
    if (a >= 1e6) return fmt(n / 1e6, 1) + ' mln';
    if (a >= 1e4) return fmt(n / 1e3, 0) + ' ming';
    return fmt(n);
  };
  const dmy = (d) => String(d || '').split('-').reverse().join('.');
  const UNIT = { kg: 'kg', sht: 'dona', l: 'litr', m: 'metr', qop: 'qop', t: 'tonna' };
  const u = (x) => UNIT[x] || x || '';
  const MOVE = { opening: 'Boshida bor edi', in: 'Keldi', out: 'Ishlatildi', return: 'Qaytib keldi', adjust: "Sanab to'g'rilandi", prod_in: 'Ishlab chiqarildi', prod_out: 'Ishlab chiqarishga ketdi', sale: 'Sotildi' };
  const MOVE_UI = { opening: ['layers', 'gray'], in: ['in', 'green'], out: ['out', 'red'], return: ['undo', 'amber'], adjust: ['count', 'violet'], prod_in: ['factory', 'blue'], prod_out: ['factory', 'gray'], sale: ['truck', 'blue'] };
  const ORDER = { new: ['Yangi', 'gray'], in_progress: ['Jarayonda', 'amber'], ready: ['Tayyor', 'blue'], shipped: ["Jo'natildi", 'green'], cancelled: ['Bekor', 'red'] };
  const ROLE = { owner: 'Egasi', admin: 'Administrator', manager: 'Menejer', worker: 'Omborchi', viewer: 'Kuzatuvchi' };
  const RANK = { viewer: 0, worker: 1, manager: 2, admin: 3, owner: 4 };
  const can = (r) => S.me && RANK[S.me.role] >= RANK[r];
  const rate = () => Number(S.settings.usd_rate || 12000);
  const valueOf = (m) => m.balance * m.price * (m.currency === 'USD' ? rate() : 1);
  const TONES = ['blue', 'violet', 'green', 'amber', 'red'];
  const toneOf = (s) => TONES[[...String(s)].reduce((a, c) => a + c.charCodeAt(0), 0) % TONES.length];
  const initials = (s) => String(s || '?').trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
  const haptic = (t = 'success') => { try { tg?.HapticFeedback?.notificationOccurred(t); } catch (_) {} };
  const tap = () => { try { tg?.HapticFeedback?.impactOccurred?.('light'); } catch (_) {} };
  const toDate = (iso) => new Date(String(iso).replace(' ', 'T') + (String(iso).includes('Z') ? '' : 'Z'));
  const timeOf = (iso) => (iso ? new Date(toDate(iso).getTime() + 5 * 3600e3).toISOString().slice(11, 16) : '');
  const timeAgo = (iso) => {
    const t = toDate(iso).getTime();
    const s = (Date.now() - t) / 1000;
    if (s < 60) return 'hozirgina';
    if (s < 3600) return Math.floor(s / 60) + ' daqiqa oldin';
    if (s < 86400) return Math.floor(s / 3600) + ' soat oldin';
    return dmy(new Date(t + 5 * 3600e3).toISOString().slice(0, 10)) + ' ' + timeOf(iso);
  };
  const stripTags = (s) => String(s || '').replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
  const parseNum = (v) => Number(String(v ?? '').replace(/\s/g, '').replace(',', '.')) || 0;

  function ask(msg) {
    return new Promise((res) => {
      if (tg?.showConfirm && tg.platform && tg.platform !== 'unknown') { try { tg.showConfirm(msg, res); return; } catch (_) {} }
      res(window.confirm(msg));
    });
  }

  async function api(path, opts = {}) {
    const res = await fetch('/api' + path, {
      method: opts.method || 'GET',
      headers: { 'content-type': 'application/json', 'X-Init-Data': tg?.initData || '' },
      body: opts.body ? JSON.stringify(opts.body) : undefined,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) { const e = new Error(data.error || 'Xatolik ' + res.status); e.status = res.status; e.data = data; throw e; }
    return data;
  }

  function toast(text, type = '', title = '') {
    const el = document.createElement('div');
    el.className = 'toast ' + type;
    el.innerHTML = `<div class="t-ico">${ic(type === 'err' ? 'alert' : type === 'ok' ? 'check' : 'bell')}</div><div class="grow">${title ? `<div class="t-head">${esc(title)}</div>` : ''}${esc(text).replace(/\n/g, '<br>')}</div>`;
    $('#toasts').prepend(el);
    setTimeout(() => { el.style.transition = '.3s'; el.style.opacity = '0'; setTimeout(() => el.remove(), 300); }, type === 'err' ? 5000 : 3500);
    while ($('#toasts').children.length > 3) $('#toasts').lastChild.remove();
  }
  const fail = (e) => { haptic('error'); toast(e.message, 'err'); };
  function formData(form) {
    const o = {};
    for (const el of form.elements) { if (!el.name) continue; o[el.name] = el.type === 'checkbox' ? el.checked : el.value; }
    return o;
  }
  const avatar = (name, iconName, tone) => `<div class="avatar tone-${tone || toneOf(name)}">${iconName ? ic(iconName) : esc(initials(name))}</div>`;
  const empty = (iconName, title, text = '', extra = '') => `<div class="empty"><div class="ico">${ic(iconName)}</div><b>${title}</b>${text}${extra ? '<div style="margin-top:14px">' + extra + '</div>' : ''}</div>`;
  const section = (title, right = '') => `<div class="section"><h3>${title}</h3>${right}</div>`;

  // ---------------- sheet ----------------
  function openSheet(html, onMount) {
    const sh = $('#sheet');
    sh.innerHTML = `<div class="sheet-grip"></div>` + html;
    sh.hidden = false; $('#sheet-bg').hidden = false;
    sh.scrollTop = 0;
    S.sheetOpen = true;
    document.onkeydown = null;
    tg?.BackButton?.show();
    onMount && onMount(sh);
  }
  const head = (title, sub = '', av = '') => `<div class="sheet-head">${av}<div class="grow"><h2>${title}</h2>${sub ? `<p>${sub}</p>` : ''}</div><button class="sheet-close" data-close aria-label="Yopish">${ic('x')}</button></div>`;
  function closeSheet() {
    $('#sheet').hidden = true; $('#sheet-bg').hidden = true;
    S.sheetOpen = false;
    document.onkeydown = null;
    if (MAIN.includes(S.view)) tg?.BackButton?.hide();
    if (S.dirty) { S.dirty = false; render(true); }
  }
  $('#sheet-bg').onclick = closeSheet;
  tg?.BackButton?.onClick(() => { if (S.sheetOpen) closeSheet(); else go(MAIN.includes(S.view) ? 'today' : 'more'); });

  // ---------------- navigation ----------------
  const MAIN = ['today', 'stock', 'report', 'more'];
  const TABS = [['today', 'home', 'Bugun'], ['stock', 'box', 'Ombor'], ['report', 'chart', 'Hisobot'], ['more', 'grid', 'Yana']];
  $('#tabs').innerHTML = TABS.map(([v, i, t]) => `<button data-go="${v}"><span class="tab-ico">${ic(i)}</span>${t}</button>`).join('');
  $('#brandMark').innerHTML = ic('factory');
  $('#bell').insertAdjacentHTML('afterbegin', ic('bell'));

  function go(view) {
    if (S.sheetOpen) { S.dirty = false; closeSheet(); }
    S.view = view;
    document.querySelectorAll('#tabs button').forEach((b) => b.classList.toggle('on', b.dataset.go === view || (b.dataset.go === 'more' && !MAIN.includes(view))));
    if (MAIN.includes(view)) tg?.BackButton?.hide(); else tg?.BackButton?.show();
    window.scrollTo(0, 0);
    if (view === 'history') { S.unread = 0; updateBadge(); }
    tap();
    render();
  }

  document.addEventListener('click', (e) => {
    const g = e.target.closest('[data-go]');
    if (g) { e.preventDefault(); go(g.dataset.go); return; }
    if (e.target.closest('[data-close]')) { closeSheet(); return; }
    const a = e.target.closest('[data-a]');
    if (a && ACT[a.dataset.a]) { e.preventDefault(); e.stopPropagation(); ACT[a.dataset.a](a.dataset, a); }
  });

  const skeleton = () => `<div class="skeleton" style="height:170px"></div><div class="skeleton" style="height:96px"></div><div class="skeleton" style="height:240px"></div>`;
  let renderSeq = 0;
  function render(silent = false) {
    const seq = ++renderSeq;
    const view = $('#view');
    const y = window.scrollY;
    if (!silent) { view.innerHTML = skeleton(); view.classList.remove('enter'); }
    $('.fab')?.remove();
    if (S.view !== 'ai') $('.composer')?.remove();
    VIEWS[S.view]()
      .then((html) => {
        if (seq !== renderSeq || html === undefined) return;
        $('.fab')?.remove();
        view.innerHTML = html;
        if (!silent) { void view.offsetWidth; view.classList.add('enter'); } else window.scrollTo(0, y);
        AFTER[S.view]?.();
      })
      .catch((e) => { if (seq === renderSeq) view.innerHTML = empty('alert', "Yuklab bo'lmadi", `<div class="small">${esc(e.message)}</div>`, `<button class="btn sm ghost" data-go="${S.view}">Qayta urinish</button>`); });
  }

  const loadMats = async () => (S.mats = (await api('/materials')).items);
  const loadPartners = async () => (S.partners = (await api('/partners')).items);

  // ---------------- live updates ----------------
  function updateBadge() { const b = $('#badge'); b.hidden = !S.unread; b.textContent = S.unread > 99 ? '99+' : S.unread; }
  let pollFails = 0;
  async function poll() {
    try {
      const r = await api('/changes?since=' + S.last);
      pollFails = 0;
      $('#live').classList.remove('off'); $('#liveText').textContent = 'Jonli';
      if (S.last && r.items.length) {
        const foreign = r.items.filter((i) => i.user_id !== S.me.id);
        foreign.slice(0, 3).reverse().forEach((i) => toast(stripTags(i.summary), '', (i.user_name || 'Tizim') + ' · hozirgina'));
        if (foreign.length) haptic('success');
        if (S.view !== 'history') { S.unread += foreign.length; updateBadge(); }
        if (S.sheetOpen) S.dirty = true;
        else if (S.view !== 'ai') render(true);
      }
      S.last = r.last_id;
    } catch (e) {
      if (++pollFails > 2) { $('#live').classList.add('off'); $('#liveText').textContent = "Aloqa yo'q"; }
    }
  }

  // ================= VIEWS =================
  const VIEWS = {};
  const AFTER = {};
  const ACT = {};

  // ---------- Bugun ----------
  VIEWS.today = async () => {
    const [{ items }, , an] = await Promise.all([api(`/movements?from=${today()}&to=${today()}&limit=300`), loadMats(), api('/analysis').catch(() => null)]);
    const low = S.mats.filter((m) => m.min_stock > 0 && m.balance < m.min_stock);
    const neg = S.mats.filter((m) => m.balance < -1e-9);
    const list = items.filter((x) => x.type !== 'prod_out' && x.type !== 'opening');
    const rawVal = S.mats.filter((m) => m.kind === 'raw').reduce((s, m) => s + valueOf(m), 0);
    const prodVal = S.mats.filter((m) => m.kind === 'product').reduce((s, m) => s + valueOf(m), 0);
    const cnt = (t) => items.filter((x) => t.includes(x.type)).length;
    if (!S.mats.length) {
      return `<div class="page-title">Xush kelibsiz</div><div class="page-sub">Tizimni ishga tushirish uchun bir qadam qoldi.</div>
        <div class="card setup">
          <span class="step-n">1-QADAM</span>
          <div style="font-size:18px;font-weight:800;letter-spacing:-.01em">Ombordagi narsalarni yozing</div>
          <p class="muted small" style="margin:6px 0 14px">Xomashyo (un, shakar, yog'…) va tayyor mahsulotlaringiz ro'yxati. Bir marta qilinadi — 1 daqiqa.</p>
          ${can('admin') ? `<button class="btn lg" data-a="setupList">${ic('plus')} Ro'yxatni yozish</button>` : '<p class="small">Buni administrator qiladi.</p>'}
        </div>
        <div class="card"><div class="card-title">Keyin nima bo'ladi?</div>
          ${[['in', 'green', 'Keldi', 'Omborga nima kelsa — 2 bosishda yozasiz'], ['out', 'red', 'Ishlatildi', 'Ombordan nima ketsa — shunday yozasiz'], ['sheet', 'blue', 'Hisobot', 'Kun oxirida tayyor jadval va Excel fayl']].map(([i, t, a, b]) => `<div class="item" style="padding:10px 0">${avatar('', i, t)}<div><div class="title">${a}</div><div class="meta">${b}</div></div></div>`).join('')}
        </div>`;
    }
    return `
      <div class="hero">
        <div class="hero-label"><span>Ombordagi jami qiymat</span><span class="date-pill">${dmy(today())}</span></div>
        <div class="hero-value num">${short(rawVal + prodVal)}<small>so'm</small></div>
        <div class="hero-usd num">≈ $${fmt((rawVal + prodVal) / rate())} · xomashyo ${short(rawVal)} · mahsulot ${short(prodVal)}</div>
        <div class="hero-stats">
          <div class="hero-stat"><b class="num">${cnt(['in', 'return'])}</b><span>ta kirim yozuvi</span></div>
          <div class="hero-stat"><b class="num">${cnt(['out'])}</b><span>ta chiqim yozuvi</span></div>
          <div class="hero-stat"><b class="num">${cnt(['prod_in'])}</b><span>ta ishlab chiq.</span></div>
        </div>
      </div>
      ${can('worker') ? `<div class="actions">
        <button class="action" data-a="quick" data-type="in"><div class="ico tone-green">${ic('in')}</div><b>Keldi</b><small>omborga</small></button>
        <button class="action" data-a="quick" data-type="out"><div class="ico tone-red">${ic('out')}</div><b>Ishlatildi</b><small>ombordan</small></button>
        <button class="action" data-a="quick" data-type="prod"><div class="ico tone-blue">${ic('factory')}</div><b>Ishlab chiqardik</b><small>mahsulot</small></button>
      </div>` : ''}
      ${an ? controlCard(an) : ''}
      ${neg.length ? `<div class="alert danger"><div class="ico">${ic('alert')}</div><div><b>Qoldiq minusga tushgan</b>${neg.map((m) => esc(m.name)).join(', ')} — tekshiring</div></div>` : ''}
      ${low.length ? `<div class="alert warn" data-a="showLow" style="cursor:pointer"><div class="ico">${ic('alert')}</div><div class="grow"><b>Tugab qolyapti — ${low.length} ta</b>${low.slice(0, 4).map((m) => `${esc(m.name)} ${q2(m.balance)} ${u(m.unit)}`).join(' · ')}</div>${ic('right', 'chev')}</div>` : ''}
      ${section(`Bugungi yozuvlar${list.length ? ' · ' + list.length : ''}`, list.length ? `<button class="link" data-a="openReportToday">Hisobot ${ic('right')}</button>` : '')}
      ${list.length ? `<div class="list">${list.map((mv) => moveRow(mv, true)).join('')}</div>` : `<div class="card">${empty('list', "Bugun hali yozuv yo'q", '<div class="small">Yuqoridagi tugmalardan birini bosing</div>')}</div>`}`;
  };

  function controlCard(an, inView = false) {
    const bad = an.counts.danger, warn = an.counts.warn;
    const ok = !bad && !warn;
    return `<div class="alert ${ok ? 'ok' : bad ? 'danger' : 'warn'}" data-go="analysis" style="cursor:pointer"><div class="ico">${ic(ok ? 'check' : 'shield')}</div><div class="grow"><b>${ok ? 'Nazorat: hammasi joyida' : `Nazorat: ${bad ? bad + ' ta jiddiy' : ''}${bad && warn ? ', ' : ''}${warn ? warn + ' ta diqqat' : ''}`}</b>${ok ? "Hisobda noaniqlik topilmadi" : inView ? 'Batafsil pastda' : 'Noaniqliklarni ko\'rish uchun bosing'}</div>${inView ? '' : ic('right', 'chev')}</div>`;
  }

  // ---------- Kunlik tahlil ----------
  VIEWS.analysis = async () => {
    S.anDate = S.anDate || today();
    const an = await api('/analysis?date=' + S.anDate);
    const ch = (p) => (p === null || p === undefined ? '' : Math.abs(p) < 0.5 ? '<span class="tag tone-gray">≈</span>' : `<span class="tag tone-${p > 0 ? 'green' : 'red'}">${p > 0 ? '▲ +' : '▼ −'}${fmt(Math.abs(p))}%</span>`);
    const lv = { danger: ['red', 'Jiddiy'], warn: ['amber', 'Diqqat'], info: ['blue', "Ma'lumot"] };
    const days = [['Bugun', today()], ['Kecha', today(-1)], ['2 kun oldin', today(-2)]];
    const t = an.totals;
    return `<div class="page-title">Kunlik tahlil</div><div class="page-sub">${dmy(an.date)} · kecha va 7 kun bilan solishtirish</div>
      <div class="chips">${days.map(([l, d]) => `<button data-a="anDate" data-d="${d}" class="${S.anDate === d ? 'on' : ''}">${l}</button>`).join('')}</div>
      ${controlCard(an, true).replace('data-go="analysis"', '').replace('cursor:pointer', '')}
      <div class="kpis">
        <div class="kpi"><div class="k-top"><span class="k-label">Ombor qiymati</span><span class="k-ico tone-blue">${ic('layers')}</span></div><div class="k-val num">${short(t.stock_value)}</div><div class="k-foot">kecha ${short(t.prev_value)} ${ch(t.value_change)}</div></div>
        <div class="kpi"><div class="k-top"><span class="k-label">Ishlab chiqarildi</span><span class="k-ico tone-violet">${ic('factory')}</span></div><div class="k-val num">${short(an.prod_total.value)}</div><div class="k-foot">kecha ${short(an.prod_total.yesterday)} ${ch(an.prod_total.yesterday ? (an.prod_total.value - an.prod_total.yesterday) / an.prod_total.yesterday * 100 : null)}</div></div>
      </div>
      ${section('Nazorat natijasi')}
      ${an.issues.length ? an.issues.map((i) => `<div class="card issue ${i.level}"><div class="card-title"><span class="row"><span class="tag tone-${lv[i.level][0]}">${lv[i.level][1]}</span> ${esc(i.title)}</span><span class="small muted">${i.items.length}</span></div>${i.items.map((x) => `<div class="issue-line">${esc(x)}</div>`).join('')}${i.hint ? `<div class="issue-hint">${ic('spark')}<span><b>Nima qilish kerak:</b> ${esc(i.hint)}</span></div>` : ''}</div>`).join('') : `<div class="card">${empty('check', 'Noaniqlik topilmadi', '<div class="small">Minus qoldiq, ikki marta yozish, g\'ayrioddiy miqdor, eski sanani o\'zgartirish — hech biri yo\'q</div>')}</div>`}
      ${section('Ishlab chiqarish · bugun / kecha / 7 kun o\'rtacha')}
      <div class="list">${an.production.length ? an.production.map((p) => `<div class="item">${avatar('', 'factory', p.qty ? 'blue' : 'gray')}<div class="grow"><div class="title">${esc(p.name)}</div><div class="meta">kecha ${q2(p.yesterday)} · o'rtacha ${q2(p.avg7)} ${u(p.unit)}</div></div><div class="end"><div class="qty num">${q2(p.qty)}</div>${ch(p.change) || `<div class="unit">${u(p.unit)}</div>`}</div></div>`).join('') : empty('factory', "Ishlab chiqarish yo'q")}</div>
      ${section('Xomashyo sarfi va necha kunga yetadi')}
      <div class="list">${an.cover.length ? an.cover.map((c) => `<div class="item">${avatar(c.name)}<div class="grow"><div class="title">${esc(c.name)}</div><div class="meta">bugun ${q2(c.qty)} · kuniga ~${q2(c.per_day)} ${u(c.unit)} · qoldiq ${q2(c.balance)}</div></div><div class="end"><div class="qty num ${c.days_left < 3 ? 'red' : c.days_left < 7 ? 'amber' : 'green'}">${c.days_left}</div><div class="unit">kun</div></div></div>`).join('') : empty('layers', "Sarf ma'lumoti hali yo'q", '<div class="small">Bir necha kun ishlatilgach hisoblanadi</div>')}</div>
      <button class="btn lg" data-a="anSend">${ic('send')} Hisobot + Excel'ni Telegramga yuborish</button>
      <p class="small muted" style="margin:12px 4px 0">Har kuni soat 18:00 da shu hisobot avtomatik yuboriladi.</p>`;
  };
  ACT.anDate = (d) => { S.anDate = d.d; tap(); render(true); };
  ACT.anSend = async (d, el) => {
    el.disabled = true;
    try { await api('/analysis/send', { method: 'POST', body: { date: S.anDate } }); haptic(); toast('Hisobot va Excel bot chatiga yuborildi', 'ok', 'Yuborildi'); } catch (e) { fail(e); } finally { el.disabled = false; }
  };

  function moveRow(mv, withTime = false) {
    const [i, t] = MOVE_UI[mv.type] || ['list', 'gray'];
    const pos = mv.delta >= 0;
    const canDel = can('worker') && ['in', 'out', 'return', 'adjust', 'opening'].includes(mv.type) && (can('admin') || (mv.user_id === S.me.id && mv.date === today()));
    return `<div class="item">${avatar('', i, t)}
      <div class="grow"><div class="title ellipsis">${esc(mv.name || MOVE[mv.type])}</div>
        <div class="meta ellipsis">${mv.name ? MOVE[mv.type] + ' · ' : ''}${withTime ? timeOf(mv.created_at) : dmy(mv.date)}${mv.user_name ? ' · ' + esc(mv.user_name) : ''}${mv.partner_name ? ' · ' + esc(mv.partner_name) : ''}${mv.note ? ' · ' + esc(mv.note) : ''}</div></div>
      <div class="end"><div class="qty num ${pos ? 'green' : 'red'}">${pos ? '+' : '−'}${q2(Math.abs(mv.delta))}</div><div class="unit">${u(mv.unit)}</div></div>
      ${canDel ? `<button class="icon-btn" data-a="moveDel" data-id="${mv.id}" aria-label="O'chirish">${ic('trash')}</button>` : ''}</div>`;
  }

  // ---------- Tezkor yozish (2 qadam + raqam klaviaturasi) ----------
  ACT.quick = async (d) => {
    await loadMats();
    const type = d.type;
    const isProd = type === 'prod';
    const T = {
      in: { t: 'Nima keldi?', q: 'Qancha keldi?', i: 'in', tone: 'green', sign: '+' },
      out: { t: 'Nima ishlatildi?', q: 'Qancha ishlatildi?', i: 'out', tone: 'red', sign: '−' },
      return: { t: 'Nima qaytib keldi?', q: 'Qancha qaytdi?', i: 'undo', tone: 'amber', sign: '+' },
      adjust: { t: 'Nimani sanadingiz?', q: 'Sanaganda qancha chiqdi?', i: 'count', tone: 'violet', sign: '=' },
      prod: { t: 'Nima ishlab chiqardingiz?', q: 'Qancha chiqdi?', i: 'factory', tone: 'blue', sign: '+' },
    }[type];
    let kind = isProd ? 'product' : (S.mats.find((m) => m.id === Number(d.id))?.kind || 'raw');
    const step1 = () => {
      const items = S.mats.filter((m) => m.kind === kind);
      openSheet(head(T.t, isProd ? 'Tayyor mahsulotni tanlang' : "Ro'yxatdan tanlang", avatar('', T.i, T.tone)) + `
        ${isProd ? '' : `<div class="seg"><button data-k="raw" class="${kind === 'raw' ? 'on' : ''}">Xomashyo</button><button data-k="product" class="${kind === 'product' ? 'on' : ''}">Tayyor mahsulot</button></div>`}
        ${items.length > 6 ? `<div class="search">${ic('search')}<input id="qs" placeholder="Qidirish…" autocomplete="off"></div>` : ''}
        <div class="pick" id="pick">${items.map((m) => `<button data-id="${m.id}"><b>${esc(m.name)}</b><small class="${m.min_stock > 0 && m.balance < m.min_stock ? 'low' : ''}">Bor: ${q2(m.balance)} ${u(m.unit)}</small></button>`).join('')}</div>
        ${items.length ? '' : empty('box', "Ro'yxat bo'sh", "<div class=\"small\">Avval Ombor bo'limida qo'shing</div>")}`, (root) => {
        root.querySelectorAll('.seg button').forEach((b) => (b.onclick = () => { kind = b.dataset.k; tap(); step1(); }));
        const qs = root.querySelector('#qs');
        if (qs) qs.oninput = () => root.querySelectorAll('#pick button').forEach((b) => { b.hidden = !b.textContent.toLowerCase().includes(qs.value.toLowerCase()); });
        root.querySelectorAll('#pick button').forEach((b) => (b.onclick = () => { tap(); step2(S.mats.find((m) => m.id === Number(b.dataset.id))); }));
      });
    };
    const step2 = (m, keepBack = true) => {
      let val = '';
      openSheet(`${keepBack ? `<button class="back" id="qb">${ic('left')} Boshqasini tanlash</button>` : ''}
        ${head(esc(m.name), `Hozir omborda: <b>${q2(m.balance)} ${u(m.unit)}</b>`, avatar(m.name))}
        <div class="amount"><div class="amount-q">${T.q}</div><div class="amount-v num zero" id="av">0<span class="u">${u(m.unit)}</span></div><div class="amount-hint" id="ah"></div></div>
        <div class="keypad">${['1', '2', '3', '4', '5', '6', '7', '8', '9', ',', '0', 'del'].map((k) => `<button type="button" data-k="${k}">${k === 'del' ? ic('del') : k}</button>`).join('')}</div>
        <form id="qf">
          <details class="extra"><summary>${ic('plus')} Narx, sana, izoh qo'shish</summary>
            ${type === 'in' ? `<div class="field"><label>1 ${u(m.unit)} narxi (${m.currency === 'USD' ? '$' : "so'm"})</label><input name="price" inputmode="decimal" placeholder="${m.price || ''}"></div>` : ''}
            <div class="grid2"><div class="field"><label>Sana</label><input type="date" name="date" value="${today()}"></div><div class="field"><label>Izoh</label><input name="note" placeholder="ixtiyoriy"></div></div>
          </details>
          <button class="btn lg" id="qsave" disabled>${ic('check')} Saqlash</button>
        </form>`, (root) => {
        if (keepBack) $('#qb').onclick = step1;
        const f = root.querySelector('#qf');
        let pt;
        const upd = () => {
          const q = parseNum(val);
          const av = $('#av');
          av.classList.toggle('zero', !val);
          const [ip, fp] = val.split(',');
          const shown = val ? ip.replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + (fp !== undefined ? ',' + fp : '') : '0';
          av.innerHTML = `${esc(shown)}<span class="u">${u(m.unit)}</span>`;
          $('#qsave').disabled = !(q > 0 || (type === 'adjust' && val !== ''));
          if (isProd) {
            clearTimeout(pt);
            if (!q) { $('#ah').innerHTML = ''; return; }
            pt = setTimeout(async () => {
              const r = await api('/productions/preview', { method: 'POST', body: { product_id: m.id, qty: q } }).catch(() => null);
              if (!r || !$('#ah')) return;
              $('#ah').innerHTML = r.items.length ? 'Ombordan ketadi: ' + r.items.map((i) => `<span class="${i.ok ? '' : 'red'}">${esc(i.name)} ${q2(i.need)} ${u(i.unit)}${i.ok ? '' : ' — yetmaydi'}</span>`).join(', ') : "<span class=\"amber\">Retsept yo'q — xomashyo avtomatik ayrilmaydi</span>";
            }, 250);
          } else if (val) {
            const after = type === 'adjust' ? q : m.balance + (type === 'out' ? -q : q);
            $('#ah').innerHTML = `Keyin omborda: <b class="${after < 0 ? 'red' : ''}">${q2(after)} ${u(m.unit)}</b>`;
          } else $('#ah').innerHTML = '';
        };
        const press = (k) => {
          if (k === 'del') val = val.slice(0, -1);
          else if (k === ',') { if (!val.includes(',')) val = (val || '0') + ','; }
          else if (val.length < 10) val = val === '0' ? k : val + k;
          tap(); upd();
        };
        root.querySelectorAll('.keypad button').forEach((b) => (b.onclick = () => press(b.dataset.k)));
        document.onkeydown = (e) => {
          if (!S.sheetOpen || e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
          if (/^[0-9]$/.test(e.key)) press(e.key);
          else if (e.key === ',' || e.key === '.') press(',');
          else if (e.key === 'Backspace') press('del');
          else if (e.key === 'Enter' && !$('#qsave').disabled) f.requestSubmit();
        };
        f.onsubmit = async (e) => {
          e.preventDefault();
          const qty = String(parseNum(val));
          const body = { ...formData(f), qty };
          $('#qsave').disabled = true;
          try {
            if (isProd) {
              await api('/productions', { method: 'POST', body: { ...body, product_id: m.id } }).catch(async (er) => {
                if (er.status === 409 && can('admin') && await ask(er.message + '\n\nBaribir saqlansinmi?')) return api('/productions', { method: 'POST', body: { ...body, product_id: m.id, force: true } });
                throw er;
              });
            } else await submitMove({ ...body, material_id: m.id, type });
            haptic();
            toast(`${m.name}: ${T.sign}${fmt(qty, 2)} ${u(m.unit)}`, 'ok', 'Saqlandi');
            S.dirty = true;
            await loadMats();
            if (keepBack) step1(); else closeSheet();
          } catch (er) { fail(er); $('#qsave').disabled = false; }
        };
      });
    };
    if (d.id) step2(S.mats.find((m) => m.id === Number(d.id)), false); else step1();
  };

  async function submitMove(body) {
    try { return await api('/movements', { method: 'POST', body }); }
    catch (e) {
      if (e.status === 409 && can('admin') && await ask(e.message + "\n\nBaribir saqlansinmi? Qoldiq minus bo'ladi.")) return api('/movements', { method: 'POST', body: { ...body, force: true } });
      throw e;
    }
  }
  ACT.moveDel = async (d) => {
    if (!await ask("Bu yozuv o'chirilsinmi? Tarixda iz qoladi.")) return;
    try { await api('/movements/' + d.id, { method: 'DELETE' }); haptic('warning'); toast("O'chirildi", 'ok'); if (S.sheetOpen) { S.dirty = true; closeSheet(); } else render(true); } catch (e) { fail(e); }
  };
  ACT.showLow = () => { S.stockKind = 'raw'; S.stockFilter = 'low'; go('stock'); };
  ACT.openReportToday = () => { S.repFrom = today(); S.repTo = today(); S.repMode = 'journal'; go('report'); };

  // ---------- Birinchi sozlash ----------
  ACT.setupList = (d = {}) => {
    const kind0 = d.kind || (S.view === 'stock' ? S.stockKind : 'raw');
    openSheet(head("Ro'yxatni yozing", 'Oddiy yozing — AI o\'zi ajratadi', avatar('', 'spark', 'violet')) + `
      <div class="example">shakar 1 tonna<br>un 500 kg, narxi 6500<br>yoğ 50 litr<br>tuxum 300 dona<br>yarim tonna kraxmal</div>
      <p class="small muted" style="margin:-4px 2px 12px">Nom, miqdor va birlikni istalgan tartibda yozing. Tonna → kg, gramm → kg avtomatik o'giriladi. Ro'yxatda bor narsa takror qo'shilmaydi — unga «Keldi» yoziladi.</p>
      <form id="sf">
        <div class="seg"><button type="button" data-k="raw" class="${kind0 === 'raw' ? 'on' : ''}">Xomashyo</button><button type="button" data-k="product" class="${kind0 === 'product' ? 'on' : ''}">Tayyor mahsulot</button></div>
        <div class="field"><textarea name="text" rows="7" placeholder="shakar 1 tonna&#10;un 500 kg" autofocus></textarea></div>
        <button class="btn lg" id="sfb">${ic('spark')} Tekshirish</button>
      </form>`, (root) => {
      let kind = kind0;
      root.querySelectorAll('.seg button').forEach((b) => (b.onclick = () => { kind = b.dataset.k; root.querySelectorAll('.seg button').forEach((x) => x.classList.toggle('on', x === b)); }));
      $('#sf').onsubmit = async (e) => {
        e.preventDefault();
        const text = e.target.text.value.trim();
        if (!text) return toast('Hech narsa yozilmadi', 'err');
        const btn = $('#sfb');
        btn.disabled = true; btn.innerHTML = `${ic('spark')} AI tekshiryapti…`;
        try {
          const r = await api('/materials/parse', { method: 'POST', body: { text, kind } });
          if (!r.items.length) { toast("Hech narsa topilmadi. Masalan: «shakar 1 tonna»", 'err'); btn.disabled = false; btn.innerHTML = `${ic('spark')} Tekshirish`; return; }
          previewImport(r.items, text, kind);
        } catch (er) { fail(er); btn.disabled = false; btn.innerHTML = `${ic('spark')} Tekshirish`; }
      };
    });
  };

  function previewImport(items, text, kind) {
    const unitSel = (x, i) => `<select data-f="unit" data-i="${i}" ${x.existing ? 'disabled' : ''}>${Object.entries(UNIT).map(([k, v]) => `<option value="${k}" ${x.unit === k ? 'selected' : ''}>${v}</option>`).join('')}</select>`;
    const row = (x, i) => `<div class="imp ${x.warn ? 'warn' : ''}" data-i="${i}">
      <div class="imp-head"><label class="imp-check"><input type="checkbox" data-f="on" data-i="${i}" checked></label>
        <input class="imp-name" data-f="name" data-i="${i}" value="${esc(x.name)}" ${x.existing ? 'readonly' : ''}>
        <span class="tag tone-${x.existing ? 'blue' : 'green'}">${x.existing ? 'bor → keldi' : 'yangi'}</span></div>
      <div class="imp-row"><input data-f="qty" data-i="${i}" inputmode="decimal" value="${x.qty || ''}" placeholder="0">${unitSel(x, i)}<input data-f="price" data-i="${i}" inputmode="decimal" value="${x.price ?? ''}" placeholder="narx (1 birlik)"></div>
      <div class="imp-note">${x.said && x.said.replace(/[\d.,\s]/g, '') !== (UNIT[x.unit] || x.unit) ? `Siz yozdingiz: <b>${esc(x.said)}</b> → <b>${q2(x.qty)} ${u(x.unit)}</b>. ` : ''}${x.existing ? `Hozir omborda ${q2(x.existing.balance)} ${u(x.existing.unit)} → bo'ladi <b>${q2(x.existing.balance + (x.qty || 0))}</b>` : x.qty ? "Boshlang'ich qoldiq sifatida yoziladi" : "Qoldiqsiz qo'shiladi"}${x.warn ? `<div class="red">${esc(x.warn)}</div>` : ''}</div>
    </div>`;
    openSheet(`<button class="back" id="ib">${ic('left')} Matnni o'zgartirish</button>` + head('Tekshiring', `${items.length} ta topildi · to'g'ri bo'lsa saqlang`, avatar('', 'check', 'green')) + `
      <div id="imps">${items.map(row).join('')}</div>
      <button class="btn lg" id="isave">${ic('check')} Saqlash</button>`, (root) => {
      $('#ib').onclick = () => { ACT.setupList({ kind }); setTimeout(() => { const t = $('#sf textarea'); if (t) t.value = text; }, 0); };
      $('#isave').onclick = async () => {
        const val = (i, f) => root.querySelector(`[data-f="${f}"][data-i="${i}"]`);
        const list = items.map((x, i) => ({ x, i })).filter(({ i }) => val(i, 'on').checked).map(({ x, i }) => ({
          name: val(i, 'name').value.trim(), kind: x.kind, unit: val(i, 'unit').value,
          qty: String(parseNum(val(i, 'qty').value)), price: val(i, 'price').value === '' ? null : String(parseNum(val(i, 'price').value)),
          currency: x.currency, existing_id: x.existing?.id || null,
        })).filter((x) => x.name);
        if (!list.length) return toast('Hech narsa tanlanmadi', 'err');
        $('#isave').disabled = true;
        try {
          const r = await api('/materials/import', { method: 'POST', body: { items: list } });
          if (r.errors.length) toast(r.errors.map((e) => `${e.name}: ${e.error}`).join('\n'), 'err', `${r.done} ta saqlandi, ${r.errors.length} ta xato`);
          else { haptic(); toast(`${r.created ? r.created + ' ta yangi qo\'shildi' : ''}${r.created && r.added ? ', ' : ''}${r.added ? r.added + ' tasiga kirim yozildi' : ''}`, 'ok', 'Saqlandi'); }
          S.dirty = true; closeSheet();
        } catch (er) { fail(er); $('#isave').disabled = false; }
      };
    });
  }

  // ---------- Ombor ----------
  VIEWS.stock = async () => {
    await loadMats();
    return `<div class="page-title">Ombor</div><div class="page-sub">Hozir omborda nima qancha bor</div>
      <div class="seg"><button data-a="stockKind" data-k="raw" class="${S.stockKind === 'raw' ? 'on' : ''}">Xomashyo</button><button data-a="stockKind" data-k="product" class="${S.stockKind === 'product' ? 'on' : ''}">Tayyor mahsulot</button></div>
      <div class="search">${ic('search')}<input id="stockQ" placeholder="Qidirish…" value="${esc(S.stockQ)}" autocomplete="off"></div>
      <div class="chips"><button data-a="stockFilter" data-f="all" class="${S.stockFilter === 'all' ? 'on' : ''}">Hammasi</button><button data-a="stockFilter" data-f="low" class="${S.stockFilter === 'low' ? 'on' : ''}">Kam qolgan</button><button data-a="stockFilter" data-f="value" class="${S.stockFilter === 'value' ? 'on' : ''}">Eng qimmat</button>${can('admin') ? `<button data-a="setupList">${ic('spark')} Matndan qo'shish</button>` : ''}${can('worker') ? `<button data-a="bulkMove" data-type="in">+ Bir nechtasi keldi</button><button data-a="bulkMove" data-type="out">− Bir nechtasi ishlatildi</button>` : ''}</div>
      <div id="stockList"></div>`;
  };
  AFTER.stock = () => {
    const draw = () => {
      const q = S.stockQ.toLowerCase();
      let list = S.mats.filter((m) => m.kind === S.stockKind && (!q || m.name.toLowerCase().includes(q)));
      if (S.stockFilter === 'low') list = list.filter((m) => m.min_stock > 0 && m.balance < m.min_stock);
      if (S.stockFilter === 'value') list = [...list].sort((a, b) => valueOf(b) - valueOf(a));
      const total = list.reduce((s, m) => s + valueOf(m), 0);
      $('#stockList').innerHTML = list.length
        ? `<div class="row between small muted" style="margin:0 4px 8px"><span>${list.length} ta</span><span>Jami: <b class="num" style="color:var(--text)">${fmt(total)} so'm</b></span></div><div class="list">${list.map(matRow).join('')}</div>`
        : `<div class="card">${empty('box', S.stockFilter === 'low' ? "Kam qolgan narsa yo'q" : "Ro'yxat bo'sh", S.stockFilter === 'low' ? '<div class="small">Hammasi yetarli</div>' : '', can('admin') && S.stockFilter !== 'low' ? `<button class="btn sm" data-a="matNew">${ic('plus')} Qo'shish</button>` : '')}</div>`;
    };
    $('#stockQ').oninput = (e) => { S.stockQ = e.target.value; draw(); };
    draw();
    if (can('admin')) document.body.insertAdjacentHTML('beforeend', `<button class="fab" data-a="matNew" aria-label="Qo'shish">${ic('plus')}</button>`);
  };
  ACT.stockKind = (d) => { S.stockKind = d.k; tap(); render(true); };
  ACT.stockFilter = (d) => { S.stockFilter = d.f; tap(); render(true); };

  function matRow(m) {
    const low = m.min_stock > 0 && m.balance < m.min_stock;
    const pct = m.min_stock > 0 ? Math.min(100, (m.balance / (m.min_stock * 2)) * 100) : null;
    return `<div class="item tap" data-a="matOpen" data-id="${m.id}">${avatar(m.name)}
      <div class="grow"><div class="title ellipsis">${esc(m.name)}</div>
        <div class="meta ellipsis">${fmt(m.price, 2)} ${m.currency === 'USD' ? '$' : "so'm"} / ${u(m.unit)} · ${short(valueOf(m))} so'm</div>
        ${pct !== null ? `<div class="progress"><i class="${low ? 'low' : pct < 75 ? 'mid' : ''}" style="width:${Math.max(4, pct)}%"></i></div>` : ''}</div>
      <div class="end"><div class="qty num ${m.balance < 0 ? 'red' : ''}">${q2(m.balance)}</div><div class="unit">${u(m.unit)}${low ? ' · <span class="red">kam</span>' : ''}</div></div></div>`;
  }

  ACT.matOpen = async (d) => {
    const m = await api('/materials/' + d.id).catch(fail);
    if (!m) return;
    S._mat = m;
    const low = m.min_stock > 0 && m.balance < m.min_stock;
    openSheet(head(esc(m.name), m.kind === 'raw' ? 'Xomashyo' : 'Tayyor mahsulot', avatar(m.name)) + `
      <div class="stats">
        <div class="stat"><b class="num ${low || m.balance < 0 ? 'red' : ''}">${q2(m.balance)}</b><span>qoldiq, ${u(m.unit)}</span></div>
        <div class="stat"><b class="num">${fmt(m.price, 2)}</b><span>narx, ${m.currency === 'USD' ? '$' : "so'm"}</span></div>
        <div class="stat"><b class="num">${short(valueOf(m))}</b><span>qiymati, so'm</span></div>
      </div>
      ${low ? `<div class="alert warn"><div class="ico">${ic('alert')}</div><div>Minimum ${q2(m.min_stock)} ${u(m.unit)} — buyurtma qilish vaqti</div></div>` : ''}
      ${can('worker') ? `<div class="mini-actions">
        <button class="tone-green" data-a="quick" data-type="in" data-id="${m.id}">${ic('in')}Keldi</button>
        <button class="tone-red" data-a="quick" data-type="out" data-id="${m.id}">${ic('out')}Ishlatildi</button>
        <button class="tone-amber" data-a="quick" data-type="return" data-id="${m.id}">${ic('undo')}Qaytdi</button>
        <button class="tone-violet" data-a="quick" data-type="adjust" data-id="${m.id}">${ic('count')}Sanash</button></div>` : ''}
      ${m.kind === 'product' ? `<div class="card" style="background:var(--surface-2);box-shadow:none"><div class="card-title"><span class="row">${ic('flask')} Retsept · 1 ${u(m.unit)} uchun</span>${can('manager') ? `<button class="link" data-a="recipeEdit" data-id="${m.id}">${ic('edit')} O'zgartirish</button>` : ''}</div>
        ${m.recipe.length ? m.recipe.map((r) => `<div class="need"><span>${esc(r.name)}</span><b class="num">${q2(r.qty)} ${u(r.unit)}</b></div>`).join('') : "<div class=\"small muted\">Retsept yo'q — ishlab chiqarishda xomashyo avtomatik ayrilmaydi.</div>"}</div>` : ''}
      ${m.used_in?.length ? `<div class="small muted" style="margin:0 2px 12px">Ishlatiladi: ${m.used_in.map((x) => esc(x.name)).join(', ')}</div>` : ''}
      ${section('Harakatlar tarixi')}
      <div class="list">${m.movements.length ? m.movements.map((x) => moveRow({ ...x, unit: m.unit, name: '' })).join('') : empty('history', "Hali harakat yo'q")}</div>
      ${can('admin') ? `<button class="btn ghost" data-a="matEdit">${ic('edit')} Ma'lumotlarini o'zgartirish</button>` : ''}`);
  };
  ACT.matEdit = () => matForm(S._mat);
  ACT.matNew = () => matForm({ kind: S.stockKind, unit: 'kg', currency: 'UZS' });
  function matForm(m) {
    const isNew = !m.id;
    openSheet(head(isNew ? "Yangi qo'shish" : "O'zgartirish", isNew ? '' : esc(m.name), avatar('', isNew ? 'plus' : 'edit', 'blue')) + `
      <form id="mf">
        ${isNew ? `<div class="seg"><button type="button" data-k="raw" class="${m.kind === 'raw' ? 'on' : ''}">Xomashyo</button><button type="button" data-k="product" class="${m.kind === 'product' ? 'on' : ''}">Tayyor mahsulot</button></div><input type="hidden" name="kind" value="${m.kind}">` : ''}
        <div class="field"><label>Nomi</label><input name="name" required value="${esc(m.name || '')}" placeholder="Masalan: Un oliy nav"></div>
        <div class="grid2">
          <div class="field"><label>O'lchov</label><select name="unit">${Object.entries(UNIT).map(([k, v]) => `<option value="${k}" ${m.unit === k ? 'selected' : ''}>${v}</option>`).join('')}</select></div>
          <div class="field"><label>Kam qolsa ogohlantirish</label><input name="min_stock" inputmode="decimal" value="${m.min_stock || ''}" placeholder="masalan 100"></div>
        </div>
        <div class="grid2">
          <div class="field"><label>Narxi (1 birlik)</label><input name="price" inputmode="decimal" value="${m.price || ''}" placeholder="0"></div>
          <div class="field"><label>Valyuta</label><select name="currency"><option value="UZS" ${m.currency !== 'USD' ? 'selected' : ''}>so'm</option><option value="USD" ${m.currency === 'USD' ? 'selected' : ''}>$ dollar</option></select></div>
        </div>
        ${isNew ? `<div class="field"><label>Hozir omborda qancha bor</label><input name="opening_qty" inputmode="decimal" placeholder="0"></div>` : ''}
        <div class="field"><label>Izoh</label><input name="note" value="${esc(m.note || '')}" placeholder="ixtiyoriy"></div>
        <button class="btn lg">${ic('check')} Saqlash</button>
        ${!isNew ? `<button type="button" class="btn danger" style="margin-top:10px" data-a="matArchive" data-id="${m.id}">${ic('trash')} Ro'yxatdan olib tashlash</button>` : ''}
      </form>`, (root) => {
      root.querySelectorAll('.seg button').forEach((b) => (b.onclick = () => { root.querySelectorAll('.seg button').forEach((x) => x.classList.toggle('on', x === b)); root.querySelector('[name=kind]').value = b.dataset.k; }));
      $('#mf').onsubmit = async (e) => {
        e.preventDefault();
        const body = formData(e.target);
        try {
          const r = isNew ? await api('/materials', { method: 'POST', body }) : await api('/materials/' + m.id, { method: 'PUT', body });
          haptic(); toast(isNew ? "Qo'shildi" : 'Saqlandi', 'ok');
          S.dirty = true; closeSheet();
          if (isNew && body.kind === 'product') setTimeout(() => ACT.recipeEdit({ id: r.id }), 250);
        } catch (er) { fail(er); }
      };
    });
  }
  ACT.matArchive = async (d) => {
    if (!await ask("Ro'yxatdan olib tashlansinmi? Tarix saqlanib qoladi.")) return;
    try { await api('/materials/' + d.id, { method: 'DELETE' }); toast('Olib tashlandi', 'ok'); S.dirty = true; closeSheet(); } catch (e) { fail(e); }
  };

  ACT.bulkMove = async (d) => {
    await loadMats();
    const t = d.type;
    const list = S.mats.filter((m) => m.kind === S.stockKind);
    openSheet(head(t === 'in' ? 'Nimalar keldi?' : 'Nimalar ishlatildi?', 'Faqat kerakli qatorlarga yozing', avatar('', t, t === 'in' ? 'green' : 'red')) + `
      <form id="bf"><div class="field"><label>Sana</label><input type="date" name="date" value="${today()}"></div>
      <div class="list">${list.map((m) => `<div class="item"><div class="grow"><div class="title ellipsis">${esc(m.name)}</div><div class="meta">bor: ${q2(m.balance)} ${u(m.unit)}</div></div><input class="bulk-in" data-id="${m.id}" inputmode="decimal" placeholder="0"></div>`).join('')}</div>
      <button class="btn lg">${ic('check')} Hammasini saqlash</button></form>`, () => {
      $('#bf').onsubmit = async (e) => {
        e.preventDefault();
        const items = [...e.target.querySelectorAll('input[data-id]')].filter((i) => parseNum(i.value) > 0).map((i) => ({ material_id: Number(i.dataset.id), qty: String(parseNum(i.value)) }));
        if (!items.length) return toast('Hech narsa kiritilmadi', 'err');
        try {
          const r = await api('/movements/bulk', { method: 'POST', body: { type: t, date: e.target.date.value, items } });
          if (r.errors.length) toast(`${r.done} ta saqlandi, ${r.errors.length} ta xato:\n` + r.errors.map((x) => x.error).join('\n'), 'err');
          else { haptic(); toast(`${r.done} ta saqlandi`, 'ok'); }
          S.dirty = true; closeSheet();
        } catch (er) { fail(er); }
      };
    });
  };

  // ---------- Hisobot ----------
  VIEWS.report = async () => {
    const presets = [['Bugun', today(), today()], ['Kecha', today(-1), today(-1)], ['7 kun', today(-6), today()], ['30 kun', today(-29), today()], ['Shu oy', today().slice(0, 8) + '01', today()]];
    let body;
    if (S.repMode === 'cards') {
      const r = await api(`/report?from=${S.repFrom}&to=${S.repTo}`);
      const one = S.repFrom === S.repTo;
      const card = (x) => {
        const moved = x.income || x.expense || x.ret;
        const ok = Math.abs(x.opening + x.income - x.expense + x.ret - x.closing) < 1e-6;
        return `<div class="rc ${moved ? '' : 'idle'} ${x.closing < 0 ? 'neg' : x.low ? 'low' : ''}">
          <div class="rc-top"><div class="grow"><div class="rc-name">${esc(x.name)}</div><div class="rc-sub">${fmt(x.price, 2)} ${x.currency === 'USD' ? '$' : "so'm"} / ${u(x.unit)} · ${short(x.sum)} so'm</div></div>
            <div class="rc-end"><b class="num">${q2(x.closing)}</b><span>${u(x.unit)} ${one ? 'kun oxirida' : 'oxirida'}</span></div></div>
          ${moved ? `<div class="rc-flow num">
            <span><i>Boshida</i>${q2(x.opening)}</span>
            <span class="green"><i>Keldi</i>+${q2(x.income)}</span>
            <span class="red"><i>Ketdi</i>−${q2(x.expense)}</span>
            ${x.ret ? `<span class="amber"><i>Qaytdi</i>+${q2(x.ret)}</span>` : ''}
            <span class="eq"><i>Qoldi</i>${q2(x.closing)}${ok ? ' ✓' : ''}</span></div>` : `<div class="rc-idle">Harakat bo'lmadi — ${q2(x.closing)} ${u(x.unit)} turibdi</div>`}
          ${x.closing < 0 ? `<div class="rc-warn">Qoldiq minus — kirim yozilmagan bo'lishi mumkin</div>` : x.low ? `<div class="rc-warn">Minimumdan kam (${q2(x.min_stock)})</div>` : ''}
        </div>`;
      };
      const sec = (title, s2) => `${section(`${title} · ${s2.rows.length}`, `<span class="small muted num">${fmt(s2.total.sum)} so'm</span>`)}${s2.rows.length ? s2.rows.map(card).join('') : `<div class="card">${empty('box', "Bo'sh")}</div>`}`;
      body = `<div class="card how">${ic('check')}<div><b>Hisob qanday?</b> Boshida bor edi + Keldi − Ketdi (ishlatildi, ishlab chiqarishga, sotildi) + Qaytdi = <b>Qoldi</b>. ✓ — hisob mos.</div></div>
        <div class="stats">
          <div class="stat"><b class="num">${short(r.raw.total.sum)}</b><span>Xomashyo, so'm</span></div>
          <div class="stat"><b class="num">${short(r.product.total.sum)}</b><span>Mahsulot, so'm</span></div>
          <div class="stat"><b class="num">$${fmt(r.raw.total.sum_usd + r.product.total.sum_usd)}</b><span>Jami, kurs ${fmt(r.rate)}</span></div>
        </div>
        ${sec('Xomashyo', r.raw)}${sec('Tayyor mahsulot', r.product)}
        <button class="btn lg" data-a="repSend">${ic('send')} Excel faylni Telegramga yuborish</button>`;
    } else if (S.repMode === 'table') {
      const r = await api(`/report?from=${S.repFrom}&to=${S.repTo}`);
      const rows = (sec) => sec.rows.map((x) => `<tr class="${x.low ? 'low' : ''}"><td class="c">${x.n}</td><td class="l">${esc(x.name)}</td><td class="c">${u(x.unit)}</td><td>${q2(x.opening)}</td><td>${fmt(x.price, 2)}${x.currency === 'USD' ? ' $' : ''}</td><td class="green">${x.income ? '+' + q2(x.income) : '—'}</td><td class="red">${x.expense ? '−' + q2(x.expense) : '—'}</td><td>${x.ret ? q2(x.ret) : '—'}</td><td class="cl"><b>${q2(x.closing)}</b></td><td>${fmt(x.sum)}</td></tr>`).join('');
      const tot = (t) => `<tr class="total"><td></td><td class="l">JAMI</td><td></td><td>${q2(t.opening)}</td><td></td><td>${q2(t.income)}</td><td>${q2(t.expense)}</td><td>${q2(t.ret)}</td><td>${q2(t.closing)}</td><td>${fmt(t.sum)}</td></tr>`;
      const th = `<tr><th>№</th><th>Nomi</th><th>Birlik</th><th>Boshida</th><th>Narx</th><th>Keldi</th><th>Ishlatildi</th><th>Qaytdi</th><th>Oxirida</th><th>Summa, so'm</th></tr>`;
      const tbl = (title, sec) => `<div class="table-wrap"><div class="table-cap"><span>${title}</span><span class="small muted num">${fmt(sec.total.sum)} so'm</span></div><table class="rep"><thead>${th}</thead><tbody>${rows(sec) || "<tr><td colspan=\"10\" class=\"c\">bo'sh</td></tr>"}${tot(sec.total)}</tbody></table></div>`;
      body = `<div class="stats">
          <div class="stat"><b class="num">${short(r.raw.total.sum)}</b><span>Xomashyo, so'm</span></div>
          <div class="stat"><b class="num">${short(r.product.total.sum)}</b><span>Mahsulot, so'm</span></div>
          <div class="stat"><b class="num">$${fmt(r.raw.total.sum_usd + r.product.total.sum_usd)}</b><span>Jami · kurs ${fmt(r.rate)}</span></div>
        </div>
        ${tbl('Xomashyo ombori', r.raw)}${tbl('Tayyor mahsulot', r.product)}
        <button class="btn lg" data-a="repSend">${ic('send')} Excel faylni Telegramga yuborish</button>`;
    } else {
      const { items } = await api(`/movements?from=${S.repFrom}&to=${S.repTo}&limit=500`);
      const list = items.filter((x) => x.type !== 'prod_out');
      body = (list.length ? `<div class="list">${list.map((mv) => moveRow(mv)).join('')}</div>` : `<div class="card">${empty('list', "Bu davrda yozuv yo'q")}</div>`) +
        `<button class="btn lg" data-a="journalSend">${ic('send')} Ro'yxatni Excel'da yuborish</button>`;
    }
    return `<div class="page-title">Hisobot</div><div class="page-sub">${S.repFrom === S.repTo ? dmy(S.repFrom) : dmy(S.repFrom) + ' — ' + dmy(S.repTo)}</div>
      <div class="chips">${presets.map(([l, f, t]) => `<button data-a="repPreset" data-f="${f}" data-t="${t}" class="${!S.repCustom && S.repFrom === f && S.repTo === t ? 'on' : ''}">${l}</button>`).join('')}<button data-a="repCustom" class="${S.repCustom ? 'on' : ''}">${ic('cal')} Sana</button></div>
      <div class="grid2" id="repDates" style="${S.repCustom ? '' : 'display:none'}"><div class="field"><label>Dan</label><input type="date" id="repFrom" value="${S.repFrom}"></div><div class="field"><label>Gacha</label><input type="date" id="repTo" value="${S.repTo}"></div></div>
      <div class="seg"><button data-a="repMode" data-m="cards" class="${S.repMode === 'cards' ? 'on' : ''}">Qisqa</button><button data-a="repMode" data-m="table" class="${S.repMode === 'table' ? 'on' : ''}">Jadval (PDF)</button><button data-a="repMode" data-m="journal" class="${S.repMode === 'journal' ? 'on' : ''}">Yozuvlar</button></div>
      ${body}`;
  };
  AFTER.report = () => {
    const onDate = () => { S.repFrom = $('#repFrom').value || today(); S.repTo = $('#repTo').value || S.repFrom; if (S.repTo < S.repFrom) S.repTo = S.repFrom; render(true); };
    $('#repFrom').onchange = onDate; $('#repTo').onchange = onDate;
  };
  ACT.repPreset = (d) => { S.repFrom = d.f; S.repTo = d.t; S.repCustom = false; tap(); render(true); };
  ACT.repCustom = (d, el) => { S.repCustom = !S.repCustom; el.classList.toggle('on', S.repCustom); $('#repDates').style.display = S.repCustom ? '' : 'none'; };
  ACT.repMode = (d) => { S.repMode = d.m; tap(); render(true); };
  ACT.repSend = async (d, el) => {
    el.disabled = true;
    try { await api('/report/send', { method: 'POST', body: { from: S.repFrom, to: S.repTo } }); haptic(); toast('Excel fayl bot chatiga yuborildi', 'ok', 'Yuborildi'); } catch (e) { fail(e); } finally { el.disabled = false; }
  };
  ACT.journalSend = async (d, el) => {
    el.disabled = true;
    try { await api('/export/movements', { method: 'POST', body: { from: S.repFrom, to: S.repTo } }); haptic(); toast('Excel fayl bot chatiga yuborildi', 'ok', 'Yuborildi'); } catch (e) { fail(e); } finally { el.disabled = false; }
  };

  // ---------- Yana ----------
  VIEWS.more = async () => {
    const it = (to, i, tone, t, d) => `<div class="item tap" data-go="${to}">${avatar('', i, tone)}<div class="grow"><div class="title">${t}</div><div class="meta">${d}</div></div>${ic('right', 'chev')}</div>`;
    return `<div class="page-title">Boshqa bo'limlar</div><div class="page-sub">${esc(S.me.name || '')} · ${ROLE[S.me.role]}</div>
      <div class="list">
        ${it('ai', 'spark', 'violet', 'AI yordamchi', "Savol bering yoki oddiy so'z bilan buyruq yozing")}
      </div>
      <div class="list">
        ${it('analysis', 'shield', 'red', 'Kunlik tahlil va nazorat', "Kecha bilan solishtirish, noaniqliklarni topish")}
        ${it('production', 'factory', 'blue', 'Ishlab chiqarish', 'Tarix va retseptlar')}
        ${it('sales', 'receipt', 'green', 'Savdo va mijozlar', "Buyurtmalar, to'lovlar, qarzlar")}
        ${it('dashboard', 'trend', 'amber', 'Tahlil', "Ko'rsatkichlar va 14 kunlik grafik")}
      </div>
      <div class="list">
        ${it('history', 'history', 'gray', 'Kim nima qildi', "Barcha o'zgarishlar tarixi")}
        ${it('settings', 'sliders', 'gray', 'Sozlamalar', 'Kurs, xodimlar, bildirishnomalar')}
      </div>`;
  };

  // ---------- Tahlil ----------
  VIEWS.dashboard = async () => {
    const d = await api('/dashboard');
    const max = Math.max(1, ...d.series.map((s) => Math.max(s.produced, s.raw_in, s.raw_out)));
    const W = 340, H = 150, bw = W / d.series.length;
    const y = (v) => H - 18 - (v / max) * (H - 28);
    const bars = d.series.map((s, i) => `<rect x="${i * bw + bw * 0.2}" y="${y(s.produced)}" width="${bw * 0.6}" height="${Math.max(H - 18 - y(s.produced), 1.5)}" rx="4" fill="var(--primary)" opacity="${i === d.series.length - 1 ? 1 : 0.35}"/>`).join('');
    const line = (k, c) => `<polyline points="${d.series.map((s, i) => `${i * bw + bw / 2},${y(s[k])}`).join(' ')}" fill="none" stroke="${c}" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/>`;
    const labels = d.series.map((s, i) => (i % 3 === 1 || i === d.series.length - 1 ? `<text x="${i * bw + bw / 2}" y="${H - 3}" font-size="9.5" text-anchor="middle" fill="var(--text-3)">${s.date.slice(8)}.${s.date.slice(5, 7)}</text>` : '')).join('');
    const open = (d.orders.new || 0) + (d.orders.in_progress || 0) + (d.orders.ready || 0);
    const kpi = (i, tone, label, val, foot, to = '') => `<div class="kpi ${to ? 'tap' : ''}" ${to ? `data-go="${to}"` : ''}><div class="k-top"><span class="k-label">${label}</span><span class="k-ico tone-${tone}">${ic(i)}</span></div><div class="k-val num">${val}</div><div class="k-foot">${foot}</div></div>`;
    return `<div class="page-title">Tahlil</div><div class="page-sub">Umumiy ko'rsatkichlar · kurs ${fmt(d.rate)}</div>
      <div class="kpis">
        ${kpi('layers', 'blue', 'Xomashyo', short(d.raw_value), `${d.counts.raw} xil · $${fmt(d.raw_value / d.rate)}`)}
        ${kpi('box', 'violet', 'Tayyor mahsulot', short(d.product_value), `${d.counts.product} xil · $${fmt(d.product_value / d.rate)}`)}
        ${kpi('alert', d.low.length ? 'red' : 'green', 'Kam qolgan', d.low.length, d.low.length ? 'buyurtma kerak' : 'hammasi yetarli', 'stock')}
        ${kpi('receipt', 'amber', 'Ochiq buyurtmalar', open, `tayyor: ${d.orders.ready || 0}`, 'sales')}
        ${kpi('wallet', 'green', 'Mijozlar qarzi', short(d.receivable), "bizga to'lashi kerak")}
        ${kpi('wallet', 'red', 'Bizning qarz', short(d.payable), "ta'minotchilarga")}
      </div>
      <div class="card chart"><div class="card-title">So'nggi 14 kun</div>
        <svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">${bars}${line('raw_in', 'var(--green)')}${line('raw_out', 'var(--red)')}${labels}</svg>
        <div class="legend"><span><i style="background:var(--primary)"></i>Ishlab chiqarildi</span><span><i style="background:var(--green)"></i>Xomashyo keldi</span><span><i style="background:var(--red)"></i>Xomashyo ishlatildi</span></div>
      </div>
      ${section("So'nggi o'zgarishlar", `<button class="link" data-go="history">Hammasi ${ic('right')}</button>`)}
      <div class="list">${d.recent.length ? d.recent.map(feedRow).join('') : empty('history', "Hali o'zgarish yo'q")}</div>`;
  };

  function feedRow(a) {
    const [i, t] = { create: ['plus', 'green'], update: ['edit', 'amber'], delete: ['trash', 'red'], system: ['sliders', 'blue'] }[a.action] || ['list', 'gray'];
    return `<div class="feed-item"><div class="feed-dot tone-${t}">${ic(i)}</div><div class="grow"><div class="feed-text">${String(a.summary).replace(/\n/g, '<br>')}</div><div class="feed-meta">${esc(a.user_name || 'Tizim')} · ${timeAgo(a.created_at)}</div></div></div>`;
  }

  // ---------- Tarix ----------
  VIEWS.history = async () => {
    const ents = [['', 'Hammasi'], ['movement', 'Ombor'], ['production', 'Ishlab chiqarish'], ['order', 'Buyurtmalar'], ['payment', "To'lovlar"], ['material', "Ro'yxat"], ['user', 'Xodimlar']];
    const { items } = await api('/audit' + (S.histEntity ? '?entity=' + S.histEntity : ''));
    return `<div class="page-title">Kim nima qildi</div><div class="page-sub">Har bir o'zgarish shu yerda saqlanadi</div>
      <div class="chips">${ents.map(([k, l]) => `<button data-a="histEnt" data-e="${k}" class="${S.histEntity === k ? 'on' : ''}">${l}</button>`).join('')}</div>
      <div class="list" id="histList">${items.length ? items.map(feedRow).join('') : empty('history', "Bo'sh")}</div>
      ${items.length === 60 ? `<button class="btn ghost" data-a="histMore" data-before="${items[items.length - 1].id}">Yana yuklash</button>` : ''}`;
  };
  ACT.histEnt = (d) => { S.histEntity = d.e; tap(); render(true); };
  ACT.histMore = async (d, el) => {
    const { items } = await api('/audit?before=' + d.before + (S.histEntity ? '&entity=' + S.histEntity : ''));
    $('#histList').insertAdjacentHTML('beforeend', items.map(feedRow).join(''));
    if (items.length < 60) el.remove(); else el.dataset.before = items[items.length - 1].id;
  };

  // ---------- Ishlab chiqarish ----------
  VIEWS.production = async () => {
    const [{ items }] = await Promise.all([api('/productions'), loadMats()]);
    const products = S.mats.filter((m) => m.kind === 'product');
    const byDate = {};
    items.forEach((p) => (byDate[p.date] = byDate[p.date] || []).push(p));
    return `<div class="page-title">Ishlab chiqarish</div><div class="page-sub">Retsept bo'yicha xomashyo avtomatik ayriladi</div>
      ${can('worker') ? `<button class="btn lg" data-a="quick" data-type="prod" style="margin-bottom:6px">${ic('factory')} Ishlab chiqarishni yozish</button>` : ''}
      ${section('Retseptlar')}
      <div class="list">${products.length ? products.map((p) => `<div class="item tap" data-a="recipeEdit" data-id="${p.id}">${avatar('', 'flask', 'violet')}<div class="grow"><div class="title">${esc(p.name)}</div><div class="meta">Omborda ${q2(p.balance)} ${u(p.unit)}</div></div>${ic('right', 'chev')}</div>`).join('') : empty('box', "Tayyor mahsulot yo'q", "<div class=\"small\">Ombor bo'limida qo'shing</div>")}</div>
      ${section("So'nggi 30 kun")}
      ${Object.keys(byDate).length ? Object.entries(byDate).map(([date, ps]) => `<div class="small muted" style="margin:12px 4px 7px;font-weight:600">${date === today() ? 'Bugun' : date === today(-1) ? 'Kecha' : dmy(date)}</div>
        <div class="list">${ps.map((p) => `<div class="item">${avatar('', 'factory', 'blue')}<div class="grow"><div class="title">${esc(p.name)}</div><div class="meta">${esc(p.user_name || '')}${p.shift ? ' · ' + esc(p.shift) : ''}${p.note ? ' · ' + esc(p.note) : ''}</div></div><div class="end"><div class="qty num green">+${q2(p.qty)}</div><div class="unit">${u(p.unit)}</div></div>${can('admin') ? `<button class="icon-btn" data-a="prodDel" data-id="${p.id}">${ic('trash')}</button>` : ''}</div>`).join('')}</div>`).join('') : `<div class="card">${empty('factory', "Hali yozuv yo'q")}</div>`}`;
  };
  ACT.prodDel = async (d) => {
    if (!await ask('Bekor qilinsinmi? Xomashyo omborga qaytadi.')) return;
    try { await api('/productions/' + d.id, { method: 'DELETE' }); toast('Bekor qilindi', 'ok'); render(true); } catch (e) { fail(e); }
  };
  ACT.recipeEdit = async (d) => {
    await loadMats();
    const m = await api('/materials/' + d.id);
    const raws = S.mats.filter((x) => x.kind === 'raw');
    const row = (r = {}) => `<div class="lines-row"><select><option value="">Xomashyo…</option>${raws.map((x) => `<option value="${x.id}" ${x.id === r.material_id ? 'selected' : ''}>${esc(x.name)} (${u(x.unit)})</option>`).join('')}</select><input inputmode="decimal" placeholder="sarf" value="${r.qty ?? ''}"><button type="button" class="icon-btn" data-rm>${ic('x')}</button></div>`;
    openSheet(head('Retsept', `${esc(m.name)} — 1 ${u(m.unit)} uchun qancha xomashyo ketadi`, avatar('', 'flask', 'violet')) + `
      <form id="rf"><div id="rrows">${(m.recipe.length ? m.recipe : [{}]).map(row).join('')}</div>
      <button type="button" class="btn sm ghost" id="radd" style="margin:2px 0 16px">${ic('plus')} Xomashyo qo'shish</button>
      ${can('manager') ? `<button class="btn lg">${ic('check')} Saqlash</button>` : ''}</form>`, (root) => {
      root.addEventListener('click', (e) => { if (e.target.closest('[data-rm]')) e.target.closest('.lines-row').remove(); });
      $('#radd').onclick = () => $('#rrows').insertAdjacentHTML('beforeend', row());
      $('#rf').onsubmit = async (e) => {
        e.preventDefault();
        const items = [...root.querySelectorAll('.lines-row')].map((r) => ({ material_id: Number(r.querySelector('select').value), qty: String(parseNum(r.querySelector('input').value)) })).filter((x) => x.material_id && Number(x.qty) > 0);
        try { await api('/recipes/' + d.id, { method: 'PUT', body: { items } }); haptic(); toast('Retsept saqlandi', 'ok'); S.dirty = true; closeSheet(); } catch (er) { fail(er); }
      };
    });
  };

  // ---------- Savdo ----------
  VIEWS.sales = async () => {
    const tab = S.salesTab;
    let body;
    if (tab === 'orders') {
      const { items } = await api('/orders');
      body = items.length ? `<div class="list">${items.map((o) => `<div class="item tap" data-a="orderOpen" data-id="${o.id}">${avatar(o.partner_name || '#')}<div class="grow"><div class="title ellipsis">${esc(o.partner_name || 'Mijozsiz')} <span class="faint">#${o.id}</span></div><div class="meta">${dmy(o.date)}${o.due_date ? ' · muddat ' + dmy(o.due_date) : ''}</div></div><div class="end"><div class="qty num">${short(o.total)}</div><span class="tag tone-${ORDER[o.status][1]}">${ORDER[o.status][0]}</span></div></div>`).join('')}</div>` : `<div class="card">${empty('receipt', "Buyurtmalar yo'q")}</div>`;
    } else {
      const items = (await loadPartners()).filter((p) => p.type === (tab === 'clients' ? 'client' : 'supplier'));
      body = items.length ? `<div class="list">${items.map((p) => `<div class="item tap" data-a="partnerOpen" data-id="${p.id}">${avatar(p.name)}<div class="grow"><div class="title ellipsis">${esc(p.name)}</div><div class="meta">${esc(p.phone || '—')}</div></div><div class="end"><div class="qty num ${p.balance > 0 ? 'green' : p.balance < 0 ? 'red' : 'faint'}">${short(Math.abs(p.balance))}</div><div class="unit">${p.balance > 0 ? 'bizga qarz' : p.balance < 0 ? 'bizning qarz' : 'hisob toza'}</div></div></div>`).join('')}</div>` : `<div class="card">${empty('users', "Ro'yxat bo'sh")}</div>`;
    }
    return `<div class="page-title">Savdo</div><div class="page-sub">Buyurtmalar, mijozlar va qarzlar</div>
      <div class="seg"><button data-a="salesTab" data-t="orders" class="${tab === 'orders' ? 'on' : ''}">Buyurtmalar</button><button data-a="salesTab" data-t="clients" class="${tab === 'clients' ? 'on' : ''}">Mijozlar</button><button data-a="salesTab" data-t="suppliers" class="${tab === 'suppliers' ? 'on' : ''}">Ta'minotchilar</button></div>${body}`;
  };
  AFTER.sales = () => { if (can('manager')) document.body.insertAdjacentHTML('beforeend', `<button class="fab" data-a="${S.salesTab === 'orders' ? 'orderNew' : 'partnerNew'}" aria-label="Qo'shish">${ic('plus')}</button>`); };
  ACT.salesTab = (d) => { S.salesTab = d.t; tap(); render(true); };

  ACT.partnerNew = () => partnerForm({ type: S.salesTab === 'suppliers' ? 'supplier' : 'client' });
  ACT.partnerEdit = () => partnerForm(S._partner);
  function partnerForm(p) {
    openSheet(head(p.id ? "O'zgartirish" : p.type === 'client' ? 'Yangi mijoz' : "Yangi ta'minotchi", '', avatar('', 'user', 'blue')) + `<form id="ptf">
      <div class="field"><label>Nomi / F.I.Sh</label><input name="name" required value="${esc(p.name || '')}"></div>
      <div class="field"><label>Telefon</label><input name="phone" type="tel" value="${esc(p.phone || '')}" placeholder="+998"></div>
      <div class="field"><label>Manzil</label><input name="address" value="${esc(p.address || '')}"></div>
      <div class="field"><label>Izoh</label><textarea name="note">${esc(p.note || '')}</textarea></div>
      <button class="btn lg">${ic('check')} Saqlash</button>
      ${p.id ? `<button type="button" class="btn danger" style="margin-top:10px" id="ptArch">${ic('trash')} Ro'yxatdan olib tashlash</button>` : ''}</form>`, () => {
      $('#ptf').onsubmit = async (e) => {
        e.preventDefault();
        const body = { ...formData(e.target), type: p.type };
        try { if (p.id) await api('/partners/' + p.id, { method: 'PUT', body }); else await api('/partners', { method: 'POST', body }); haptic(); toast('Saqlandi', 'ok'); S.dirty = true; closeSheet(); } catch (er) { fail(er); }
      };
      if (p.id) $('#ptArch').onclick = async () => {
        if (!await ask('Olib tashlansinmi?')) return;
        try { await api('/partners/' + p.id, { method: 'PUT', body: { ...p, active: 0 } }); S.dirty = true; closeSheet(); } catch (er) { fail(er); }
      };
    });
  }
  ACT.partnerOpen = async (d) => {
    const p = await api('/partners/' + d.id).catch(fail);
    if (!p) return;
    S._partner = p;
    const cl = p.type === 'client';
    openSheet(head(esc(p.name), `${p.phone ? `<a href="tel:${esc(p.phone)}" style="color:var(--primary)">${esc(p.phone)}</a>` : ''} ${esc(p.address || '')}`, avatar(p.name)) + `
      <div class="stats"><div class="stat"><b class="num">${short(cl ? p.sold : p.bought)}</b><span>${cl ? 'Sotildi' : 'Olindi'}</span></div><div class="stat"><b class="num">${short(cl ? p.paid_in : p.paid_out)}</b><span>To'langan</span></div><div class="stat"><b class="num ${p.balance > 0 ? 'green' : p.balance < 0 ? 'red' : ''}">${short(Math.abs(p.balance))}</b><span>${p.balance > 0 ? 'bizga qarz' : p.balance < 0 ? 'bizning qarz' : "qarz yo'q"}</span></div></div>
      ${can('manager') ? `<div class="btn-row"><button class="btn" data-a="payNew" data-id="${p.id}" data-dir="${cl ? 'in' : 'out'}">${ic('wallet')} ${cl ? "To'lov olish" : "To'lov berish"}</button>${cl ? `<button class="btn ghost" data-a="orderNew" data-partner="${p.id}">${ic('receipt')} Buyurtma</button>` : `<button class="btn ghost" data-a="partnerEdit">${ic('edit')} O'zgartirish</button>`}</div>` : ''}
      ${cl ? section('Buyurtmalar') + `<div class="list">${p.orders.length ? p.orders.map((o) => `<div class="item tap" data-a="orderOpen" data-id="${o.id}"><div class="grow"><div class="title">#${o.id} · ${dmy(o.date)}</div></div><div class="end"><div class="qty num">${fmt(o.total)}</div><span class="tag tone-${ORDER[o.status][1]}">${ORDER[o.status][0]}</span></div></div>`).join('') : empty('receipt', "Yo'q")}</div>`
        : section('Olib kelganlari') + `<div class="list">${p.supplies.length ? p.supplies.map((x) => moveRow(x)).join('') : empty('truck', "Yo'q")}</div>`}
      ${section("To'lovlar")}<div class="list">${p.payments.length ? p.payments.map((x) => `<div class="item">${avatar('', 'wallet', x.direction === 'in' ? 'green' : 'red')}<div class="grow"><div class="title num">${fmt(x.amount, 2)} ${x.currency === 'USD' ? '$' : "so'm"}</div><div class="meta">${dmy(x.date)} · ${esc(x.method || '')} · ${esc(x.user_name || '')}${x.note ? ' · ' + esc(x.note) : ''}</div></div>${can('admin') ? `<button class="icon-btn" data-a="payDel" data-id="${x.id}">${ic('trash')}</button>` : ''}</div>`).join('') : empty('wallet', "Yo'q")}</div>
      ${cl && can('manager') ? `<button class="btn ghost" data-a="partnerEdit">${ic('edit')} O'zgartirish</button>` : ''}`);
  };
  ACT.payNew = (d) => {
    openSheet(head(d.dir === 'in' ? "To'lov olish" : "To'lov berish", '', avatar('', 'wallet', d.dir === 'in' ? 'green' : 'red')) + `<form id="payf">
      <div class="grid2"><div class="field"><label>Summa</label><input name="amount" inputmode="decimal" required></div><div class="field"><label>Valyuta</label><select name="currency"><option value="UZS">so'm</option><option value="USD">$</option></select></div></div>
      <div class="grid2"><div class="field"><label>Qanday</label><select name="method"><option>naqd</option><option>karta</option><option>bank</option></select></div><div class="field"><label>Sana</label><input type="date" name="date" value="${today()}"></div></div>
      <div class="field"><label>Izoh</label><input name="note"></div><button class="btn lg">${ic('check')} Saqlash</button></form>`, () => {
      $('#payf').onsubmit = async (e) => {
        e.preventDefault();
        const b = formData(e.target);
        try { await api('/payments', { method: 'POST', body: { ...b, amount: String(parseNum(b.amount)), partner_id: d.id, direction: d.dir, order_id: d.order || null } }); haptic(); toast("To'lov saqlandi", 'ok'); S.dirty = true; closeSheet(); } catch (er) { fail(er); }
      };
    });
  };
  ACT.payDel = async (d) => {
    if (!await ask("To'lov o'chirilsinmi?")) return;
    try { await api('/payments/' + d.id, { method: 'DELETE' }); toast("O'chirildi", 'ok'); S.dirty = true; closeSheet(); } catch (e) { fail(e); }
  };
  ACT.orderNew = async (d) => {
    await Promise.all([loadMats(), loadPartners()]);
    const products = S.mats.filter((m) => m.kind === 'product');
    const clients = S.partners.filter((p) => p.type === 'client');
    const row = () => `<div class="lines-row order"><select class="oi-p"><option value="">Mahsulot…</option>${products.map((p) => `<option value="${p.id}" data-price="${p.price}">${esc(p.name)} (${q2(p.balance)})</option>`).join('')}</select><input class="oi-q" inputmode="decimal" placeholder="soni"><input class="oi-pr" inputmode="decimal" placeholder="narx"><button type="button" class="icon-btn" data-rm>${ic('x')}</button></div>`;
    openSheet(head('Yangi buyurtma', '', avatar('', 'receipt', 'green')) + `<form id="of">
      <div class="field"><label>Mijoz</label><select name="partner_id"><option value="">Mijozsiz</option>${clients.map((c) => `<option value="${c.id}" ${Number(d.partner) === c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></div>
      <div class="field" style="margin-bottom:6px"><label>Mahsulotlar · soni · narxi</label></div>
      <div id="orows">${row()}</div>
      <button type="button" class="btn sm ghost" id="oadd" style="margin:2px 0 14px">${ic('plus')} Qator</button>
      <div class="grid2"><div class="field"><label>Muddat</label><input type="date" name="due_date"></div><div class="field"><label>Valyuta</label><select name="currency"><option value="UZS">so'm</option><option value="USD">$</option></select></div></div>
      <div class="field"><label>Izoh</label><input name="note"></div>
      <div class="card row between" style="background:var(--surface-2);box-shadow:none"><span class="muted">Jami</span><b class="num" style="font-size:20px" id="otot">0</b></div>
      <button class="btn lg">${ic('check')} Buyurtma yaratish</button></form>`, (root) => {
      const recalc = () => { let t = 0; root.querySelectorAll('#orows .lines-row').forEach((r) => { t += parseNum(r.querySelector('.oi-q').value) * parseNum(r.querySelector('.oi-pr').value); }); $('#otot').textContent = fmt(t, 2); };
      root.addEventListener('input', recalc);
      root.addEventListener('change', (e) => { if (e.target.classList.contains('oi-p')) { const pr = e.target.selectedOptions[0]?.dataset.price; const inp = e.target.parentElement.querySelector('.oi-pr'); if (pr && !inp.value) inp.value = pr; recalc(); } });
      root.addEventListener('click', (e) => { if (e.target.closest('[data-rm]')) { e.target.closest('.lines-row').remove(); recalc(); } });
      $('#oadd').onclick = () => $('#orows').insertAdjacentHTML('beforeend', row());
      $('#of').onsubmit = async (e) => {
        e.preventDefault();
        const items = [...root.querySelectorAll('#orows .lines-row')].map((r) => ({ product_id: Number(r.querySelector('.oi-p').value), qty: String(parseNum(r.querySelector('.oi-q').value)), price: String(parseNum(r.querySelector('.oi-pr').value)) })).filter((x) => x.product_id && Number(x.qty) > 0);
        try { const o = await api('/orders', { method: 'POST', body: { ...formData(e.target), items } }); haptic(); toast(`Buyurtma #${o.id} yaratildi`, 'ok'); S.salesTab = 'orders'; S.dirty = true; closeSheet(); } catch (er) { fail(er); }
      };
    });
  };
  ACT.orderOpen = async (d) => {
    const o = await api('/orders/' + d.id).catch(fail);
    if (!o) return;
    const next = { new: ['in_progress', 'ready', 'shipped'], in_progress: ['ready', 'shipped'], ready: ['shipped'], shipped: [], cancelled: [] }[o.status];
    const paid = o.payments.reduce((s, p) => s + p.amount, 0);
    const btn = (s) => `<button class="btn ${s === 'shipped' ? '' : 'ghost'}" data-a="orderStatus" data-id="${o.id}" data-s="${s}">${s === 'shipped' ? ic('truck') + " Jo'natish" : ORDER[s][0]}</button>`;
    openSheet(head(`Buyurtma #${o.id}`, `${esc(o.partner_name || 'Mijozsiz')} · ${dmy(o.date)}${o.due_date ? ' · muddat ' + dmy(o.due_date) : ''}`, avatar('', 'receipt', ORDER[o.status][1])) + `
      <span class="tag tone-${ORDER[o.status][1]}">${ORDER[o.status][0]}</span>
      <div class="list" style="margin-top:12px">${o.items.map((i) => `<div class="item"><div class="grow"><div class="title">${esc(i.name)}</div><div class="meta">${q2(i.qty)} ${u(i.unit)} × ${fmt(i.price, 2)} · omborda ${q2(i.balance)}${o.status !== 'shipped' && i.balance < i.qty ? ' <span class="red">· yetmaydi</span>' : ''}</div></div><b class="num">${fmt(i.qty * i.price)}</b></div>`).join('')}</div>
      <div class="row between" style="margin:4px 4px 14px"><span class="muted">Jami</span><b class="num" style="font-size:20px">${fmt(o.total, 2)} ${o.currency === 'USD' ? '$' : "so'm"}</b></div>
      ${paid ? `<div class="small muted" style="margin:-8px 4px 14px">To'langan: ${fmt(paid)}</div>` : ''}
      ${o.note ? `<div class="card" style="background:var(--surface-2);box-shadow:none">${esc(o.note)}</div>` : ''}
      ${can('manager') ? `${next.length ? `<div class="btn-row">${next.filter((s) => s !== 'shipped').slice(0, 2).map(btn).join('')}${btn('shipped')}</div>` : ''}
        ${o.partner_id && o.status !== 'cancelled' ? `<button class="btn ghost" data-a="payNew" data-id="${o.partner_id}" data-dir="in" data-order="${o.id}" style="margin-bottom:10px">${ic('wallet')} To'lov qabul qilish</button>` : ''}
        ${o.status !== 'cancelled' && (o.status !== 'shipped' || can('admin')) ? `<button class="btn danger" data-a="orderStatus" data-id="${o.id}" data-s="cancelled">Bekor qilish</button>` : ''}` : ''}
      <p class="small muted" style="margin-top:14px">Jo'natilganda mahsulot ombordan avtomatik ayriladi va mijoz hisobiga yoziladi.</p>`);
  };
  ACT.orderStatus = async (d) => {
    if (d.s === 'cancelled' && !await ask('Buyurtma bekor qilinsinmi?')) return;
    try { await api(`/orders/${d.id}/status`, { method: 'PUT', body: { status: d.s } }); haptic(); toast('Holat yangilandi', 'ok'); S.dirty = true; closeSheet(); } catch (e) { fail(e); }
  };

  // ---------- Sozlamalar ----------
  VIEWS.settings = async () => {
    const s = S.settings;
    const users = can('admin') ? (await api('/users')).items : [];
    return `<div class="page-title">Sozlamalar</div><div class="page-sub">Profil, korxona va xodimlar</div>
      <div class="card"><div class="row">${avatar(S.me.name)}<div><b>${esc(S.me.name)}</b><div class="small muted">${ROLE[S.me.role]}</div></div></div>
        <div class="field" style="margin:14px 0 0"><label>Telegramga xabar kelsinmi?</label><select id="myNotify">
          <option value="all" ${S.me.notify === 'all' ? 'selected' : ''}>Ha, har bir o'zgarish haqida</option>
          <option value="important" ${S.me.notify === 'important' ? 'selected' : ''}>Faqat muhimlari</option>
          <option value="off" ${S.me.notify === 'off' ? 'selected' : ''}>Yo'q</option></select></div></div>
      ${can('admin') ? `<form class="card" id="setForm"><div class="card-title">Korxona</div>
        <div class="field"><label>Korxona nomi</label><input name="company" value="${esc(s.company)}"></div>
        <div class="field"><label>Dollar kursi, so'm</label><input name="usd_rate" inputmode="decimal" value="${s.usd_rate}"></div>
        <label class="check"><input type="checkbox" name="daily_report" ${s.daily_report !== '0' ? 'checked' : ''}> Har kuni 18:00 da hisobot va tahlil yuborilsin</label>
        <button class="btn" style="margin-top:10px">${ic('check')} Saqlash</button></form>
      ${section(`Xodimlar · ${users.length}`)}
      <div class="list">${users.map((x) => `<div class="item tap" data-a="userEdit" data-id="${x.id}">${avatar(x.name)}<div class="grow"><div class="title">${esc(x.name)}${x.id === S.me.id ? ' <span class="faint">(siz)</span>' : ''}</div><div class="meta">${x.username ? '@' + esc(x.username) + ' · ' : ''}${ROLE[x.role]}</div></div><span class="tag tone-${x.status === 'active' ? 'green' : x.status === 'pending' ? 'amber' : 'red'}">${x.status === 'active' ? 'faol' : x.status === 'pending' ? 'kutmoqda' : 'bloklangan'}</span></div>`).join('')}</div>
      <p class="small muted" style="margin:0 4px 16px">Yangi xodim botga /start yozadi — sizga «ruxsat berish» tugmasi keladi.</p>` : ''}
      <div class="card"><div class="card-title"><span class="row">${ic('shield')} Rollar</span></div>
        ${[['Egasi, Administrator', "Hammasi: ro'yxat, narxlar, o'chirish, xodimlar"], ['Menejer', "Savdo, mijozlar, to'lovlar, retseptlar + ombor"], ['Omborchi', 'Keldi, ishlatildi, ishlab chiqarish'], ['Kuzatuvchi', "Faqat ko'radi"]].map(([a, b]) => `<div class="need"><b>${a}</b><span class="muted" style="text-align:right">${b}</span></div>`).join('')}</div>`;
  };
  AFTER.settings = () => {
    $('#myNotify').onchange = async (e) => { try { await api('/me', { method: 'PUT', body: { notify: e.target.value } }); S.me.notify = e.target.value; toast('Saqlandi', 'ok'); } catch (er) { fail(er); } };
    const f = $('#setForm');
    if (f) f.onsubmit = async (e) => {
      e.preventDefault();
      const d = formData(f);
      try { await api('/settings', { method: 'PUT', body: { ...d, daily_report: d.daily_report ? '1' : '0' } }); await boot(true); haptic(); toast('Saqlandi', 'ok'); } catch (er) { fail(er); }
    };
  };
  ACT.userEdit = async (d) => {
    const { items } = await api('/users');
    const x = items.find((i) => i.id === Number(d.id));
    if (x.role === 'owner') return toast('Egasi — barcha huquqlarga ega');
    openSheet(head(esc(x.name), x.username ? '@' + esc(x.username) : '', avatar(x.name)) + `<form id="uf">
      <div class="field"><label>Rol</label><select name="role">${['admin', 'manager', 'worker', 'viewer'].filter((k) => RANK[k] <= RANK[S.me.role]).map((k) => `<option value="${k}" ${x.role === k ? 'selected' : ''}>${ROLE[k]}</option>`).join('')}</select></div>
      <div class="field"><label>Holat</label><select name="status"><option value="active" ${x.status === 'active' ? 'selected' : ''}>Faol</option><option value="blocked" ${x.status === 'blocked' ? 'selected' : ''}>Bloklangan</option><option value="pending" ${x.status === 'pending' ? 'selected' : ''}>Kutmoqda</option></select></div>
      <button class="btn lg">${ic('check')} Saqlash</button></form>`, () => {
      $('#uf').onsubmit = async (e) => { e.preventDefault(); try { await api('/users/' + x.id, { method: 'PUT', body: formData(e.target) }); haptic(); toast('Saqlandi', 'ok'); S.dirty = true; closeSheet(); } catch (er) { fail(er); } };
    });
  };

  // ---------- AI ----------
  VIEWS.ai = async () => {
    if (!S.ai.length) S.ai = (await api('/ai/history')).items.map((m) => ({ role: m.role, text: m.content }));
    if (!S.mats.length) await loadMats();
    return chatHtml();
  };
  AFTER.ai = () => {
    if (!$('.composer')) document.body.insertAdjacentHTML('beforeend', `<div class="composer"><textarea id="aiIn" rows="1" placeholder="Savol yoki buyruq yozing…"></textarea><button data-a="aiSend" aria-label="Yuborish">${ic('send')}</button></div>`);
    const ta = $('#aiIn');
    ta.oninput = () => { ta.style.height = '44px'; ta.style.height = Math.min(120, ta.scrollHeight) + 'px'; };
    ta.onkeydown = (e) => { if (e.key === 'Enter' && !e.shiftKey && window.innerWidth > 700) { e.preventDefault(); ACT.aiSend(); } };
    setTimeout(() => window.scrollTo(0, document.body.scrollHeight), 30);
  };
  function chatHtml() {
    const sugg = [["Bugun nima bo'ldi?", 'list'], ['Qaysi xomashyo tugayapti?', 'alert'], ['Bugun 1 tonna shakar keldi', 'in'], ['Kakao qo\'shamiz, 20 kg bor', 'plus'], ['Bor xomashyodan qancha mahsulot chiqadi?', 'factory'], ['Qarzdor mijozlar kim?', 'wallet']];
    return `<div class="chat" id="chat">
      ${S.ai.length ? `<div class="row between"><div class="page-title" style="font-size:20px;margin:0">AI yordamchi</div><button class="link" data-a="aiClear">Tozalash</button></div>` : `<div class="card ai-hero"><div class="orb">${ic('spark')}</div><div style="font-size:19px;font-weight:800">AI yordamchi</div>
        <p class="small muted" style="margin:6px 0 0">Ombor bo'yicha savol bering yoki oddiy so'z bilan yozing — men tayyorlayman, siz tasdiqlaysiz.</p>
        <div class="suggest">${sugg.map(([s, i]) => `<button data-a="aiQuick" data-q="${esc(s)}">${ic(i)}${esc(s)}</button>`).join('')}</div></div>`}
      ${S.ai.map(msgHtml).join('')}
      ${S.aiBusy ? '<div class="msg assistant typing"><span></span><span></span><span></span></div>' : ''}
    </div>`;
  }
  function drawChat() { if (S.view !== 'ai') return; $('#view').innerHTML = chatHtml(); setTimeout(() => window.scrollTo(0, document.body.scrollHeight), 30); }
  function msgHtml(m, idx) {
    if (m.role !== 'action') return `<div class="msg ${m.role}">${esc(m.text)}</div>`;
    const a = m.action;
    if (a.kind === 'new_material') {
      return `<div class="ai-action"><div class="row">${avatar('', 'plus', 'green')}<div>Yangi ${a.mkind === 'product' ? 'mahsulot' : 'xomashyo'}: <b>${esc(a.name)}</b>${a.qty ? ` · ${q2(a.qty)} ${u(a.unit)}` : ''}</div></div>
      ${m.done ? `<div class="small ${m.done === 'ok' ? 'green' : 'muted'}" style="margin-top:8px;font-weight:600">${m.done === 'ok' ? '✓ Qo\'shildi' : 'Bekor qilindi'}</div>` : `<div class="row"><button class="btn sm" data-a="aiDo" data-i="${idx}">${ic('check')} Tasdiqlash</button><button class="btn sm ghost" data-a="aiSkip" data-i="${idx}">Bekor</button></div>`}</div>`;
    }
    const mat = S.mats.find((x) => x.id === a.material_id);
    const name = mat ? mat.name : '#' + a.material_id;
    const isP = a.kind === 'production';
    const [mi, mt] = isP ? ['factory', 'blue'] : MOVE_UI[a.type] || ['list', 'gray'];
    const label = isP ? `Ishlab chiqarish: <b>${esc(name)}</b> ${q2(a.qty)} ${u(mat?.unit)}` : `${MOVE[a.type] || a.type}: <b>${esc(name)}</b> ${q2(a.qty)} ${u(mat?.unit)}${a.price ? ' · ' + fmt(a.price, 2) : ''}`;
    return `<div class="ai-action"><div class="row">${avatar('', mi, mt)}<div>${label}</div></div>
      ${m.done ? `<div class="small ${m.done === 'ok' ? 'green' : 'muted'}" style="margin-top:8px;font-weight:600">${m.done === 'ok' ? '✓ Bajarildi' : 'Bekor qilindi'}</div>` : `<div class="row"><button class="btn sm" data-a="aiDo" data-i="${idx}">${ic('check')} Tasdiqlash</button><button class="btn sm ghost" data-a="aiSkip" data-i="${idx}">Bekor</button></div>`}</div>`;
  }
  ACT.aiQuick = (d) => { $('#aiIn').value = d.q; ACT.aiSend(); };
  ACT.aiClear = async () => { await api('/ai/history', { method: 'DELETE' }); S.ai = []; drawChat(); };
  ACT.aiSend = async () => {
    const ta = $('#aiIn');
    const text = ta.value.trim();
    if (!text || S.aiBusy) return;
    ta.value = ''; ta.style.height = '44px';
    S.ai.push({ role: 'user', text });
    S.aiBusy = true; drawChat();
    try {
      const r = await api('/ai', { method: 'POST', body: { message: text } });
      S.ai.push({ role: 'assistant', text: r.reply });
      r.actions.forEach((a) => S.ai.push({ role: 'action', action: a }));
    } catch (e) { S.ai.push({ role: 'assistant', text: '⚠️ ' + e.message }); }
    S.aiBusy = false; drawChat();
  };
  ACT.aiDo = async (d) => {
    const m = S.ai[Number(d.i)];
    const a = m.action;
    try {
      await api('/ai/act', { method: 'POST', body: a }).catch(async (er) => {
        if (er.status === 409 && can('admin') && a.kind !== 'new_material' && await ask(er.message + '\n\nBaribir saqlansinmi?')) return api('/ai/act', { method: 'POST', body: { ...a, force: true } });
        throw er;
      });
      m.done = 'ok'; haptic(); toast('Bajarildi', 'ok'); await loadMats();
    } catch (e) { fail(e); }
    drawChat();
  };
  ACT.aiSkip = (d) => { S.ai[Number(d.i)].done = 'no'; drawChat(); };

  // ---------------- boot ----------------
  async function boot(silent) {
    const r = await api('/me');
    S.me = r.user; S.settings = r.settings;
    $('#company').textContent = r.settings.company || 'CRM';
    $('#subtitle').textContent = ROLE[r.user.role] || '';
    if (silent) return;
    if (S.me.status !== 'active') {
      $('#tabs').hidden = true;
      $('#view').innerHTML = `<div class="gate">${empty(S.me.status === 'blocked' ? 'shield' : 'clock', S.me.status === 'blocked' ? 'Kirish yopilgan' : 'Ruxsat kutilmoqda', `<div class="small">${S.me.status === 'blocked' ? "Administrator bilan bog'laning." : "So'rovingiz administratorga yuborildi. Ruxsat berilgach, bot xabar beradi."}</div>`)}</div>`;
      return;
    }
    await poll();
    setInterval(poll, 5000);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) poll(); });
    go('today');
  }

  if (!tg?.initData) {
    $('#tabs').hidden = true;
    $('#view').innerHTML = `<div class="gate">${empty('msg', 'Telegram orqali oching', "<div class=\"small\">Bu ilova @bisraro_bot ichida ishlaydi. Botni oching va «CRM» tugmasini bosing.</div>")}</div>`;
  } else {
    boot().catch((e) => { $('#view').innerHTML = `<div class="gate">${empty('alert', 'Xatolik', `<div class="small">${esc(e.message)}</div>`)}</div>`; });
  }
})();
