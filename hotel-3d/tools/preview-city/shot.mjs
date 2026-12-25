#!/usr/bin/env node
// Tashqi sahnani headless Chromium'da suratga oladi.
//   node tools/preview-city/shot.mjs <workDir> <spec> [spec...] [--no-build] [--size 1280x720]
//   spec: VIEWS nomi (Umumiy, Kirish, ...) yoki "nom=px,py,pz,tx,ty,tz[@fov]"
import fs from 'node:fs'; import http from 'node:http'; import path from 'node:path';
import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';
import { build } from 'vite';

const HERE = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.resolve(HERE, '../..');
const argv = process.argv.slice(2), opt = (n, d) => { const i = argv.indexOf(n); if (i < 0) return d; return argv.splice(i, 2)[1]; };
const flag = (n) => { const i = argv.indexOf(n); if (i < 0) return false; argv.splice(i, 1); return true; };
const noBuild = flag('--no-build'); const [W, H] = opt('--size', '1280x720').split('x').map(Number);
const [workArg, ...specs] = argv;
if (!workArg || !specs.length) { console.error('node tools/preview-city/shot.mjs <workDir> <view|name=px,py,pz,tx,ty,tz[@fov]>... [--no-build]'); process.exit(2); }
const work = path.resolve(workArg), dist = path.join(work, '_city_dist'); fs.mkdirSync(work, { recursive: true });
if (!noBuild || !fs.existsSync(path.join(dist, 'index.html'))) await build({ configFile: path.join(HERE, 'vite.config.js'), build: { outDir: dist } });
function playwright() { for (const base of [path.join(ROOT, 'package.json'), '/opt/node-tools/node_modules/x', '/opt/node22/lib/node_modules/x']) { try { return createRequire(base)('playwright'); } catch { /* keyingisi */ } } throw new Error('playwright topilmadi'); }
const { chromium } = playwright();
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.glb': 'model/gltf-binary', '.woff2': 'font/woff2' };
const server = http.createServer((req, res) => {
  const rel = path.normalize(decodeURIComponent(req.url.split('?')[0])).replace(/^([/\\.])+/, '') || 'index.html';
  const file = [path.join(dist, rel), path.join(ROOT, 'public', rel)].find((f) => fs.existsSync(f) && fs.statSync(f).isFile());
  if (!file) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'content-type': MIME[path.extname(file)] || 'application/octet-stream' }); fs.createReadStream(file).pipe(res);
});
await new Promise((r) => server.listen(0, r));
let errors = 0;
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
try {
  const page = await browser.newPage({ viewport: { width: W, height: H } });
  page.on('console', (m) => { const s = m.text(); if (/GPU stall|swiftshader|CONTEXT_LOST|GroupMarkerNotSet/i.test(s)) return; if (m.type() === 'error') errors++; console.log(`[${m.type()}]`, s.slice(0, 1500)); });
  page.on('pageerror', (e) => { errors++; console.log('[pageerror]', e.stack || e.message); });
  page.on('response', (r) => { if (r.status() >= 400) console.log('[http]', r.status(), r.url().replace(/^https?:\/\/[^/]+/, '')); });
  const t0 = Date.now();
  await page.goto(`http://localhost:${server.address().port}/`);
  await page.waitForFunction('window.__ready', null, { timeout: 500000 });
  console.log('ready ms', Date.now() - t0);
  for (const s of specs) {
    const [name, rest] = s.split('='); let spec = name, fov = 38;
    if (rest) { const [c, f] = rest.split('@'); spec = c.split(',').map(Number); if (f) fov = +f; }
    const t = Date.now();
    const r = await page.evaluate(([sp, f]) => window.__shot(sp, 0, f), [spec, fov]);
    if (r.black) { errors++; console.log('XATO: qora kadr (NaN?)', s); }
    const out = path.join(work, `${name.replace(/[^\w]+/g, '_')}.png`);
    await page.screenshot({ path: out, timeout: 300000 });
    const e = await page.evaluate(() => window.__extInfo());
    console.log(`${out} (${Date.now() - t} ms) ext: ${e.calls} draws, ${e.tris} tris; total ${r.calls} draws; textures ${e.textures}, programs ${e.programs}`);
  }
} catch (e) { errors++; console.log('XATO:', e.message); }
await browser.close(); server.close();
console.log(errors ? `${errors} ta xato` : 'konsol xatolarisiz');
process.exit(errors ? 1 : 0);
