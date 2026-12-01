import { RU, EN } from './dicts.js';

const DICT = { ru: RU, en: EN };
export const translate = (s, lang = 'ru') => (DICT[lang] ? DICT[lang].tr(s) : s);
export function translateMarkup(m, lang = 'ru') {
  if (!m || !DICT[lang]) return m;
  const t = (rows) => rows.map((row) => row.map((b) => ({ ...b, text: DICT[lang].tr(b.text) })));
  return { ...m, ...(m.inline_keyboard ? { inline_keyboard: t(m.inline_keyboard) } : {}), ...(m.keyboard ? { keyboard: t(m.keyboard) } : {}) };
}
