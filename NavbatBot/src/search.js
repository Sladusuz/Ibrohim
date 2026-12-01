import { db } from './db.js';
import { nowSec } from './time.js';

/* ---------- Normallashtirish: kirill/lotin, uz/ru/en, apostrof, imlo farqlari ---------- */
const CYR = { а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'e', ж: 'j', з: 'z', и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'x', ц: 's', ч: 'ch', ш: 'sh', щ: 'sh', ъ: '', ы: 'i', ь: '', э: 'e', ю: 'yu', я: 'ya', ў: 'u', қ: 'q', ғ: 'g', ҳ: 'h', ј: 'j', і: 'i', ї: 'i', є: 'e', ә: 'a', ө: 'o', ү: 'u', ң: 'n' };
export function canon(str) {
  let s = String(str || '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[ʻʼ’‘`´']/g, '');
  s = s.replace(/[а-яёўқғҳјіїєәөүң]/g, (c) => CYR[c] ?? c);
  return s.replace(/kh/g, 'x').replace(/sh/g, 's').replace(/ch/g, 'c').replace(/yu/g, 'u').replace(/ya/g, 'a').replace(/yo/g, 'o').replace(/ts/g, 's').replace(/gh/g, 'g').replace(/ph/g, 'f')
    .replace(/w/g, 'v').replace(/q/g, 'k').replace(/y/g, 'i').replace(/h/g, 'x').replace(/(.)\1+/g, '$1').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
}
const skel = (w) => (w.length <= 3 ? w : w[0] + w.slice(1).replace(/[aeiou]/g, ''));
const words = (s) => canon(s).split(' ').filter(Boolean);
function lev1(a, b) { // masofa <= 1 mi?
  if (a === b) return true;
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0; while (i < a.length && i < b.length && a[i] === b[i]) i++;
  if (a.length === b.length) return a.slice(i + 1) === b.slice(i + 1) || (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2));
  return a.length > b.length ? a.slice(i + 1) === b.slice(i) : b.slice(i + 1) === a.slice(i);
}

/* ---------- Kategoriya sinonimlari (3 til + mashhur so'zlar) ---------- */
const SYN = {
  sartarosh: "sartarosh sartaroshxona barber barbershop parikmaxer soch haircut hair парикмахер парикмахерская барбер барбершоп стрижка причёска",
  guzallik: "go'zallik salon beauty manikyur pedikyur kosmetolog makiyaj qosh kipirik nail красота салон красоты маникюр педикюр косметолог ногти ресницы брови макияж",
  spa: "spa massaj massage hammom sauna relax спа массаж баня сауна",
  klinika: "klinika shifokor doktor vrach tibbiyot poliklinika kasalxona clinic doctor hospital medical клиника врач доктор поликлиника больница медицина анализы",
  stomatolog: "stomatologiya stomatolog tish dentist dental teeth стоматолог стоматология зубы зубной",
  veterinar: "veterinariya veterinar hayvon it mushuk vet pet dog cat ветеринар ветеринария питомец собака кошка",
  avto: "avto servis avtoservis mashina remont ustaxona car repair garage tyre shina moy автосервис ремонт машина сто шиномонтаж",
  avtoyuvish: "avto yuvish moyka car wash мойка автомойка химчистка",
  fitnes: "fitnes sport zal trener yoga basseyn fitness gym pool trainer фитнес спорт зал тренер йога бассейн тренажерный",
  talim: "ta'lim kurs kurslar o'quv markaz repetitor ingliz tili education school course tutor english репетитор образование курсы школа обучение язык",
  yurist: "yurist advokat notarius huquq lawyer notary legal юрист адвокат нотариус право",
  restoran: "restoran kafe ovqat taom oshxona restaurant cafe food dinner ресторан кафе еда столик",
  foto: "foto video studiya fotograf photo studio photographer съемка фотостудия фотограф видео",
  tikuv: "atelye tikuvchilik tikuv tailor sewing atelier ателье пошив шитье одежда",
  psixolog: "psixolog maslahat terapiya psychologist therapy counseling coach психолог консультация терапия",
  xizmat: "maishiy xizmat usta santexnik elektrik household home service plumber electrician cleaning бытовые услуги мастер сантехник электрик уборка клининг",
  boshqa: "boshqa other другое",
};

/* ---------- Indeks (qisqa muddat keshlanadi) ---------- */
let cache = { t: 0, rows: [] };
export function buildIndex() {
  if (cache.t > nowSec() - 20) return cache.rows;
  const rows = db.prepare(`SELECT b.id,b.name,b.description,b.address,b.city,b.category_id,c.name AS c_uz,c.name_ru AS c_ru,c.name_en AS c_en,
    (SELECT group_concat(s.name,' ') FROM services s WHERE s.business_id=b.id AND s.is_active=1) AS svc
    FROM businesses b JOIN categories c ON c.id=b.category_id
    WHERE b.is_active=1 AND b.is_blocked=0 AND (b.sub_free=1 OR b.sub_until>${nowSec()}) AND EXISTS(SELECT 1 FROM services s WHERE s.business_id=b.id AND s.is_active=1)`).all()
    .map((r) => ({ id: r.id, cat: r.category_id, f: [
      { w: 3, ws: words(r.name) }, { w: 2, ws: words(`${r.c_uz} ${r.c_ru} ${r.c_en} ${SYN[r.category_id] || ''}`) },
      { w: 2, ws: words(r.svc || '') }, { w: 1, ws: words(`${r.city} ${r.address} ${r.description}`) }] }));
  cache = { t: nowSec(), rows };
  return rows;
}
export const bustSearch = () => { cache = { t: 0, rows: [] }; };

function tokenScore(t, fields) {
  const sk = skel(t); let best = 0;
  for (const { w, ws } of fields) {
    for (const x of ws) {
      let s = 0;
      if (x === t) s = 10; else if (x.startsWith(t)) s = 8; else if (t.length >= 3 && x.includes(t)) s = 5;
      else if (t.length >= 4 && skel(x).startsWith(sk)) s = 4;
      else if (t.length >= 4 && lev1(t, x.slice(0, t.length + 1)) ) s = 3;
      if (s) best = Math.max(best, s * w);
    }
  }
  return best;
}
/** So'rovga mos bizneslar: [{id, score, cat}] — barcha so'zlar topilishi shart */
export function searchBusinesses(q) {
  const toks = words(q);
  if (!toks.length) return null;
  const out = [];
  for (const b of buildIndex()) {
    let total = 0, ok = true;
    for (const t of toks) { const s = tokenScore(t, b.f); if (!s) { ok = false; break; } total += s; }
    if (ok) out.push({ id: b.id, score: total, cat: b.cat });
  }
  return out.sort((a, b) => b.score - a.score);
}
/** Kategoriya bo'yicha mos kelish (takliflar uchun) */
export function matchCategories(q, cats) {
  const toks = words(q);
  if (!toks.length) return [];
  return cats.filter((c) => {
    const f = [{ w: 1, ws: words(`${c.name} ${SYN[c.id] || ''}`) }];
    return toks.every((t) => tokenScore(t, f) >= 4);
  });
}
export function suggestServices(q, limit = 4) {
  const toks = words(q); if (!toks.length) return [];
  const seen = new Map();
  for (const r of db.prepare('SELECT DISTINCT name FROM services WHERE is_active=1 LIMIT 800').all()) {
    const f = [{ w: 1, ws: words(r.name) }];
    if (toks.every((t) => tokenScore(t, f) >= 5)) { const k = canon(r.name); if (!seen.has(k)) seen.set(k, r.name); }
  }
  return [...seen.values()].slice(0, limit);
}
