// public/ru.js va public/en.js ni tools/i18n-data.json dan yaratadi:  node tools/build-i18n.mjs
import fs from 'node:fs';
const data = JSON.parse(fs.readFileSync(new URL('./i18n-data.json', import.meta.url), 'utf8'));
const ENGINE = (name, lang) => `/* ${lang} lug'ati — tools/build-i18n.mjs bilan yaratilgan. QO'LDA TAHRIRLAMANG: tools/i18n-data.json ni o'zgartiring. */
var ${name} = (function () {
  var D = ${JSON.stringify(data.entries.map((e) => [e.uz, e[lang]]))};
  var ALLOW = ${JSON.stringify(data.allowPhrase)};
  var RX = [${data.rx[lang].map(([r, f]) => `[${r}, ${JSON.stringify(f)}]`).join(', ')}];
  var X = {}, P = [];
  D.forEach(function (e) { if (/^[A-Za-z\\u02BB'’]+$/.test(e[0]) && e[0].length < 10 && ALLOW.indexOf(e[0]) < 0) X[e[0]] = e[1]; else P.push(e); });
  P.sort(function (a, b) { return b[0].length - a[0].length; });
  function has(k) { return Object.prototype.hasOwnProperty.call(X, k); }
  function one(s) {
    var m = s.match(/^(\\s*)([\\s\\S]*?)(\\s*)$/), core = m[2];
    if (!core) return s;
    if (has(core)) return m[1] + X[core] + m[3];
    var mm = core.match(/^([^A-Za-z\\u0400-\\u04FF']*)([\\s\\S]*?)([^A-Za-z\\u0400-\\u04FF']*)$/);
    if (mm[2] && has(mm[2])) return m[1] + mm[1] + X[mm[2]] + mm[3] + m[3];
    for (var k = 0; k < P.length; k++) { if (core.indexOf(P[k][0]) >= 0) core = core.split(P[k][0]).join(P[k][1]); }
    for (var r = 0; r < RX.length; r++) core = core.replace(RX[r][0], RX[r][1]);
    return m[1] + core + m[3];
  }
  function tr(s) { return s ? String(s).split('\\n').map(one).join('\\n') : s; }
  return { tr: tr };
})();
`;
const esm = (code) => code.replace(/^var (RU|EN) =/m, 'export const $1 =');
fs.writeFileSync(new URL('../src/dicts.js', import.meta.url), esm(ENGINE('RU', 'ru')) + '\n' + esm(ENGINE('EN', 'en')).replace(/^\/\*.*\*\/\n/, ''));
fs.writeFileSync(new URL('../public/ru.js', import.meta.url), ENGINE('RU', 'ru'));
fs.writeFileSync(new URL('../public/en.js', import.meta.url), ENGINE('EN', 'en'));
console.log(`ru.js, en.js: ${data.entries.length} ta yozuv`);
