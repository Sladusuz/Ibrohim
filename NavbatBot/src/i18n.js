import fs from 'node:fs';
import path from 'node:path';
import { config } from './config.js';

function load(file, name) {
  try { return new Function(`${fs.readFileSync(path.join(config.root, 'public', file), 'utf8')}\n;return ${name};`)(); }
  catch (e) { console.warn(`[i18n] ${file} yuklanmadi:`, e.message); return { tr: (s) => s }; }
}
const DICT = { ru: load('ru.js', 'RU'), en: load('en.js', 'EN') };

export const translate = (s, lang = 'ru') => (DICT[lang] ? DICT[lang].tr(s) : s);
export function translateMarkup(m, lang = 'ru') {
  if (!m || !m.inline_keyboard || !DICT[lang]) return m;
  return { ...m, inline_keyboard: m.inline_keyboard.map((row) => row.map((b) => ({ ...b, text: DICT[lang].tr(b.text) }))) };
}
