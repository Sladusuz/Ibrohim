// Erkin matndan "nomi + miqdor + birlik + narx" ni ajratib olish va birliklarni aniq o'girish

/** Birlik sinonimlari → asosiy birlik va koeffitsient (1 shu birlik = factor × asosiy) */
const UNITS = [
  [['tonna', 'tonn', 'tona', 't', 'тонна', 'тонн', 'тонны', 'т', 'tn'], 'kg', 1000],
  [['sentner', 'sentr', 'центнер', 'ц'], 'kg', 100],
  [['kg', 'kilo', 'kilogramm', 'kilogram', 'kgs', 'кг', 'килограмм', 'кило'], 'kg', 1],
  [['g', 'gr', 'gramm', 'gram', 'г', 'гр', 'грамм'], 'kg', 0.001],
  [['l', 'litr', 'liter', 'litre', 'lt', 'л', 'литр', 'литра', 'литров'], 'l', 1],
  [['ml', 'millilitr', 'мл'], 'l', 0.001],
  [['dona', 'ta', 'sht', 'shtuk', 'dana', 'шт', 'штук', 'штука', 'pcs'], 'sht', 1],
  [['qop', 'qopi', 'meshok', 'мешок', 'мешка', 'мешков'], 'qop', 1],
  [['m', 'metr', 'metre', 'м', 'метр'], 'm', 1],
];
const UNIT_MAP = new Map();
for (const [words, base, factor] of UNITS) for (const w of words) UNIT_MAP.set(w, { base, factor, word: w });

/** "tonna" → {base:'kg', factor:1000} */
export function unitInfo(word) {
  if (!word) return null;
  return UNIT_MAP.get(String(word).toLowerCase().replace(/[.\s]/g, '')) || null;
}

/**
 * qty'ni aytilgan birlikdan material birligiga o'giradi.
 * 1 tonna → kg: 1000; 500 g → kg: 0.5. Mos kelmasa (kg ↔ dona) — o'zgartirmaydi, ok=false.
 */
export function convertQty(qty, fromWord, toUnit) {
  const u = unitInfo(fromWord);
  if (!u) return { qty, ok: true, converted: false };
  if (u.base === toUnit) return { qty: Math.round(qty * u.factor * 1e6) / 1e6, ok: true, converted: u.factor !== 1 };
  if (toUnit === 't' && u.base === 'kg') return { qty: Math.round((qty * u.factor) / 1000 * 1e6) / 1e6, ok: true, converted: true };
  return { qty, ok: false, converted: false };
}

/** Apostrof va harflarni bir xillashtirish: yoğ → Yog', oʻ/o`/o’ → o' */
export function cleanName(s) {
  let t = String(s || '')
    .replace(/[ʻʼ’‘`´]/g, "'")
    .replace(/ğ/g, "g'").replace(/Ğ/g, "G'")
    .replace(/[ş]/g, 'sh').replace(/[ç]/g, 'ch').replace(/ı/g, 'i')
    .replace(/[\s,;:.\-–—=]+$/g, '').replace(/^[\s,;:.\-–—=•*\d)]+(?=\D)/, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (t) t = t[0].toLocaleUpperCase('uz') + t.slice(1);
  return t;
}

/** Solishtirish uchun kalit: kichik harf, apostrofsiz, ortiqcha belgisiz */
export function nameKey(s) {
  return cleanName(s).toLowerCase().replace(/['"]/g, '').replace(/[^a-zа-яё0-9]+/gi, ' ').trim();
}

function lev(a, b) {
  if (a === b) return 0;
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++)
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}

/** Mavjud ro'yxatdan eng mos nomni topish (yog' = yoğ = Yog`, shakar = shakarr) */
export function findMaterial(name, mats) {
  const k = nameKey(name);
  if (!k) return null;
  let best = null;
  for (const m of mats) {
    const mk = nameKey(m.name);
    let score = null;
    if (mk === k) score = 0;
    else if (k.length > 3 && mk.length > 3 && lev(k, mk) <= (Math.min(k.length, mk.length) > 6 ? 2 : 1)) score = 1;
    if (score !== null && (!best || score < best.score)) best = { m, score };
  }
  return best ? best.m : null;
}

const NUM_WORDS = { yarim: 0.5, bir: 1, ikki: 2, uch: 3, "to'rt": 4, tort: 4, besh: 5, olti: 6, yetti: 7, sakkiz: 8, "to'qqiz": 9, toqqiz: 9, "o'n": 10, on: 10, yuz: 100, ming: 1000 };

/** Bitta qatorni tahlil qilish: "shakar 1 tonna", "Un - 500kg", "1,5 t un narxi 6500", "yarim tonna shakar" */
export function parseLine(line) {
  let s = ' ' + String(line).replace(/[ʻʼ’‘`´]/g, "'") + ' ';
  let price = null;
  let currency = null;
  // narx: "narxi 6500", "6500 so'm", "$1.2", "1,2 $", "по 6500"
  const pm = s.match(/(?:narx(?:i)?|нарх|цена|по)\s*[:=-]?\s*\$?\s*(\d[\d\s]*(?:[.,]\d+)?)\s*(\$|dollar|usd|so'?m|сум)?/i)
    || s.match(/(\d[\d\s]*(?:[.,]\d+)?)\s*(\$|dollar|usd|so'?m|сум)(?![a-z])/i)
    || s.match(/\$\s*(\d[\d\s]*(?:[.,]\d+)?)/);
  if (pm) {
    price = Number(pm[1].replace(/\s/g, '').replace(',', '.'));
    currency = /\$|dollar|usd/i.test(pm[0]) ? 'USD' : 'UZS';
    s = s.replace(pm[0], ' ');
  }
  // miqdor + birlik
  const unitAlt = [...UNIT_MAP.keys()].sort((a, b) => b.length - a.length).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');
  const re = new RegExp(`(?:^|\\s)(\\d+(?:[ \\u00a0]\\d{3})*(?:[.,]\\d+)?|${Object.keys(NUM_WORDS).join('|')})\\s*(${unitAlt})?(?=[\\s,.;:)]|$)`, 'i');
  const qm = s.match(re);
  let qty = 0;
  let unitWord = null;
  if (qm) {
    const raw = qm[1].toLowerCase();
    qty = NUM_WORDS[raw] ?? Number(raw.replace(/[  ]/g, '').replace(',', '.'));
    unitWord = qm[2] || null;
    s = s.replace(qm[0], ' ');
    // "yarim tonna", "bir yarim"
    const rest = s.match(new RegExp(`(?:^|\\s)(${unitAlt})(?=[\\s,.;:]|$)`, 'i'));
    if (!unitWord && rest) { unitWord = rest[1]; s = s.replace(rest[0], ' '); }
  } else {
    // "kg 500" kabi teskari tartib
    const rm = s.match(new RegExp(`(?:^|\\s)(${unitAlt})\\s*(\\d+(?:[.,]\\d+)?)`, 'i'));
    if (rm) { unitWord = rm[1]; qty = Number(rm[2].replace(',', '.')); s = s.replace(rm[0], ' '); }
  }
  const name = cleanName(s.replace(/\b(keldi|bor|qoldi|qoldiq|ta|dan|li)\b/gi, ' '));
  return { name, qty: Number.isFinite(qty) ? qty : 0, unit_word: unitWord, price, currency };
}

/** Ko'p qatorli (yoki vergul bilan ajratilgan) matn */
export function parseText(text) {
  return String(text || '')
    .split(/\n|;|,(?=\s*[^\d\s])/)
    .map((l) => l.trim())
    .filter(Boolean)
    .map(parseLine)
    .filter((r) => r.name);
}

/** Birlik so'zidan material uchun asosiy birlik (yangi material yaratishda) */
export function baseUnit(word, fallback = 'kg') {
  const u = unitInfo(word);
  return u ? u.base : fallback;
}
