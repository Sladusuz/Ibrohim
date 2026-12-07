// public/ papkasidagi fayllarni worker ichiga joylash uchun src/static.gen.js yaratadi
import fs from 'node:fs';
const types = { html: 'text/html; charset=utf-8', css: 'text/css; charset=utf-8', js: 'application/javascript; charset=utf-8' };
const out = {};
for (const f of fs.readdirSync(new URL('../public', import.meta.url))) {
  const ext = f.split('.').pop();
  if (!types[ext]) continue;
  out['/' + f] = [fs.readFileSync(new URL('../public/' + f, import.meta.url), 'utf8'), types[ext]];
}
out['/'] = out['/index.html'];
fs.writeFileSync(new URL('../src/static.gen.js', import.meta.url), '// Avtomatik yaratilgan — tahrirlamang (npm run build)\nexport default ' + JSON.stringify(out) + ';\n');
console.log('static files:', Object.keys(out).join(', '));
