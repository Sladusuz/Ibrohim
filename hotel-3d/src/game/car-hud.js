// Haydash tugmalari (chap/o'ng, gaz, tormoz, signal, chiroq) va spidometr. Bir nechta barmoq birga ishlaydi.
import './car.css';

export function createCarHud(game, { onLights, onView, onRepair }) {
  const { el, root } = game.ui;
  const state = { left: false, right: false, gas: false, brake: false, horn: false, drift: false };
  const wrap = el('div', 'car-hud');
  const speed = el('div', 'car-speed', wrap), num = el('b', '', speed, '0'); el('span', '', speed, 'km/soat'); const gear = el('i', '', speed, 'P');
  const holds = [];
  const button = (cls, parent, text, label) => { const b = el('button', cls, parent, text); b.type = 'button'; b.setAttribute('aria-label', label); b.addEventListener('contextmenu', (e) => e.preventDefault()); return b; };
  /** zona ichida barmoq qayerda bo'lsa, o'sha tugma bosilgan (barmoqni chapdan o'ngga surish mumkin) */
  function hold(area, pick) {
    const fingers = new Map();
    const apply = () => pick.apply(new Set(fingers.values()));
    area.addEventListener('pointerdown', (e) => { e.preventDefault(); try { area.setPointerCapture(e.pointerId); } catch { /* sintetik hodisa */ } fingers.set(e.pointerId, pick.at(e)); apply(); });
    area.addEventListener('pointermove', (e) => { if (!fingers.has(e.pointerId)) return; fingers.set(e.pointerId, pick.at(e)); apply(); });
    for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) area.addEventListener(n, (e) => { if (fingers.delete(e.pointerId)) apply(); });
    holds.push(() => { fingers.clear(); apply(); });
  }
  const single = (b, key) => hold(b, { at: () => key, apply(set) { state[key] = set.has(key); b.classList.toggle('on', state[key]); } });

  const steer = el('div', 'car-steer', wrap), L = button('', steer, '◀', 'Chapga burish'), R = button('', steer, '▶', "O'ngga burish");
  hold(steer, {
    at(e) { const a = L.getBoundingClientRect(), b = R.getBoundingClientRect(); return e.clientX < (a.right + b.left) / 2 ? 'left' : 'right'; },
    apply(set) { for (const [k, b] of [['left', L], ['right', R]]) { state[k] = set.has(k); b.classList.toggle('on', state[k]); } },
  });
  const pedals = el('div', 'car-pedals', wrap);
  single(button('car-brake', pedals, 'Tormoz', 'Tormoz va orqaga yurish'), 'brake');
  single(button('car-gas', pedals, 'Gaz', 'Gaz'), 'gas');
  single(button('', el('div', 'car-drift', wrap), 'DRIFT', 'Drift: rulni burib bosib turing'), 'drift');
  const side = el('div', 'car-side', wrap);
  single(button('', side, 'Signal', 'Signal'), 'horn');
  const light = button('', side, 'Chiroq', 'Faralar');
  light.addEventListener('pointerdown', (e) => { e.preventDefault(); onLights(); });
  light.addEventListener('click', (e) => { if (e.detail === 0) onLights(); }); // klaviatura

  const top = el('div', 'car-top', wrap);
  const view = button('', top, 'Salon / Tashqi', "Ko'rinishni almashtirish");
  view.addEventListener('pointerdown', (e) => { e.preventDefault(); onView(); });
  view.addEventListener('click', (e) => { if (e.detail === 0) onView(); });
  single(button('', top, 'Signal', 'Signal'), 'horn');
  const fix = button('car-fix', top, "Ta'mirlash", "Mashinani ta'mirlash"); fix.hidden = true;
  fix.addEventListener('pointerdown', (e) => { e.preventDefault(); onRepair(); });
  fix.addEventListener('click', (e) => { if (e.detail === 0) onRepair(); });

  let shown = '';
  const clear = () => holds.forEach((f) => f());
  return {
    state, clear,
    show() { root.append(wrap); shown = ''; addEventListener('blur', clear); },
    hide() { removeEventListener('blur', clear); clear(); wrap.remove(); },
    /** pedallar faqat haydash paytida (o'tirish/tushish animatsiyasida yashirin) */
    active(v) { wrap.classList.toggle('wait', !v); if (!v) clear(); },
    damaged(v) { if (fix.hidden === v) fix.hidden = !v; },
    lights(v) { light.classList.toggle('on', v); light.setAttribute('aria-pressed', v); },
    speed(kmh, g) { const k = `${kmh}${g}`; if (k === shown) return; shown = k; num.textContent = kmh; gear.textContent = g; },
  };
}
