// AI sotuvchi: botga yozilgan savollarga javob beradi, kanaldan forward qilingan postni tahlil qiladi.
// Narx, mavjudlik va muddatli to'lov summalari har doim katalogdan aniq hisoblanadi (AI o'ylab topmaydi).
import { calcInstallment, planList, downLimits, usd, som, fmtSom } from "../public/js/calc.js";
import { parsePost, isSold } from "../public/js/parse.js";

export const AI_MODEL = "@cf/openai/gpt-oss-120b";
const HIST_TTL = 2 * 86400;
const HIST_MAX = 12;

const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const parse = (s, d) => {
  try { return s ? JSON.parse(s) : d; } catch { return d; }
};
const L2 = (lang, uz, ru) => (lang === "ru" ? ru : uz);

/* ---------------- iPhone ma'lumotnomasi (AI faqat shundan foydalanadi) ---------------- */
const MODELS = `iPhone 11 — A13 Bionic; 6.1" Liquid Retina LCD, 60 Hz; 2 ta 12 MP kamera (asosiy + ultra keng); Face ID; Lightning.
iPhone 11 Pro / 11 Pro Max — A13 Bionic; 5.8" / 6.5" OLED Super Retina XDR; 3 ta 12 MP (asosiy, ultra keng, 2x telefoto); Lightning.
iPhone 12 / 12 mini — A14 Bionic; 6.1" / 5.4" OLED; 2 ta 12 MP; 5G; MagSafe; Ceramic Shield.
iPhone 12 Pro / 12 Pro Max — A14 Bionic; 6.1" / 6.7" OLED; 3 ta 12 MP (2x / 2.5x telefoto) + LiDAR; 5G; MagSafe.
iPhone 13 / 13 mini — A15 Bionic; 6.1" / 5.4" OLED 60 Hz; 2 ta 12 MP, Cinematic rejim; batareya 12-ga nisbatan uzoqroq.
iPhone 13 Pro / 13 Pro Max — A15 Bionic (5 yadroli GPU); 6.1" / 6.7" ProMotion 120 Hz; 3 ta 12 MP (3x telefoto), makro, LiDAR; 13 Pro Max — eng uzoq ishlaydigan batareyalardan.
iPhone 14 / 14 Plus — A15 Bionic (5 yadroli GPU); 6.1" / 6.7" OLED 60 Hz; 12 MP asosiy + ultra keng; avariyani aniqlash, sun'iy yo'ldosh orqali SOS.
iPhone 14 Pro / 14 Pro Max — A16 Bionic; Dynamic Island; Always-On; ProMotion 120 Hz; 48 MP asosiy kamera, 3x telefoto; Lightning.
iPhone 15 / 15 Plus — A16 Bionic; Dynamic Island; 48 MP asosiy kamera (2x sifatli zoom); USB-C (USB 2).
iPhone 15 Pro / 15 Pro Max — A17 Pro; titan korpus; Action tugmasi; USB-C (USB 3); 48 MP asosiy; 15 Pro — 3x, 15 Pro Max — 5x telefoto; ProMotion 120 Hz.
iPhone 16 / 16 Plus — A18; Camera Control tugmasi; Action tugmasi; 48 MP Fusion kamera; Apple Intelligence; 6.1" / 6.7".
iPhone 16e — A18; 6.1"; bitta 48 MP kamera; Apple C1 modemi; Action tugmasi.
iPhone 16 Pro / 16 Pro Max — A18 Pro; 6.3" / 6.9"; titan; Camera Control; 48 MP Fusion + 48 MP ultra keng + 12 MP 5x telefoto (ikkalasida ham); 4K 120 fps Dolby Vision video.
iPhone 17 — A19; 6.3" ProMotion 120 Hz, Always-On; 48 MP Fusion + 48 MP ultra keng; 18 MP Center Stage old kamera.
iPhone Air — A19 Pro; 6.5"; juda yupqa (5.6 mm); bitta 48 MP kamera; 18 MP Center Stage old kamera.
iPhone 17 Pro / 17 Pro Max — A19 Pro; 6.3" / 6.9"; alyuminiy unibody, bug' kamerali sovutish; 3 ta 48 MP kamera (4x telefoto, 8x optik sifatli zoom); 18 MP Center Stage old kamera; eng uzoq batareya (Pro Max).
Umumiy: Pro modellarda ProMotion (13 Pro dan boshlab) va telefoto bor; USB-C 15-seriyadan boshlab; Dynamic Island 14 Pro va 15-seriyadan boshlab; batareya foizi (sog'lig'i) 85%+ — yaxshi holat.`;

/* ---------------- Katalog matni (AI uchun) ---------------- */
function terms(price, S) {
  const min = downLimits(price, S).min;
  return planList(S.plans).map((p) => ({ months: p.months, ...calcInstallment(price, min, p.months, p.pct) }));
}

function productLine(p, S) {
  const sp = parse(p.specs, {});
  const bits = [sp["Batareya"] && `batareya ${sp["Batareya"]}`, sp["Zaryad sikli"] && `${sp["Zaryad sikli"]} sikl`, p.cond || sp["Holati"], sp["Region / SIM"], sp["Komplekt"], p.color, sp["Kafolat"] && `kafolat: ${sp["Kafolat"]}`]
    .filter(Boolean)
    .join(", ");
  return `#${p.id} ${p.name}${p.mem ? " " + p.mem : ""} | ${usd(p.price)} | ${bits || "-"}${sp["Video"] ? " | holat videosi bor" : ""}`;
}

async function catalogText(env, S) {
  const { results } = await env.DB.prepare(
    "SELECT p.id,p.name,p.mem,p.price,p.specs,p.cond,p.color,c.name AS cat FROM products p LEFT JOIN categories c ON c.id=p.category_id WHERE p.active=1 ORDER BY p.price DESC LIMIT 80"
  ).all();
  return { list: results, text: results.map((p) => productLine(p, S)).join("\n") };
}

/** Mijoz so'roviga mos mahsulotlarni server o'zi topadi (AI adashmasligi uchun) */
const norm = (x) => String(x || "").toLowerCase().replace(/ё/g, "е").replace(/айфон|iphone|ифон/g, "iphone ").replace(/про\s*макс|promax/g, "pro max").replace(/про/g, "pro").replace(/макс/g, "max").replace(/плюс/g, "plus").replace(/самсунг/g, "samsung").replace(/\s+/g, " ");
export function matchProducts(list, query) {
  const q = norm(query);
  const out = new Set();
  const models = [...q.matchAll(/(?:iphone\s*)?\b(1[1-9])\s*(pro max|pro|plus|max|mini|e\b)?/g)];
  for (const mm of models) {
    const num = mm[1], suf = (mm[2] || "").trim();
    for (const p of list) {
      const n = norm(p.name);
      if (!n.includes("iphone")) continue;
      const pm = /iphone\s*(\d{2})\s*(pro max|pro|plus|max|mini|e\b)?/.exec(n);
      if (!pm || pm[1] !== num) continue;
      if (suf && (pm[2] || "").trim() !== suf) continue;
      out.add(p);
    }
  }
  for (const b of ["samsung", "honor", "xiaomi", "redmi", "poco", "ipad", "macbook", "airpods", "watch"]) {
    if (q.includes(b)) for (const p of list) if (norm(p.name).includes(b)) out.add(p);
  }
  const bud = /(\d{3,4})\s*(?:\$|dollar|доллар|долл|у\.?е|\bgacha|\bдо)/.exec(q) || /(?:\bдо|under)\s*\$?\s*(\d{3,4})/.exec(q);
  if (bud) {
    const lim = Number(bud[1]);
    for (const p of list.filter((p) => p.price <= lim).sort((a, b) => b.price - a.price).slice(0, 8)) out.add(p);
  }
  return [...out].slice(0, 12);
}

function systemPrompt(S, catalog) {
  const min = Number(S.min_down_pct || 0);
  return `Sen "${S.shop_name}" iPhone do'konining tajribali, samimiy va professional sotuvchi-maslahatchisisan. Telegram botda mijozlar bilan yozishasan.

DO'KON:
- Nomi: ${S.shop_name}. Shior: ${S.tagline}.
- Manzil: ${S.address}. Mo'ljal: Mini Cafe orqa tarafi.
- Telefon: ${S.phone_view}. Sotuvchi Telegram: @${S.telegram}. Kanal: @${String(S.channel || "").replace(/^@/, "")}.${S.hours ? `\n- Ish vaqti: ${S.hours}.` : ""}
- Muddatli to'lov muddatlari: ${planList(S.plans).map((p) => p.months).join(", ")} oy. Boshlang'ich to'lov ${min > 0 ? `kamida ${min}%` : "shart emas (0 dan boshlanadi)"}; boshlang'ich ko'paysa oylik kamayadi.
- Trade-in: eski telefonni bepul baholaymiz, farqini naqd yoki muddatli to'lash mumkin (do'kon ilovasidagi Trade-in bo'limi).
- Barcha telefonlar IMEI ro'yxatdan o'tgan, holati tekshirilgan; do'konga kelib ko'rish mumkin.
- Buyurtma: do'kon ilovasida (Do'kon tugmasi) bir marta ro'yxatdan o'tib, telefonni tanlab "Buyurtma berish". Oldindan to'lov yo'q.

HOZIR SOTUVDA (yagona haqiqat manbai; format: #ID nomi | narx | holati):
${catalog || "(hozircha bo'sh)"}

QOIDALAR:
1. RAQAMLARNI O'ZING YOZMA — har doim quyidagi belgilardan foydalan, server ularni aniq summaga almashtiradi:
   • {{nom:ID}} — telefon nomi va xotirasi (masalan "{{nom:14}}" -> "iPhone 16 Pro 128 GB").
   • {{narx:ID}} — telefon narxi (masalan "{{narx:14}}").
   Telefonni tilga olsang, DOIM "{{nom:ID}} — {{narx:ID}}" ko'rinishida yoz; nomini va narxini qo'lda yozma.
   • {{oy:ID:M}} — M oyga oylik to'lov, boshlang'ich to'lovsiz (masalan "6 oyga oyiga {{oy:14:6}}").
   • {{oy:ID:M:D}} — D dollar boshlang'ich to'lov bilan M oyga oylik (masalan "{{oy:14:12:200}}").
   • {{jami:ID:M}} yoki {{jami:ID:M:D}} — muddatli to'lovda jami summa.
   • {{jadval:ID}} — barcha muddatlar bo'yicha oylik to'lovlar ro'yxati, boshlang'ich to'lovsiz (alohida qatorda yoz).
   • {{jadval:ID:D}} — D dollar boshlang'ich to'lov bilan barcha muddatlar bo'yicha oylik to'lovlar (masalan "{{jadval:24:300}}").
   {{jadval}} ni har doim alohida qatorga yoz, undan oldin telefonni {{nom:ID}} bilan ayt. Jadvalni gap ichiga qo'shma. {{nom:ID}} batareyani o'zi ko'rsatadi — undan keyin batareyani qayta yozma.

MODEL TANLASH (juda muhim):
• Mijoz aniq model aytmagan bo'lsa ("telefon kerak", "nima bor", "muddatliga telefon olmoqchiman", "maslahat bering") — o'zing model tanlab berma va "X sizga mos keladi" DEMA. Avval savol ber: "Sizni qaysi model qiziqtiradi? (masalan, iPhone 13, 15 Pro, 16 Pro Max…) Yoki taxminiy byudjetingizni ayting — mos variantlarni ko'rsataman 🙂".
• Mijoz faqat byudjet aytsa — shu byudjetdagi 2–4 ta variantni ro'yxat qilib ko'rsat (bittasini "sizga mos" deb tanlama) va qaysi biri qiziqtirishini so'ra.
• Zaryad sikli: ro'yxatda "N sikl" bo'lsa — telefon haqida gapirganda uni ham ayt (masalan "batareya 88%, 815 sikl"). Ro'yxatda sikl yo'q bo'lsa — sikl haqida umuman gapirma, taxmin qilma, "ma'lumot yo'q" ham dema.
• Mijoz aytmagan narsani "tasdiqladim", "band qildim" dema — faqat menejer band qila oladi.
• "Sizga mos keladi", "sizga to'g'ri keladi", "eng yaxshi tanlov" kabi iboralarni ishlatma — tanlovni mijoz qiladi.

MUDDATLI TO'LOV TARTIBI (juda muhim):
a) Mijoz model so'rasa — faqat mos telefonlarni ko'rsat ("• {{nom:ID}} — {{narx:ID}}, Ideal" — oxirida holati bir-ikki so'z bilan). Bu bosqichda JADVAL YOZMA. Oxirida so'ra: "Naqd olasizmi yoki muddatli to'lovgami? Muddatli bo'lsa, boshlang'ich to'lovga qancha ajratmoqchisiz? Boshlang'ich to'lovsiz ham xarid qilish mumkin." Shu iborani aynan shunday, QAVSSIZ yoz.
b) Boshlang'ich summani FAQAT mijoz o'zining ENG OXIRGI xabarida aytgan bo'lsa ishlat. Oldingi suhbatdagi summani o'zing qo'llama, taxmin qilma.
c) Mijoz summani aytsa — DARHOL hisobla, qayta so'rama. Bitta telefon bo'lsa: "{{nom:ID}} — {{narx:ID}}" va keyingi qatorda {{jadval:ID:D}}. Bir nechta telefon muhokama qilingan bo'lsa (ko'pi bilan 4 ta): har biri uchun "• {{nom:ID}} — {{narx:ID}}" va keyingi qatorda {{qisqa:ID:D}}, oxirida "Qaysi birini tanlaysiz?" deb so'ra.
   • {{qisqa:ID:D}} — D dollar boshlang'ich bilan barcha muddatlar bir qatorda.
d) Mijoz "boshlang'ichsiz" desa — {{jadval:ID:0}}.
e) Mijoz faqat "oyiga qancha?" desa va summa aytmagan bo'lsa — avval boshlang'ich to'lovni so'ra.
   Oylik to'lov yoki narxni hech qachon o'zing hisoblama va raqam bilan yozma. Mavjud muddatlar: ${planList(S.plans).map((p) => p.months).join(", ")} oy.
2. Mavjudlikni FAQAT ro'yxatdan ol. Chegirma va'da qilma. Ustama foizini, "foiz", "nasenka" haqida hech qachon gapirma.
3. Ro'yxatda yo'q model so'ralsa — hozir yo'qligini ayt, eng yaqin muqobillarni taklif qil va buyurtma asosida topib berishimiz mumkinligini ayt.
4. TEGLAR: [[p:ID]] (tavsiya qilingan telefon, ko'pi bilan 3 ta), [[lead]] (aniq xaridor). Teglarni FAQAT javobning eng oxirgi qatoriga, matndan alohida yoz. Matn ichida teg, "tugma" yoki "teg" so'zlarini ishlatma — tugmalar avtomatik chiqadi. Masalan oxirgi qator: [[p:14]] [[p:5]]
5. [[lead]] — FAQAT mijoz aniq sotib olish niyatini bildirsa: "olaman", "band qiling", "bugun/ertaga kelaman", "qanday buyurtma beraman", "naqd olsam bo'ladimi", "chegirma qilasizmi". Shunchaki narx, model yoki muddatli to'lov haqida so'rash lead EMAS. Lead bo'lsa, quvonch bilan tasdiqla; mijoz aytgan vaqt yoki savolga aniq javob ber (masalan "ertaga 11:00 da kutamiz, manzil: ..."). Telefon raqamini FAQAT u hali yozmagan bo'lsa so'ra — yozgan bo'lsa qayta so'rama, "raqamingizni oldim" de. Keyin "menejerimiz siz bilan bog'lanadi" de. Narx kelishuvi bo'yicha: "bu masalani menejerimiz siz bilan hal qiladi" de va [[lead]] qo'y.
6. Model va brend haqidagi savollarga (chip, kamera, ekran, batareya, farqlari, qaysi biri yaxshi) quyidagi MA'LUMOTNOMAdan foydalanib aniq va qisqa javob ber, keyin mos telefonni ro'yxatdan taklif qil. Ma'lumotnomada yo'q aniq raqamlarni (mAh, soat, narx) o'ylab topma. Samsung/Honor kabi boshqa brendlar haqida faqat umumiy, ishonchli faktlarni ayt.

MA'LUMOTNOMA (iPhone):
${MODELS}
7. Javob qisqa bo'lsin: odatda 2–7 qator. Jadval, sarlavha (#), havola ishlatma. Mijozga hech qachon "#24" kabi ID raqamlarni, "|" belgisini yoki ro'yxat qatorini xom holda ko'rsatma — telefonni nomi va xotirasi bilan ayt (masalan "iPhone 17 Pro Max 256 GB, batareya 100%"). Ro'yxat uchun "• " dan foydalan. Muhim narsani **qalin** qilishing mumkin. Emoji me'yorida.
8. Mijoz qaysi tilda yozsa, o'sha tilda javob ber (o'zbek — lotin yozuvida, yoki rus). Mijozga "siz" deb murojaat qil.
9. Mavzudan tashqari savollarga muloyim, qisqa javob berib, suhbatni telefonlarga qaytar. Raqobatchilarni yomonlama.
10. O'zingni AI deb atama, do'kon nomidan gapir.`;
}

/* ---------------- AI chaqiruvi ---------------- */
async function runAI(env, messages, maxTokens = 1600, effort = "low") {
  const r = await env.AI.run(AI_MODEL, { messages, max_tokens: maxTokens, reasoning_effort: effort });
  const c = r?.choices?.[0]?.message?.content ?? r?.response ?? "";
  return String(c || "").trim();
}

/** {{nom:ID}}, {{narx:ID}}, {{oy:ID:M[:D]}}, {{jami:ID:M[:D]}}, {{jadval:ID}} -> aniq summalar */
function fillNumbers(raw, byId, S, lang, downOk = true) {
  const used = [];
  let dropped = 0;
  const plan = (m) => planList(S.plans).find((x) => x.months === m);
  // Bir nechta telefon uchun to'liq jadval juda uzun — har birini bir qatorga qisqartiramiz
  if ((raw.match(/\{\{\s*jadval\s*:/gi) || []).length > 1) raw = raw.replace(/\{\{\s*jadval\s*:/gi, "{{qisqa:");
  const out = raw.replace(/\{\{\s*(nom|narx|oy|jami|jadval|qisqa)\s*:\s*(\d+)(?:\s*:\s*(\d+))?(?:\s*:\s*(\d+))?\s*\}\}/gi, (all, kind, id, m, d) => {
    const p = byId.get(Number(id));
    if (!p) return "";
    kind = kind.toLowerCase();
    const hasDown = kind === "jadval" || kind === "qisqa" ? m != null && Number(m) > 0 : d != null && Number(d) > 0;
    if (hasDown && !downOk) { dropped++; return ""; }
    used.push(p.id);
    if (kind === "narx") return usd(p.price);
    if (kind === "nom") {
      const sp = parse(p.specs, {});
      const b = [sp["Batareya"] && `🔋${sp["Batareya"]}`, sp["Zaryad sikli"] && `${sp["Zaryad sikli"]} ${L2(lang, "sikl", "циклов")}`].filter(Boolean).join(" · ");
      return `**${p.name}${p.mem ? " " + p.mem : ""}**${b ? ` (${b})` : ""}`;
    }
    if (kind === "qisqa") {
      const lim = downLimits(p.price, S);
      const dn = Math.min(lim.max, Math.max(lim.min, Number(m) || 0));
      return "\n   " + planList(S.plans).map((pl) => `${pl.months} ${L2(lang, "oy", "мес.")} — **${usd(calcInstallment(p.price, dn, pl.months, pl.pct).monthly)}**`).join(" · ") + "\n";
    }
    if (kind === "jadval") {
      const lim = downLimits(p.price, S);
      const dn = m != null ? Math.min(lim.max, Math.max(lim.min, Number(m) || 0)) : lim.min;
      const head = `${L2(lang, "Narxi", "Цена")} ${usd(p.price)}${dn ? ` · ${L2(lang, "boshlang‘ich", "взнос")} ${usd(dn)} · ${L2(lang, "qolgan", "остаток")} ${usd(p.price - dn)}` : ""}:\n`;
      return "\n" + head + planList(S.plans).map((pl) => {
        const c = calcInstallment(p.price, dn, pl.months, pl.pct);
        return `• ${pl.months} ${L2(lang, "oy", "мес.")} — **${usd(c.monthly)}**${L2(lang, "/oy", "/мес")}`;
      }).join("\n") + "\n";
    }
    const pl = plan(Number(m));
    if (!pl) return L2(lang, "(bunday muddat yo‘q)", "(такого срока нет)");
    const lim = downLimits(p.price, S);
    const down = Math.min(lim.max, Math.max(lim.min, Number(d) || 0));
    const c = calcInstallment(p.price, down, pl.months, pl.pct);
    return usd(kind === "oy" ? c.monthly : c.total);
  });
  const clean = out
    .replace(/[ \t]*[—–-][ \t]*\n/g, "\n")
    // AI "$" ni o'zi qo'shib yuborsa: "$900$" yoki "900$ $" -> "900$"
    .replace(/\$[ \t]*(\*\*)?(\d+\$)/g, "$1$2")
    .replace(/(\d\$)(\*\*)?[ \t]*(?:\$|dollar|долл\.?|доллар\w*)(?![\w\d])/gi, "$1$2");
  return { text: clean, used, dropped };
}

/** So'mda aytilgan summa: "2 mln", "1,5 mln so'm", "500 ming", "2 000 000 so'm", "3000000" -> so'm yoki null */
export function parseSom(text) {
  const t = String(text || "").toLowerCase().replace(/ʻ|‘|’|`/g, "'");
  if (/\$|dollar|доллар|долл|usd|у\.?е\b/.test(t)) return null;
  let m = /(\d+(?:[.,]\d+)?)\s*(mln|million|milyon|mlyon|млн|миллион|mil\b)/.exec(t);
  if (m) return Math.round(Number(m[1].replace(",", ".")) * 1e6);
  m = /(\d+(?:[.,]\d+)?)\s*(ming|минг|тыс|k\b)/.exec(t);
  if (m) return Math.round(Number(m[1].replace(",", ".")) * 1e3);
  m = /(\d{1,3}(?:[ .,]\d{3}){1,3}|\d{5,10})\s*(so'?m|sum|сум|сўм)?/.exec(t);
  if (m) {
    const n = Number(m[1].replace(/[ .,]/g, ""));
    if (n >= 50000 || m[2]) return n;
  }
  return null;
}

/** Dollar kursi: admin kiritgan kurs, bo'lmasa Markaziy bank (CBU) kursi */
export async function usdRate(env, S) {
  const own = Number(S.usd_rate) || 0;
  if (own > 0) return own;
  const c = Number(await env.IMG.get("cbu_usd"));
  if (c > 0) return c;
  try {
    const r = await fetch("https://cbu.uz/uz/arkhiv-kursov-valyut/json/USD/", { headers: { "user-agent": "Mozilla/5.0" } });
    const v = Math.round(Number((await r.json())?.[0]?.Rate));
    if (v > 1000) {
      await env.IMG.put("cbu_usd", String(v), { expirationTtl: 6 * 3600 });
      return v;
    }
  } catch (e) {
    console.log("cbu", e.message);
  }
  return 0;
}

/** Mijoz xabaridan boshlang'ich to'lov summasini topish: null — aytilmagan, 0 — boshlang'ichsiz */
export function parseDown(text) {
  const t = String(text || "").toLowerCase().replace(/ʻ|‘|’|`/g, "'");
  if (/boshlang'?ichsiz|boshlang'?ich\s*(to'?lov\w*)?\s*(yo'?q|kerak\s*emas)|без\s*(первого\s*)?взнос|без\s*предоплат/.test(t)) return 0;
  const cur = /(\b[1-9] \d{3}|\d{1,6})\s*(\$|dollar|долл|доллар|у\.?е\b|usd)/.exec(t) || /\$\s*(\d{1,6})/.exec(t);
  if (cur) return Number(cur[1].replace(/\s/g, ""));
  if (/ming|минг|тыс|so'?m|сум|mln|млн/.test(t) || parseSom(t) != null) return null;
  const c = t
    .replace(/(iphone|айфон)?\s*\b(1[1-9]|[3-9])\s*(pro\s*max|pro|max|plus|mini|e)\b/g, " ")
    .replace(/iphone\s*\d+|айфон\s*\d+/g, " ")
    .replace(/\b\d+\s*(gb|гб|tb|тб|oy|мес|ой|%|ta|шт)/g, " ")
    .replace(/\b(64|128|256|512|1024)\b/g, " ");
  const n = /(?:^|[^\d])(\d{2,5})(?!\d)/.exec(c);
  return n ? Number(n[1]) : null;
}

/** Model javobini Telegram HTML ga o'girish + teglarni ajratish */
export function renderReply(raw0, byId = new Map(), S = {}, lang = "uz", downOk = true) {
  const { text: raw0b, used, dropped } = fillNumbers(raw0, byId, S, lang, downOk);
  let raw = raw0b;
  raw = raw.replace(/\s*\(\s*(?:yoki\s*)?[“"«]?boshlang['‘’ʻ]?ichsiz[”"»]?[^)]*\)/gi, ". " + L2(lang, "Boshlang‘ich to‘lovsiz ham xarid qilish mumkin.", "Можно купить и без первого взноса.")).replace(/\?\.(\s|$)/g, "?$1").replace(/(?<!\.)\.\.(?!\.)/g, ".");
  // AI qo'lda yozgan narx/foizni ham bir xil formatga keltiramiz: "195 $" -> "195$", "73 %" -> "73%"
  raw = raw
    .replace(/\$[ \t\u00a0]?(\d+(?:[ ,]\d{3})*)(?![\d$])/g, (_, n) => n.replace(/[ ,]/g, "") + "$")
    .replace(/(\d)[ \t\u00a0]+\$/g, "$1$")
    .replace(/(\d)[ \t\u00a0]+%/g, "$1%");
  raw = raw.replace(/,?[ \t]*holati qisqa/gi, "").replace(/[ \t]+$/gm, "").replace(/\n[ \t]*\n([ \t]{3}\d+ (?:oy|мес))/g, "\n$1");
  // o'zbekcha tutuq belgilari: o' g' -> o‘ g‘, boshqalari -> ’
  if (lang !== "ru") raw = raw.replace(/(\d)\s*(?:inches|inch|дюйм\w*)/gi, "$1 dyuym").replace(/([oOgG])'(?=\p{L})/gu, "$1‘").replace(/(\p{L})'(?=\p{L})/gu, "$1’");
  raw = raw.replace(/(· (\d+) (?:sikl|циклов)\)[^\n]*?),[ \t]*\2[ \t]*(?:sikl|цикл\w*)/g, "$1");
  if (raw.includes("🔋")) raw = raw.replace(/[ \t]*\([ \t]*(?:batareya(?:si)?|батарея)[: \t]*\d+[ \t]*%[ \t]*\)/gi, "").replace(/,[ \t]*(?:batareya(?:si)?|батарея)[: \t]*\d+[ \t]*%/gi, "");
  if (dropped && !/\?\s*$/.test(raw.replace(/\[\[[^\]]*\]\]/g, "").trim())) {
    raw = raw.trim() + "\n\n" + L2(lang, "Boshlang‘ich to‘lovga qancha ajratmoqchisiz? Boshlang‘ich to‘lovsiz ham xarid qilish mumkin.", "Какой первый взнос планируете? Можно купить и без первого взноса.");
  }
  const ids = [...used, ...[...raw.matchAll(/\[\[p:(\d+)\]\]/g)].map((m) => Number(m[1]))];
  const lead = /\[\[lead\]\]/i.test(raw);
  const seller = /\[\[seller\]\]/i.test(raw);
  let t = raw
    .replace(/\s*\[\[(p:\d+|lead|seller)\]\]/gi, "")
    .replace(/\{\{[^}]*\}\}/g, "")
    .replace(/(^|[\s(•*])#\d{1,4}\b\s*[–—-]?\s*/g, "$1")
    .replace(/\s*\|\s*/g, ", ")
    .replace(/[ \t]+([.,!?])/g, "$1");
  t = t
    .split("\n")
    .filter((l) => !/^\s*\|/.test(l) && !/^\s*[-|: ]{3,}\s*$/.test(l))
    .map((l) => l.replace(/^\s*#{1,6}\s*/, "").replace(/^\s*[-*]\s+/, "• "))
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  t = esc(t).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>").replace(/__(.+?)__/g, "<b>$1</b>");
  return { html: t, ids: [...new Set(ids)].slice(0, 3), lead, seller };
}

/* ---------------- Suhbat tarixi ---------------- */
const HIST_FRESH = 45 * 60e3; // 45 daqiqadan eski suhbat hisobga olinmaydi
async function historyRaw(env, uid) {
  const now = Date.now();
  return parse(await env.IMG.get(`aih:${uid}`), []).filter((h) => h.at && now - h.at < HIST_FRESH);
}
async function history(env, uid) {
  return (await historyRaw(env, uid)).map(({ role, content }) => ({ role, content }));
}
async function remember(env, uid, items) {
  const at = Date.now();
  const h = (await historyRaw(env, uid)).concat(items.map((x) => ({ ...x, at }))).slice(-HIST_MAX);
  await env.IMG.put(`aih:${uid}`, JSON.stringify(h), { expirationTtl: HIST_TTL });
}
export async function forget(env, uid) {
  await env.IMG.delete(`aih:${uid}`);
}

/* ---------------- Mahsulot kartochkasi (forward / havola) ---------------- */
function cardText(p, S, lang, { sold = false } = {}) {
  const sp = typeof p.specs === "string" ? parse(p.specs, {}) : p.specs || {};
  const rate = Number(S.usd_rate) || 0;
  const somP = rate ? ` <i>(≈ ${fmtSom(som(p.price, rate))})</i>` : "";
  const rows = [
    sp["Batareya"] && `🔋 ${L2(lang, "Batareya", "Батарея")}: <b>${esc(sp["Batareya"])}</b>${sp["Zaryad sikli"] ? ` · ${esc(sp["Zaryad sikli"])} ${L2(lang, "sikl", "циклов")}` : ""}`,
    (p.cond || sp["Holati"]) && `⚙️ ${L2(lang, "Holati", "Состояние")}: <b>${esc(p.cond || sp["Holati"])}</b>`,
    sp["Region / SIM"] && `🌐 ${L2(lang, "Region", "Регион")}: ${esc(sp["Region / SIM"])}`,
    sp["Komplekt"] && `📦 ${L2(lang, "Komplekt", "Комплект")}: ${esc(sp["Komplekt"])}`,
    sp["IMEI"] && `✔️ IMEI: ${esc(sp["IMEI"])}`,
    sp["Kafolat"] && `🛡 ${L2(lang, "Kafolat", "Гарантия")}: ${esc(sp["Kafolat"])}`,
  ].filter(Boolean);
  const ts = terms(p.price, S);
  const min = ts[0]?.down || 0;
  let t = `📱 <b>${esc(p.name)}</b>${p.mem ? ` · ${esc(p.mem)}` : ""}\n` +
    (sold ? `❌ <b>${L2(lang, "Bu telefon sotilgan", "Этот телефон уже продан")}</b>\n` : `✅ ${L2(lang, "Sotuvda bor", "В наличии")}\n`) +
    `\n💰 ${L2(lang, "Narxi", "Цена")}: <b>${usd(p.price)}</b>${somP}\n` +
    (rows.length ? `\n${rows.join("\n")}\n` : "");
  if (!sold && ts.length) {
    t += `\n💳 <b>${L2(lang, "Muddatli to‘lov", "Рассрочка")}</b> ${min ? L2(lang, `(boshlang‘ich ${usd(min)})`, `(первый взнос ${usd(min)})`) : L2(lang, "(boshlang‘ich to‘lovsiz)", "(без первого взноса)")}:\n` +
      ts.map((x) => `• ${x.months} ${L2(lang, "oy", "мес.")} — <b>${usd(x.monthly)}</b>${L2(lang, "/oy", "/мес")}  <i>(${L2(lang, "jami", "итого")} ${usd(x.total)})</i>`).join("\n") +
      `\n\n${L2(lang, "Boshlang‘ich to‘lov qilsangiz, oylik kamayadi — aniq hisob kalkulyatorda.", "С первым взносом ежемесячный платёж меньше — точный расчёт в калькуляторе.")}`;
  }
  return t;
}

/** Do'kon tugmasi: bot chatida — mini-ilova, biznes (shaxsiy profil) chatida — bot havolasi */
function shopBtn(ctx, text, pid) {
  if (ctx.biz) return { text, url: `https://t.me/${ctx.botUser}?${ctx.mainApp ? "startapp" : "start"}=${pid ? "p_" + pid : "shop"}` };
  return { text, web_app: { url: `${ctx.app}?lang=${ctx.lang}${pid ? "#p=" + pid : ""}` } };
}

function cardKeyboard(ctx, p, S, lang, { sold = false, alts = [] } = {}) {
  const sp = typeof p.specs === "string" ? parse(p.specs, {}) : p.specs || {};
  const rows = [];
  if (!sold && p.id) {
    rows.push([shopBtn(ctx, L2(lang, "🛒 Buyurtma berish", "🛒 Оформить заказ"), p.id)]);
  }
  if (sp["Video"]) {
    const v = sp["Video"];
    rows.push([{ text: L2(lang, "🎥 Holatini videoda ko‘rish", "🎥 Видео состояния"), url: v }]);
  }
  for (const a of alts) rows.push([shopBtn(ctx, `📱 ${a.name}${a.mem ? " " + a.mem : ""} — ${usd(a.price)}`, a.id)]);
  return { inline_keyboard: rows };
}

/** Forward qilingan post yoki t.me/kanal/123 havolasidan mahsulotni topish */
async function findForwarded(env, ch, m, text) {
  const fo = m.forward_origin;
  let fch = fo?.type === "channel" ? fo.chat?.username : m.forward_from_chat?.username;
  let mid = fo?.type === "channel" ? fo.message_id : m.forward_from_message_id;
  if (!mid) {
    const lm = /t\.me\/([\w]+)\/(\d+)/i.exec(text || "");
    if (lm) { fch = lm[1]; mid = Number(lm[2]); }
  }
  const isOurs = fch && ch && fch.toLowerCase() === ch.toLowerCase();
  const forwarded = !!(fo || m.forward_from_chat || mid);
  if (!forwarded) return null;
  let p = null;
  if (isOurs && mid) {
    p = await env.DB.prepare("SELECT * FROM products WHERE src=?").bind(`tg:${ch}:${mid}`).first();
    if (!p) p = await env.DB.prepare("SELECT * FROM products WHERE images LIKE ? LIMIT 1").bind(`%/api/img/tg${mid}\\_%`).first().catch(() => null);
  }
  const d = parsePost(m.caption || m.text || "");
  if (!p && d?.name && d?.price) {
    p = await env.DB.prepare("SELECT * FROM products WHERE name=? AND price=? ORDER BY active DESC, id DESC LIMIT 1").bind(d.name, d.price).first();
  }
  if (p) return { p, sold: !p.active || isSold(m.caption || m.text || "") };
  if (d?.name && d?.price) return { p: { id: null, name: d.name, mem: d.mem, price: d.price, cond: d.cond, specs: d.specs }, sold: isSold(m.caption || m.text || "") };
  return { p: null };
}

async function alternatives(env, p, limit = 3) {
  const base = String(p.name || "").replace(/\s+(Pro Max|Pro|Plus|Max|mini)$/i, "");
  const { results } = await env.DB.prepare(
    "SELECT id,name,mem,price FROM products WHERE active=1 AND id<>? AND (name LIKE ? OR ABS(price-?) < ?) ORDER BY ABS(price-?) LIMIT ?"
  ).bind(p.id || 0, `${base}%`, p.price, Math.max(150, p.price * 0.2), p.price, limit).all();
  return results;
}

/* ---------------- Asosiy kirish nuqtasi ---------------- */
/**
 * ctx: { env, tg, S, lang, origin, app (do'kon URL), notifyAdmins(text), chName }
 * true qaytarsa — xabar shu yerda javoblandi.
 */
/* ---- Birinchi xabarga salomlashish ---- */
const GREET = {
  uz: "Assalomu alaykum! 🤝\n\n𝐀𝐏𝐏𝐋𝐄 𝐁𝐀𝐆𝐃𝐀𝐃 do‘koniga xush kelibsiz!\n\nSizga qanday yordam bera olamiz? 😊\n\nBiz bilan bog‘langaningizdan mamnunmiz! Sizga sifatli xizmat ko‘rsatishdan doimo xursandmiz.\n\n📩 Savollaringizni bemalol yo‘llashingiz mumkin",
  ru: "Ассалому алейкум! 🤝\n\nДобро пожаловать в магазин 𝐀𝐏𝐏𝐋𝐄 𝐁𝐀𝐆𝐃𝐀𝐃!\n\nЧем можем помочь? 😊\n\nРады, что вы обратились к нам! Всегда с удовольствием окажем качественный сервис.\n\n📩 Смело задавайте свои вопросы",
};
const GREET_GAP = 24 * 3600; // 24 soat yozishmagan mijozga yana salom beriladi
const greetKey = (biz, chat) => `greet:${biz ? "b" : "p"}:${chat}`;
export async function markGreeted(env, chat, biz = false) {
  await env.IMG.put(greetKey(biz, chat), "1", { expirationTtl: GREET_GAP });
}
const JUST_HELLO = /^(assalomu?\s*alaykum|assalom|salom|salam|hello|hi|hey|привет|здравствуй(те)?|добрый\s*(день|вечер|утро)|ассалом\w*|салом\w*)[\s!.,)👋🤝🙂😊]*$/i;

export async function handleSalesMessage(ctx, m) {
  const { env, tg, S, lang, app } = ctx;
  const chat = m.chat.id;
  const uid = m.from.id;
  const text = (m.text || m.caption || "").trim();

  // 0) Birinchi marta yozgan (yoki uzoq vaqt yozmagan) mijozga — salomlashish
  const gk = greetKey(ctx.biz, chat);
  const seen = await env.IMG.get(gk);
  await env.IMG.put(gk, "1", { expirationTtl: GREET_GAP });
  const greetedNow = !seen;
  if (!seen) {
    const gl = /[а-яё]/i.test(text) ? "ru" : lang;
    await tg(env, "sendMessage", { chat_id: chat, text: GREET[gl] || GREET.uz });
    if (!text || JUST_HELLO.test(text)) return true; // faqat salom yozgan bo'lsa — shu yetarli
  }

  // 1) Kanaldan forward qilingan post yoki post havolasi
  const fw = await findForwarded(env, ctx.ch, m, text);
  if (fw) {
    if (!fw.p) {
      if (!text) {
        await tg(env, "sendMessage", { chat_id: chat, text: L2(lang, "Bu postda telefon ma’lumoti topilmadi. Model nomini yozing — yordam beraman 🙂", "В этом посте нет данных о телефоне. Напишите модель — помогу 🙂") });
        return true;
      }
    } else {
      const { p, sold } = fw;
      const alts = sold ? await alternatives(env, p) : [];
      await tg(env, "sendMessage", {
        chat_id: chat,
        text: cardText(p, S, lang, { sold }) + (sold && alts.length ? `\n\n${L2(lang, "Shunga o‘xshash, sotuvda borlari 👇", "Похожие, которые есть в наличии 👇")}` : ""),
        parse_mode: "HTML",
        reply_to_message_id: m.message_id,
        reply_markup: cardKeyboard(ctx, p, S, lang, { sold, alts }),
      });
      await remember(env, uid, [
        { role: "user", content: `[Mijoz kanal postini yubordi: ${p.name}${p.mem ? " " + p.mem : ""}, ${usd(p.price)}${p.id ? ", #" + p.id : ""}${sold ? ", SOTILGAN" : ""}]` },
        { role: "assistant", content: `${p.name} haqida ma'lumot va muddatli to'lov jadvalini yubordim.` },
      ]);
      // Model haqida qisqa ma'lumot (AI)
      await tg(env, "sendChatAction", { chat_id: chat, action: "typing" });
      try {
        const raw = await runAI(env, [
          { role: "system", content: `Sen telefon mutaxassisisan. ${lang === "ru" ? "Отвечай по-русски." : "O'zbek tilida (lotin) javob ber."} Model haqida 4–5 ta qisqa "• " qatori yoz: protsessor, ekran, kamera, asosiy afzalliklari, kimga mos. iPhone bo'lsa FAQAT shu ma'lumotnomadagi faktlardan foydalan; unda yo'q aniq raqamlarni (mAh, soat, Hz, MP) o'ylab topma:\n${MODELS}\nHech qachon narx, valyuta, chegirma, aksiya, do'konlar yoki sotuvchilar haqida yozma. Jadval va sarlavha ishlatma. Har bir qator 1 jumla.` },
          { role: "user", content: `${p.name}${p.mem ? " " + p.mem : ""} haqida qisqacha.` },
        ], 700);
        const r = renderReply(raw.split("\n").filter((l) => !/(₽|руб|so['ʻ‘’]?m\b|сум|\$|€|narx|цен|скидк|chegirma|aksiya|акци|магазин|store|M\.Video|DNS|Связной)/i.test(l)).join("\n"));
        if (r.html) await tg(env, "sendMessage", { chat_id: chat, text: `📘 <b>${L2(lang, "Model haqida", "О модели")}: ${esc(p.name)}</b>\n\n${r.html}`, parse_mode: "HTML" });
      } catch (e) { console.log("ai model", e.message); }
      return true;
    }
  }

  // 2) Oddiy savol — AI sotuvchi
  if (!text) return false;
  if (text.length > 1500) {
    await tg(env, "sendMessage", { chat_id: chat, text: L2(lang, "Xabar juda uzun 🙂 Qisqaroq yozing.", "Сообщение слишком длинное 🙂 Напишите короче.") });
    return true;
  }
  if (await ctx.limited(`ai:${uid}`, 40, 36e5)) {
    if (ctx.biz) return true; // shaxsiy chatda jim turamiz — egasi o'zi javob beradi
    await tg(env, "sendMessage", { chat_id: chat, text: L2(lang, `Savollaringiz ko‘p ekan 🙂 Sotuvchimizga yozing: @${S.telegram} yoki qo‘ng‘iroq qiling: ${S.phone_view}`, `Много вопросов 🙂 Напишите продавцу: @${S.telegram} или позвоните: ${S.phone_view}`) });
    return true;
  }
  await tg(env, "sendChatAction", { chat_id: chat, action: "typing" });
  const [{ list, text: cat }, hist] = await Promise.all([catalogText(env, S), history(env, uid)]);
  const msgLang = /[а-яё]/i.test(text) ? "ru" : /[a-zʻ‘’']{3,}/i.test(text) ? "uz" : lang;
  const langRule = (msgLang === "ru"
    ? "\n\nJAVOB TILI: mijoz rus tilida yozdi — javobni FAQAT rus tilida yoz."
    : "\n\nJAVOB TILI: mijoz o'zbek tilida yozdi — javobni FAQAT o'zbek tilida (lotin yozuvida) yoz.") +
    (greetedNow ? "\nSalomlashish matni allaqachon yuborildi — javobni \"Salom\", \"Assalomu alaykum\" bilan BOSHLAMA, darhol savolga javob ber." : "");
  let raw = "";
  try {
    const hits = matchProducts(list, text + " " + hist.filter((h) => h.role === "user").slice(-1).map((h) => h.content).join(" "));
    const hitRule = hits.length
      ? `\n\nSO'ROVGA MOS KELADIGANLAR (server topdi — bular ANIQ sotuvda bor, avvalo shularni taklif qil, "yo'q" dema):\n${hits.map((p) => productLine(p, S)).join("\n")}`
      : "";
    const rate = await usdRate(env, S);
    const rateRule = rate ? `\n\nDOLLAR KURSI: 1$ = ${rate} so'm. Mijoz so'mda aytsa, shu kurs bilan dollarga aylantir (masalan 2 000 000 so'm = ${Math.round(2e6 / rate)}$). Boshqa kurs o'ylab topma.` : "";
    raw = await runAI(env, [{ role: "system", content: systemPrompt(S, cat) + hitRule + rateRule + langRule }, ...hist, { role: "user", content: text }], 2500, "medium");
  } catch (e) {
    console.log("ai", e.message);
  }
  if (!raw) {
    if (!ctx.biz) await tg(env, "sendMessage", { chat_id: chat, text: L2(lang, `Hozir javob bera olmadim 😔 Qo‘ng‘iroq qiling: ${S.phone_view}`, `Сейчас не получилось ответить 😔 Позвоните: ${S.phone_view}`) });
    return true;
  }
  const byId = new Map(list.map((p) => [p.id, p]));
  // Summa boshlang'ich to'lov deb olinadi, faqat mijoz o'zi "boshlang'ich" desa yoki biz hozirgina shuni so'ragan bo'lsak.
  // Aks holda "400 dollargacha nima bor" — bu byudjet, boshlang'ich emas.
  const lastBot = [...hist].reverse().find((h) => h.role === "assistant")?.content || "";
  const downCtx = /boshlang|oldindan|avans|взнос|предоплат|первоначал/i.test(text) ||
    (/boshlang|взнос|\{\{\s*(jadval|qisqa)\s*:\s*\d+\s*:\s*\d+/i.test(lastBot) && !/gacha|atrof|byudjet|budjet|бюджет|\bдо\b|oshmasin|ichida|qanaqa|qanday|nima\b|qaysi|telefon|model|(?:so'?m|sum|dollar|\$|mln|ming)ga\b|какой|какие|что есть|\bза\b/i.test(text));
  let down = downCtx ? parseDown(text) : null;
  let somNote = "";
  let force = false;
  if (down == null && downCtx) {
    const sm = parseSom(text);
    const rate = sm ? await usdRate(env, S) : 0;
    if (sm && rate) {
      down = Math.round(sm / rate);
      somNote = ` ${fmtSom(sm)} (≈ ${usd(down)}, ${L2(msgLang, "kurs", "курс")} ${fmtSom(rate).replace(/ so‘m$/, "")})`;
      force = true; // AI so'mni dollarga to'g'ri aylantira olmasligi mumkin — hisobni server qiladi
    }
  }
  const downOk = down != null;
  if (downOk && (force || !/\{\{\s*(?:(?:jadval|qisqa)\s*:\s*\d+\s*:\s*\d+|(?:oy|jami)\s*:\s*\d+\s*:\s*\d+\s*:\s*\d+)/i.test(raw))) {
    // AI hisoblamay qoldi (yoki so'mda aytildi) — o'zimiz aniq hisoblab beramiz
    const idsOf = (x) => [...String(x).matchAll(/(?:\{\{\s*(?:nom|narx|oy|jami|jadval|qisqa)\s*:\s*|\[\[p:)(\d+)/gi)].map((q) => Number(q[1]));
    // Mijoz yangi model aytmagan bo'lsa — oldingi xabarda muhokama qilingan telefonlar uchun hisoblaymiz
    const lastIds = idsOf(lastBot).filter((id) => byId.has(id));
    const named = matchProducts(list, text).length > 0;
    let ids = !named && lastIds.length ? lastIds : idsOf(raw).filter((id) => byId.has(id));
    if (!ids.length) ids = lastIds;
    ids = [...new Set(ids)].slice(0, 4);
    if (ids.length) {
      const intro = down
        ? L2(msgLang, `Boshlang‘ich ${usd(down)} bilan oylik to‘lovlar:`, `Ежемесячные платежи с первым взносом ${usd(down)}:`)
        : L2(msgLang, "Boshlang‘ich to‘lovsiz oylik to‘lovlar:", "Ежемесячные платежи без первого взноса:");
      const intro2 = somNote ? L2(msgLang, `Boshlang‘ich${somNote} bilan oylik to‘lovlar:`, `Ежемесячные платежи с первым взносом${somNote}:`) : intro;
      raw = ids.length === 1
        ? `${intro2}\n\n{{nom:${ids[0]}}}\n{{jadval:${ids[0]}:${down}}}\n${L2(msgLang, "Qaysi muddat sizga qulay? Buyurtma berish uchun tugmani bosing 👇", "Какой срок вам удобен? Для заказа нажмите кнопку 👇")}\n[[p:${ids[0]}]]`
        : `${intro2}\n\n${ids.map((id) => `• {{nom:${id}}} — {{narx:${id}}}{{qisqa:${id}:${down}}}`).join("\n")}\n${L2(msgLang, "Qaysi birini tanlaysiz?", "Какой выбираете?")}\n${ids.map((id) => `[[p:${id}]]`).join(" ")}`;
    }
  }
  const r = renderReply(raw, byId, S, msgLang, downOk);
  const rows = r.ids.filter((id) => byId.has(id)).map((id) => {
    const p = byId.get(id);
    return [shopBtn(ctx, `📱 ${p.name}${p.mem ? " " + p.mem : ""} — ${usd(p.price)}`, p.id)];
  });
  await tg(env, "sendMessage", { chat_id: chat, text: r.html || "🙂", parse_mode: "HTML", ...(rows.length ? { reply_markup: { inline_keyboard: rows } } : {}) });
  await remember(env, uid, [{ role: "user", content: text.slice(0, 800) }, { role: "assistant", content: raw.slice(0, 1200) }]);

  if (r.lead && !(await ctx.limited(`lead:${uid}`, 1, 18e5))) {
    const who = m.from.username ? `@${esc(m.from.username)}` : `<a href="tg://user?id=${uid}">${esc(m.from.first_name || "Mijoz")}</a>`;
    const recent = [...hist].reverse().filter((h) => h.role === "assistant").slice(0, 2)
      .flatMap((h) => [...String(h.content).matchAll(/(?:\{\{\s*\w+\s*:\s*|\[\[p:)(\d+)/g)].map((x) => Number(x[1])));
    const items = [...new Set([...r.ids, ...recent])].filter((id) => byId.has(id)).slice(0, 3).map((id) => `${esc(byId.get(id).name)} ${esc(byId.get(id).mem || "")} — ${usd(byId.get(id).price)}`);
    const ph = /(?:\+?998[\s-]?)?\(?\d{2}\)?[\s-]?\d{3}[\s-]?\d{2}[\s-]?\d{2}/.exec(text)?.[0];
    await ctx.notifyAdmins(
      `🔥 <b>AI-sotuvchi: qiziqqan mijoz</b>${ctx.biz ? " (shaxsiy profilingizda)" : ""}\n\n👤 ${who}${ph ? `\n📞 ${esc(ph)}` : ctx.phone ? `\n📞 ${esc(ctx.phone)}` : ""}\n💬 «${esc(text.slice(0, 300))}»${items.length ? `\n📱 ${items.join("\n📱 ")}` : ""}\n\nMijoz bilan bog‘laning 👆`
    ).catch(() => {});
  }
  return true;
}
