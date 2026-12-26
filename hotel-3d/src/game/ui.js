// HUD: maqsad qatori, harakat tugmasi, dialog oynasi, tanlov paneli, menyu, qorayish. Matnlar o'zbekcha.
const el = (tag, cls, parent, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; parent?.append(e); return e; };
const btn = (cls, parent, text, label, onClick) => { const b = el('button', cls, parent, text); b.type = 'button'; if (label) b.setAttribute('aria-label', label); b.onclick = (e) => { b.blur(); onClick?.(e); }; return b; };
const REDUCED = matchMedia('(prefers-reduced-motion:reduce)').matches;

export function createUI({ sound, toast }) {
  const root = el('div', '', document.body); root.id = 'game-hud';
  const fade = el('div', 'g-fade', document.body);
  const menuBtn = btn('g-round g-menubtn', root, '☰', 'Menyu');
  const tools = el('div', 'g-tools', root);
  const muteBtn = btn('g-round', tools, '♪', 'Tovush'), viewBtn = btn('g-round g-viewbtn', tools, '3-shaxs', "Ko'rinishni almashtirish");
  const obj = el('div', 'g-objective', root); obj.setAttribute('role', 'status');
  const held = el('div', 'g-held', root); held.hidden = true; const heldName = el('span', '', held); const dropBtn = btn('', held, "Qo'yish");
  const stick = el('div', 'g-stick', root); el('i', '', stick);
  const pad = el('div', 'g-pad', root);
  const chips = el('div', 'g-chips', pad);
  const row = el('div', 'g-row', pad);
  const runBtn = btn('g-round g-run', row, 'Yugur', 'Yugurish'), actBtn = btn('g-act', row, 'E', 'Harakat');
  let overlay = null; // ochiq dialog/panel/menyu: {key(e), close()}
  let shown = '', acts = [];

  function close(result) { const o = overlay; if (!o) return; overlay = null; o.box.remove(); root.classList.remove('g-talking'); o.done(result); }
  function open(cls) {
    close(null);
    const box = el('div', cls, root); root.classList.add('g-talking');
    const o = { box, done: () => {}, key: () => false }; overlay = o; return o;
  }
  /** dialog: {name, text: string | string[], choices?: [{label, value}]} -> tanlangan value (tanlovsiz: true) */
  function dialogue({ name, text, choices }) {
    const o = open('g-dialog'), pages = [].concat(text); let page = 0, n = 0, timer = 0;
    el('b', '', o.box, name);
    const p = el('p', '', o.box), list = el('div', 'g-choices', o.box), more = el('small', '', o.box, 'Davom etish ▸');
    const typed = () => n >= pages[page].length;
    const finish = () => {
      clearInterval(timer); n = pages[page].length; p.textContent = pages[page];
      const last = page === pages.length - 1;
      more.hidden = last && !!choices?.length;
      if (last && choices && !list.children.length) for (const c of choices) btn('', list, c.label, null, (e) => { e.stopPropagation(); sound.play('click'); close(c.value); });
    };
    const type = () => {
      n = 0; p.textContent = ''; more.hidden = true; list.textContent = ''; clearInterval(timer);
      timer = setInterval(() => { n += 1; p.textContent = pages[page].slice(0, n); if (n % 3 === 0) sound.play('talk'); if (typed()) finish(); }, REDUCED ? 0 : 28);
    };
    const next = () => {
      if (!typed()) finish();
      else if (page < pages.length - 1) { page++; type(); }
      else if (!choices?.length) close(true);
    };
    o.box.onclick = next;
    o.key = (e) => { if (['Enter', 'Space', 'KeyE'].includes(e.code)) { if (!e.repeat) next(); return true; } const k = +e.key - 1; if (typed() && list.children[k]) { list.children[k].click(); return true; } return true; };
    type();
    return new Promise((res) => { o.done = (v) => { clearInterval(timer); res(v); }; });
  }
  /** tugmalar paneli (lift qavatlari va h.k.): options [{label, value, disabled?}] -> value | null */
  function choose(title, options, { grid = false } = {}) {
    const o = open(`g-panel${grid ? ' g-grid' : ''}`);
    el('b', '', o.box, title);
    const list = el('div', '', o.box);
    for (const c of options) btn('', list, c.label, null, () => { sound.play('click'); close(c.value); }).disabled = !!c.disabled;
    btn('g-cancel', o.box, 'Yopish', null, () => close(null));
    o.key = (e) => { if (e.code === 'Escape') close(null); return true; };
    return new Promise((res) => { o.done = res; });
  }
  dropBtn.onclick = () => { dropBtn.blur(); api.onDrop?.(); };
  menuBtn.onclick = () => { menuBtn.blur(); api.onMenu?.(); };
  muteBtn.onclick = () => { muteBtn.blur(); api.onMute?.(); };
  viewBtn.onclick = () => { viewBtn.blur(); api.onView?.(); };
  runBtn.onclick = () => { runBtn.blur(); api.onRun?.(); };
  // barmoq bosilishi bilanoq (joystik ushlab turilganda ham ishlaydi); click - klaviatura/sichqoncha uchun
  let touched = 0;
  const press = (b, fn) => { b.addEventListener('pointerdown', (e) => { if (e.pointerType !== 'touch') return; e.preventDefault(); touched = performance.now(); fn(); }); b.addEventListener('click', () => { b.blur(); if (performance.now() - touched > 700) fn(); }); };
  actBtn.onclick = null; press(actBtn, () => api.run(0));
  const api = {
    root, stick, el, button: btn,
    onMenu: null, onMute: null, onView: null, onRun: null, onDrop: null,
    dialogue, choose, toast,
    get blocking() { return !!overlay; },
    close: () => close(null),
    key: (e) => (overlay ? overlay.key(e) : false),
    show(v) { root.classList.toggle('on', v); if (!v) { close(null); api.actions([]); api.fade(false); } },
    objective(text) { obj.textContent = text || ''; obj.hidden = !text; },
    held(label) { held.hidden = !label; heldName.textContent = label || ''; },
    muted(v) { muteBtn.classList.toggle('off', v); muteBtn.setAttribute('aria-pressed', v); },
    view(first) { viewBtn.textContent = first ? '1-shaxs' : '3-shaxs'; },
    running(v) { runBtn.classList.toggle('on', v); runBtn.setAttribute('aria-pressed', v); },
    walking(v) { runBtn.hidden = !v; }, // joystik haydashda ham kerak
    /** joriy harakatlar: birinchisi katta tugma (E), qolgani ustida kichik tugmalar */
    actions(list) {
      acts = list;
      const key = list.map((a) => a.label).join('|');
      if (key === shown) return; shown = key;
      actBtn.classList.toggle('ready', !!list.length); actBtn.disabled = !list.length;
      chips.textContent = '';
      list.slice(0, 3).forEach((a, i) => press(btn(i ? '' : 'main', chips, a.label), () => api.run(i)));
    },
    run(i) { const a = acts[i]; if (a && !overlay) { sound.play('click'); a.run(); } },
    fade(on) { return new Promise((res) => { fade.classList.toggle('on', on); setTimeout(res, REDUCED ? 0 : 130); }); },
  };
  api.actions([{ label: '' }]); api.actions([]);
  return api;
}
