// public/ papkasidagi barcha fayllarni src/static-gen.js ichiga joylaydi (Cloudflare Worker ichidan beriladi).
import fs from 'node:fs';
import path from 'node:path';
const root = new URL('../public/', import.meta.url).pathname;
const TEXT = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml' };
const BIN = { '.woff2': 'font/woff2', '.png': 'image/png', '.jpg': 'image/jpeg', '.ico': 'image/x-icon', '.webp': 'image/webp' };
const out = {};
(function walk(dir) {
  for (const n of fs.readdirSync(dir)) {
    const f = path.join(dir, n);
    if (fs.statSync(f).isDirectory()) { walk(f); continue; }
    if (n === '_headers') continue;
    const ext = path.extname(n).toLowerCase(), url = '/' + path.relative(root, f).split(path.sep).join('/');
    if (TEXT[ext]) out[url] = { t: TEXT[ext], s: fs.readFileSync(f, 'utf8') };
    else if (BIN[ext]) out[url] = { t: BIN[ext], b: fs.readFileSync(f).toString('base64') };
  }
})(root);
fs.writeFileSync(new URL('../src/static-gen.js', import.meta.url), `// Avtomatik yaratilgan (tools/build-static.mjs). Tahrirlamang.\nexport const FILES = ${JSON.stringify(out)};\n`);
console.log(`static-gen.js: ${Object.keys(out).length} fayl, ${(fs.statSync(new URL('../src/static-gen.js', import.meta.url)).size / 1024).toFixed(0)} KB`);
