#!/usr/bin/env node
// Bitta xonani headless Chromium'da suratga oladi.
//   node tools/preview/shot.mjs <roomId> <workDir> [spot,spot,...|all] [lamp=1,tv=0,curtain=0.5] [--size 1280x800] [--no-build] [--rooms dir]
// spot: room.json dagi nom yoki Blender koordinatasida "x/y/z:x/y/z" (kamera:nishon). Natija: <workDir>/shot_<room>_<spot>[_holat].png
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';

const HERE = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.resolve(HERE, '../..');
const argv = process.argv.slice(2), opt = (n, d) => { const i = argv.indexOf(n); if (i < 0) return d; return argv.splice(i, 2)[1]; };
const noBuild = argv.includes('--no-build') && argv.splice(argv.indexOf('--no-build'), 1);
const [W, H] = opt('--size', '1280x800').split('x').map(Number);
const roomsDir = opt('--rooms', null); // boshqa papkadagi xona (masalan: python tools/rooms/x.py ... --out <dir>/x, keyin --rooms <dir>)
const [room, workArg, spotArg = 'all', stateArg = ''] = argv;
if (!room || !workArg) { console.error('node tools/preview/shot.mjs <roomId> <workDir> [spots|all] [lamp=1,tv=0,curtain=0.5] [--size WxH] [--no-build] [--rooms dir]'); process.exit(2); }
const work = path.resolve(workArg), dist = path.join(work, '_preview_dist');
fs.mkdirSync(work, { recursive: true });
if (!noBuild || !fs.existsSync(path.join(dist, 'index.html'))) await build({ configFile: path.join(HERE, 'vite.config.js'), build: { outDir: dist } });

function playwright() {
  for (const base of [path.join(ROOT, 'package.json'), '/opt/node-tools/node_modules/x', '/opt/node22/lib/node_modules/x']) {
    try { return createRequire(base)('playwright'); } catch { /* keyingisi */ }
  }
  throw new Error('playwright topilmadi (npm i -g playwright)');
}
const { chromium } = playwright();
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.glb': 'model/gltf-binary', '.woff2': 'font/woff2' };
const server = http.createServer((req, res) => {
  const rel = path.normalize(decodeURIComponent(req.url.split('?')[0])).replace(/^([/\\.])+/, '') || 'index.html';
  const file = [path.join(dist, rel), ...(roomsDir && rel.startsWith('rooms/') ? [path.resolve(roomsDir, rel.slice(6))] : []), path.join(ROOT, 'public', rel)].find((f) => fs.existsSync(f) && fs.statSync(f).isFile());
  if (!file) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'content-type': MIME[path.extname(file)] || 'application/octet-stream' }); fs.createReadStream(file).pipe(res);
});
await new Promise((r) => server.listen(0, r));

let errors = 0;
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
try {
  const page = await browser.newPage({ viewport: { width: W, height: H } });
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !/GPU stall|swiftshader|CONTEXT_LOST|GroupMarkerNotSet/i.test(m.text())) { if (m.type() === 'error') errors++; console.log(`[console.${m.type()}]`, m.text().slice(0, 1200)); } });
  page.on('pageerror', (e) => { errors++; console.log('[pageerror]', e.stack || e.message); });
  page.on('response', (r) => { if (r.status() >= 400) console.log('[http]', r.status(), r.url().replace(/^https?:\/\/[^/]+/, '')); });
  await page.goto(`http://localhost:${server.address().port}/?room=${encodeURIComponent(room)}`);
  await page.waitForFunction('window.__info', null, { timeout: 240000 });
  const info = await page.evaluate(() => window.__info);
  if (info.error) throw new Error(info.error);
  console.log(`xona yuklandi: ${info.load} ms; spotlar: ${info.spots.join(', ')}; eshiklar: ${info.doors.join(', ') || '-'}`);
  const state = Object.fromEntries(stateArg.split(',').filter(Boolean).map((kv) => { const [k, v] = kv.split('='); return [k, Number(v)]; }));
  const spots = spotArg === 'all' ? info.spots : spotArg.split(',');
  const suffix = stateArg ? '_' + stateArg.replace(/[^\w.]+/g, '-') : '';
  for (const s of spots) {
    const t = Date.now();
    const r = await page.evaluate(([n, st]) => window.__shot(n, st), [s, state]);
    if (r.error) { console.log(r.error); errors++; continue; }
    const out = path.join(work, `shot_${room}_${s.replace(/[^\p{L}\p{N}.-]+/gu, '_')}${suffix}.png`);
    await page.screenshot({ path: out, timeout: 180000 });
    console.log(`${out}  (${Date.now() - t} ms, ${r.calls} draw calls, ${r.tris} tris)`);
  }
} catch (e) { errors++; console.log('XATO:', e.message); }
await browser.close(); server.close();
console.log(errors ? `${errors} ta xato` : 'konsol xatolarisiz');
process.exit(errors ? 1 : 0);
