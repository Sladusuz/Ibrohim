import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)(process.env.PW_PATH || '/opt/node22/lib/node_modules/playwright');

export const OUT = new URL('./out/', import.meta.url).pathname;
fs.mkdirSync(OUT + 'raw', { recursive: true });
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const APP = process.env.APP_URL || 'http://localhost:3111';

const CURSOR_JS = `(() => {
  if (window.__cur) return;
  const st = document.createElement('style');
  st.textContent = '#__cur{position:fixed;left:0;top:0;z-index:2147483647;pointer-events:none;width:46px;height:46px;margin:-23px 0 0 -23px;border-radius:50%;background:radial-gradient(circle,rgba(255,255,255,.95) 0 28%,rgba(255,255,255,.35) 30% 100%);box-shadow:0 6px 22px rgba(0,0,0,.35),0 0 0 2px rgba(255,255,255,.65);transition:transform .6s cubic-bezier(.35,.1,.2,1),opacity .3s,scale .15s;opacity:0}' +
    '#__cur.on{opacity:1}#__cur.dn{scale:.78}' +
    '.__rip{position:fixed;z-index:2147483646;pointer-events:none;width:30px;height:30px;margin:-15px 0 0 -15px;border-radius:50%;border:3px solid rgba(124,92,255,.95);animation:__rip .65s ease-out forwards}' +
    '@keyframes __rip{to{transform:scale(3.4);opacity:0}}';
  document.head.appendChild(st);
  const c = document.createElement('div'); c.id = '__cur'; document.body.appendChild(c); window.__cur = c;
  window.__move = (x, y) => { c.classList.add('on'); c.style.transform = 'translate(' + x + 'px,' + y + 'px)'; };
  window.__tapfx = (x, y) => { c.classList.add('dn'); setTimeout(() => c.classList.remove('dn'), 160); const r = document.createElement('i'); r.className = '__rip'; r.style.left = x + 'px'; r.style.top = y + 'px'; document.body.appendChild(r); setTimeout(() => r.remove(), 700); };
  window.__hide = () => c.classList.remove('on');
})();`;

/** Bitta "sahna": telefon o'lchamidagi sahifani CDP screencast bilan yuqori sifatda yozadi */
export async function scene(id, { step = '', narr = '', url = APP + '/?dev=2000', w = 390, h = 844, scale = 2, init = null, clockIso = '2026-12-02T05:20:00Z', noCursor = false, ready = '#app' }, fn) {
  const browser = await chromium.launch({ args: ['--font-render-hinting=none', '--disable-gpu-vsync'] });
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: scale, colorScheme: 'light', hasTouch: true, isMobile: false });
  const page = await ctx.newPage();
  await page.route('**/telegram.org/**', (r) => r.abort());
  await page.route('**/tile.openstreetmap.org/**', (r) => r.abort());
  if (clockIso) { await page.clock.install({ time: new Date(clockIso) }); await page.clock.resume(); }
  if (!noCursor) await page.addInitScript(`document.addEventListener('DOMContentLoaded',()=>{${CURSOR_JS}});`);
  if (init) await init(page);
  const frames = []; const dir = `${OUT}raw/${id}_frames`; fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
  const cdp = await ctx.newCDPSession(page);
  let n = 0;
  cdp.on('Page.screencastFrame', async (f) => {
    const file = `${dir}/${String(n).padStart(6, '0')}.jpg`; n++;
    fs.writeFileSync(file, Buffer.from(f.data, 'base64'));
    frames.push({ file, ts: f.metadata.timestamp });
    cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {});
  });
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 93, maxWidth: w * scale, maxHeight: h * scale, everyNthFrame: 1 });
  const caps = []; const t0 = Date.now();
  const S = {
    page, caps, t0, now: () => Date.now() - t0,
    cap: (text) => caps.push({ t: Date.now() - t0, text }),
    async goto(u = url) { await page.goto(u, { waitUntil: 'load' }); if (ready) await page.waitForFunction((r) => document.querySelector(r) && !document.querySelector('#app .sk'), ready, { timeout: 15000 }).catch(() => {}); await sleep(500); },
    async tap(sel, opt = {}) {
      const loc = typeof sel === 'string' ? page.locator(sel).first() : sel;
      await loc.scrollIntoViewIfNeeded({ timeout: 8000 }).catch(() => {});
      const b = await loc.boundingBox(); if (!b) throw new Error('tap: topilmadi ' + sel);
      const x = b.x + b.width * (opt.fx ?? 0.5), y = b.y + b.height * (opt.fy ?? 0.5);
      await page.evaluate(([x, y]) => window.__move && window.__move(x, y), [x, y]); await sleep(opt.travel ?? 650);
      await page.evaluate(([x, y]) => window.__tapfx && window.__tapfx(x, y), [x, y]); await sleep(140);
      await loc.click({ timeout: 8000, force: !!opt.force }); await sleep(opt.after ?? 800);
    },
    async type(sel, text, delay = 95) { const loc = page.locator(sel).first(); await loc.click(); for (const ch of text) { if (ch.charCodeAt(0) > 127) await page.keyboard.insertText(ch); else await page.keyboard.type(ch); await sleep(delay + Math.random() * 40); } },
    async scroll(y, ms = 1400) {
      await page.evaluate(([y, ms]) => new Promise((res) => { const s = window.scrollY, t0 = performance.now(); const f = (t) => { const p = Math.min(1, (t - t0) / ms), e = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2; window.scrollTo(0, s + (y - s) * e); p < 1 ? requestAnimationFrame(f) : res(); }; requestAnimationFrame(f); }), [y, ms]);
      await sleep(250);
    },
    async scrollTo(sel, ms = 1400, offset = 120) { const y = await page.evaluate(([s, o]) => { const e = document.querySelector(s); return e ? Math.max(0, e.getBoundingClientRect().top + scrollY - o) : null; }, [sel, offset]); if (y !== null) await S.scroll(y, ms); },
    sleep,
    eval: (f, a) => page.evaluate(f, a),
  };
  await S.goto();
  const endAt = await fn(S);
  const sceneMs = Date.now() - t0;
  await cdp.send('Page.stopScreencast').catch(() => {});
  await browser.close();
  // kadrlardan CFR video (30 fps)
  if (frames.length < 2) throw new Error('kadr yo\'q: ' + id);
  const list = frames.map((f, i) => `file '${f.file}'\nduration ${Math.max(0.001, ((frames[i + 1]?.ts ?? f.ts + 0.5) - f.ts)).toFixed(4)}`).join('\n') + `\nfile '${frames[frames.length - 1].file}'\n`;
  fs.writeFileSync(`${OUT}raw/${id}.txt`, list);
  const mp4 = `${OUT}raw/${id}.mp4`;
  const r = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', `${OUT}raw/${id}.txt`, '-vf', `fps=30,scale=${w * scale}:${h * scale}:flags=lanczos,format=yuv420p`, '-c:v', 'libx264', '-preset', 'medium', '-crf', '16', mp4], { encoding: 'utf8' });
  if (r.status !== 0) throw new Error(r.stderr);
  const dur = parseFloat(spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', mp4], { encoding: 'utf8' }).stdout);
  // sarlavhalar vaqtini video vaqtiga moslash (screencast birinchi kadrgacha bo'lgan kechikish)
  const lead = Math.max(0, dur - sceneMs / 1000);
  fs.writeFileSync(`${OUT}raw/${id}.json`, JSON.stringify({ id, step, narr, dur, lead, caps: caps.map((c) => ({ ...c, t: c.t / 1000 + lead })) }, null, 1));
  fs.rmSync(dir, { recursive: true, force: true });
  console.log(`✔ ${id}: ${dur.toFixed(1)}s, ${frames.length} kadr`);
  return dur;
}
