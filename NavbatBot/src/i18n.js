import fs from 'node:fs';
import path from 'node:path';
import { config } from './config.js';

let RU = { tr: (s) => s };
try { RU = new Function(`${fs.readFileSync(path.join(config.root, 'public', 'ru.js'), 'utf8')}\n;return RU;`)(); }
catch (e) { console.warn('[i18n] ru.js yuklanmadi:', e.message); }

export const translate = (s) => RU.tr(s);
export function translateMarkup(m) {
  if (!m || !m.inline_keyboard) return m;
  return { ...m, inline_keyboard: m.inline_keyboard.map((row) => row.map((b) => ({ ...b, text: RU.tr(b.text) }))) };
}
