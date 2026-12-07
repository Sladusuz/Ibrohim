/* Ishlab chiqarish CRM — Telegram Mini App */
(() => {
  const tg = window.Telegram?.WebApp;
  tg?.ready();
  tg?.expand();
  try { tg?.disableVerticalSwipes?.(); } catch (_) {}
  try { tg?.setHeaderColor?.('bg_color'); } catch (_) {}

  const $ = (s, r = document) => r.querySelector(s);
  const S = {
    me: null, settings: {}, view: 'today', last: 0, unread: 0, mats: [], partners: [],
    stockKind: 'raw', stockQ: '', salesTab: 'orders', repFrom: today(), repTo: today(), repMode: 'table',
    histEntity: '', sheetOpen: false, dirty: false, ai: [], aiBusy: false,
  };

  // ---------- helpers ----------
  function today(offset = 0) {
    const d = new Date(Date.now() + 5 * 3600e3 + offset * 86400e3);
    return d.toISOString().slice(0, 10);
  }
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  function fmt(n, d = 0) {
    const v = Number(n || 0);
    const [i, f] = Math.abs(v).toFixed(d).split('.');
    return (v < 0 ? '−' : '') + i.replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + (f ? ',' + f : '');
  }
  const q2 = (n) => (Number.isInteger(Number(n)) ? fmt(n) : fmt(n, 2));
  const money = (n) => fmt(n) + " so'm";
  const short = (n) => {
    const a = Math.abs(n);
    if (a >= 1e9) return fmt(n / 1e9, 2) + ' mlrd';
    if (a >= 1e6) return fmt(n / 1e6, 1) + ' mln';
    return fmt(n);
  };
  const UNIT = { kg: 'kg', sht: 'dona', l: 'litr', m: 'metr', qop: 'qop', t: 'tonna' };
  const u = (x) => UNIT[x] || x;
  const MOVE = { opening: "Boshida bor edi", in: 'Keldi', out: 'Ishlatildi', return: 'Qaytib keldi', adjust: "Sanab to'g'rilandi", prod_in: 'Ishlab chiqarildi', prod_out: 'Ishlab chiqarishga ketdi', sale: 'Sotildi' };
  const MOVE_ICO = { opening: '🟦', in: '⬇️', out: '⬆️', return: '↩️', adjust: '📋', prod_in: '🏭', prod_out: '⚙️', sale: '🚚' };
  const ORDER = { new: ['Yangi', 'gray'], in_progress: ['Jarayonda', 'amber'], ready: ['Tayyor', ''], shipped: ["Jo'natildi", 'green'], cancelled: ['Bekor', 'red'] };
  const RANK = { viewer: 0, worker: 1, manager: 2, admin: 3, owner: 4 };
  const can = (r) => S.me && RANK[S.me.role] >= RANK[r];
  const haptic = (t = 'success') => { try { tg?.HapticFeedback?.notificationOccurred(t); } catch (_) {} };
  const timeAgo = (iso) => {
    const t = new Date(iso.replace(' ', 'T') + 'Z').getTime();
    const s = (Date.now() - t) / 1000;
    if (s < 60) return 'hozir';
    if (s < 3600) return Math.floor(s / 60) + ' daq oldin';
    if (s < 86400) return Math.floor(s / 3600) + ' soat oldin';
    return new Date(t + 5 * 3600e3).toISOString().slice(0, 16).replace('T', ' ');
  };
  const stripTags = (s) => String(s || '').replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

  async function api(path, opts = {}) {
    const res = await fetch('/api' + path, {
      method: opts.method || 'GET',
      headers: { 'content-type': 'application/json', 'X-Init-Data': tg?.initData || '' },
      body: opts.body ? JSON.stringify(opts.body) : undefined,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const e = new Error(data.error || 'Xatolik ' + res.status);
      e.status = res.status; e.data = data;
      throw e;
    }
    return data;
  }

  function toast(text, type = '', head = '') {
    const el = document.createElement('div');
    el.className = 'toast ' + type;
    el.innerHTML = (head ? `<div class="t-head">${esc(head)}</div>` : '') + esc(text).replace(/\n/g, '<br>');
    $('#toasts').prepend(el);
    setTimeout(() => el.remove(), type === 'err' ? 5000 : 3800);
    while ($('#toasts').children.length > 3) $('#toasts').lastChild.remove();
  }
  const fail = (e) => { haptic('error'); toast(e.message, 'err'); };

  function formData(form) {
    const o = {};
    for (const el of form.elements) {
      if (!el.name) continue;
      if (el.type === 'checkbox') o[el.name] = el.checked;
      else o[el.name] = el.value;
    }
    return o;
  }

  // ---------- sheet ----------
  function openSheet(html, onMount) {
    $('#sheet-body').innerHTML = `<button class="close" data-close>✕</button>` + html;
    $('#sheet').hidden = false;
    $('#sheet-backdrop').hidden = false;
    $('#sheet').scrollTop = 0;
    S.sheetOpen = true;
    tg?.BackButton?.show();
    onMount && onMount($('#sheet-body'));
  }
  function closeSheet() {
    $('#sheet').hidden = true;
    $('#sheet-backdrop').hidden = true;
    S.sheetOpen = false;
    if (MAIN.includes(S.view)) tg?.BackButton?.hide();
    if (S.dirty) { S.dirty = false; render(); }
  }
  $('#sheet-backdrop').onclick = closeSheet;
  tg?.BackButton?.onClick(() => { if (S.sheetOpen) closeSheet(); else go(MAIN.includes(S.view) ? 'today' : 'more'); });

  // ---------- navigation ----------
  const MAIN = ['today', 'stock', 'report', 'more'];
  function go(view) {
    if (S.sheetOpen) closeSheet();
    S.view = view;
    document.querySelectorAll('#tabs button').forEach((b) => b.classList.toggle('active', b.dataset.go === view || (b.dataset.go === 'more' && !MAIN.includes(view))));
    if (MAIN.includes(view)) tg?.BackButton?.hide(); else tg?.BackButton?.show();
    window.scrollTo(0, 0);
    if (view === 'history') { S.unread = 0; updateBadge(); }
    render();
  }

  document.addEventListener('click', (e) => {
    const g = e.target.closest('[data-go]');
    if (g) { e.preventDefault(); go(g.dataset.go); return; }
    if (e.target.closest('[data-close]')) { closeSheet(); return; }
    const a = e.target.closest('[data-a]');
    if (a && ACT[a.dataset.a]) { e.preventDefault(); ACT[a.dataset.a](a.dataset, a); }
  });

  function render() {
    const fn = VIEWS[S.view];
    $('#view').innerHTML = '<div class="loader"><div class="spinner"></div></div>';
    $('.fab')?.remove();
    $('.composer')?.remove();
    fn().catch((e) => {
      $('#view').innerHTML = `<div class="empty"><div class="e-ico">⚠️</div>${esc(e.message)}<br><br><button class="btn sm sec" data-go="${S.view}">Qayta urinish</button></div>`;
    });
  }

  async function loadMats() {
    S.mats = (await api('/materials')).items;
    return S.mats;
  }
  async function loadPartners() {
    S.partners = (await api('/partners')).items;
    return S.partners;
  }

  // ---------- live updates ----------
  function updateBadge() {
    const b = $('#badge');
    b.hidden = !S.unread;
    b.textContent = S.unread > 99 ? '99+' : S.unread;
  }
  let pollFails = 0;
  async function poll() {
    try {
      const r = await api('/changes?since=' + S.last);
      pollFails = 0;
      $('#live').classList.remove('off');
      $('#liveText').textContent = 'Jonli';
      if (S.last && r.items.length) {
        const foreign = r.items.filter((i) => i.user_id !== S.me.id);
        foreign.slice(0, 3).reverse().forEach((i) => toast(stripTags(i.summary), '', (i.user_name || 'Tizim') + ' · yangi o\'zgarish'));
        if (foreign.length) haptic('success');
        if (S.view !== 'history') { S.unread += foreign.length; updateBadge(); }
        if (S.sheetOpen) S.dirty = true;
        else if (S.view !== 'ai') render();
      }
      S.last = r.last_id;
    } catch (e) {
      if (++pollFails > 2) { $('#live').classList.add('off'); $('#liveText').textContent = 'Aloqa yo\'q'; }
    }
  }

  // ---------- views ----------
  const VIEWS = {};
  const ACT = {};
  // ======== SODDA ASOSIY EKRAN ========
  VIEWS.today = async () => {
    const [{ items }] = await Promise.all([api(`/movements?from=${today()}&to=${today()}&limit=300`), loadMats()]);
    const low = S.mats.filter((m) => m.min_stock > 0 && m.balance < m.min_stock);
    const empty = !S.mats.length;
    const day = new Date(Date.now() + 5 * 3600e3).toISOString().slice(0, 10).split('-').reverse().join('.');
    const list = items.filter((x) => x.type !== 'prod_out');
    $('#view').innerHTML = `
      <div class="hello">Bugun, ${day}</div>
      ${empty ? `<div class="card step">
          <div class="step-n">1-qadam</div>
          <b>Ombordagi narsalaringizni yozing</b>
          <p class="small muted">Masalan: un, shakar, yog'… Har birini alohida qatorga. Bir marta qilinadi.</p>
          ${can('admin') ? '<button class="btn" data-a="setupList">✍️ Ro\'yxatni yozish</button>' : '<p class="small">Buni administrator qiladi.</p>'}
        </div>` : `
      <div class="big-actions">
        <button class="ba in" data-a="quick" data-type="in"><span>⬇️</span><b>Keldi</b><small>omborga kirdi</small></button>
        <button class="ba out" data-a="quick" data-type="out"><span>⬆️</span><b>Ishlatildi</b><small>ombordan chiqdi</small></button>
        <button class="ba prod" data-a="quick" data-type="prod"><span>🏭</span><b>Ishlab chiqardik</b><small>tayyor mahsulot</small></button>
      </div>`}
      ${low.length ? `<div class="card warn" data-go="stock"><b>⚠️ Tugayapti:</b> ${low.map((m) => `${esc(m.name)} (${q2(m.balance)} ${u(m.unit)})`).join(', ')}</div>` : ''}
      ${empty ? '' : `<h3>Bugun nima bo'ldi${list.length ? ` · ${list.length} ta` : ''}</h3>
      ${list.length ? `<div class="list">${list.map(todayRow).join('')}</div>` : `<div class="empty"><div class="e-ico">📝</div>Bugun hali hech narsa yozilmadi.<br>Yuqoridagi tugmalardan birini bosing.</div>`}`}`;
  };

  function todayRow(mv) {
    const pos = mv.delta >= 0;
    const t = mv.created_at ? new Date(mv.created_at.replace(' ', 'T') + 'Z').getTime() + 5 * 3600e3 : 0;
    const hhmm = t ? new Date(t).toISOString().slice(11, 16) : '';
    return `<div class="item"><div class="av" style="font-size:16px">${MOVE_ICO[mv.type] || '•'}</div>
      <div class="grow"><div class="title ellipsis">${esc(mv.name)}</div><div class="meta">${MOVE[mv.type]} · ${esc(mv.user_name || '')} · ${hhmm}</div></div>
      <div class="right"><div class="big num ${pos ? 'green' : 'red'}">${pos ? '+' : '−'}${q2(Math.abs(mv.delta))}</div><div class="meta">${u(mv.unit)}</div></div>
      ${(can('admin') || mv.user_id === S.me.id) && ['in', 'out', 'return', 'adjust'].includes(mv.type) ? `<button class="x-btn" data-a="moveDel" data-id="${mv.id}" title="Xato bo'lsa o'chirish">✕</button>` : ''}</div>`;
  }

  // Tezkor yozish: 1) nimani tanlang 2) qancha — Saqlash
  ACT.quick = async (d) => {
    await loadMats();
    const type = d.type;
    const isProd = type === 'prod';
    const Q = { in: ['⬇️ Nima keldi?', 'Necha keldi?'], out: ['⬆️ Nima ishlatildi?', 'Qancha ishlatildi?'], prod: ['🏭 Nima ishlab chiqardingiz?', 'Qancha chiqdi?'] }[type];
    let kind = isProd ? 'product' : 'raw';
    const step1 = () => {
      const items = S.mats.filter((m) => m.kind === kind);
      openSheet(`<h2>${Q[0]}</h2>
        ${isProd ? '' : `<div class="seg"><button data-k="raw" class="${kind === 'raw' ? 'active' : ''}">Xomashyo</button><button data-k="product" class="${kind === 'product' ? 'active' : ''}">Tayyor mahsulot</button></div>`}
        ${items.length > 8 ? '<input class="search" id="qs" placeholder="Qidirish...">' : ''}
        <div class="pick" id="pick">${items.map((m) => `<button data-id="${m.id}"><b>${esc(m.name)}</b><small>bor: ${q2(m.balance)} ${u(m.unit)}</small></button>`).join('') || '<div class="empty">Ro\'yxat bo\'sh</div>'}</div>`, (root) => {
        root.querySelectorAll('.seg button').forEach((b) => (b.onclick = () => { kind = b.dataset.k; step1(); }));
        const qs = root.querySelector('#qs');
        if (qs) qs.oninput = () => root.querySelectorAll('#pick button').forEach((b) => { b.hidden = !b.textContent.toLowerCase().includes(qs.value.toLowerCase()); });
        root.querySelectorAll('#pick button').forEach((b) => (b.onclick = () => step2(S.mats.find((m) => m.id === Number(b.dataset.id)))));
      });
    };
    const step2 = (m) => {
      openSheet(`<button class="back-link" id="qb">← boshqasini tanlash</button>
        <h2>${esc(m.name)}</h2>
        <div class="small muted" style="margin:-8px 0 14px">Hozir omborda: <b>${q2(m.balance)} ${u(m.unit)}</b></div>
        <form id="qf">
          <label class="q-label">${Q[1]} (${u(m.unit)})</label>
          <input class="q-input" name="qty" inputmode="decimal" autocomplete="off" required placeholder="0">
          <div id="qh" class="small muted" style="margin:8px 2px 0;min-height:18px"></div>
          <details class="more-f"><summary>Narx, sana, izoh (shart emas)</summary>
            ${type === 'in' ? `<div class="field"><label>1 ${u(m.unit)} narxi</label><input name="price" inputmode="decimal" placeholder="${m.price || ''}"></div>` : ''}
            <div class="field"><label>Sana</label><input type="date" name="date" value="${today()}"></div>
            <div class="field"><label>Izoh</label><input name="note"></div>
          </details>
          <button class="btn big">✅ Saqlash</button>
        </form>`, (root) => {
        const f = root.querySelector('#qf');
        $('#qb').onclick = step1;
        setTimeout(() => f.qty.focus(), 200);
        f.qty.oninput = async () => {
          const q = Number(f.qty.value.replace(',', '.')) || 0;
          if (isProd) {
            const r = await api('/productions/preview', { method: 'POST', body: { product_id: m.id, qty: q } }).catch(() => null);
            if (!r) return;
            $('#qh').innerHTML = r.items.length ? 'Ombordan ketadi: ' + r.items.map((i) => `<span class="${i.ok ? '' : 'red'}">${esc(i.name)} ${q2(i.need)} ${u(i.unit)}${i.ok ? '' : ' (yetmaydi!)'}</span>`).join(', ') : '<span class="amber">Retsept yozilmagan — xomashyo ombordan ayrilmaydi.</span>';
          } else {
            const after = m.balance + (type === 'out' ? -q : q);
            $('#qh').innerHTML = q ? `Keyin omborda: <b class="${after < 0 ? 'red' : ''}">${q2(after)} ${u(m.unit)}</b>` : '';
          }
        };
        f.onsubmit = async (e) => {
          e.preventDefault();
          const body = formData(f);
          try {
            if (isProd) {
              await api('/productions', { method: 'POST', body: { ...body, product_id: m.id } }).catch(async (er) => {
                if (er.status === 409 && can('admin') && confirm(er.message + '\n\nBaribir saqlansinmi?')) return api('/productions', { method: 'POST', body: { ...body, product_id: m.id, force: true } });
                throw er;
              });
            } else {
              await submitMove({ ...body, material_id: m.id, type });
            }
            haptic();
            toast(`✅ Yozildi: ${m.name} ${type === 'out' ? '−' : '+'}${body.qty} ${u(m.unit)}`, 'ok');
            S.dirty = true;
            await loadMats();
            step1();
          } catch (er) { fail(er); }
        };
      });
    };
    step1();
  };

  // Birinchi sozlash: nomlarni ro'yxat qilib yozish
  ACT.setupList = () => {
    openSheet(`<h2>✍️ Ombordagi narsalar</h2>
      <p class="small muted" style="margin-top:-6px">Har bir qatorga bitta nom va hozir qancha borligini yozing.<br>Masalan:</p>
      <div class="example">Un 500<br>Shakar 120<br>Yog' 40</div>
      <form id="sf">
        <div class="field"><label>Xomashyo (nimadan ishlab chiqarasiz)</label><textarea name="raw" rows="6" placeholder="Un 500"></textarea></div>
        <div class="field"><label>Tayyor mahsulot (nima ishlab chiqarasiz)</label><textarea name="product" rows="3" placeholder="Pechenye 0"></textarea></div>
        <div class="field"><label>O'lchov</label><select name="unit"><option value="kg">kg</option><option value="sht">dona</option><option value="l">litr</option></select></div>
        <button class="btn big">Saqlash</button>
      </form>`, () => {
      $('#sf').onsubmit = async (e) => {
        e.preventDefault();
        const f = formData(e.target);
        const parse = (txt) => txt.split('\n').map((l) => l.trim()).filter(Boolean).map((l) => {
          const m = l.match(/^(.*?)[\s:=-]+([\d.,]+)\s*(kg|кг|dona|шт|l|litr)?$/i);
          return m ? { name: m[1].trim(), qty: m[2].replace(',', '.') } : { name: l, qty: 0 };
        });
        const rows = [...parse(f.raw).map((x) => ({ ...x, kind: 'raw' })), ...parse(f.product).map((x) => ({ ...x, kind: 'product' }))];
        if (!rows.length) return toast('Hech narsa yozilmadi', 'err');
        let ok = 0;
        for (const r of rows) {
          try { await api('/materials', { method: 'POST', body: { kind: r.kind, name: r.name, unit: f.unit, opening_qty: r.qty } }); ok++; } catch (er) { toast(r.name + ': ' + er.message, 'err'); }
        }
        haptic(); toast(`✅ ${ok} ta qo'shildi`, 'ok'); S.dirty = true; closeSheet();
      };
    });
  };

  // ======== KO'PROQ ========
  VIEWS.more = async () => {
    const it = (go, ico, t, d) => `<div class="item" data-go="${go}"><div class="av">${ico}</div><div class="grow"><div class="title">${t}</div><div class="meta">${d}</div></div><span class="muted">›</span></div>`;
    $('#view').innerHTML = `<div class="list">
      ${it('ai', '✨', 'AI yordamchi', 'Savol bering yoki oddiy so\'z bilan yozing')}
      ${it('production', '🏭', 'Ishlab chiqarish', 'Tarix va retseptlar (nimadan nima qilinadi)')}
      ${it('sales', '🧾', 'Savdo', 'Mijozlar, buyurtmalar, qarzlar')}
      ${it('dashboard', '📈', 'Umumiy ko\'rsatkichlar', 'Ombor qiymati, grafik')}
      ${it('history', '🔔', 'Kim nima qildi', 'Barcha o\'zgarishlar tarixi')}
      ${it('settings', '⚙️', 'Sozlamalar', 'Kurs, xodimlar, bildirishnomalar')}
    </div>`;
  };


  VIEWS.dashboard = async () => {
    const d = await api('/dashboard');
    const lowCount = d.low.length;
    const max = Math.max(1, ...d.series.map((s) => Math.max(s.produced, s.raw_in, s.raw_out)));
    const W = 340, H = 140, bw = W / d.series.length;
    const bars = d.series.map((s, i) => {
      const h = (s.produced / max) * (H - 22);
      return `<rect x="${i * bw + bw * 0.22}" y="${H - 16 - h}" width="${bw * 0.56}" height="${Math.max(h, 1)}" rx="3" fill="var(--accent)" opacity="${i === d.series.length - 1 ? 1 : 0.75}"><title>${s.date}: ${q2(s.produced)}</title></rect>`;
    }).join('');
    const line = (key, color) => {
      const pts = d.series.map((s, i) => `${i * bw + bw / 2},${H - 16 - (s[key] / max) * (H - 22)}`).join(' ');
      return `<polyline points="${pts}" fill="none" stroke="${color}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>`;
    };
    const labels = d.series.map((s, i) => (i % 2 === 1 || i === d.series.length - 1 ? `<text x="${i * bw + bw / 2}" y="${H - 3}" font-size="9" text-anchor="middle" fill="var(--hint)">${s.date.slice(8)}</text>` : '')).join('');
    const ord = d.orders;
    const openOrders = (ord.new || 0) + (ord.in_progress || 0) + (ord.ready || 0);
    $('#view').innerHTML = `
      <div class="quick">
        <button data-a="moveNew" data-type="in"><span>⬇️</span>Kirim</button>
        <button data-a="moveNew" data-type="out"><span>⬆️</span>Chiqim</button>
        <button data-a="prodNew"><span>🏭</span>Ishlab chiq.</button>
        <button data-go="ai"><span>✨</span>AI yordam</button>
      </div>
      <div class="kpis">
        <div class="kpi"><div class="ico">🧱</div><div class="label">Xomashyo qiymati</div><div class="value num">${short(d.raw_value)}</div><div class="foot">${d.counts.raw} xil · $${fmt(d.raw_value / d.rate)}</div></div>
        <div class="kpi"><div class="ico">📦</div><div class="label">Tayyor mahsulot</div><div class="value num">${short(d.product_value)}</div><div class="foot">${d.counts.product} xil · $${fmt(d.product_value / d.rate)}</div></div>
        <div class="kpi"><div class="ico">⬇️</div><div class="label">Bugun kirim (xomashyo)</div><div class="value num">${q2(d.today.raw_in)}</div><div class="foot">sarf: ${q2(d.today.raw_out)}</div></div>
        <div class="kpi"><div class="ico">🏭</div><div class="label">Bugun ishlab chiqarildi</div><div class="value num">${q2(d.today.prod_in)}</div><div class="foot">jo'natildi: ${q2(d.today.prod_out)}</div></div>
        <div class="kpi ${lowCount ? 'alert' : ''}" data-a="showLow"><div class="ico">${lowCount ? '⚠️' : '✅'}</div><div class="label">Kam qolganlar</div><div class="value ${lowCount ? 'red' : 'green'}">${lowCount}</div><div class="foot">${lowCount ? 'ko\'rish uchun bosing' : 'hammasi yetarli'}</div></div>
        <div class="kpi" data-go="sales"><div class="ico">🧾</div><div class="label">Ochiq buyurtmalar</div><div class="value">${openOrders}</div><div class="foot">tayyor: ${ord.ready || 0}</div></div>
        <div class="kpi wide"><div class="row between"><div><div class="label">Mijozlar qarzi (bizga)</div><div class="value green num">${money(d.receivable)}</div></div><div style="text-align:right"><div class="label">Bizning qarz</div><div class="value red num">${money(d.payable)}</div></div></div></div>
      </div>
      ${d.negative.length ? `<div class="card" style="border:1.5px solid var(--red)"><b class="red">❗ Manfiy qoldiq:</b> ${d.negative.map((m) => esc(m.name) + ' (' + q2(m.balance) + ')').join(', ')}<div class="small muted">Kirim kiritilmagan yoki xato chiqim — tekshiring.</div></div>` : ''}
      <div class="card chart">
        <div class="row between"><b>So'nggi 14 kun</b><span class="small muted">kurs ${fmt(d.rate)}</span></div>
        <svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">${bars}${line('raw_in', 'var(--green)')}${line('raw_out', 'var(--red)')}${labels}</svg>
        <div class="legend"><span><i style="background:var(--accent)"></i>Ishlab chiqarildi</span><span><i style="background:var(--green)"></i>Xomashyo kirim</span><span><i style="background:var(--red)"></i>Xomashyo sarf</span></div>
      </div>
      ${lowCount ? `<h3>⚠️ Buyurtma qilish kerak</h3><div class="list">${d.low.map(matRow).join('')}</div>` : ''}
      <h3 class="row between"><span>So'nggi o'zgarishlar</span><button class="pill" data-go="history">Hammasi →</button></h3>
      <div class="list">${d.recent.length ? d.recent.map(feedRow).join('') : '<div class="empty">Hali o\'zgarish yo\'q</div>'}</div>
      ${!d.counts.raw && can('admin') ? `<div class="card"><b>👋 Boshlash</b><p class="muted small">Avval xomashyo va tayyor mahsulot nomlarini kiriting (Ombor → +). So'ng mahsulot retseptini belgilang — ishlab chiqarishda xomashyo avtomatik yechiladi.</p><button class="btn" data-a="matNew" data-kind="raw">+ Birinchi xomashyoni qo'shish</button></div>` : ''}
    `;
  };

  function matRow(m) {
    const low = m.min_stock > 0 && m.balance < m.min_stock;
    const pct = m.min_stock > 0 ? Math.min(100, (m.balance / (m.min_stock * 2)) * 100) : 100;
    const val = m.balance * m.price * (m.currency === 'USD' ? S.settings.usd_rate : 1);
    return `<div class="item" data-a="matOpen" data-id="${m.id}">
      <div class="av">${esc(m.name.slice(0, 1).toUpperCase())}</div>
      <div class="grow"><div class="title ellipsis">${esc(m.name)}</div>
        <div class="meta">${fmt(m.price, m.price % 1 ? 2 : 0)} ${m.currency === 'USD' ? '$' : "so'm"}/${u(m.unit)} · ${short(val)} so'm</div>
        ${m.min_stock > 0 ? `<div class="bar"><i class="${low ? 'low' : ''}" style="width:${Math.max(3, pct)}%"></i></div>` : ''}
      </div>
      <div class="right"><div class="big num ${m.balance < 0 ? 'red' : ''}">${q2(m.balance)}</div><div class="meta">${u(m.unit)}${low ? ' · <span class="red">kam</span>' : ''}</div></div>
    </div>`;
  }

  function feedRow(a, isNew) {
    const ico = { create: '＋', update: '✎', delete: '✕', system: '⚙' }[a.action] || '•';
    return `<div class="feed-item ${isNew ? 'new' : ''}"><div class="feed-dot ${a.action}">${ico}</div><div class="grow">
      <div class="feed-text">${String(a.summary).replace(/\n/g, '<br>')}</div>
      <div class="feed-meta">${esc(a.user_name || 'Tizim')} · ${timeAgo(a.created_at)}</div></div></div>`;
  }

  VIEWS.stock = async () => {
    await loadMats();
    const draw = () => {
      const q = S.stockQ.toLowerCase();
      const list = S.mats.filter((m) => m.kind === S.stockKind && (!q || m.name.toLowerCase().includes(q)));
      const total = list.reduce((s, m) => s + m.balance * m.price * (m.currency === 'USD' ? S.settings.usd_rate : 1), 0);
      $('#stockList').innerHTML = list.length
        ? `<div class="row between small muted" style="margin:0 4px 6px"><span>${list.length} ta</span><span>Jami: <b>${money(total)}</b></span></div><div class="list">${list.map(matRow).join('')}</div>`
        : `<div class="empty"><div class="e-ico">📦</div>Ro'yxat bo'sh${can('admin') ? '<br><br><button class="btn sm" data-a="matNew" data-kind="' + S.stockKind + '">+ Qo\'shish</button>' : ''}</div>`;
    };
    $('#view').innerHTML = `
      <div class="seg"><button data-a="stockKind" data-k="raw" class="${S.stockKind === 'raw' ? 'active' : ''}">🧱 Xomashyo</button><button data-a="stockKind" data-k="product" class="${S.stockKind === 'product' ? 'active' : ''}">📦 Tayyor mahsulot</button></div>
      <input class="search" id="stockQ" placeholder="Qidirish..." value="${esc(S.stockQ)}" />
      <div class="btns" style="margin-bottom:10px"><button class="btn sec sm" style="width:100%" data-a="bulkMove" data-type="in">⬇️ Bir nechtasi keldi</button><button class="btn sec sm" style="width:100%" data-a="bulkMove" data-type="out">⬆️ Bir nechtasi ishlatildi</button></div>
      <div id="stockList"></div>`;
    $('#stockQ').oninput = (e) => { S.stockQ = e.target.value; draw(); };
    draw();
    if (can('admin')) document.body.insertAdjacentHTML('beforeend', `<button class="fab" data-a="matNew" data-kind="${S.stockKind}">＋</button>`);
  };

  VIEWS.production = async () => {
    const [{ items }] = await Promise.all([api('/productions'), loadMats()]);
    const products = S.mats.filter((m) => m.kind === 'product');
    const byDate = {};
    items.forEach((p) => (byDate[p.date] = byDate[p.date] || []).push(p));
    $('#view').innerHTML = `
      <button class="btn" data-a="prodNew" style="margin-bottom:12px">🏭 Ishlab chiqarishni kiritish</button>
      <h3>Retseptlar (1 birlik uchun xomashyo sarfi)</h3>
      <div class="list">${products.length ? products.map((p) => `<div class="item" data-a="recipeEdit" data-id="${p.id}"><div class="av">🧪</div><div class="grow"><div class="title">${esc(p.name)}</div><div class="meta">qoldiq ${q2(p.balance)} ${u(p.unit)}</div></div><span class="pill">Retsept →</span></div>`).join('') : '<div class="empty">Avval Omborda tayyor mahsulot qo\'shing</div>'}</div>
      <h3>So'nggi 30 kun</h3>
      ${Object.keys(byDate).length ? Object.entries(byDate).map(([date, ps]) => `
        <div class="small muted" style="margin:10px 4px 6px"><b>${date === today() ? 'Bugun' : date === today(-1) ? 'Kecha' : date}</b></div>
        <div class="list">${ps.map((p) => `<div class="item"><div class="av">🏭</div><div class="grow"><div class="title">${esc(p.name)}</div><div class="meta">${esc(p.user_name || '')}${p.shift ? ' · ' + esc(p.shift) : ''}${p.note ? ' · ' + esc(p.note) : ''}</div></div><div class="right"><div class="big green">+${q2(p.qty)}</div><div class="meta">${u(p.unit)}</div></div>${can('admin') ? `<button class="x-btn" data-a="prodDel" data-id="${p.id}">✕</button>` : ''}</div>`).join('')}</div>`).join('') : '<div class="empty"><div class="e-ico">🏭</div>Hali ishlab chiqarish kiritilmagan</div>'}`;
  };

  VIEWS.sales = async () => {
    const tab = S.salesTab;
    let body = '';
    if (tab === 'orders') {
      const { items } = await api('/orders');
      body = items.length ? `<div class="list">${items.map((o) => `<div class="item" data-a="orderOpen" data-id="${o.id}"><div class="av">#${o.id}</div><div class="grow"><div class="title ellipsis">${esc(o.partner_name || 'Mijozsiz')}</div><div class="meta">${o.date}${o.due_date ? ' → muddat ' + o.due_date : ''} · ${o.items_count} xil</div></div><div class="right"><div class="big num">${short(o.total)}</div><span class="pill ${ORDER[o.status][1]}">${ORDER[o.status][0]}</span></div></div>`).join('')}</div>`
        : '<div class="empty"><div class="e-ico">🧾</div>Buyurtmalar yo\'q</div>';
    } else {
      const items = (await loadPartners()).filter((p) => p.type === (tab === 'clients' ? 'client' : 'supplier'));
      body = items.length ? `<div class="list">${items.map((p) => `<div class="item" data-a="partnerOpen" data-id="${p.id}"><div class="av">${esc(p.name.slice(0, 1).toUpperCase())}</div><div class="grow"><div class="title ellipsis">${esc(p.name)}</div><div class="meta">${esc(p.phone || '')}</div></div><div class="right"><div class="big num ${p.balance > 0 ? 'green' : p.balance < 0 ? 'red' : 'muted'}">${short(p.balance)}</div><div class="meta">${p.balance > 0 ? 'bizga qarz' : p.balance < 0 ? 'biz qarzdormiz' : 'hisob toza'}</div></div></div>`).join('')}</div>`
        : `<div class="empty"><div class="e-ico">👥</div>Ro'yxat bo'sh</div>`;
    }
    $('#view').innerHTML = `
      <div class="seg">
        <button data-a="salesTab" data-t="orders" class="${tab === 'orders' ? 'active' : ''}">Buyurtmalar</button>
        <button data-a="salesTab" data-t="clients" class="${tab === 'clients' ? 'active' : ''}">Mijozlar</button>
        <button data-a="salesTab" data-t="suppliers" class="${tab === 'suppliers' ? 'active' : ''}">Ta'minotchilar</button>
      </div>${body}`;
    if (can('manager')) document.body.insertAdjacentHTML('beforeend', `<button class="fab" data-a="${tab === 'orders' ? 'orderNew' : 'partnerNew'}" data-type="${tab === 'suppliers' ? 'supplier' : 'client'}">＋</button>`);
  };

  VIEWS.report = async () => {
    const presets = [['Bugun', today(), today()], ['Kecha', today(-1), today(-1)], ['7 kun', today(-6), today()], ['30 kun', today(-29), today()], ['Shu oy', today().slice(0, 8) + '01', today()]];
    const head = `
      <div class="chips">${presets.map(([l, f, t]) => `<button data-a="repPreset" data-f="${f}" data-t="${t}" class="${S.repFrom === f && S.repTo === t ? 'active' : ''}">${l}</button>`).join('')}</div>
      <div class="grid2"><div class="field"><label>Dan</label><input type="date" id="repFrom" value="${S.repFrom}"></div><div class="field"><label>Gacha</label><input type="date" id="repTo" value="${S.repTo}"></div></div>
      <div class="seg"><button data-a="repMode" data-m="table" class="${S.repMode === 'table' ? 'active' : ''}">📋 Ombor hisoboti</button><button data-a="repMode" data-m="journal" class="${S.repMode === 'journal' ? 'active' : ''}">📑 Harakatlar jurnali</button></div>`;
    let body = '';
    if (S.repMode === 'table') {
      const r = await api(`/report?from=${S.repFrom}&to=${S.repTo}`);
      const rows = (sec) => sec.rows.map((x) => `<tr class="${x.low ? 'low' : ''}"><td class="c">${x.n}</td><td class="l">${esc(x.name)}</td><td class="c">${u(x.unit)}</td><td>${q2(x.opening)}</td><td>${fmt(x.price, 2)} ${x.currency === 'USD' ? '$' : ''}</td><td class="green">${x.income ? q2(x.income) : ''}</td><td class="red">${x.expense ? q2(x.expense) : ''}</td><td>${x.ret ? q2(x.ret) : ''}</td><td class="cl"><b>${q2(x.closing)}</b></td><td>${fmt(x.sum, 2)}</td></tr>`).join('');
      const tot = (t) => `<tr class="total"><td></td><td class="l">ИТОГО / JAMI</td><td></td><td>${q2(t.opening)}</td><td></td><td>${q2(t.income)}</td><td>${q2(t.expense)}</td><td>${q2(t.ret)}</td><td>${q2(t.closing)}</td><td>${fmt(t.sum, 2)}</td></tr>`;
      const th = (name) => `<tr><th>№</th><th>${name}</th><th>Ед.</th><th>ОСТАТОК НА НАЧ.<br>(qoldiq boshi)</th><th>ЦЕНА<br>(narx)</th><th>ПРИХОД<br>(kirim)</th><th>РАСХОД<br>(chiqim)</th><th>ВОЗВРАТ<br>(qaytish)</th><th>ОСТАТОК НА КОНЕЦ<br>(qoldiq oxiri)</th><th>СУММА (so'm)</th></tr>`;
      body = `
        <div class="kv"><div><b class="num">${short(r.raw.total.sum)}</b><span>Xomashyo, so'm</span></div><div><b class="num">${short(r.product.total.sum)}</b><span>Mahsulot, so'm</span></div><div><b class="num">$${fmt(r.raw.total.sum_usd + r.product.total.sum_usd)}</b><span>Jami, kurs ${fmt(r.rate)}</span></div></div>
        <div class="table-wrap"><table class="rep"><thead>${th('НАИМЕНОВАНИЕ СЫРЬЯ')}</thead><tbody>${rows(r.raw) || '<tr><td colspan="10" class="c muted">bo\'sh</td></tr>'}${tot(r.raw.total)}</tbody></table></div>
        <div class="table-wrap"><table class="rep"><thead>${th('ГОТОВЫЙ ПРОДУКТ')}</thead><tbody>${rows(r.product) || '<tr><td colspan="10" class="c muted">bo\'sh</td></tr>'}${tot(r.product.total)}</tbody></table></div>
        <button class="btn" data-a="repSend">📤 Excel faylni Telegramga yuborish</button>`;
    } else {
      const { items } = await api(`/movements?from=${S.repFrom}&to=${S.repTo}&limit=500`);
      body = (items.length ? `<div class="list">${items.map(moveRow).join('')}</div>` : '<div class="empty">Bu davrda harakat yo\'q</div>') +
        `<button class="btn" data-a="journalSend">📤 Jurnalni Excel'da yuborish</button>`;
    }
    $('#view').innerHTML = head + body;
    const onDate = () => { S.repFrom = $('#repFrom').value || today(); S.repTo = $('#repTo').value || S.repFrom; if (S.repTo < S.repFrom) S.repTo = S.repFrom; render(); };
    $('#repFrom').onchange = onDate;
    $('#repTo').onchange = onDate;
  };

  function moveRow(mv) {
    const pos = mv.delta >= 0;
    return `<div class="item"><div class="av" style="font-size:16px">${MOVE_ICO[mv.type] || '•'}</div><div class="grow">
      <div class="title ellipsis">${mv.name ? esc(mv.name) + ' · ' : ''}<span class="small muted">${MOVE[mv.type]}</span></div>
      <div class="meta">${mv.date} · ${esc(mv.user_name || '')}${mv.partner_name ? ' · ' + esc(mv.partner_name) : ''}${mv.price ? ' · ' + fmt(mv.price, 2) + (mv.currency === 'USD' ? '$' : '') : ''}${mv.note ? ' · ' + esc(mv.note) : ''}</div></div>
      <div class="right"><div class="big num ${pos ? 'green' : 'red'}">${pos ? '+' : '−'}${q2(Math.abs(mv.delta))}</div><div class="meta">${u(mv.unit)}</div></div>
      ${can('worker') && ['in', 'out', 'return', 'adjust', 'opening'].includes(mv.type) && (can('admin') || (mv.user_id === S.me.id && mv.date === today())) ? `<button class="x-btn" data-a="moveDel" data-id="${mv.id}">✕</button>` : ''}</div>`;
  }

  VIEWS.history = async () => {
    const ents = [['', 'Hammasi'], ['movement', 'Ombor'], ['production', 'Ishlab chiq.'], ['order', 'Buyurtma'], ['payment', "To'lov"], ['material', 'Katalog'], ['user', 'Xodimlar']];
    const { items } = await api('/audit' + (S.histEntity ? '?entity=' + S.histEntity : ''));
    $('#view').innerHTML = `<h2>🔔 O'zgarishlar tarixi</h2>
      <div class="chips">${ents.map(([k, l]) => `<button data-a="histEnt" data-e="${k}" class="${S.histEntity === k ? 'active' : ''}">${l}</button>`).join('')}</div>
      <div class="list" id="histList">${items.length ? items.map((a) => feedRow(a)).join('') : '<div class="empty">Bo\'sh</div>'}</div>
      ${items.length === 60 ? `<button class="btn sec" data-a="histMore" data-before="${items[items.length - 1].id}">Yana yuklash</button>` : ''}`;
  };

  VIEWS.ai = async () => {
    if (!S.ai.length) S.ai = (await api('/ai/history')).items.map((m) => ({ role: m.role, text: m.content }));
    drawChat();
    document.body.insertAdjacentHTML('beforeend', `<div class="composer"><textarea id="aiIn" rows="1" placeholder="Savol yoki buyruq yozing..."></textarea><button data-a="aiSend">➤</button></div>`);
    const ta = $('#aiIn');
    ta.oninput = () => { ta.style.height = '42px'; ta.style.height = Math.min(120, ta.scrollHeight) + 'px'; };
    ta.onkeydown = (e) => { if (e.key === 'Enter' && !e.shiftKey && window.innerWidth > 700) { e.preventDefault(); ACT.aiSend(); } };
  };

  function drawChat() {
    const sugg = ['Bugungi holat qanday?', 'Qaysi xomashyo tugab qolyapti?', 'Bugun 100 kg un keldi, narxi 6500', 'Ombor qiymatini tahlil qil', 'Qarzdor mijozlar kim?', 'Mavjud xomashyodan qancha mahsulot chiqaraman?'];
    $('#view').innerHTML = `<div class="row between" style="margin-bottom:10px"><h2 style="margin:0">✨ AI yordamchi</h2>${S.ai.length ? '<button class="pill gray" data-a="aiClear">Tozalash</button>' : ''}</div>
      <div class="chat" id="chat">
        ${S.ai.length ? '' : `<div class="card"><b>Salom! Men CRM yordamchisiman.</b><p class="small muted" style="margin:6px 0 10px">Ombor, ishlab chiqarish, buyurtma va qarzlar bo'yicha savol bering yoki oddiy tilda buyruq yozing — men amalni tayyorlab, tasdiqlashingizni so'rayman.</p><div class="suggest">${sugg.map((s) => `<button data-a="aiQuick" data-q="${esc(s)}">${esc(s)}</button>`).join('')}</div></div>`}
        ${S.ai.map(msgHtml).join('')}
        ${S.aiBusy ? '<div class="msg assistant typing">Yozmoqda…</div>' : ''}
      </div>`;
    setTimeout(() => window.scrollTo(0, document.body.scrollHeight), 30);
  }

  function msgHtml(m, idx) {
    if (m.role === 'action') {
      const a = m.action;
      const mat = S.mats.find((x) => x.id === a.material_id);
      const name = mat ? mat.name : '#' + a.material_id;
      const label = a.kind === 'production' ? `🏭 Ishlab chiqarish: <b>${esc(name)}</b> ${q2(a.qty)} ${u(mat?.unit)}` : `${MOVE_ICO[a.type] || ''} ${MOVE[a.type] || a.type}: <b>${esc(name)}</b> ${q2(a.qty)} ${u(mat?.unit)}${a.price ? ' · ' + fmt(a.price, 2) : ''}`;
      return `<div class="action-card"><div>${label}</div>${a.note ? `<div class="small muted">${esc(a.note)}</div>` : ''}
        ${m.done ? `<div class="small ${m.done === 'ok' ? 'green' : 'muted'}" style="margin-top:6px">${m.done === 'ok' ? '✅ Bajarildi' : '❌ Bekor qilindi'}</div>` : `<div class="row"><button class="btn sm" data-a="aiDo" data-i="${idx}">✅ Tasdiqlash</button><button class="btn sm sec" data-a="aiSkip" data-i="${idx}">Bekor</button></div>`}</div>`;
    }
    return `<div class="msg ${m.role}">${esc(m.text)}</div>`;
  }

  VIEWS.settings = async () => {
    const s = S.settings;
    const users = can('admin') ? (await api('/users')).items : [];
    const ROLE = { owner: 'Egasi', admin: 'Administrator', manager: 'Menejer', worker: 'Omborchi', viewer: 'Kuzatuvchi' };
    $('#view').innerHTML = `<h2>⚙️ Sozlamalar</h2>
      <div class="card"><div class="row"><div class="av" style="width:44px;height:44px;border-radius:14px;background:var(--soft);display:grid;place-items:center;font-size:20px">👤</div><div><b>${esc(S.me.name)}</b><div class="small muted">${ROLE[S.me.role]}</div></div></div>
        <div class="field" style="margin-top:12px"><label>Telegram bildirishnomalari</label><select id="myNotify">
          <option value="all" ${S.me.notify === 'all' ? 'selected' : ''}>Har bir o'zgarish haqida</option>
          <option value="important" ${S.me.notify === 'important' ? 'selected' : ''}>Faqat muhimlari (o'chirish, to'lov, kam qoldiq)</option>
          <option value="off" ${S.me.notify === 'off' ? 'selected' : ''}>O'chirilgan</option></select></div></div>
      ${can('admin') ? `<form class="card" id="setForm"><b>Korxona</b><div style="height:10px"></div>
        <div class="field"><label>Korxona nomi</label><input name="company" value="${esc(s.company)}"></div>
        <div class="field"><label>Dollar kursi (so'm)</label><input name="usd_rate" inputmode="decimal" value="${s.usd_rate}"></div>
        <label class="check"><input type="checkbox" name="daily_report" ${s.daily_report !== '0' ? 'checked' : ''}> Har kuni 20:00 da hisobotni Telegramga yuborish</label>
        <button class="btn" style="margin-top:8px">Saqlash</button></form>
      <h3>Xodimlar (${users.length})</h3>
      <div class="list">${users.map((x) => `<div class="item" data-a="userEdit" data-id="${x.id}"><div class="av">${esc((x.name || '?').slice(0, 1))}</div><div class="grow"><div class="title">${esc(x.name)}${x.id === S.me.id ? ' (siz)' : ''}</div><div class="meta">${x.username ? '@' + esc(x.username) + ' · ' : ''}${ROLE[x.role]}</div></div><span class="pill ${x.status === 'active' ? 'green' : x.status === 'pending' ? 'amber' : 'red'}">${x.status === 'active' ? 'faol' : x.status === 'pending' ? 'kutmoqda' : 'bloklangan'}</span></div>`).join('')}</div>
      <p class="small muted" style="margin:0 4px 14px">Yangi xodim botga /start yozadi — sizga tasdiqlash tugmalari keladi.</p>` : ''}
      <div class="card small muted">
        <b style="color:var(--text)">Rollar:</b><br>
        👑 Egasi / Administrator — hammasi, katalog, narxlar, o'chirish, xodimlar<br>
        💼 Menejer — buyurtmalar, mijozlar, to'lovlar, retseptlar + ombor amallari<br>
        📦 Omborchi — kirim, chiqim, qaytish, ishlab chiqarish<br>
        👁 Kuzatuvchi — faqat ko'rish
      </div>`;
    $('#myNotify').onchange = async (e) => {
      try { await api('/me', { method: 'PUT', body: { notify: e.target.value } }); S.me.notify = e.target.value; toast('Saqlandi', 'ok'); } catch (er) { fail(er); }
    };
    const f = $('#setForm');
    if (f) f.onsubmit = async (e) => {
      e.preventDefault();
      const d = formData(f);
      try {
        await api('/settings', { method: 'PUT', body: { ...d, daily_report: d.daily_report ? '1' : '0' } });
        await boot(true);
        toast('Saqlandi', 'ok'); haptic();
      } catch (er) { fail(er); }
    };
  };

  // ---------- actions ----------
  ACT.stockKind = (d) => { S.stockKind = d.k; render(); };
  ACT.salesTab = (d) => { S.salesTab = d.t; render(); };
  ACT.repPreset = (d) => { S.repFrom = d.f; S.repTo = d.t; render(); };
  ACT.repMode = (d) => { S.repMode = d.m; render(); };
  ACT.histEnt = (d) => { S.histEntity = d.e; render(); };
  ACT.histMore = async (d, el) => {
    const { items } = await api('/audit?before=' + d.before + (S.histEntity ? '&entity=' + S.histEntity : ''));
    $('#histList').insertAdjacentHTML('beforeend', items.map((a) => feedRow(a)).join(''));
    if (items.length < 60) el.remove(); else el.dataset.before = items[items.length - 1].id;
  };
  ACT.showLow = async () => { S.stockKind = 'raw'; go('stock'); };

  ACT.repSend = async (d, el) => {
    el.disabled = true;
    try { await api('/report/send', { method: 'POST', body: { from: S.repFrom, to: S.repTo } }); toast('Excel fayl Telegram chatingizga yuborildi 📤', 'ok'); haptic(); }
    catch (e) { fail(e); } finally { el.disabled = false; }
  };
  ACT.journalSend = async (d, el) => {
    el.disabled = true;
    try { await api('/export/movements', { method: 'POST', body: { from: S.repFrom, to: S.repTo } }); toast('Jurnal Telegramga yuborildi 📤', 'ok'); haptic(); }
    catch (e) { fail(e); } finally { el.disabled = false; }
  };

  // --- materials ---
  ACT.matNew = (d) => matForm({ kind: d.kind || S.stockKind, unit: 'kg', currency: 'UZS', price: '', min_stock: '' });
  function matForm(m) {
    const isNew = !m.id;
    openSheet(`<h2>${isNew ? (m.kind === 'raw' ? '🧱 Yangi xomashyo' : '📦 Yangi mahsulot') : '✎ Tahrirlash'}</h2>
      <form id="mf">
        ${isNew ? `<div class="seg"><button type="button" data-k="raw" class="${m.kind === 'raw' ? 'active' : ''}">Xomashyo</button><button type="button" data-k="product" class="${m.kind === 'product' ? 'active' : ''}">Tayyor mahsulot</button></div><input type="hidden" name="kind" value="${m.kind}">` : ''}
        <div class="field"><label>Nomi *</label><input name="name" required value="${esc(m.name || '')}" placeholder="Masalan: Un oliy nav"></div>
        <div class="grid2">
          <div class="field"><label>O'lchov birligi</label><select name="unit">${Object.entries(UNIT).map(([k, v]) => `<option value="${k}" ${m.unit === k ? 'selected' : ''}>${v}</option>`).join('')}</select></div>
          <div class="field"><label>Minimal qoldiq (ogohlantirish)</label><input name="min_stock" inputmode="decimal" value="${m.min_stock ?? ''}" placeholder="0"></div>
        </div>
        <div class="grid2">
          <div class="field"><label>Narx (1 birlik)</label><input name="price" inputmode="decimal" value="${m.price ?? ''}" placeholder="0"></div>
          <div class="field"><label>Valyuta</label><select name="currency"><option value="UZS" ${m.currency === 'UZS' ? 'selected' : ''}>so'm</option><option value="USD" ${m.currency === 'USD' ? 'selected' : ''}>$ dollar</option></select></div>
        </div>
        ${isNew ? `<div class="field"><label>Hozirgi qoldiq (boshlang'ich)</label><input name="opening_qty" inputmode="decimal" placeholder="0"></div>` : ''}
        <div class="grid2"><div class="field"><label>Kategoriya</label><input name="category" value="${esc(m.category || '')}"></div><div class="field"><label>Tartib raqami</label><input name="sort" inputmode="numeric" value="${m.sort ?? ''}"></div></div>
        <div class="field"><label>Izoh</label><input name="note" value="${esc(m.note || '')}"></div>
        <button class="btn">${isNew ? 'Qo\'shish' : 'Saqlash'}</button>
        ${!isNew ? `<button type="button" class="btn danger" style="margin-top:8px" data-a="matArchive" data-id="${m.id}">Arxivga olish</button>` : ''}
      </form>`, (root) => {
      root.querySelectorAll('.seg button').forEach((b) => (b.onclick = () => {
        root.querySelectorAll('.seg button').forEach((x) => x.classList.toggle('active', x === b));
        root.querySelector('[name=kind]').value = b.dataset.k;
      }));
      $('#mf').onsubmit = async (e) => {
        e.preventDefault();
        const body = formData(e.target);
        try {
          const r = isNew ? await api('/materials', { method: 'POST', body }) : await api('/materials/' + m.id, { method: 'PUT', body });
          haptic(); toast(isNew ? 'Qo\'shildi ✅' : 'Saqlandi ✅', 'ok');
          S.dirty = true; closeSheet();
          if (isNew && body.kind === 'product') setTimeout(() => ACT.recipeEdit({ id: r.id }), 250);
        } catch (er) { fail(er); }
      };
    });
  }
  ACT.matArchive = async (d) => {
    if (!confirm('Arxivga olinsinmi? Tarix saqlanadi.')) return;
    try { await api('/materials/' + d.id, { method: 'DELETE' }); toast('Arxivlandi'); S.dirty = true; closeSheet(); } catch (e) { fail(e); }
  };

  ACT.matOpen = async (d) => {
    const m = await api('/materials/' + d.id).catch(fail);
    if (!m) return;
    const low = m.min_stock > 0 && m.balance < m.min_stock;
    const val = m.balance * m.price * (m.currency === 'USD' ? S.settings.usd_rate : 1);
    openSheet(`<h2 style="padding-right:36px">${esc(m.name)}</h2>
      <div class="kv"><div><b class="num ${low || m.balance < 0 ? 'red' : ''}">${q2(m.balance)}</b><span>qoldiq, ${u(m.unit)}</span></div><div><b class="num">${fmt(m.price, 2)}</b><span>narx, ${m.currency === 'USD' ? '$' : "so'm"}</span></div><div><b class="num">${short(val)}</b><span>qiymati, so'm</span></div></div>
      ${low ? `<div class="pill red" style="margin-bottom:10px">⚠️ Minimal ${q2(m.min_stock)} ${u(m.unit)} dan kam</div>` : ''}
      ${can('worker') ? `<div class="btns four" style="margin-bottom:12px">
        <button class="btn sec" data-a="moveNew" data-type="in" data-id="${m.id}"><span>⬇️</span>Keldi</button>
        <button class="btn sec" data-a="moveNew" data-type="out" data-id="${m.id}"><span>⬆️</span>Ishlatildi</button>
        <button class="btn sec" data-a="moveNew" data-type="return" data-id="${m.id}"><span>↩️</span>Qaytdi</button>
        <button class="btn sec" data-a="moveNew" data-type="adjust" data-id="${m.id}"><span>📋</span>Sanash</button></div>` : ''}
      ${m.kind === 'product' ? `<div class="card" style="background:var(--bg)"><div class="row between"><b>🧪 Retsept (1 ${u(m.unit)} uchun)</b>${can('manager') ? `<button class="pill" data-a="recipeEdit" data-id="${m.id}">Tahrirlash</button>` : ''}</div>${m.recipe.length ? m.recipe.map((r) => `<div class="need"><span>${esc(r.name)}</span><b>${q2(r.qty)} ${u(r.unit)}</b></div>`).join('') : '<div class="small muted" style="margin-top:6px">Retsept kiritilmagan — ishlab chiqarishda xomashyo avtomatik yechilmaydi.</div>'}</div>` : ''}
      ${m.used_in?.length ? `<div class="small muted" style="margin:0 2px 10px">Ishlatiladi: ${m.used_in.map((x) => esc(x.name) + ' (' + q2(x.qty) + ')').join(', ')}</div>` : ''}
      <h3>Harakatlar tarixi</h3>
      <div class="list">${m.movements.length ? m.movements.map((x) => moveRow({ ...x, unit: m.unit })).join('') : '<div class="empty">Harakat yo\'q</div>'}</div>
      ${can('admin') ? `<button class="btn sec" data-a="matEdit" data-id="${m.id}">✎ Kartochkani tahrirlash</button>` : ''}`);
    S._mat = m;
  };
  ACT.matEdit = () => matForm(S._mat);

  // --- movements ---
  ACT.moveNew = async (d) => {
    if (!S.mats.length) await loadMats();
    await loadPartners().catch(() => {});
    const t = d.type;
    const title = { in: '⬇️ Keldi', out: '⬆️ Ishlatildi', return: '↩️ Qaytib keldi', adjust: "📋 Sanab to'g'rilash" }[t];
    const preId = Number(d.id) || null;
    const kindDefault = preId ? S.mats.find((m) => m.id === preId)?.kind : 'raw';
    const opts = (kind) => S.mats.filter((m) => m.kind === kind).map((m) => `<option value="${m.id}" ${m.id === preId ? 'selected' : ''}>${esc(m.name)} — ${q2(m.balance)} ${u(m.unit)}</option>`).join('');
    const sup = S.partners.filter((p) => p.type === 'supplier');
    openSheet(`<h2>${title}</h2><form id="mvf">
      <div class="field"><label>Xomashyo / mahsulot *</label><select name="material_id" required><option value="">— tanlang —</option><optgroup label="Xomashyo">${opts('raw')}</optgroup><optgroup label="Tayyor mahsulot">${opts('product')}</optgroup></select></div>
      <div class="grid2"><div class="field"><label>${t === 'adjust' ? 'Sanaganda nechta chiqdi?' : 'Qancha?'} *</label><input name="qty" inputmode="decimal" required placeholder="0" autocomplete="off"></div>
      <div class="field"><label>Sana</label><input type="date" name="date" value="${today()}"></div></div>
      <div id="mvHint" class="small muted" style="margin:-4px 2px 10px"></div>
      ${t === 'in' ? `<div class="grid2"><div class="field"><label>Narx (ixtiyoriy)</label><input name="price" inputmode="decimal" placeholder="kartochkadagi narx"></div><div class="field"><label>Valyuta</label><select name="currency"><option value="">kartochkadagidek</option><option value="UZS">so'm</option><option value="USD">$</option></select></div></div>
      <div class="field"><label>Yetkazib beruvchi</label><select name="partner_id"><option value="">—</option>${sup.map((p) => `<option value="${p.id}">${esc(p.name)}</option>`).join('')}</select></div>` : ''}
      <div class="field"><label>Izoh</label><input name="note" placeholder="${t === 'out' ? 'Masalan: 2-sex, ertalabki smena' : ''}"></div>
      <button class="btn">Saqlash</button></form>`, () => {
      const f = $('#mvf');
      const hint = () => {
        const m = S.mats.find((x) => x.id === Number(f.material_id.value));
        const q = Number(String(f.qty.value).replace(',', '.')) || 0;
        if (!m) { $('#mvHint').textContent = ''; return; }
        const after = t === 'adjust' ? q : m.balance + (t === 'out' ? -q : q);
        $('#mvHint').innerHTML = `Hozir: <b>${q2(m.balance)}</b> ${u(m.unit)} → keyin: <b class="${after < 0 ? 'red' : ''}">${q2(after)}</b> ${u(m.unit)}`;
      };
      f.material_id.onchange = hint; f.qty.oninput = hint; hint();
      if (!preId) f.material_id.focus(); else f.qty.focus();
      f.onsubmit = async (e) => {
        e.preventDefault();
        const body = { ...formData(f), type: t };
        try {
          await submitMove(body);
          haptic(); toast('Saqlandi ✅', 'ok'); S.dirty = true; closeSheet();
        } catch (er) { fail(er); }
      };
    });
  };
  async function submitMove(body) {
    try { return await api('/movements', { method: 'POST', body }); }
    catch (e) {
      if (e.status === 409 && can('admin') && confirm(e.message + '\n\nBaribir saqlansinmi? (qoldiq manfiy bo\'ladi)')) {
        return api('/movements', { method: 'POST', body: { ...body, force: true } });
      }
      throw e;
    }
  }
  ACT.moveDel = async (d) => {
    if (!confirm('Bu harakat o\'chirilsinmi? (tarixda qoladi)')) return;
    try { await api('/movements/' + d.id, { method: 'DELETE' }); toast('O\'chirildi'); haptic('warning'); if (S.sheetOpen) { S.dirty = true; closeSheet(); } else render(); } catch (e) { fail(e); }
  };

  ACT.bulkMove = async (d) => {
    await loadMats();
    const t = d.type;
    const list = S.mats.filter((m) => m.kind === S.stockKind);
    openSheet(`<h2>${t === 'in' ? '⬇️ Nimalar keldi?' : '⬆️ Nimalar ishlatildi?'} — ${S.stockKind === 'raw' ? 'xomashyo' : 'mahsulot'}</h2>
      <p class="small muted" style="margin-top:-6px">Faqat kerakli qatorlarga miqdor yozing — hammasi bir martada saqlanadi.</p>
      <form id="bf"><div class="field"><label>Sana</label><input type="date" name="date" value="${today()}"></div>
      ${list.map((m) => `<div class="recipe-row" style="grid-template-columns:1fr 110px"><div><div class="ellipsis"><b>${esc(m.name)}</b></div><div class="small muted">qoldiq ${q2(m.balance)} ${u(m.unit)}</div></div><input data-id="${m.id}" inputmode="decimal" placeholder="0"></div>`).join('')}
      <button class="btn" style="margin-top:10px">Hammasini saqlash</button></form>`, () => {
      $('#bf').onsubmit = async (e) => {
        e.preventDefault();
        const items = [...e.target.querySelectorAll('input[data-id]')].filter((i) => Number(i.value.replace(',', '.')) > 0).map((i) => ({ material_id: Number(i.dataset.id), qty: i.value }));
        if (!items.length) return toast('Hech narsa kiritilmadi', 'err');
        try {
          const r = await api('/movements/bulk', { method: 'POST', body: { type: t, date: e.target.date.value, items } });
          if (r.errors.length) toast(`${r.done} ta saqlandi, ${r.errors.length} ta xato:\n` + r.errors.map((x) => x.error).join('\n'), 'err');
          else { toast(`${r.done} ta saqlandi ✅`, 'ok'); haptic(); }
          S.dirty = true; closeSheet();
        } catch (er) { fail(er); }
      };
    });
  };

  // --- production ---
  ACT.prodNew = async () => {
    await loadMats();
    const products = S.mats.filter((m) => m.kind === 'product');
    if (!products.length) return toast('Avval Omborda tayyor mahsulot qo\'shing', 'err');
    openSheet(`<h2>🏭 Ishlab chiqarish</h2><form id="pf">
      <div class="field"><label>Mahsulot *</label><select name="product_id" required>${products.map((p) => `<option value="${p.id}">${esc(p.name)}</option>`).join('')}</select></div>
      <div class="grid2"><div class="field"><label>Miqdor *</label><input name="qty" inputmode="decimal" required placeholder="0" autocomplete="off"></div><div class="field"><label>Sana</label><input type="date" name="date" value="${today()}"></div></div>
      <div class="grid2"><div class="field"><label>Smena</label><select name="shift"><option value="">—</option><option>1-smena</option><option>2-smena</option><option>3-smena</option></select></div><div class="field"><label>Izoh</label><input name="note"></div></div>
      <div class="card" style="background:var(--bg)" id="pfNeeds"><span class="small muted">Miqdorni kiriting — kerakli xomashyo hisoblanadi</span></div>
      <button class="btn">Saqlash va xomashyoni yechish</button></form>`, () => {
      const f = $('#pf');
      let timer;
      const preview = () => {
        clearTimeout(timer);
        timer = setTimeout(async () => {
          const qty = Number(String(f.qty.value).replace(',', '.')) || 0;
          const r = await api('/productions/preview', { method: 'POST', body: { product_id: f.product_id.value, qty } }).catch(() => null);
          if (!r) return;
          const p = S.mats.find((m) => m.id === Number(f.product_id.value));
          $('#pfNeeds').innerHTML = r.items.length
            ? `<b>Kerakli xomashyo</b>${r.items.map((i) => `<div class="need"><span>${i.ok ? '✅' : '❌'} ${esc(i.name)}</span><span class="num ${i.ok ? '' : 'red'}"><b>${q2(i.need)}</b> / bor ${q2(i.balance)} ${u(i.unit)}</span></div>`).join('')}
               <div class="need"><span>Tannarx (xomashyo)</span><b class="num">${money(r.cost)}${qty ? ' · 1 ' + u(p?.unit) + ' = ' + fmt(r.cost / qty) : ''}</b></div>
               <div class="small muted" style="margin-top:6px">Mavjud xomashyodan maksimum: <b>${q2(Math.floor(r.max_qty * 100) / 100)}</b> ${u(p?.unit)}</div>`
            : `<span class="small amber">⚠️ Bu mahsulot uchun retsept kiritilmagan. Xomashyo yechilmaydi. <a href="#" data-a="recipeEdit" data-id="${f.product_id.value}">Retsept qo'shish</a></span>`;
        }, 250);
      };
      f.qty.oninput = preview; f.product_id.onchange = preview; preview();
      f.qty.focus();
      f.onsubmit = async (e) => {
        e.preventDefault();
        const body = formData(f);
        try {
          await api('/productions', { method: 'POST', body }).catch(async (er) => {
            if (er.status === 409 && can('admin') && confirm(er.message + '\n\nBaribir saqlansinmi?')) return api('/productions', { method: 'POST', body: { ...body, force: true } });
            throw er;
          });
          haptic(); toast('Ishlab chiqarish saqlandi, xomashyo yechildi ✅', 'ok'); S.dirty = true; closeSheet();
        } catch (er) { fail(er); }
      };
    });
  };
  ACT.prodDel = async (d) => {
    if (!confirm('Ishlab chiqarish bekor qilinsinmi? Xomashyo omborga qaytadi.')) return;
    try { await api('/productions/' + d.id, { method: 'DELETE' }); toast('Bekor qilindi'); render(); } catch (e) { fail(e); }
  };

  ACT.recipeEdit = async (d) => {
    await loadMats();
    const p = S.mats.find((m) => m.id === Number(d.id));
    const m = await api('/materials/' + d.id);
    const raws = S.mats.filter((x) => x.kind === 'raw');
    const row = (r = {}) => `<div class="recipe-row"><select>${'<option value="">— xomashyo —</option>' + raws.map((x) => `<option value="${x.id}" ${x.id === r.material_id ? 'selected' : ''}>${esc(x.name)} (${u(x.unit)})</option>`).join('')}</select><input inputmode="decimal" placeholder="sarf" value="${r.qty ?? ''}"><button type="button" class="x-btn" data-rm>✕</button></div>`;
    openSheet(`<h2>🧪 Retsept: ${esc(p?.name || m.name)}</h2>
      <p class="small muted" style="margin-top:-6px">1 ${u(m.unit)} mahsulot uchun qancha xomashyo sarflanadi. Ishlab chiqarishda shu bo'yicha avtomatik yechiladi.</p>
      <form id="rf"><div id="rrows">${(m.recipe.length ? m.recipe : [{}]).map(row).join('')}</div>
      <button type="button" class="btn sec sm" id="radd" style="margin:4px 0 14px">+ Xomashyo qo'shish</button>
      ${can('manager') ? '<button class="btn">Saqlash</button>' : ''}</form>`, (root) => {
      root.onclick = (e) => { if (e.target.closest('[data-rm]')) e.target.closest('.recipe-row').remove(); };
      $('#radd').onclick = () => $('#rrows').insertAdjacentHTML('beforeend', row());
      $('#rf').onsubmit = async (e) => {
        e.preventDefault();
        const items = [...root.querySelectorAll('.recipe-row')].map((r) => ({ material_id: Number(r.querySelector('select').value), qty: r.querySelector('input').value.replace(',', '.') })).filter((x) => x.material_id && Number(x.qty) > 0);
        try { await api('/recipes/' + d.id, { method: 'PUT', body: { items } }); haptic(); toast('Retsept saqlandi ✅', 'ok'); S.dirty = true; closeSheet(); } catch (er) { fail(er); }
      };
    });
  };

  // --- partners ---
  ACT.partnerNew = (d) => partnerForm({ type: d.type || 'client' });
  function partnerForm(p) {
    openSheet(`<h2>${p.id ? '✎ Tahrirlash' : p.type === 'client' ? '👤 Yangi mijoz' : '🚛 Yangi ta\'minotchi'}</h2><form id="ptf">
      <div class="field"><label>Nomi / F.I.Sh *</label><input name="name" required value="${esc(p.name || '')}"></div>
      <div class="field"><label>Telefon</label><input name="phone" type="tel" value="${esc(p.phone || '')}" placeholder="+998"></div>
      <div class="field"><label>Manzil</label><input name="address" value="${esc(p.address || '')}"></div>
      <div class="field"><label>Izoh</label><textarea name="note">${esc(p.note || '')}</textarea></div>
      <button class="btn">Saqlash</button>
      ${p.id ? `<button type="button" class="btn danger" style="margin-top:8px" id="ptArch">Arxivga olish</button>` : ''}</form>`, () => {
      $('#ptf').onsubmit = async (e) => {
        e.preventDefault();
        const body = { ...formData(e.target), type: p.type };
        try {
          if (p.id) await api('/partners/' + p.id, { method: 'PUT', body }); else await api('/partners', { method: 'POST', body });
          haptic(); toast('Saqlandi ✅', 'ok'); S.dirty = true; closeSheet();
        } catch (er) { fail(er); }
      };
      if (p.id) $('#ptArch').onclick = async () => {
        if (!confirm('Arxivga olinsinmi?')) return;
        try { await api('/partners/' + p.id, { method: 'PUT', body: { ...p, active: 0 } }); S.dirty = true; closeSheet(); } catch (er) { fail(er); }
      };
    });
  }
  ACT.partnerOpen = async (d) => {
    const p = await api('/partners/' + d.id).catch(fail);
    if (!p) return;
    S._partner = p;
    const isClient = p.type === 'client';
    openSheet(`<h2 style="padding-right:36px">${esc(p.name)}</h2>
      <div class="small muted" style="margin-top:-8px">${p.phone ? `<a href="tel:${esc(p.phone)}">${esc(p.phone)}</a>` : ''} ${esc(p.address || '')}</div>
      <div class="kv"><div><b class="num">${short(isClient ? p.sold : p.bought)}</b><span>${isClient ? 'Sotildi' : 'Olindi'}</span></div><div><b class="num">${short(isClient ? p.paid_in : p.paid_out)}</b><span>To'langan</span></div><div><b class="num ${p.balance > 0 ? 'green' : p.balance < 0 ? 'red' : ''}">${short(Math.abs(p.balance))}</b><span>${p.balance > 0 ? 'bizga qarz' : p.balance < 0 ? 'bizning qarz' : 'qarz yo\'q'}</span></div></div>
      ${can('manager') ? `<div class="btns" style="margin-bottom:12px"><button class="btn" data-a="payNew" data-id="${p.id}" data-dir="${isClient ? 'in' : 'out'}">💰 ${isClient ? 'To\'lov olish' : 'To\'lov berish'}</button>${isClient ? `<button class="btn sec" data-a="orderNew" data-partner="${p.id}">🧾 Buyurtma</button>` : `<button class="btn sec" data-a="partnerEdit">✎ Tahrirlash</button>`}</div>` : ''}
      ${isClient ? `<h3>Buyurtmalar</h3><div class="list">${p.orders.length ? p.orders.map((o) => `<div class="item" data-a="orderOpen" data-id="${o.id}"><div class="av">#${o.id}</div><div class="grow"><div class="title">${o.date}</div></div><div class="right"><b class="num">${fmt(o.total)}</b><br><span class="pill ${ORDER[o.status][1]}">${ORDER[o.status][0]}</span></div></div>`).join('') : '<div class="empty">Yo\'q</div>'}</div>`
        : `<h3>Yetkazib berganlari</h3><div class="list">${p.supplies.length ? p.supplies.map(moveRow).join('') : '<div class="empty">Yo\'q</div>'}</div>`}
      <h3>To'lovlar</h3><div class="list">${p.payments.length ? p.payments.map((x) => `<div class="item"><div class="av">💰</div><div class="grow"><div class="title num">${fmt(x.amount, 2)} ${x.currency === 'USD' ? '$' : "so'm"}</div><div class="meta">${x.date} · ${esc(x.method || '')} · ${esc(x.user_name || '')}${x.note ? ' · ' + esc(x.note) : ''}</div></div>${can('admin') ? `<button class="x-btn" data-a="payDel" data-id="${x.id}">✕</button>` : ''}</div>`).join('') : '<div class="empty">Yo\'q</div>'}</div>
      ${isClient && can('manager') ? '<button class="btn sec" data-a="partnerEdit">✎ Tahrirlash</button>' : ''}`);
  };
  ACT.partnerEdit = () => partnerForm(S._partner);
  ACT.payNew = (d) => {
    openSheet(`<h2>💰 ${d.dir === 'in' ? 'To\'lov olish' : 'To\'lov berish'}</h2><form id="payf">
      <div class="grid2"><div class="field"><label>Summa *</label><input name="amount" inputmode="decimal" required></div><div class="field"><label>Valyuta</label><select name="currency"><option value="UZS">so'm</option><option value="USD">$</option></select></div></div>
      <div class="grid2"><div class="field"><label>Usul</label><select name="method"><option>naqd</option><option>karta</option><option>bank</option></select></div><div class="field"><label>Sana</label><input type="date" name="date" value="${today()}"></div></div>
      <div class="field"><label>Izoh</label><input name="note"></div><button class="btn">Saqlash</button></form>`, () => {
      $('#payf').onsubmit = async (e) => {
        e.preventDefault();
        try { await api('/payments', { method: 'POST', body: { ...formData(e.target), partner_id: d.id, direction: d.dir, order_id: d.order || null } }); haptic(); toast('To\'lov saqlandi ✅', 'ok'); S.dirty = true; closeSheet(); } catch (er) { fail(er); }
      };
    });
  };
  ACT.payDel = async (d) => {
    if (!confirm('To\'lov o\'chirilsinmi?')) return;
    try { await api('/payments/' + d.id, { method: 'DELETE' }); toast('O\'chirildi'); S.dirty = true; closeSheet(); } catch (e) { fail(e); }
  };

  // --- orders ---
  ACT.orderNew = async (d) => {
    await Promise.all([loadMats(), loadPartners()]);
    const products = S.mats.filter((m) => m.kind === 'product');
    const clients = S.partners.filter((p) => p.type === 'client');
    const row = () => `<div class="recipe-row" style="grid-template-columns:1fr 70px 90px 34px"><select class="oi-p"><option value="">— mahsulot —</option>${products.map((p) => `<option value="${p.id}" data-price="${p.price}">${esc(p.name)} (${q2(p.balance)})</option>`).join('')}</select><input class="oi-q" inputmode="decimal" placeholder="soni"><input class="oi-pr" inputmode="decimal" placeholder="narx"><button type="button" class="x-btn" data-rm>✕</button></div>`;
    openSheet(`<h2>🧾 Yangi buyurtma</h2><form id="of">
      <div class="field"><label>Mijoz</label><select name="partner_id"><option value="">— mijozsiz —</option>${clients.map((c) => `<option value="${c.id}" ${Number(d.partner) === c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></div>
      <label class="small muted" style="margin-left:2px">Mahsulotlar (miqdor, narx)</label>
      <div id="orows" style="margin-top:5px">${row()}</div>
      <button type="button" class="btn sec sm" id="oadd" style="margin:2px 0 12px">+ Qator</button>
      <div class="grid2"><div class="field"><label>Muddat</label><input type="date" name="due_date"></div><div class="field"><label>Valyuta</label><select name="currency"><option value="UZS">so'm</option><option value="USD">$</option></select></div></div>
      <div class="field"><label>Izoh</label><input name="note"></div>
      <div class="row between" style="margin:4px 2px 12px"><span class="muted">Jami:</span><b class="num" id="otot">0</b></div>
      <button class="btn">Buyurtma yaratish</button></form>`, (root) => {
      const recalc = () => {
        let t = 0;
        root.querySelectorAll('#orows .recipe-row').forEach((r) => { t += (Number(r.querySelector('.oi-q').value.replace(',', '.')) || 0) * (Number(r.querySelector('.oi-pr').value.replace(',', '.')) || 0); });
        $('#otot').textContent = fmt(t, 2);
      };
      root.addEventListener('input', recalc);
      root.addEventListener('change', (e) => {
        if (e.target.classList.contains('oi-p')) {
          const pr = e.target.selectedOptions[0]?.dataset.price;
          const inp = e.target.parentElement.querySelector('.oi-pr');
          if (pr && !inp.value) inp.value = pr;
          recalc();
        }
      });
      root.onclick = (e) => { if (e.target.closest('[data-rm]')) { e.target.closest('.recipe-row').remove(); recalc(); } };
      $('#oadd').onclick = () => $('#orows').insertAdjacentHTML('beforeend', row());
      $('#of').onsubmit = async (e) => {
        e.preventDefault();
        const items = [...root.querySelectorAll('#orows .recipe-row')].map((r) => ({ product_id: Number(r.querySelector('.oi-p').value), qty: r.querySelector('.oi-q').value.replace(',', '.'), price: r.querySelector('.oi-pr').value.replace(',', '.') || 0 })).filter((x) => x.product_id && Number(x.qty) > 0);
        try { const o = await api('/orders', { method: 'POST', body: { ...formData(e.target), items } }); haptic(); toast(`Buyurtma #${o.id} yaratildi ✅`, 'ok'); S.salesTab = 'orders'; S.dirty = true; closeSheet(); } catch (er) { fail(er); }
      };
    });
  };
  ACT.orderOpen = async (d) => {
    const o = await api('/orders/' + d.id).catch(fail);
    if (!o) return;
    const next = { new: ['in_progress', 'ready', 'shipped'], in_progress: ['ready', 'shipped'], ready: ['shipped'], shipped: [], cancelled: [] }[o.status];
    const paid = o.payments.reduce((s, p) => s + p.amount, 0);
    openSheet(`<h2>🧾 Buyurtma #${o.id} <span class="pill ${ORDER[o.status][1]}">${ORDER[o.status][0]}</span></h2>
      <div class="small muted" style="margin-top:-8px">${esc(o.partner_name || 'Mijozsiz')} · ${o.date}${o.due_date ? ' · muddat ' + o.due_date : ''}</div>
      <div class="list" style="margin-top:12px;background:var(--bg)">${o.items.map((i) => `<div class="item"><div class="grow"><div class="title">${esc(i.name)}</div><div class="meta">${q2(i.qty)} ${u(i.unit)} × ${fmt(i.price, 2)} · omborda ${q2(i.balance)}${o.status !== 'shipped' && i.balance < i.qty ? ' <span class="red">(yetmaydi)</span>' : ''}</div></div><b class="num">${fmt(i.qty * i.price)}</b></div>`).join('')}</div>
      <div class="row between" style="margin:4px 4px 12px"><span>Jami</span><b class="num" style="font-size:18px">${fmt(o.total, 2)} ${o.currency === 'USD' ? '$' : "so'm"}</b></div>
      ${paid ? `<div class="small muted" style="margin:-6px 4px 12px">Shu buyurtma bo'yicha to'langan: ${fmt(paid)}</div>` : ''}
      ${o.note ? `<div class="card" style="background:var(--bg)">📝 ${esc(o.note)}</div>` : ''}
      ${can('manager') ? `${next.length ? `<div class="btns" style="margin-bottom:8px">${next.map((s) => `<button class="btn ${s === 'shipped' ? '' : 'sec'}" data-a="orderStatus" data-id="${o.id}" data-s="${s}">${s === 'shipped' ? '🚚 Jo\'natish' : '→ ' + ORDER[s][0]}</button>`).join('')}</div>` : ''}
        ${o.partner_id && o.status !== 'cancelled' ? `<button class="btn sec" data-a="payNew" data-id="${o.partner_id}" data-dir="in" data-order="${o.id}" style="margin-bottom:8px">💰 To'lov qabul qilish</button>` : ''}
        ${o.status !== 'cancelled' && (o.status !== 'shipped' || can('admin')) ? `<button class="btn danger" data-a="orderStatus" data-id="${o.id}" data-s="cancelled">Bekor qilish</button>` : ''}` : ''}
      <p class="small muted">🚚 Jo'natilganda mahsulot ombordan avtomatik yechiladi va mijoz qarziga yoziladi.</p>`);
  };
  ACT.orderStatus = async (d) => {
    if (d.s === 'cancelled' && !confirm('Buyurtma bekor qilinsinmi?')) return;
    try { await api(`/orders/${d.id}/status`, { method: 'PUT', body: { status: d.s } }); haptic(); toast('Holat yangilandi ✅', 'ok'); S.dirty = true; closeSheet(); } catch (e) { fail(e); }
  };

  // --- users ---
  ACT.userEdit = async (d) => {
    const { items } = await api('/users');
    const x = items.find((i) => i.id === Number(d.id));
    const ROLE = { admin: 'Administrator', manager: 'Menejer', worker: 'Omborchi', viewer: 'Kuzatuvchi' };
    if (x.role === 'owner') return toast('Egasi — barcha huquqlarga ega');
    openSheet(`<h2>👤 ${esc(x.name)}</h2><form id="uf">
      <div class="field"><label>Rol</label><select name="role">${Object.entries(ROLE).filter(([k]) => RANK[k] <= RANK[S.me.role]).map(([k, v]) => `<option value="${k}" ${x.role === k ? 'selected' : ''}>${v}</option>`).join('')}</select></div>
      <div class="field"><label>Holat</label><select name="status"><option value="active" ${x.status === 'active' ? 'selected' : ''}>Faol</option><option value="blocked" ${x.status === 'blocked' ? 'selected' : ''}>Bloklangan</option><option value="pending" ${x.status === 'pending' ? 'selected' : ''}>Kutmoqda</option></select></div>
      <button class="btn">Saqlash</button></form>`, () => {
      $('#uf').onsubmit = async (e) => {
        e.preventDefault();
        try { await api('/users/' + x.id, { method: 'PUT', body: formData(e.target) }); haptic(); toast('Saqlandi ✅', 'ok'); S.dirty = true; closeSheet(); } catch (er) { fail(er); }
      };
    });
  };

  // --- AI ---
  ACT.aiQuick = (d) => { $('#aiIn').value = d.q; ACT.aiSend(); };
  ACT.aiClear = async () => { await api('/ai/history', { method: 'DELETE' }); S.ai = []; drawChat(); };
  ACT.aiSend = async () => {
    const ta = $('#aiIn');
    const text = ta.value.trim();
    if (!text || S.aiBusy) return;
    ta.value = ''; ta.style.height = '42px';
    if (!S.mats.length) loadMats();
    S.ai.push({ role: 'user', text });
    S.aiBusy = true; drawChat();
    try {
      const r = await api('/ai', { method: 'POST', body: { message: text } });
      S.ai.push({ role: 'assistant', text: r.reply });
      r.actions.forEach((a) => S.ai.push({ role: 'action', action: a }));
    } catch (e) {
      S.ai.push({ role: 'assistant', text: '⚠️ ' + e.message });
    }
    S.aiBusy = false;
    if (S.view === 'ai') drawChat();
  };
  ACT.aiDo = async (d) => {
    const m = S.ai[Number(d.i)];
    const a = m.action;
    try {
      if (a.kind === 'production') await api('/productions', { method: 'POST', body: { product_id: a.material_id, qty: a.qty, note: a.note || 'AI orqali' } });
      else await submitMove({ material_id: a.material_id, type: a.type, qty: a.qty, price: a.price ?? undefined, note: a.note || 'AI orqali' });
      m.done = 'ok'; haptic(); toast('Bajarildi ✅', 'ok'); loadMats();
    } catch (e) { fail(e); }
    drawChat();
  };
  ACT.aiSkip = (d) => { S.ai[Number(d.i)].done = 'no'; drawChat(); };

  // ---------- boot ----------
  async function boot(silent) {
    const r = await api('/me');
    S.me = r.user;
    S.settings = r.settings;
    $('#company').textContent = r.settings.company || 'CRM';
    $('#subtitle').textContent = `${r.roles[r.user.role]} · ${r.user.name || ''}`;
    if (silent) return;
    if (S.me.status !== 'active') {
      $('#tabs').hidden = true;
      $('#view').innerHTML = `<div class="gate"><div class="e-ico">${S.me.status === 'blocked' ? '⛔' : '⏳'}</div><h2>${S.me.status === 'blocked' ? 'Kirish bloklangan' : 'Tasdiqlash kutilmoqda'}</h2><p class="muted">${S.me.status === 'blocked' ? 'Administrator bilan bog\'laning.' : 'So\'rovingiz administratorga yuborildi. Tasdiqlangach botdan xabar keladi.'}</p></div>`;
      return;
    }
    await poll();
    setInterval(poll, 5000);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) poll(); });
    render();
  }

  if (!tg?.initData) {
    $('#tabs').hidden = true;
    $('#view').innerHTML = `<div class="gate"><div class="e-ico">🤖</div><h2>Telegram orqali oching</h2><p class="muted">Bu ilova Telegram bot ichida ishlaydi. Botni oching va «CRM ni ochish» tugmasini bosing.</p></div>`;
  } else {
    boot().catch((e) => { $('#view').innerHTML = `<div class="gate"><div class="e-ico">⚠️</div><h2>Xatolik</h2><p class="muted">${esc(e.message)}</p></div>`; });
  }
})();
