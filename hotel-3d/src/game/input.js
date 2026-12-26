// Umumiy boshqaruv: klaviatura, sichqoncha/barmoq bilan qarash, ekrandagi joystik, yugurish.
const MOVE = { KeyW: [0, 1], ArrowUp: [0, 1], KeyS: [0, -1], ArrowDown: [0, -1], KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0] };

export function createInput({ canvas, stick, onKey }) {
  const down = new Set(), looks = new Map(), joy = { x: 0, y: 0, id: null, far: false }, nub = stick.firstElementChild;
  let dx = 0, dy = 0, zoom = 0, runToggle = false, enabled = false;
  const joyEnd = () => { joy.id = null; joy.x = joy.y = 0; joy.far = false; nub.style.transform = ''; stick.style.left = stick.style.top = stick.style.bottom = ''; };
  const clear = () => { down.clear(); looks.clear(); joyEnd(); dx = dy = zoom = 0; };
  const jm = (e) => {
    if (e.pointerId !== joy.id) return;
    const r = stick.getBoundingClientRect(), R = r.width * .36;
    let x = (e.clientX - r.left - r.width / 2) / R, y = (e.clientY - r.top - r.height / 2) / R;
    const d = Math.hypot(x, y), l = Math.max(1, d); joy.far = d > 1.7; // halqadan ancha tashqariga surilsa yuguradi
    joy.x = x / l; joy.y = y / l; nub.style.transform = `translate(${joy.x * R}px,${joy.y * R}px)`;
  };
  stick.addEventListener('pointerdown', (e) => { if (!enabled) return; e.preventDefault(); joy.id = e.pointerId; try { stick.setPointerCapture(e.pointerId); } catch { /* sintetik hodisa */ } jm(e); });
  stick.addEventListener('pointermove', jm);
  for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) stick.addEventListener(n, (e) => { if (e.pointerId === joy.id) joyEnd(); });
  canvas.addEventListener('pointerdown', (e) => { if (!enabled) return;
    // ekranning chap tomonida barmoq qayerga tegsa, joystik o'sha yerda paydo bo'ladi
    if (e.pointerType === 'touch' && joy.id === null && e.clientX < innerWidth * .45 && e.clientY > innerHeight * .3 && stick.offsetParent) {
      joy.id = e.pointerId; const w = stick.offsetWidth; stick.style.left = `${e.clientX - w / 2}px`; stick.style.top = `${e.clientY - w / 2}px`; stick.style.bottom = 'auto';
      try { canvas.setPointerCapture(e.pointerId); } catch { /* sintetik hodisa */ } return;
    }
    looks.set(e.pointerId, [e.clientX, e.clientY]); try { canvas.setPointerCapture(e.pointerId); } catch { /* sintetik hodisa */ } });
  canvas.addEventListener('pointermove', (e) => { if (e.pointerId === joy.id) return jm(e); const p = looks.get(e.pointerId); if (!p) return; dx += e.clientX - p[0]; dy += e.clientY - p[1]; p[0] = e.clientX; p[1] = e.clientY; });
  for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(n, (e) => { if (e.pointerId === joy.id) joyEnd(); looks.delete(e.pointerId); });
  canvas.addEventListener('wheel', (e) => { if (enabled) zoom += e.deltaY; }, { passive: true });
  addEventListener('keydown', (e) => {
    if (!enabled || e.ctrlKey || e.metaKey || e.altKey) return;
    if (onKey(e)) { e.preventDefault(); return; }
    if (MOVE[e.code] || e.code === 'Space' || e.code.startsWith('Shift')) e.preventDefault();
    down.add(e.code);
  });
  addEventListener('keyup', (e) => { down.delete(e.code); if (e.key === 'Meta') down.clear(); });
  addEventListener('blur', clear);
  // iOS: ikki barmoqli kattalashtirish o'yin paytida o'chiriladi
  addEventListener('gesturestart', (e) => { if (enabled) e.preventDefault(); });
  return {
    clear,
    get enabled() { return enabled; },
    set enabled(v) { enabled = v; clear(); },
    /** x: o'ngga +, y: oldinga + ; uzunligi <= 1 */
    axis() {
      // o'lik zona, keyin tez to'liq qadam: barmoqni ozgina surishning o'zi yetadi
      const m = Math.hypot(joy.x, joy.y), g = m < .14 ? 0 : Math.min(1, (m - .14) / .4) / m;
      let x = joy.x * g, y = -joy.y * g;
      for (const c of down) if (MOVE[c]) { x += MOVE[c][0]; y += MOVE[c][1]; }
      const l = Math.max(1, Math.hypot(x, y)); return { x: x / l, y: y / l };
    },
    held: (code) => down.has(code),
    get run() { return runToggle || joy.far || down.has('ShiftLeft') || down.has('ShiftRight'); },
    toggleRun(v = !runToggle) { runToggle = v; return runToggle; },
    /** oxirgi chaqiruvdan beri: surilgan piksellar va g'ildirak */
    takeLook() { const r = { dx, dy, zoom, active: looks.size > 0 }; dx = dy = zoom = 0; return r; },
  };
}
