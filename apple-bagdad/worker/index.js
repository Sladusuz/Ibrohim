// APPLE BAGDAD — Telegram do'kon boti + Mini App serveri (Cloudflare Worker)
import { calcInstallment, planList, downLimits, DEFAULT_PLANS, HAMROH_PLANS, PROVIDERS, provKey, provPlans, usd } from "../public/js/calc.js";
import { parsePost, isSold } from "../public/js/parse.js";
import STATIC from "./static-gen.js";
import { handleSalesMessage, forget as forgetAI, usdRate, markGreeted } from "./sales.js";

const bin = {};
function serveStatic(req) {
  const url = new URL(req.url);
  let p = decodeURIComponent(url.pathname);
  if (p === "/" || p === "") p = "/index.html";
  if (p === "/admin" || p === "/admin/") p = "/admin.html";
  let f = STATIC[p];
  if (!f && !/\.\w+$/.test(p)) f = STATIC["/index.html"];
  if (!f) return new Response("Topilmadi", { status: 404 });
  const h = { "content-type": f.type, etag: f.etag, "cache-control": /^\/brand\//.test(p) ? "public, max-age=86400" : "public, max-age=0, must-revalidate" };
  if (req.headers.get("if-none-match") === f.etag) return new Response(null, { status: 304, headers: h });
  let body = f.text;
  if (f.b64) body = bin[p] ||= Uint8Array.from(atob(f.b64), (c) => c.charCodeAt(0));
  return new Response(body, { headers: h });
}

/** Matnni qalin serif (𝐀𝐁𝐂) shriftga o'tkazish — brend nomi uchun */
const bold = (s) => String(s || "").replace(/[A-Za-z0-9]/g, (c) => {
  const k = c.charCodeAt(0);
  return String.fromCodePoint(k >= 97 ? 0x1d41a + k - 97 : k >= 65 ? 0x1d400 + k - 65 : 0x1d7ce + k - 48);
});
const TZ = 5 * 3600e3; // Toshkent vaqti
const enc = new TextEncoder();
const J = (data, status = 200, extra = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...extra },
  });
const err = (msg, status = 400) => J({ error: msg }, status);
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
const b64u = (s) => btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const unb64u = (s) => atob(s.replace(/-/g, "+").replace(/_/g, "/"));
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const str = (v, n) => String(v ?? "").trim().slice(0, n);
const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
const parse = (s, d) => {
  try {
    return JSON.parse(s) ?? d;
  } catch {
    return d;
  }
};

async function hmac(key, data) {
  const k = await crypto.subtle.importKey("raw", typeof key === "string" ? enc.encode(key) : key, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return crypto.subtle.sign("HMAC", k, enc.encode(data));
}
const sha = async (s) => hex(await crypto.subtle.digest("SHA-256", enc.encode(s)));
const safeEq = (a, b) => {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
};

async function tg(env, method, body) {
  try {
    const r = await fetch(`https://api.telegram.org/bot${env.BOT_TOKEN}/${method}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    return await r.json();
  } catch (e) {
    return { ok: false, description: String(e) };
  }
}

/* ---------------- Tillar (uz / ru) ---------------- */
const RU = {
  "Noto‘g‘ri so‘rov": "Неверный запрос",
  "Do‘konni Telegram orqali oching": "Откройте магазин через Telegram",
  "Ism va telefon raqamini to‘ldiring": "Укажите имя и номер телефона",
  "Bu mahsulot sotuvda yo‘q": "Этого товара нет в продаже",
  "Bunday muddat mavjud emas": "Такого срока нет",
  "Boshlang‘ich to‘lov kamida {v} bo‘lishi kerak": "Первый взнос — не менее {v}",
  "Boshlang‘ich to‘lov {v} dan oshmasin": "Первый взнос — не более {v}",
  "Telefoningiz modelini yozing": "Укажите модель вашего телефона",
  "Juda ko‘p so‘rov. Birozdan so‘ng urinib ko‘ring.": "Слишком много запросов. Попробуйте чуть позже.",
  "Topilmadi": "Не найдено",
  "Avval ro‘yxatdan o‘ting": "Сначала зарегистрируйтесь",
  "Ism va familiyangizni kiriting": "Укажите имя и фамилию",
  "Telefon raqamini to‘liq kiriting": "Введите номер телефона полностью",
  "✅ Buyurtmangiz tasdiqlandi! Tez orada siz bilan bog‘lanamiz.": "✅ Ваш заказ подтверждён! Скоро мы с вами свяжемся.",
  "📦 Buyurtmangiz topshirildi. Xaridingiz uchun rahmat! 🍏": "📦 Заказ выдан. Спасибо за покупку! 🍏",
  "❌ Buyurtmangiz bekor qilindi. Savollar bo‘lsa, biz bilan bog‘laning.": "❌ Ваш заказ отменён. Если есть вопросы — свяжитесь с нами.",
  "Buyurtma": "Заказ",
  "Muddatli: {t} oy": "Рассрочка: {t} мес.",
  "Boshlang‘ich": "Первый взнос",
  "Oylik": "Ежемесячно",
  "Jami": "Итого",
  "Naqd": "Наличные",
  "✅ Buyurtmangiz #{id} qabul qilindi!": "✅ Ваш заказ #{id} принят!",
  "Sotuvchi tez orada siz bilan bog‘lanadi.": "Продавец скоро свяжется с вами.",
  "🔄 Trade-in so‘rovingiz #{id} qabul qilindi!\nSotuvchi telefoningizni baholab, siz bilan bog‘lanadi.": "🔄 Ваша заявка на Trade-in #{id} принята!\nПродавец оценит ваш телефон и свяжется с вами.",
  "Assalomu alaykum": "Здравствуйте",
  "Siz ishonch bilan tanlaydigan manzil": "Место, которое выбирают с доверием",
  "📱 iPhone 11 dan iPhone 17 Pro Max gacha deyarli barcha modellar": "📱 Почти все модели — от iPhone 11 до iPhone 17 Pro Max",
  "✅ IMEI ro‘yxatdan o‘tgan, holati tekshirilgan telefonlar": "✅ Телефоны с регистрацией IMEI и проверенным состоянием",
  "🔄 Trade-in — eski telefoningizni yangisiga almashtiring": "🔄 Trade-in — обменяйте старый телефон на новый",
  "💳 Muddatli to‘lov": "💳 Рассрочка",
  "{m} oy": "{m} мес.",
  "Katalogni ochish uchun pastdagi tugmani bosing 👇": "Нажмите кнопку ниже, чтобы открыть каталог 👇",
  "🛍 Do‘konni ochish": "🛍 Открыть магазин",
  "😔 Bu telefon allaqachon sotilgan. Mavjud telefonlarni ko‘ring 👇": "😔 Этот телефон уже продан. Посмотрите доступные 👇",
  "📢 Kanal": "📢 Канал",
  "💬 Sotuvchi": "💬 Продавец",
  "🌐 Tilni tanlang:": "🌐 Выберите язык:",
  "Manzil": "Адрес",
  "Telefon": "Телефон",
  "Ish vaqti": "Время работы",
  "Batafsil ko‘rish va muddatli to‘lovni hisoblash uchun tugmani bosing 👇": "Нажмите кнопку, чтобы посмотреть подробности и рассчитать рассрочку 👇",
  "📱 Ko‘rish va buyurtma berish": "📱 Смотреть и заказать",
  "Do‘kon": "Магазин",
  "Do‘konni ochish": "Открыть магазин",
  "Manzil va aloqa": "Адрес и контакты",
  "Tilni o‘zgartirish": "Сменить язык",
  "✅ Til: O‘zbekcha": "✅ Язык: Русский",
};
const RU_LANGS = new Set(["ru", "be", "kk", "ky", "tg", "uk"]);
const langOf = (code) => (RU_LANGS.has(String(code || "").slice(0, 2).toLowerCase()) ? "ru" : "uz");
const L = (lang, s, vars) => {
  let t = lang === "ru" ? RU[s] ?? s : s;
  if (vars) t = t.replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? "");
  return t;
};
const reqLang = (req) => (req.headers.get("x-lang") === "ru" ? "ru" : "uz");
async function userLang(env, from) {
  const saved = from?.id ? await env.IMG.get("lang:" + from.id).catch(() => null) : null;
  return saved === "ru" || saved === "uz" ? saved : langOf(from?.language_code);
}
const saveLang = (env, id, lang) => (id && (lang === "ru" || lang === "uz") ? env.IMG.put("lang:" + id, lang).catch(() => {}) : null);

async function verifyInitData(env, initData) {
  if (!initData || !env.BOT_TOKEN) return null;
  const p = new URLSearchParams(initData);
  const hash = p.get("hash");
  if (!hash) return null;
  p.delete("hash");
  const check = [...p.entries()].map(([k, v]) => `${k}=${v}`).sort().join("\n");
  const secret = await hmac("WebAppData", env.BOT_TOKEN);
  if (!safeEq(hex(await hmac(secret, check)), hash)) { console.log("initData: imzo mos emas", [...p.keys()].join(",")); return null; }
  if (Date.now() / 1e3 - Number(p.get("auth_date") || 0) > 86400 * 2) { console.log("initData: eskirgan"); return null; }
  return parse(p.get("user"), null);
}

/* ---------------- Sozlamalar ---------------- */
const DEFAULTS = {
  shop_name: "APPLE BAGDAD",
  tagline: "Siz ishonch bilan tanlaydigan manzil",
  seller: "@sh_abdumalikof",
  phone: "+998990232003",
  phone_view: "+998 99 023 20 03",
  telegram: "sh_abdumalikof",
  channel: "apple_bagdad",
  address: "Eski Yandex Market o‘rni, Meni Cafeim orqa tarafi, Wildberries ro‘parasi",
  map_url: "",
  hours: "",
  docs: "",
  usd_rate: "0",
  min_down_pct: "0",
  max_down_pct: "90",
  sync_enabled: "1",
};
const TEXT_KEYS = ["shop_name", "tagline", "seller", "phone", "phone_view", "telegram", "channel", "address", "map_url", "hours", "docs"];

async function getSettings(env) {
  const { results } = await env.DB.prepare("SELECT key,value FROM settings").all();
  const s = { ...DEFAULTS, ...Object.fromEntries(results.map((r) => [r.key, r.value])) };
  let plans = parse(s.plans, null);
  if (!plans || typeof plans !== "object" || Array.isArray(plans) || !Object.keys(plans).length) plans = DEFAULT_PLANS;
  let plansH = parse(s.plans_hamroh, null);
  if (!plansH || typeof plansH !== "object" || Array.isArray(plansH) || !Object.keys(plansH).length) plansH = HAMROH_PLANS;
  return {
    ...s,
    plans,
    plans_hamroh: plansH,
    usd_rate: num(s.usd_rate),
    min_down_pct: num(s.min_down_pct),
    max_down_pct: num(s.max_down_pct) || 90,
  };
}

/* ---------------- Mahsulotlar ---------------- */
const rowToProduct = (r) => ({
  id: r.id,
  category_id: r.category_id,
  name: r.name,
  price: r.price,
  old_price: r.old_price,
  description: r.description || "",
  specs: parse(r.specs, {}),
  mem: r.mem,
  color: r.color,
  cond: r.cond,
  tag: r.tag,
  images: parse(r.images, []),
  hit: !!r.hit,
  is_new: !!r.is_new,
  active: !!r.active,
  sort: r.sort,
  created_at: r.created_at,
});

function cleanProduct(b) {
  const name = str(b.name, 120);
  const price = Math.round(num(b.price));
  if (!name) throw new Error("Nomini kiriting");
  if (!(price > 0)) throw new Error("Narx noto‘g‘ri");
  const images = (Array.isArray(b.images) ? b.images : [])
    .map((x) => str(x, 200))
    .filter((x) => /^\/api\/img\/[\w.\-]+$/.test(x))
    .slice(0, 10);
  const specs = {};
  for (const [k, v] of Object.entries(b.specs || {}).slice(0, 30)) {
    const kk = str(k, 40), vv = str(v, 200);
    if (kk && vv) specs[kk] = vv;
  }
  return {
    category_id: Number(b.category_id) || null,
    name,
    price,
    old_price: num(b.old_price) > price ? Math.round(num(b.old_price)) : null,
    description: str(b.description, 3000),
    specs: JSON.stringify(specs),
    mem: str(b.mem, 30) || null,
    color: str(b.color, 40) || null,
    cond: str(b.cond, 30) || null,
    tag: str(b.tag, 30) || null,
    images: JSON.stringify(images),
    hit: b.hit ? 1 : 0,
    is_new: b.is_new ? 1 : 0,
    active: b.active === false ? 0 : 1,
  };
}

async function dropImages(env, urls) {
  for (const u of urls) if (u.startsWith("/api/img/")) await env.IMG.delete(u.slice(9));
}

async function categoryId(env, name) {
  const c = await env.DB.prepare("SELECT id FROM categories WHERE name=?").bind(name).first();
  if (c) return c.id;
  const r = await env.DB.prepare("INSERT INTO categories(name,icon,sort) VALUES(?,?,(SELECT COALESCE(MAX(sort),0)+1 FROM categories))")
    .bind(name, "")
    .run();
  return r.meta.last_row_id;
}

/* ---------------- Kanal bilan avtomatik sinxronlash ----------------
 * 1) Bot kanalga admin qilinsa: har bir yangi/tahrirlangan post darhol keladi (webhook).
 * 2) Zaxira: har 10 daqiqada t.me/s/<kanal> sahifasi o'qiladi — narx/ma'lumot o'zgarishi,
 *    "SOTILDI" yozuvi va o'chirilgan postlar aniqlanadi.
 */
const chName = (S) => String(S.channel || "").trim().replace(/^@/, "").replace(/^https?:\/\/t\.me\//, "").replace(/\/.*$/, "");
const fingerprint = (d, sold) => JSON.stringify([d.name, d.price, d.mem, d.color, d.cond, d.is_new, d.specs, d.description, sold]);

/* ---- Maxsus emoji-raqamlar (narx ko'pincha shunday yoziladi) ----
 * Ba'zi emoji to'plamlarida rasm "8" bo'lsa-yu, Telegramdagi belgisi "9️⃣" bo'lishi mumkin.
 * Shuning uchun raqamni to'plamdagi tartibidan (1..9,0 yoki 0..9) aniqlaymiz. */
const keycapDigit = (e) => /^([0-9])\uFE0F?\u20E3$/.exec(String(e || ""))?.[1] ?? null;
const CE_MARK = /\u2063CE(\d+)\|([^\u2063]*)\u2063/g;
function digitMapOfSet(stickers) {
  const ks = (stickers || []).map((x) => ({ id: x.custom_emoji_id, d: keycapDigit(x.emoji) })).filter((x) => x.id && x.d != null);
  const m = new Map(ks.map((x) => [x.id, x.d]));
  if (ks.length === 10) {
    for (const order of ["1234567890", "0123456789"]) {
      if (ks.filter((x, i) => x.d === order[i]).length >= 6) {
        ks.forEach((x, i) => m.set(x.id, order[i]));
        break;
      }
    }
  }
  return m;
}
async function emojiDigits(env, ids) {
  const out = new Map();
  const need = [];
  for (const id of new Set(ids)) {
    const v = await env.IMG.get(`ced:${id}`);
    if (v == null) need.push(id);
    else if (v !== "-") out.set(id, v);
  }
  for (let i = 0; i < need.length; i += 200) {
    const r = await tg(env, "getCustomEmojiStickers", { custom_emoji_ids: need.slice(i, i + 200) });
    if (!r.ok) continue;
    const setMap = new Map();
    for (const name of new Set(r.result.filter((x) => keycapDigit(x.emoji) != null && x.set_name).map((x) => x.set_name))) {
      const ss = await tg(env, "getStickerSet", { name });
      if (ss.ok) for (const [k, d] of digitMapOfSet(ss.result.stickers)) setMap.set(k, d);
    }
    for (const x of r.result) {
      const d = setMap.get(x.custom_emoji_id) ?? keycapDigit(x.emoji);
      await env.IMG.put(`ced:${x.custom_emoji_id}`, d ?? "-", { expirationTtl: 30 * 86400 });
      if (d != null) out.set(x.custom_emoji_id, d);
    }
  }
  return out;
}
/** Matndagi emoji belgilarini to'g'ri raqamga almashtirish */
async function fixEmojiText(env, text) {
  const ids = [...String(text).matchAll(CE_MARK)].map((m) => m[1]);
  const map = ids.length ? await emojiDigits(env, ids).catch(() => new Map()) : new Map();
  return String(text).replace(CE_MARK, (_, id, fb) => map.get(id) ?? fb);
}

/* "СОТИЛДИ" kabi maxsus emoji-belgilar: admin bir marta botga yuboradi, bot ularni eslab qoladi */
async function soldEmojiSet(env) {
  return new Set(parse(await env.IMG.get("sold_emoji"), []));
}

function parseChannelPage(html, sold = new Set()) {
  const out = [];
  const parts = html.split('<div class="tgme_widget_message_wrap').slice(1);
  for (const p of parts) {
    const id = /data-post="[^"/]+\/(\d+)"/.exec(p)?.[1];
    if (!id) continue;
    const tm = /tgme_widget_message_text[^>]*>([\s\S]*?)<\/div>/.exec(p);
    const text = tm
      ? tm[1]
          // yashirin havola: <a href="URL">so'z</a> -> "so'z URL" (video havolani yo'qotmaslik uchun)
          .replace(/<a\s[^>]*href="(https?:[^"]+)"[^>]*>([\s\S]*?)<\/a>/g, (_, h, t) => {
            const tt = t.replace(/<[^>]+>/g, "").trim();
            return /^(https?:|t\.me|@|#)/i.test(tt) ? t : `${t} ${h}`;
          })
          .replace(/<br\s*\/?>/g, "\n")
          // maxsus emoji: keycap raqam bo'lsa — keyin to'g'ri raqam aniqlanadi
          .replace(/<tg-emoji emoji-id="(\d+)">([\s\S]*?)<\/tg-emoji>/g, (all, id, inner) => {
            if (sold.has(id)) return " SOTILDI ";
            const fb = inner.replace(/<[^>]+>/g, "").trim();
            return keycapDigit(fb) != null ? `\u2063CE${id}|${fb}\u2063` : inner;
          })
          .replace(/<[^>]+>/g, "")
          .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&nbsp;/g, " ").replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n))).replace(/&amp;/g, "&")
      : "";
    const photos = [...p.matchAll(/tgme_widget_message_photo_wrap\s*(\d*)[^"]*"([^>]*)background-image:url\('([^']+)'\)/g)].map((m) => ({
      url: m[3],
      pid: m[1] || null,
      mid: Number(/href="[^"]*\/(\d+)"/.exec(m[2])?.[1]) || null,
    }));
    const dt = /datetime="([^"]+)"/.exec(p)?.[1];
    out.push({ id: Number(id), text, photos, date: dt ? Date.parse(dt) : Date.now() });
  }
  return { posts: out, before: /data-before="(\d+)"/.exec(html)?.[1] };
}

/** Rasmni KV ga saqlash: {url} (kanal sahifasidan) yoki {file_id} (Bot API orqali) */
async function storePhoto(env, ph, key) {
  try {
    let url = ph.url;
    if (ph.file_id) {
      const f = await tg(env, "getFile", { file_id: ph.file_id });
      if (!f.ok) return null;
      url = `https://api.telegram.org/file/bot${env.BOT_TOKEN}/${f.result.file_path}`;
    }
    const r = await fetch(url);
    if (!r.ok) return null;
    let type = r.headers.get("content-type") || "image/jpeg";
    if (!/^image\//.test(type)) type = "image/jpeg";
    const k = `${key}.${type.includes("png") ? "png" : type.includes("webp") ? "webp" : "jpg"}`;
    await env.IMG.put(k, await r.arrayBuffer(), { metadata: { type } });
    return `/api/img/${k}`;
  } catch {
    return null;
  }
}

/**
 * Kanal sahifasidan (cron): post rasmlari almashtirilganini aniqlash.
 * Har bir rasmning doimiy ID si (pid) bo'yicha imzo saqlanadi; o'zgarsa — rasmlar qayta yuklanadi.
 * budget — bitta ishga tushishda nechta mahsulot rasmini yangilash mumkin (so'rovlar limiti uchun).
 */
async function syncScrapedPhotos(env, ch, post, prod, ctx) {
  const photos = (post.photos || []).filter((x) => x.pid).slice(0, 10);
  if (!photos.length) return false;
  const sig = photos.map((x) => x.pid).join(",");
  const k = `phs:${ch}:${post.id}`;
  const old = await env.IMG.get(k);
  if (old === sig) return false;
  if (!old) { await env.IMG.put(k, sig); return false; } // birinchi marta — faqat eslab qolamiz
  if (ctx && ctx.budget <= 0) return false; // keyingi safar
  if (ctx) ctx.budget--;
  const imgs = [];
  for (const [i, ph] of photos.entries()) {
    const u = await storePhoto(env, ph, `tg${ph.mid || post.id}_${i}_${ph.pid}`);
    if (!u) return false; // to'liq yuklanmasa — eski rasmlar qoladi, keyingi safar qayta urinadi
    imgs.push(u);
  }
  const prev = parse(prod.images, []);
  await env.DB.prepare("UPDATE products SET images=? WHERE id=?").bind(JSON.stringify(imgs), prod.id).run();
  await dropImages(env, prev.filter((u) => !imgs.includes(u) && /^\/api\/img\/tg\d+_/.test(u)));
  await env.IMG.put(k, sig);
  return true;
}

/** Webhook orqali (bot kanal admini): tahrirlangan postdagi rasm almashtirilgan bo'lsa — darhol yangilash */
async function syncEditedPhoto(env, ch, msg) {
  const ph = msg.photo?.length ? msg.photo[msg.photo.length - 1] : null;
  if (!ph) return null;
  const k = `phw:${ch}:${msg.message_id}`;
  const known = await env.IMG.get(k);
  if (known === ph.file_unique_id) return null;
  const prod = await env.DB.prepare("SELECT id,name,images FROM products WHERE src=? OR (mgid IS NOT NULL AND mgid=?) ORDER BY id LIMIT 1")
    .bind(`tg:${ch}:${msg.message_id}`, String(msg.media_group_id || "-"))
    .first();
  if (!prod) { await env.IMG.put(k, ph.file_unique_id); return null; }
  const imgs = parse(prod.images, []);
  const pre = `/api/img/tg${msg.message_id}_`;
  let idx = imgs.findIndex((u) => u.startsWith(pre));
  if (idx < 0) {
    // Bu xabarning rasmi ro'yxatda yo'q: faqat rasm haqiqatan almashganini bilsak qo'shamiz
    if (!known) { await env.IMG.put(k, ph.file_unique_id); return null; }
    idx = msg.media_group_id ? imgs.length : 0;
  }
  const u = await storePhoto(env, { file_id: ph.file_id }, `tg${msg.message_id}_0_${ph.file_unique_id}`);
  if (!u) return null;
  const old = imgs[idx];
  if (old === u) { await env.IMG.put(k, ph.file_unique_id); return null; }
  imgs[idx] = u;
  await env.DB.prepare("UPDATE products SET images=? WHERE id=?").bind(JSON.stringify(imgs.slice(0, 10)), prod.id).run();
  if (old && /^\/api\/img\/tg\d+_/.test(old)) await dropImages(env, [old]);
  await env.IMG.put(k, ph.file_unique_id);
  await env.IMG.delete(`phs:${ch}:${msg.message_id}`); // cron imzoni qayta (jim) o'rganadi
  return known ? prod.name : null;
}

async function silentAdminNote(env, text) {
  const { results } = await env.DB.prepare("SELECT tg_id FROM admins").all();
  await Promise.all(results.map((a) => tg(env, "sendMessage", { chat_id: a.tg_id, text, parse_mode: "HTML", disable_notification: true })));
}

/**
 * Bitta kanal postini katalog bilan moslashtirish.
 * post = { id, text, date, photos:[{url}|{file_id}], mgid }
 * Natija: "added" | "updated" | "sold" | "same" | "skip"
 */
/* ---- Kanal postiga "Do'konda ko'rish" tugmasi (to'g'ridan-to'g'ri mahsulotga) ---- */
const POST_BTN = "📅 Muddatli to‘lovga hisoblash";
const BTN_V = 2; // tugma matni o'zgarsa — oshiriladi, eski postlar ham yangilanadi
let BOT_ME = null, BOT_ME_AT = 0;
async function botMe(env) {
  // 5 daqiqada bir yangilaymiz: BotFather'da Mini App yoqilsa, tugmalar o'zi to'g'ridan-to'g'ri ochadigan bo'ladi
  if (!BOT_ME || Date.now() - BOT_ME_AT > 300e3) {
    const r = await tg(env, "getMe", {});
    if (r.ok) (BOT_ME = r.result), (BOT_ME_AT = Date.now());
  }
  return BOT_ME || {};
}
async function ensurePostButton(env, ch, msgId, pid, sold, ctx) {
  const key = `pbtn:${ch}:${msgId}`;
  const me = await botMe(env);
  if (!me.username) return;
  const mode = me.has_main_web_app ? "startapp" : "start";
  const want = sold ? "sold" : `${mode}:${pid}:${BTN_V}`;
  const cur = await env.IMG.get(key);
  if (cur === want || cur === "x") return;
  if (!cur && sold) return; // tugma hech qachon qo'yilmagan sotilgan post — tegmaymiz
  if (ctx) {
    if ((ctx.btn ?? 15) <= 0) return; // bitta sinxronlashda ko'pi bilan 15 ta tahrir
    ctx.btn = (ctx.btn ?? 15) - 1;
  }
  const url = `https://t.me/${me.username}?${mode}=p_${pid}`;
  const markup = { inline_keyboard: sold ? [] : [[{ text: POST_BTN, url }]] };
  const r = await tg(env, "editMessageReplyMarkup", { chat_id: "@" + ch, message_id: msgId, reply_markup: markup });
  const desc = r.description || "";
  if (r.ok || /not modified/i.test(desc)) await env.IMG.put(key, want);
  else if (r.error_code === 400) {
    console.log("post btn", msgId, desc);
    await env.IMG.put(key, "x", { expirationTtl: 7 * 86400 }); // albom va h.k. — bir hafta qayta urinmaymiz
  }
}

async function syncPost(env, ch, post, opts = {}) {
  const r = await syncPost0(env, ch, post, opts);
  if (r !== "skip" || post.text) {
    const p = await env.DB.prepare("SELECT id,active FROM products WHERE src=?").bind(`tg:${ch}:${post.id}`).first();
    if (p) await ensurePostButton(env, ch, post.id, p.id, !p.active, opts.ctx).catch((e) => console.log("post btn", e.message));
  }
  return r;
}

async function syncPost0(env, ch, post, { notify = true, ctx = null } = {}) {
  const src = `tg:${ch}:${post.id}`;
  const d = parsePost(post.text);
  const sold = isSold(post.text);
  const ex = await env.DB.prepare("SELECT id,name,price,active,src_state,images FROM products WHERE src=?").bind(src).first();

  if (ex) {
    // Postga javob orqali "sotildi" qilingan — asl post o'zgarmasa ham sotilgan holicha qoladi
    if (parse(ex.src_state, null)?.[0] === "sold-reply") return "same";
    if (await syncScrapedPhotos(env, ch, post, ex, ctx).catch((e) => (console.log("photo", e.message), false))) {
      if (notify) await silentAdminNote(env, `🖼 Kanal: <b>${esc(ex.name)}</b> rasmi yangilandi (botda ham almashtirildi).`);
      if (ctx) ctx.photos = (ctx.photos || 0) + 1;
    }
    if (!d || !d.price || !d.name) {
      // Post faqat "SOTILDI" deb tahrirlangan bo'lsa
      if (sold && ex.active) {
        await env.DB.prepare("UPDATE products SET active=0, src_state=? WHERE id=?").bind(JSON.stringify(["sold-only"]), ex.id).run();
        await recordProductSale(env, ex.id, "kanal");
        if (notify) await silentAdminNote(env, `✅ Kanal: <b>${esc(ex.name)}</b> — sotildi deb belgilandi va do‘kondan olindi.`);
        return "sold";
      }
      return "skip";
    }
    const state = fingerprint(d, sold);
    if (ex.src_state === state) return "same";
    const prevSold = (() => {
      const s = parse(ex.src_state, null);
      return Array.isArray(s) ? s[s.length - 1] === true || s[0] === "sold-only" : false;
    })();
    const active = sold ? 0 : prevSold ? 1 : ex.active;
    const cat = await categoryId(env, d.category);
    await env.DB.prepare("UPDATE products SET category_id=?,name=?,price=?,description=?,specs=?,mem=?,color=?,cond=?,is_new=?,active=?,src_state=? WHERE id=?")
      .bind(cat, d.name, d.price, d.description, JSON.stringify(d.specs), d.mem || null, d.color || null, d.cond || null, d.is_new, active, state, ex.id)
      .run();
    if (sold && !prevSold) await recordProductSale(env, ex.id, "kanal");
    else if (!sold && prevSold) await undoProductSale(env, ex.id);
    if (notify) {
      if (sold && ex.active) await silentAdminNote(env, `✅ Kanal: <b>${esc(d.name)}</b> — sotildi deb belgilandi va do‘kondan olindi.`);
      else if (ex.price !== d.price) await silentAdminNote(env, `🔄 Kanal: <b>${esc(d.name)}</b> narxi ${usd(ex.price)} → <b>${usd(d.price)}</b> (botda yangilandi).`);
    }
    return sold ? "sold" : "updated";
  }

  if (!d || !d.price || !d.name || sold) return "skip";
  if (!post.photos?.length && !post.mgid) return "skip";
  // Webhook orqali (albom) qo'shilgan post sahifadan boshqa id bilan kelsa — dublikat yaratmaymiz
  const twin = await env.DB.prepare("SELECT id FROM products WHERE src LIKE ? AND mgid IS NOT NULL AND name=? AND price=? AND ABS(created_at-?) < 21600000")
    .bind(`tg:${ch}:%`, d.name, d.price, post.date)
    .first();
  if (twin) return "same";
  // Qayta joylangan e'lonni tekshirish (rasmlarni yuklashdan oldin)
  const rep = await findRepost(env, ch, d, src);
  if (rep && Number(rep.src.split(":")[2]) > post.id) return "same"; // bu — eski e'lon, telefon allaqachon yangi postda

  const images = [];
  for (const [i, ph] of post.photos.slice(0, 6).entries()) {
    const u = await storePhoto(env, ph, ph.pid ? `tg${ph.mid || post.id}_${i}_${ph.pid}` : `tg${post.id}_${i}`);
    if (u) images.push(u);
  }
  if (post.photos.some((x) => x.pid)) await env.IMG.put(`phs:${ch}:${post.id}`, post.photos.filter((x) => x.pid).slice(0, 10).map((x) => x.pid).join(","));
  if (post.mgid) {
    const { results } = await env.DB.prepare("SELECT url FROM pending_media WHERE mgid=? ORDER BY ts").bind(post.mgid).all();
    images.push(...results.map((r) => r.url));
    await env.DB.prepare("DELETE FROM pending_media WHERE mgid=?").bind(post.mgid).run();
  }
  if (!images.length && !post.mgid) return "skip";
  const cat = await categoryId(env, d.category);
  // Qayta joylangan e'lon: o'sha telefon (nomi, xotirasi, batareyasi, regioni, sikli bir xil) do'konda bor bo'lsa —
  // yangi tovar qo'shmaymiz, eskisini yangi postga ko'chiramiz (narx/rasm yangilanadi, "Yangi" belgisi qo'yilmaydi)
  if (rep) {
    await env.DB.prepare("UPDATE products SET category_id=?,name=?,price=?,description=?,specs=?,mem=?,color=?,cond=?,is_new=?,images=?,active=1,sort=?,src=?,src_state=?,mgid=? WHERE id=?")
      .bind(cat, d.name, d.price, d.description, JSON.stringify(d.specs), d.mem || null, d.color || null, d.cond || null, d.is_new, JSON.stringify(images.slice(0, 10)), -post.id, src, fingerprint(d, false), post.mgid || null, rep.id)
      .run();
    const oldMid = Number(rep.src.split(":")[2]);
    // eski postdagi tugmani olib tashlaymiz — mijoz yangi postdan ochadi
    await ensurePostButton(env, ch, oldMid, rep.id, true).catch(() => {});
    if (notify) await silentAdminNote(env, `♻️ Kanal: <b>${esc(d.name)}</b>${d.mem ? " · " + esc(d.mem) : ""} qayta joylandi — yangi tovar qo‘shilmadi, mavjudi yangilandi${rep.price !== d.price ? ` (narx ${usd(rep.price)} → <b>${usd(d.price)}</b>)` : ""}.`);
    return "updated";
  }
  await env.DB.prepare(
    "INSERT INTO products(category_id,name,price,old_price,description,specs,mem,color,cond,tag,hl,images,glow,hit,is_new,active,sort,created_at,src,src_state,mgid) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)"
  )
    .bind(cat, d.name, d.price, null, d.description, JSON.stringify(d.specs), d.mem || null, d.color || null, d.cond || null, null, "[]", JSON.stringify(images.slice(0, 10)), null, 0, d.is_new, 1, -post.id, post.date, src, fingerprint(d, false), post.mgid || null)
    .run();
  if (notify) await silentAdminNote(env, `🆕 Kanal: <b>${esc(d.name)}</b>${d.mem ? " · " + esc(d.mem) : ""} — ${usd(d.price)} do‘konga qo‘shildi.`);
  return "added";
}

/** Shu telefonning avvalgi e'loni (qayta joylanganmi?) */
async function findRepost(env, ch, d, src) {
  const sp = d.specs || {};
  if (d.is_new || !sp["Batareya"]) return null; // yangi (ochilmagan) telefonlar bir xil bo'lishi mumkin — birlashtirmaymiz
  const { results } = await env.DB.prepare("SELECT id,src,specs,price,active,src_state FROM products WHERE name=? AND IFNULL(mem,'')=? AND src LIKE ? AND src<>?")
    .bind(d.name, d.mem || "", `tg:${ch}:%`, src)
    .all();
  return (
    results.find((c) => {
      const s = parse(c.specs, {});
      const st = parse(c.src_state, null);
      const gone = Array.isArray(st) && (st[0] === "deleted" || st[st.length - 1] === true || st[0] === "sold-only" || st[0] === "sold-reply");
      if (!c.active && !(Array.isArray(st) && st[0] === "deleted")) return false; // sotilgan telefon — boshqa nusxa
      if (gone && st[0] !== "deleted") return false;
      if (s["Batareya"] !== sp["Batareya"]) return false;
      if ((s["Region / SIM"] || "").toLowerCase() !== (sp["Region / SIM"] || "").toLowerCase()) return false;
      if (s["Zaryad sikli"] && sp["Zaryad sikli"] && s["Zaryad sikli"] !== sp["Zaryad sikli"]) return false;
      return true;
    }) || null
  );
}

/** Albomning izohsiz qo'shimcha rasmi (webhook orqali) */
async function attachAlbumPhoto(env, post) {
  const u = await storePhoto(env, post.photos[0], `tg${post.id}_0`);
  if (!u) return;
  const p = await env.DB.prepare("SELECT id,images FROM products WHERE mgid=?").bind(post.mgid).first();
  if (p) {
    const imgs = parse(p.images, []);
    if (imgs.length < 10 && !imgs.includes(u)) await env.DB.prepare("UPDATE products SET images=? WHERE id=?").bind(JSON.stringify([...imgs, u]), p.id).run();
  } else {
    await env.DB.prepare("INSERT INTO pending_media(mgid,url,ts) VALUES(?,?,?)").bind(post.mgid, u, Date.now()).run();
  }
}

/** Bot API: matn ichidagi yashirin havolalarni (text_link) matnga qo'shish */
function withLinks(text, ents, sold = new Set()) {
  let t = String(text || "");
  const links = (ents || []).filter((e) => (e.type === "text_link" && e.url) || (e.type === "custom_emoji" && e.custom_emoji_id)).sort((a, b) => b.offset - a.offset);
  for (const e of links) {
    const end = e.offset + e.length;
    if (e.type === "custom_emoji") {
      const fb = t.slice(e.offset, end);
      if (sold.has(e.custom_emoji_id)) {
        t = t.slice(0, e.offset) + " SOTILDI " + t.slice(end);
        continue;
      }
      if (keycapDigit(fb) != null) t = t.slice(0, e.offset) + `\u2063CE${e.custom_emoji_id}|${fb}\u2063` + t.slice(end);
    } else t = t.slice(0, end) + " " + e.url + t.slice(end);
  }
  return t;
}

async function handleChannelPost(env, msg, edited = false) {
  const S = await getSettings(env);
  const ch = chName(S);
  if (!ch || (msg.chat?.username || "").toLowerCase() !== ch.toLowerCase()) return;
  if (edited && msg.photo?.length) {
    const nm = await syncEditedPhoto(env, ch, msg).catch((e) => (console.log("photo", e.message), null));
    if (nm) await silentAdminNote(env, `🖼 Kanal: <b>${esc(nm)}</b> rasmi yangilandi (botda ham almashtirildi).`);
  }
  // Postga javob (reply) qilib "SOTILDI" yozilsa — o'sha post tovari sotildi
  const soldSet = await soldEmojiSet(env);
  const ownText = withLinks(msg.caption || msg.text || "", msg.caption_entities || msg.entities, soldSet);
  if (!edited && msg.reply_to_message && isSold(ownText) && !parsePost(ownText)?.price) {
    const src = `tg:${ch}:${msg.reply_to_message.message_id}`;
    const p = await env.DB.prepare("SELECT id,name,active FROM products WHERE src=?").bind(src).first();
    if (p && p.active) {
      await env.DB.prepare("UPDATE products SET active=0, src_state=? WHERE id=?").bind(JSON.stringify(["sold-reply"]), p.id).run();
      await recordProductSale(env, p.id, "kanal");
      await ensurePostButton(env, ch, msg.reply_to_message.message_id, p.id, true).catch(() => {});
      await silentAdminNote(env, `✅ Kanal: <b>${esc(p.name)}</b> — sotildi deb belgilandi va do‘kondan olindi.`);
    }
    return;
  }
  const photo = msg.photo?.length ? [{ file_id: msg.photo[msg.photo.length - 1].file_id }] : [];
  const post = { id: msg.message_id, text: await fixEmojiText(env, ownText), date: (msg.date || Date.now() / 1e3) * 1e3, photos: photo, mgid: msg.media_group_id || null };
  if (!post.text.trim()) {
    if (post.mgid && photo.length && !edited) await attachAlbumPhoto(env, post);
    return;
  }
  await syncPost(env, ch, post, { ctx: { btn: 2 } });
}

/** Kanal sahifasini o'qib, katalogni yangilash (cron va admin tugmasi) */
async function syncChannel(env, pages = 2, { notify = true } = {}) {
  const S = await getSettings(env);
  const ch = chName(S);
  if (!/^\w{4,}$/.test(ch)) throw new Error("Kanal username noto‘g‘ri");
  const posts = [];
  const soldSet = await soldEmojiSet(env);
  let url = `https://t.me/s/${ch}`, okPages = 0;
  for (let i = 0; i < Math.min(5, pages); i++) {
    const r = await fetch(url, { headers: { "user-agent": "Mozilla/5.0 (compatible; ShopSync/1.0)" } });
    if (!r.ok) break;
    const { posts: ps, before } = parseChannelPage(await r.text(), soldSet);
    for (const p of ps) p.text = await fixEmojiText(env, p.text);
    posts.push(...ps);
    okPages++;
    if (!before) break;
    url = `https://t.me/s/${ch}?before=${before}`;
  }
  const res = { added: 0, updated: 0, sold: 0, removed: 0, same: 0, scanned: posts.length };
  const ctx = { budget: 3 };
  for (const p of posts.sort((a, b) => a.id - b.id)) {
    const r = await syncPost(env, ch, p, { notify, ctx });
    if (res[r] !== undefined) res[r]++;
  }
  // Kanaldan o'chirilgan postlar -> sotuvdan olinadi (faqat o'qilgan oraliq ichida)
  if (okPages && posts.length >= 5) {
    const ids = new Set(posts.map((p) => p.id));
    const lo = Math.min(...ids), hi = Math.max(...ids);
    const { results } = await env.DB.prepare("SELECT id,name,src,mgid FROM products WHERE active=1 AND src LIKE ?").bind(`tg:${ch}:%`).all();
    for (const pr of results) {
      const pid = Number(pr.src.split(":")[2]);
      if (!pr.mgid && pid >= lo && pid <= hi && !ids.has(pid)) {
        await env.DB.prepare("UPDATE products SET active=0, src_state=? WHERE id=?").bind(JSON.stringify(["deleted"]), pr.id).run();
        res.removed++;
        if (notify) await silentAdminNote(env, `🗑 Kanal: <b>${esc(pr.name)}</b> posti o‘chirildi — do‘kondan olindi.`);
      }
    }
    // O'qilgan oraliqdan tashqaridagi (eski) postlar: har safar bir nechtasini alohida tekshiramiz
    const lo2 = lo;
    const old = results.filter((pr) => Number(pr.src.split(":")[2]) < lo2);
    if (old.length) {
      const cur = Number(await env.IMG.get("chk_cursor")) || 0;
      const batch = Array.from({ length: Math.min(6, old.length) }, (_, i) => old[(cur + i) % old.length]);
      await env.IMG.put("chk_cursor", String((cur + batch.length) % old.length));
      for (const pr of batch) {
        const mid = Number(pr.src.split(":")[2]);
        const r = await fetch(`https://t.me/${ch}/${mid}?embed=1&mode=tme`, { headers: { "user-agent": "Mozilla/5.0 (compatible; ShopSync/1.0)" } }).catch(() => null);
        if (!r || !r.ok) continue;
        const h = await r.text();
        if (/tgme_widget_message_error/.test(h) && !h.includes(`data-post="${ch}/${mid}"`)) {
          await env.DB.prepare("UPDATE products SET active=0, src_state=? WHERE id=?").bind(JSON.stringify(["deleted"]), pr.id).run();
          res.removed++;
          if (notify) await silentAdminNote(env, `🗑 Kanal: <b>${esc(pr.name)}</b> posti o‘chirildi — do‘kondan olindi.`);
        }
      }
    }
  }
  await env.DB.prepare("INSERT INTO settings(key,value) VALUES('last_sync',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value")
    .bind(JSON.stringify({ at: Date.now(), ...res, photos: ctx.photos || 0 }))
    .run();
  return res;
}

/* ---------------- Mijozlar (ro'yxatdan o'tish) ---------------- */
let custReady = null;
const ensureCustomers = (env) =>
  (custReady ||= env.DB.prepare(
    "CREATE TABLE IF NOT EXISTS customers(tg_id INTEGER PRIMARY KEY, name TEXT, phone TEXT, username TEXT, lang TEXT, verified INTEGER DEFAULT 0, created_at INTEGER, updated_at INTEGER)"
  ).run().catch((e) => { custReady = null; throw e; }));
const normPhone = (v) => {
  let d = String(v || "").replace(/\D/g, "");
  if (d.length === 9) d = "998" + d;
  return d ? "+" + d : "";
};
const phoneView = (p) => {
  const d = String(p || "").replace(/\D/g, "");
  const m = /^998(\d{2})(\d{3})(\d{2})(\d{2})$/.exec(d);
  return m ? `+998 ${m[1]} ${m[2]} ${m[3]} ${m[4]}` : p;
};
async function getCustomer(env, id) {
  if (!id) return null;
  await ensureCustomers(env);
  const c = await env.DB.prepare("SELECT tg_id,name,phone,verified,created_at FROM customers WHERE tg_id=?").bind(id).first();
  return c?.name && c?.phone ? { ...c, phone_view: phoneView(c.phone) } : null;
}
async function saveCustomer(env, user, { name, phone, lang, verified }) {
  await ensureCustomers(env);
  const now = Date.now();
  await env.DB.prepare(
    `INSERT INTO customers(tg_id,name,phone,username,lang,verified,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?)
     ON CONFLICT(tg_id) DO UPDATE SET name=COALESCE(excluded.name,name), phone=excluded.phone, username=excluded.username,
       lang=COALESCE(excluded.lang,lang), verified=CASE WHEN excluded.phone=phone AND verified=1 THEN 1 ELSE excluded.verified END, updated_at=excluded.updated_at`
  ).bind(user.id, name || null, phone, user.username || null, lang || null, verified ? 1 : 0, now, now).run();
}

/* ---------------- Sotuvlar jurnali ---------------- */
let salesReady = null;
const ensureSales = (env) =>
  (salesReady ||= env.DB.batch([
    env.DB.prepare("CREATE TABLE IF NOT EXISTS sales(id INTEGER PRIMARY KEY AUTOINCREMENT, product_id INTEGER, order_id INTEGER, name TEXT, mem TEXT, cat TEXT, price REAL, pay TEXT, term INTEGER, markup REAL DEFAULT 0, src TEXT, at INTEGER)"),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS sales_at ON sales(at)"),
  ]).catch((e) => { salesReady = null; throw e; }));

/** Mahsulot sotildi (kanal yoki admin) — bot orqali sotuv bo'lsa takrorlanmaydi */
async function recordProductSale(env, productId, src) {
  await ensureSales(env);
  if (await env.DB.prepare("SELECT id FROM sales WHERE product_id=?").bind(productId).first()) return;
  const p = await env.DB.prepare("SELECT p.id,p.name,p.mem,p.price,c.name cat FROM products p LEFT JOIN categories c ON c.id=p.category_id WHERE p.id=?").bind(productId).first();
  if (!p) return;
  await env.DB.prepare("INSERT INTO sales(product_id,name,mem,cat,price,pay,src,at) VALUES(?,?,?,?,?,?,?,?)")
    .bind(p.id, p.name, p.mem, p.cat || "Boshqa", p.price, "cash", src, Date.now()).run();
}
async function undoProductSale(env, productId) {
  await ensureSales(env);
  await env.DB.prepare("DELETE FROM sales WHERE product_id=? AND order_id IS NULL").bind(productId).run();
}
/** Buyurtma "Bajarildi" bo'lsa — sotuv yoziladi, boshqa holatga qaytsa — o'chiriladi */
async function syncOrderSale(env, o) {
  await ensureSales(env);
  if ((o.kind || "order") !== "order") return;
  await env.DB.prepare("DELETE FROM sales WHERE order_id=?").bind(o.id).run();
  if (o.status !== "done") return;
  const it = parse(o.items, [])[0];
  if (!it) return;
  if (it.id) await env.DB.prepare("DELETE FROM sales WHERE product_id=? AND order_id IS NULL").bind(it.id).run();
  const markup = o.pay === "installment" ? Math.max(0, o.total - it.price) : 0;
  await env.DB.prepare("INSERT INTO sales(product_id,order_id,name,mem,cat,price,pay,term,markup,src,at) VALUES(?,?,?,?,?,?,?,?,?,?,?)")
    .bind(it.id || null, o.id, it.name, it.mem || null, it.cat || "Boshqa", it.price, o.pay, o.term || null, markup, "bot", Date.now()).run();
}

/* ---------------- Analitika ---------------- */
const MONTHS = ["Yan", "Fev", "Mar", "Apr", "May", "Iyn", "Iyl", "Avg", "Sen", "Okt", "Noy", "Dek"];
const WD = ["Du", "Se", "Ch", "Pa", "Ju", "Sh", "Ya"];
function periodRange(period, off, now) {
  const L = new Date(now + TZ);
  const y = L.getUTCFullYear(), mo = L.getUTCMonth(), d = L.getUTCDate();
  const at = (Y, M, D) => Date.UTC(Y, M, D) - TZ;
  if (period === "day") {
    const s = at(y, mo, d - off);
    return { start: s, end: s + 864e5, buckets: Array.from({ length: 24 }, (_, h) => ({ s: s + h * 36e5, e: s + (h + 1) * 36e5, label: String(h).padStart(2, "0") })) };
  }
  if (period === "week") {
    const dow = (L.getUTCDay() + 6) % 7;
    const s = at(y, mo, d - dow - 7 * off);
    return { start: s, end: s + 7 * 864e5, buckets: WD.map((w, i) => ({ s: s + i * 864e5, e: s + (i + 1) * 864e5, label: w })) };
  }
  if (period === "year") {
    const Y = y - off;
    return { start: at(Y, 0, 1), end: at(Y + 1, 0, 1), buckets: MONTHS.map((m, i) => ({ s: at(Y, i, 1), e: at(Y, i + 1, 1), label: m })) };
  }
  const s = at(y, mo - off, 1), e = at(y, mo - off + 1, 1);
  const n = Math.round((e - s) / 864e5);
  return { start: s, end: e, buckets: Array.from({ length: n }, (_, i) => ({ s: s + i * 864e5, e: s + (i + 1) * 864e5, label: String(i + 1) })) };
}
function periodLabel(period, start) {
  const L = new Date(start + TZ);
  const dd = (t) => { const x = new Date(t + TZ); return `${String(x.getUTCDate()).padStart(2, "0")}.${String(x.getUTCMonth() + 1).padStart(2, "0")}`; };
  if (period === "day") return `${dd(start)}.${L.getUTCFullYear()}`;
  if (period === "week") return `${dd(start)} – ${dd(start + 6 * 864e5)}`;
  if (period === "year") return String(L.getUTCFullYear());
  return `${["Yanvar", "Fevral", "Mart", "Aprel", "May", "Iyun", "Iyul", "Avgust", "Sentabr", "Oktabr", "Noyabr", "Dekabr"][L.getUTCMonth()]} ${L.getUTCFullYear()}`;
}
const brandOf = (name, cat) => {
  const n = String(name || "").toLowerCase();
  if (/iphone|ipad|airpods|apple|macbook|watch/.test(n)) return /iphone/.test(n) ? "iPhone" : "Apple boshqa";
  for (const b of ["Samsung", "Honor", "Xiaomi", "Redmi", "Poco", "Huawei", "Google", "Vivo", "Oppo", "Realme", "Tecno", "Infinix"]) if (n.includes(b.toLowerCase())) return b;
  return cat || "Boshqa";
};
function sumSales(rows) {
  const revenue = rows.reduce((s, r) => s + r.price, 0);
  const markup = rows.reduce((s, r) => s + (r.markup || 0), 0);
  return { sold: rows.length, revenue, markup, avg: rows.length ? revenue / rows.length : 0 };
}
/* ---------------- Trafik: mini-app kirishlari va bot foydalanuvchilari ---------------- */
let trafficReady = null;
const ensureTraffic = (env) =>
  (trafficReady ||= env.DB.batch([
    env.DB.prepare("CREATE TABLE IF NOT EXISTS visits(day TEXT, tg_id INTEGER, opens INTEGER DEFAULT 1, first_at INTEGER, last_at INTEGER, PRIMARY KEY(day, tg_id))"),
    env.DB.prepare("CREATE TABLE IF NOT EXISTS bot_users(tg_id INTEGER PRIMARY KEY, first_at INTEGER, last_at INTEGER, msgs INTEGER DEFAULT 0)"),
  ]).catch((e) => { trafficReady = null; throw e; }));
const dayKey = (ts) => new Date(ts + TZ).toISOString().slice(0, 10);
async function isAdminId(env, id) {
  return !!(await env.DB.prepare("SELECT 1 FROM admins WHERE tg_id=?").bind(id).first());
}
async function trackVisit(env, user) {
  if (!user?.id || (await isAdminId(env, user.id))) return;
  await ensureTraffic(env);
  const now = Date.now();
  await env.DB.prepare("INSERT INTO visits(day,tg_id,opens,first_at,last_at) VALUES(?,?,1,?,?) ON CONFLICT(day,tg_id) DO UPDATE SET opens=opens+1,last_at=excluded.last_at")
    .bind(dayKey(now), user.id, now, now).run();
}
async function trackBotUser(env, user) {
  if (!user?.id || user.is_bot || (await isAdminId(env, user.id))) return;
  await ensureTraffic(env);
  const now = Date.now();
  await env.DB.prepare("INSERT INTO bot_users(tg_id,first_at,last_at,msgs) VALUES(?,?,?,1) ON CONFLICT(tg_id) DO UPDATE SET last_at=excluded.last_at,msgs=msgs+1")
    .bind(user.id, now, now).run();
}
async function traffic(env) {
  await ensureTraffic(env);
  const now = Date.now();
  const today = dayKey(now), d = (n) => dayKey(now - n * 864e5);
  const startOfToday = Date.parse(today + "T00:00:00Z") - TZ;
  const q = (sql, ...b) => env.DB.prepare(sql).bind(...b).first();
  const [daily, u1, u7, u30, uAll, new7, new30, bAll, bToday, b7, bNew1, bNew7, bNew30] = await Promise.all([
    env.DB.prepare("SELECT day, COUNT(*) u, SUM(opens) o FROM visits WHERE day>=? GROUP BY day").bind(d(29)).all(),
    q("SELECT COUNT(*) c FROM visits WHERE day=?", today),
    q("SELECT COUNT(DISTINCT tg_id) c FROM visits WHERE day>=?", d(6)),
    q("SELECT COUNT(DISTINCT tg_id) c FROM visits WHERE day>=?", d(29)),
    q("SELECT COUNT(DISTINCT tg_id) c FROM visits"),
    q("SELECT COUNT(*) c FROM (SELECT tg_id, MIN(day) f FROM visits GROUP BY tg_id) WHERE f>=?", d(6)),
    q("SELECT COUNT(*) c FROM (SELECT tg_id, MIN(day) f FROM visits GROUP BY tg_id) WHERE f>=?", d(29)),
    q("SELECT COUNT(*) c FROM bot_users"),
    q("SELECT COUNT(*) c FROM bot_users WHERE last_at>=?", startOfToday),
    q("SELECT COUNT(*) c FROM bot_users WHERE last_at>=?", startOfToday - 6 * 864e5),
    q("SELECT COUNT(*) c FROM bot_users WHERE first_at>=?", startOfToday),
    q("SELECT COUNT(*) c FROM bot_users WHERE first_at>=?", startOfToday - 6 * 864e5),
    q("SELECT COUNT(*) c FROM bot_users WHERE first_at>=?", startOfToday - 29 * 864e5),
  ]);
  const map = Object.fromEntries(daily.results.map((r) => [r.day, r]));
  const series = [];
  for (let i = 13; i >= 0; i--) {
    const k = d(i);
    series.push({ day: k, users: map[k]?.u || 0, opens: map[k]?.o || 0 });
  }
  const yesterday = map[d(1)]?.u || 0;
  return {
    app: { today: u1.c, yesterday, week: u7.c, month: u30.c, total: uAll.c, new7: new7.c, new30: new30.c, opensToday: map[today]?.o || 0 },
    bot: { total: bAll.c, activeToday: bToday.c, active7: b7.c, newToday: bNew1.c, new7: bNew7.c, new30: bNew30.c },
    series,
    since: (await q("SELECT MIN(first_at) t FROM visits"))?.t || null,
  };
}

async function analytics(env, period, off) {
  await ensureSales(env);
  if (!["day", "week", "month", "year"].includes(period)) period = "month";
  off = Math.max(0, Math.min(60, Math.round(num(off))));
  const now = Date.now();
  const R = periodRange(period, off, now), P = periodRange(period, off + 1, now);
  const [{ results: sales }, { results: orders }, { results: stock }] = await Promise.all([
    env.DB.prepare("SELECT * FROM sales WHERE at>=? AND at<? ORDER BY at DESC").bind(P.start, R.end).all(),
    env.DB.prepare("SELECT id,created_at,status,kind,pay,tg_id,phone FROM orders WHERE created_at>=? AND created_at<?").bind(P.start, R.end).all(),
    env.DB.prepare("SELECT p.name,p.mem,p.price,p.created_at,c.name cat FROM products p LEFT JOIN categories c ON c.id=p.category_id WHERE p.active=1").all(),
  ]);
  // Joriy davr hali tugamagan bo'lsa — o'tgan davrning xuddi shu qismi bilan solishtiriladi
  const pEnd = off === 0 ? Math.min(R.start, P.start + (now - R.start)) : R.start;
  const cur = sales.filter((s) => s.at >= R.start), prev = sales.filter((s) => s.at < pEnd && s.at >= P.start);
  const oc = orders.filter((o) => o.created_at >= R.start), op = orders.filter((o) => o.created_at < pEnd);
  const ordStats = (list) => {
    const ord = list.filter((o) => (o.kind || "order") === "order");
    return {
      orders: ord.length,
      done: ord.filter((o) => o.status === "done").length,
      cancelled: ord.filter((o) => o.status === "cancelled").length,
      open: ord.filter((o) => o.status === "new" || o.status === "confirmed").length,
      tradein: list.length - ord.length,
      customers: new Set(ord.map((o) => o.tg_id || o.phone)).size,
    };
  };
  const series = R.buckets.map((b) => {
    const rows = cur.filter((s) => s.at >= b.s && s.at < b.e);
    return { label: b.label, sold: rows.length, revenue: rows.reduce((a, r) => a + r.price, 0), future: b.s > now };
  });
  const group = (keyFn) => {
    const m = {};
    for (const s of cur) {
      const k = keyFn(s);
      if (!k) continue;
      const g = (m[k] ||= { name: k, qty: 0, revenue: 0, mems: {} });
      g.qty++; g.revenue += s.price;
      if (s.mem) g.mems[s.mem] = (g.mems[s.mem] || 0) + 1;
    }
    return Object.values(m).sort((a, b) => b.qty - a.qty || b.revenue - a.revenue);
  };
  const terms = {};
  for (const s of cur) if (s.pay === "installment") terms[s.term] = (terms[s.term] || 0) + 1;
  const prevModels = {};
  for (const s of prev) prevModels[s.name] = (prevModels[s.name] || 0) + 1;
  const models = group((s) => s.name).map((g) => ({ ...g, avg: g.revenue / g.qty, prev: prevModels[g.name] || 0 }));
  return {
    period, off, label: periodLabel(period, R.start), start: R.start, end: R.end, partial: off === 0,
    kpi: { ...sumSales(cur), ...ordStats(oc) },
    prev: { ...sumSales(prev), ...ordStats(op) },
    series,
    models,
    brands: group((s) => brandOf(s.name, s.cat)),
    memory: group((s) => s.mem || null),
    pay: { cash: cur.filter((s) => s.pay !== "installment").length, installment: cur.filter((s) => s.pay === "installment").length, terms },
    source: { bot: cur.filter((s) => s.src === "bot").length, channel: cur.filter((s) => s.src === "kanal").length, admin: cur.filter((s) => s.src === "admin").length },
    recent: cur.slice(0, 40).map((s) => ({ id: s.id, at: s.at, name: s.name, mem: s.mem, price: s.price, pay: s.pay, term: s.term, src: s.src, order_id: s.order_id })),
    stock: { count: stock.length, value: stock.reduce((a, p) => a + p.price, 0), oldest: stock.length ? Math.round((now - Math.min(...stock.map((p) => p.created_at || now))) / 864e5) : 0 },
  };
}

/* ---------------- Statistika ---------------- */
function computeStats(rows, days, now) {
  const live = rows.filter((o) => o.status !== "cancelled" && (o.kind || "order") === "order");
  const revenue = live.reduce((s, o) => s + o.total, 0);
  const byDay = {};
  for (let i = days - 1; i >= 0; i--) byDay[new Date(now - i * 864e5 + TZ).toISOString().slice(0, 10)] = { orders: 0, revenue: 0 };
  const prod = {}, cat = {}, status = { new: 0, confirmed: 0, done: 0, cancelled: 0 };
  let inst = 0, tradein = 0;
  const people = new Set();
  for (const o of rows) {
    if ((o.kind || "order") === "tradein") tradein++;
    else status[o.status] = (status[o.status] || 0) + 1;
  }
  for (const o of live) {
    const d = new Date(o.created_at + TZ).toISOString().slice(0, 10);
    if (byDay[d]) {
      byDay[d].orders++;
      byDay[d].revenue += o.total;
    }
    if (o.pay === "installment") inst++;
    people.add(o.tg_id || o.phone);
    for (const it of parse(o.items, [])) {
      const p = (prod[it.id] ||= { id: it.id, name: it.name, qty: 0, revenue: 0 });
      p.qty += it.qty || 1;
      p.revenue += (it.qty || 1) * it.price;
      const c = (cat[it.cat || "Boshqa"] ||= { name: it.cat || "Boshqa", qty: 0, revenue: 0 });
      c.qty += it.qty || 1;
      c.revenue += (it.qty || 1) * it.price;
    }
  }
  return {
    days,
    orders: live.length,
    revenue,
    avg: live.length ? revenue / live.length : 0,
    installment: inst,
    cash: live.length - inst,
    tradein,
    customers: people.size,
    status,
    byDay: Object.entries(byDay).map(([date, v]) => ({ date, ...v })),
    topProducts: Object.values(prod).sort((a, b) => b.qty - a.qty || b.revenue - a.revenue).slice(0, 8),
    categories: Object.values(cat).sort((a, b) => b.revenue - a.revenue),
  };
}

async function stats(env, days) {
  const now = Date.now(), D = days * 864e5;
  const { results } = await env.DB.prepare("SELECT * FROM orders WHERE created_at>=? ORDER BY created_at").bind(now - 2 * D).all();
  const cur = computeStats(results.filter((o) => o.created_at >= now - D), days, now);
  const prev = computeStats(results.filter((o) => o.created_at < now - D), days, now - D);
  return { ...cur, prev: { orders: prev.orders, revenue: prev.revenue, avg: prev.avg, customers: prev.customers } };
}

async function weeklyReport(env) {
  const S = await getSettings(env);
  const now = Date.now(), W = 7 * 864e5;
  const { results } = await env.DB.prepare("SELECT * FROM orders WHERE created_at>=?").bind(now - 2 * W).all();
  const cur = computeStats(results.filter((o) => o.created_at >= now - W), 7, now);
  const prev = computeStats(results.filter((o) => o.created_at < now - W), 7, now - W);
  const delta = (a, b) => (b ? `${a >= b ? "📈 +" : "📉 "}${Math.round(((a - b) / b) * 100)}%` : a ? "🆕" : "—");
  const fmtD = (t) => new Date(t + TZ).toISOString().slice(5, 10).split("-").reverse().join(".");
  const { results: [pc] } = await env.DB.prepare("SELECT COUNT(*) c FROM products WHERE active=1").all();
  let t = `📊 <b>${esc(bold(S.shop_name))} — haftalik hisobot</b>\n🗓 ${fmtD(now - W)} – ${fmtD(now)}\n\n` +
    `🧾 Buyurtmalar: <b>${cur.orders}</b> (${delta(cur.orders, prev.orders)})\n` +
    `💰 Tushum: <b>${usd(cur.revenue)}</b> (${delta(cur.revenue, prev.revenue)})\n` +
    `🧮 O‘rtacha chek: <b>${usd(cur.avg)}</b>\n` +
    `👥 Mijozlar: <b>${cur.customers}</b>\n` +
    `💳 Muddatli: <b>${cur.installment}</b> · 💵 Naqd: <b>${cur.cash}</b>\n` +
    `🔄 Trade-in so‘rovlari: <b>${cur.tradein}</b>\n` +
    `❌ Bekor: ${cur.status.cancelled || 0} · 🆕 Ko‘rilmagan: ${cur.status.new || 0}\n`;
  if (cur.topProducts.length)
    t += `\n🏆 <b>Eng ko‘p sotilgan</b>\n` + cur.topProducts.slice(0, 5).map((p, i) => `${i + 1}. ${esc(p.name)} — ${p.qty} ta (${usd(p.revenue)})`).join("\n") + "\n";
  t += `\n📦 Sotuvdagi mahsulotlar: ${pc.c}`;
  return t;
}

/* ---------------- Admin sessiyasi ---------------- */
const signKey = (env) => sha(`${env.ADMIN_PASSWORD}:${env.BOT_TOKEN}:session:v2`);
async function makeToken(env, tgId) {
  const body = b64u(JSON.stringify({ exp: Date.now() + 14 * 864e5, tg: tgId }));
  return `${body}.${hex(await hmac(await signKey(env), body))}`;
}
async function adminOf(env, req) {
  const t = (req.headers.get("authorization") || "").replace(/^Bearer /, "");
  const [body, sig] = t.split(".");
  if (!body || !sig || !env.ADMIN_PASSWORD) return null;
  if (!safeEq(hex(await hmac(await signKey(env), body)), sig)) return null;
  const p = parse(unb64u(body), null);
  if (!p || !(p.exp > Date.now()) || !p.tg) return null;
  // Ro'yxatdan o'chirilgan admin darhol kirish huquqini yo'qotadi
  const a = await env.DB.prepare("SELECT 1 FROM admins WHERE tg_id=?").bind(p.tg).first();
  return a ? p : null;
}
async function rateLimited(env, key, max = 6, win = 9e5) {
  const r = await env.DB.prepare("SELECT n,ts FROM attempts WHERE k=?").bind(key).first();
  return !!(r && r.n >= max && Date.now() - r.ts < win);
}
async function bump(env, key, ok, win = 9e5) {
  if (ok) return env.DB.prepare("DELETE FROM attempts WHERE k=?").bind(key).run();
  const r = await env.DB.prepare("SELECT n,ts FROM attempts WHERE k=?").bind(key).first();
  const now = Date.now();
  const n = r && now - r.ts < win ? r.n + 1 : 1;
  const ts = r && now - r.ts < win ? r.ts : now;
  return env.DB.prepare("INSERT INTO attempts(k,n,ts) VALUES(?,?,?) ON CONFLICT(k) DO UPDATE SET n=?,ts=?").bind(key, n, ts, n, ts).run();
}
const passOk = (env, p) => !!env.ADMIN_PASSWORD && safeEq(String(p || ""), env.ADMIN_PASSWORD);
const allowedAdminId = (env, id) => !env.ADMIN_IDS || env.ADMIN_IDS.split(",").map((x) => x.trim()).includes(String(id));
async function registerAdmin(env, user) {
  if (!user?.id) return;
  const name = [user.first_name, user.last_name].filter(Boolean).join(" ") + (user.username ? ` @${user.username}` : "");
  await env.DB.prepare("INSERT INTO admins(tg_id,name,added_at) VALUES(?,?,?) ON CONFLICT(tg_id) DO UPDATE SET name=excluded.name").bind(user.id, name, Date.now()).run();
}
async function passwordAttempt(env, keyId, password) {
  // har bir foydalanuvchiga 15 daqiqada 6 ta, umumiy 40 ta urinish
  if ((await rateLimited(env, `pw:${keyId}`)) || (await rateLimited(env, "pw:all", 40))) return { limited: true };
  const ok = passOk(env, password);
  await bump(env, `pw:${keyId}`, ok);
  if (!ok) await bump(env, "pw:all", false);
  return { ok };
}

/* ---------------- Buyurtmalar ---------------- */
const STATUS_TXT = { new: "🆕 Yangi", confirmed: "✅ Tasdiqlandi", done: "📦 Topshirildi", cancelled: "❌ Bekor qilindi" };
const CUSTOMER_TXT = {
  confirmed: "✅ Buyurtmangiz tasdiqlandi! Tez orada siz bilan bog‘lanamiz.",
  done: "📦 Buyurtmangiz topshirildi. Xaridingiz uchun rahmat! 🍏",
  cancelled: "❌ Buyurtmangiz bekor qilindi. Savollar bo‘lsa, biz bilan bog‘laning.",
};

function orderText(o, S) {
  const items = parse(o.items, []);
  const extra = parse(o.extra, {});
  const who = o.tg_user ? `@${esc(o.tg_user)}` : o.tg_id ? `<a href="tg://user?id=${o.tg_id}">Telegram profil</a>` : "sayt orqali";
  const when = new Date(o.created_at + TZ).toISOString().slice(0, 16).replace("T", " ");
  let t;
  if ((o.kind || "order") === "tradein") {
    t = `🔄 <b>Trade-in so‘rovi #${o.id}</b>\n\n` +
      `📱 Telefoni: <b>${esc(extra.model)}</b>${extra.mem ? ` · ${esc(extra.mem)}` : ""}\n` +
      (extra.battery ? `🔋 Batareya: ${esc(extra.battery)}%\n` : "") +
      (extra.cond ? `⚙️ Holati: ${esc(extra.cond)}\n` : "") +
      (extra.box ? `📦 Karobka: ${esc(extra.box)}\n` : "") +
      (extra.want ? `🎯 Olmoqchi: <b>${esc(extra.want)}</b>\n` : "");
  } else {
    const it = items[0] || {};
    t = `🛒 <b>Yangi buyurtma #${o.id}</b>\n\n📱 <b>${esc(it.name)}</b>${it.mem ? ` · ${esc(it.mem)}` : ""}\n💲 Narxi: <b>${usd(it.price)}</b>\n\n`;
    if (o.pay === "installment") {
      const c = calcInstallment(it.price, o.down || 0, o.term, extra.pct ?? 0);
      t += `💳 <b>Muddatli to‘lov — ${o.term} oy</b> (+${extra.pct ?? "?"}%)\n` +
        (extra.prov ? `🤝 Hamkor: <b>${PROVIDERS[provKey(extra.prov)].name}</b>\n` : "") +
        `• Boshlang‘ich: <b>${usd(o.down || 0)}</b>\n` +
        `• Qolgan: ${usd(c.rest)} + ustama ${usd(c.markup)}\n` +
        `• Oylik: <b>${usd(o.monthly)}</b> × ${o.term} oy\n` +
        `• Jami: <b>${usd(o.total)}</b>\n`;
    } else t += `💵 <b>Naqd to‘lov:</b> ${usd(o.total)}\n`;
  }
  t += `\n👤 ${esc(o.name)}\n📞 ${esc(o.phone)}${o.note ? `\n💬 ${esc(o.note)}` : ""}\n🔗 ${who}\n🕐 ${when}\n\nHolati: <b>${STATUS_TXT[o.status] || o.status}</b>`;
  return t;
}

function orderKeyboard(o) {
  const b = (text, st) => ({ text, callback_data: `o:${o.id}:${st}` });
  if (o.status === "new") return [[b("✅ Tasdiqlash", "confirmed"), b("❌ Bekor", "cancelled")]];
  if (o.status === "confirmed") return [[b("📦 Topshirildi", "done"), b("❌ Bekor", "cancelled")]];
  return [];
}

async function notifyAdminsOrder(env, o) {
  const S = await getSettings(env);
  const { results } = await env.DB.prepare("SELECT tg_id FROM admins").all();
  const sent = await Promise.all(
    results.map((a) => tg(env, "sendMessage", { chat_id: a.tg_id, text: orderText(o, S), parse_mode: "HTML", reply_markup: { inline_keyboard: orderKeyboard(o) } }))
  );
  const notif = sent.filter((r) => r.ok).map((r) => [r.result.chat.id, r.result.message_id]);
  await env.DB.prepare("UPDATE orders SET notif=? WHERE id=?").bind(JSON.stringify(notif), o.id).run();
}

async function refreshAdminMessages(env, o) {
  const S = await getSettings(env);
  for (const [chat, mid] of parse(o.notif, [])) {
    await tg(env, "editMessageText", { chat_id: chat, message_id: mid, text: orderText(o, S), parse_mode: "HTML", reply_markup: { inline_keyboard: orderKeyboard(o) } });
  }
}

async function notifyAdmins(env, text, extra = {}) {
  const { results } = await env.DB.prepare("SELECT tg_id FROM admins").all();
  await Promise.all(results.map((a) => tg(env, "sendMessage", { chat_id: a.tg_id, text, parse_mode: "HTML", ...extra })));
  return results.length;
}

async function orderGuard(env, req, user, lang = "uz") {
  const key = user ? `ord:u:${user.id}` : `ord:ip:${req.headers.get("cf-connecting-ip") || "x"}`;
  const max = user ? 8 : 3;
  if (await rateLimited(env, key, max, 36e5)) return L(lang, "Juda ko‘p so‘rov. Birozdan so‘ng urinib ko‘ring.");
  await bump(env, key, false, 36e5);
  return null;
}

async function createOrder(env, req) {
  const lang = reqLang(req);
  const E = (m, st, v) => err(L(lang, m, v), st);
  const b = await req.json().catch(() => null);
  if (!b) return E("Noto‘g‘ri so‘rov");
  const user = await verifyInitData(env, req.headers.get("x-init-data"));
  if (!user && env.REQUIRE_TELEGRAM === "1") return E("Do‘konni Telegram orqali oching", 401);
  if (!user) return E("Do‘konni Telegram orqali oching", 401);
  const me = await getCustomer(env, user.id);
  if (!me) return J({ error: L(lang, "Avval ro‘yxatdan o‘ting"), code: "register" }, 403);
  const name = me.name, phone = me.phone_view, note = str(b.note, 300);
  const pid = Number(b.product_id ?? b.items?.[0]?.id);
  const p = await env.DB.prepare("SELECT p.*, c.name AS cat FROM products p LEFT JOIN categories c ON c.id=p.category_id WHERE p.active=1 AND p.id=?").bind(pid).first();
  if (!p) return E("Bu mahsulot sotuvda yo‘q");
  const limited = await orderGuard(env, req, user, lang);
  if (limited) return err(limited, 429);

  const S = await getSettings(env);
  const item = { id: p.id, name: p.name, mem: p.mem, price: p.price, qty: 1, cat: p.cat || "Boshqa", img: parse(p.images, [])[0] || "" };
  let pay = "cash", term = null, monthly = null, down = null, total = p.price, extra = {};
  if (b.pay?.type === "installment") {
    const prov = provKey(b.pay.prov);
    const plan = planList(provPlans(S, prov)).find((x) => x.months === Number(b.pay.term));
    if (!plan) return E("Bunday muddat mavjud emas");
    const lim = downLimits(p.price, S);
    const d = Math.round(num(b.pay.down));
    if (d < lim.min) return E("Boshlang‘ich to‘lov kamida {v} bo‘lishi kerak", 400, { v: usd(lim.min) });
    if (d > lim.max) return E("Boshlang‘ich to‘lov {v} dan oshmasin", 400, { v: usd(lim.max) });
    const c = calcInstallment(p.price, d, plan.months, plan.pct);
    pay = "installment"; term = plan.months; monthly = c.monthly; down = c.down; total = c.total; extra = { pct: plan.pct, prov };
  }
  extra.lang = lang;
  const r = await env.DB.prepare(
    "INSERT INTO orders(created_at,tg_id,tg_user,name,phone,note,items,total,pay,term,monthly,status,down,kind,extra) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)"
  )
    .bind(Date.now(), user?.id || null, user?.username || null, name, phone, note, JSON.stringify([item]), total, pay, term, monthly, "new", down, "order", JSON.stringify(extra))
    .run();
  const o = await env.DB.prepare("SELECT * FROM orders WHERE id=?").bind(r.meta.last_row_id).first();
  await notifyAdminsOrder(env, o);
  if (user) {
    saveLang(env, user.id, lang);
    const payTxt = pay === "installment"
      ? `💳 ${L(lang, "Muddatli: {t} oy", { t: term })}\n• ${L(lang, "Boshlang‘ich")}: ${usd(down)}\n• ${L(lang, "Oylik")}: ${usd(monthly)}\n• ${L(lang, "Jami")}: ${usd(total)}`
      : `💵 ${L(lang, "Naqd")}: ${usd(total)}`;
    await tg(env, "sendMessage", {
      chat_id: user.id,
      text: `${L(lang, "✅ Buyurtmangiz #{id} qabul qilindi!", { id: o.id })}\n\n📱 ${item.name}${item.mem ? " · " + item.mem : ""}\n${payTxt}\n\n${L(lang, "Sotuvchi tez orada siz bilan bog‘lanadi.")}\n📞 ${S.phone_view}`,
    });
  }
  return J({ id: o.id, total, monthly, pay, term, down });
}

async function createTradein(env, req) {
  const lang = reqLang(req);
  const E = (m, st, v) => err(L(lang, m, v), st);
  const b = await req.json().catch(() => null);
  if (!b) return E("Noto‘g‘ri so‘rov");
  const user = await verifyInitData(env, req.headers.get("x-init-data"));
  if (!user && env.REQUIRE_TELEGRAM === "1") return E("Do‘konni Telegram orqali oching", 401);
  if (!user) return E("Do‘konni Telegram orqali oching", 401);
  const me = await getCustomer(env, user.id);
  if (!me) return J({ error: L(lang, "Avval ro‘yxatdan o‘ting"), code: "register" }, 403);
  const name = me.name, phone = me.phone_view, note = str(b.note, 300);
  const extra = { model: str(b.model, 60), mem: str(b.mem, 20), battery: str(b.battery, 3).replace(/\D/g, ""), cond: str(b.cond, 30), box: str(b.box, 20), want: str(b.want, 120), lang };
  if (!extra.model) return E("Telefoningiz modelini yozing");
  const limited = await orderGuard(env, req, user, lang);
  if (limited) return err(limited, 429);
  const r = await env.DB.prepare(
    "INSERT INTO orders(created_at,tg_id,tg_user,name,phone,note,items,total,pay,status,kind,extra) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)"
  )
    .bind(Date.now(), user?.id || null, user?.username || null, name, phone, note, "[]", 0, "tradein", "new", "tradein", JSON.stringify(extra))
    .run();
  const o = await env.DB.prepare("SELECT * FROM orders WHERE id=?").bind(r.meta.last_row_id).first();
  await notifyAdminsOrder(env, o);
  if (user) {
    saveLang(env, user.id, lang);
    await tg(env, "sendMessage", { chat_id: user.id, text: L(lang, "🔄 Trade-in so‘rovingiz #{id} qabul qilindi!\nSotuvchi telefoningizni baholab, siz bilan bog‘lanadi.", { id: o.id }) });
  }
  return J({ id: o.id });
}

async function setStatus(env, id, status) {
  if (!STATUS_TXT[status]) return null;
  const o = await env.DB.prepare("SELECT * FROM orders WHERE id=?").bind(id).first();
  if (!o) return null;
  if (o.status === status) return o;
  await env.DB.prepare("UPDATE orders SET status=? WHERE id=?").bind(status, id).run();
  const n = { ...o, status };
  if (status === "done" || o.status === "done") await syncOrderSale(env, n).catch((e) => console.log("sale", e.message));
  if (o.tg_id && CUSTOMER_TXT[status]) {
    const lg = parse(o.extra, {}).lang || (await userLang(env, { id: o.tg_id }));
    await tg(env, "sendMessage", { chat_id: o.tg_id, text: `${(o.kind || "order") === "tradein" ? "Trade-in" : L(lg, "Buyurtma")} #${id}\n${L(lg, CUSTOMER_TXT[status])}` });
  }
  await refreshAdminMessages(env, n);
  return n;
}

/* ---------------- Bot ---------------- */
const appUrl = (env, origin) => (env.WEBAPP_URL ? env.WEBAPP_URL.replace(/\/?$/, "/") : origin + "/");

const WELCOME = {
  uz: (n, S) =>
    `Telefon kerakmi? Unda toʻgʻri manzildasiz 😊\n\n` +
    `<b>${n}</b> — siz ishonch bilan tanlaydigan manzil.\n\n` +
    `✓ Barcha turdagi iPhone modellari\n` +
    `✓ Qulay narxlar\n` +
    `✓ Sifatli xizmat\n` +
    `✓ Ishonchli va kafolatli savdo\n` +
    `✓ Qulay usullarda muddatli toʻlov\n\n` +
    `Barcha xizmatlar aynan <b>${n}</b> doʻkonida.\n` +
    `Sifatli xizmatdan siz ham foydalaning!\n\n` +
    `💬 Savolingiz bo‘lsa, shu yerga yozing yoki kanaldagi postni yuboring — narxi va muddatli to‘lovini darhol aytaman.\n\n` +
    `Katalogni ochish uchun pastdagi tugmani bosing 👇\n\n` +
    `📍 Mini Cafe orqa tarafi, Apple Bagdad doʻkoni\n` +
    `📞 ${esc(S.phone_view)}`,
  ru: (n, S) =>
    `Нужен телефон? Тогда вы по адресу 😊\n\n` +
    `<b>${n}</b> — место, которое выбирают с доверием.\n\n` +
    `✓ Все модели iPhone\n` +
    `✓ Выгодные цены\n` +
    `✓ Качественный сервис\n` +
    `✓ Надёжная торговля с гарантией\n` +
    `✓ Удобная рассрочка\n\n` +
    `Все услуги — именно в магазине <b>${n}</b>.\n` +
    `Воспользуйтесь качественным сервисом и вы!\n\n` +
    `💬 Есть вопрос? Напишите сюда или перешлите пост из канала — сразу скажу цену и рассрочку.\n\n` +
    `Нажмите кнопку ниже, чтобы открыть каталог 👇\n\n` +
    `📍 За Mini Cafe, магазин Apple Bagdad\n` +
    `📞 ${esc(S.phone_view)}`,
};
function welcomeText(S, firstName, lang = "uz") {
  return (WELCOME[lang] || WELCOME.uz)(esc(bold(S.shop_name)), S);
}

function mainKeyboard(env, origin, S, lang = "uz", hash = "") {
  const rows = [[{ text: L(lang, "🛍 Do‘konni ochish"), web_app: { url: appUrl(env, origin) + `?lang=${lang}` + hash } }]];
  const r2 = [];
  if (S.channel) r2.push({ text: L(lang, "📢 Kanal"), url: `https://t.me/${S.channel.replace(/^@/, "")}` });
  if (S.telegram) r2.push({ text: L(lang, "💬 Sotuvchi"), url: `https://t.me/${S.telegram.replace(/^@/, "")}` });
  if (r2.length) rows.push(r2);
  rows.push([
    { text: (lang === "uz" ? "✓ " : "") + "🇺🇿 O‘zbekcha", callback_data: "l:uz" },
    { text: (lang === "ru" ? "✓ " : "") + "🇷🇺 Русский", callback_data: "l:ru" },
  ]);
  return { inline_keyboard: rows };
}

async function sendWelcome(env, origin, S, chat, from, lang) {
  const caption = welcomeText(S, from?.first_name, lang);
  const kb = mainKeyboard(env, origin, S, lang);
  const r = await tg(env, "sendPhoto", { chat_id: chat, photo: `${origin}/brand/avatar.jpg?v=3`, caption, parse_mode: "HTML", reply_markup: kb });
  if (!r.ok) await tg(env, "sendMessage", { chat_id: chat, text: caption, parse_mode: "HTML", reply_markup: kb });
}

/* ---------------- Telegram Business: AI egasining shaxsiy profilida ---------------- */
const BIZ_PAUSE = 3600; // egasi o'zi yozsa — shu chatda AI 2 soat jim turadi
async function handleBusiness(env, u, origin, S) {
  if (u.business_connection) {
    const c = u.business_connection;
    const canReply = c.rights ? !!c.rights.can_reply : !!c.can_reply;
    await env.IMG.put(`biz:${c.id}`, JSON.stringify({ user_id: c.user.id, chat: c.user_chat_id, enabled: !!c.is_enabled, can_reply: canReply }));
    const name = esc([c.user.first_name, c.user.last_name].filter(Boolean).join(" "));
    const text = !c.is_enabled
      ? `⏸ <b>AI-sotuvchi profilingizdan uzildi.</b>\nMijozlarga endi o‘zingiz javob berasiz.`
      : canReply
        ? `✅ <b>AI-sotuvchi profilingizga ulandi, ${name}!</b>\n\nEndi mijozlar sizga yozsa, AI sizning nomingizdan javob beradi: telefonlar, narxlar, muddatli to‘lov hisobi.\n\n• Chatga o‘zingiz yozsangiz — AI o‘sha chatda 1 soat jim turadi (/ai_on — darhol qayta yoqadi).\n• Xarid qilmoqchi mijoz bo‘lsa — shu yerga 🔥 xabar keladi.\n• Vaqtincha o‘chirish: /ai_off, yoqish: /ai_on`
        : `⚠️ Bot profilingizga ulandi, lekin <b>«Xabarlarga javob berish»</b> ruxsati yoqilmagan.\nTelegram → Sozlamalar → Telegram Business → Chat-botlar → ruxsatni yoqing.`;
    await tg(env, "sendMessage", { chat_id: c.user_chat_id, text, parse_mode: "HTML" });
    return;
  }
  const m = u.business_message;
  if (!m || !m.business_connection_id || m.chat?.type !== "private") return;
  const conn = parse(await env.IMG.get(`biz:${m.business_connection_id}`), null);
  if (!conn || !conn.enabled || !conn.can_reply) return;
  if (m.sender_business_bot) return; // botning o'z javobi
  const pauseKey = `bizp:${m.business_connection_id}:${m.chat.id}`;
  if (m.from?.id === conn.user_id) {
    // Egasi o'zi yozdi — AI bu chatda jim turadi
    await env.IMG.put(pauseKey, "1", { expirationTtl: BIZ_PAUSE });
    return;
  }
  if (m.from?.is_bot) return;
  if (await env.IMG.get("bizoff")) return;
  if (await env.IMG.get(pauseKey)) return;
  const bc = m.business_connection_id;
  const btg = (e, method, body) => tg(e, method, { ...body, business_connection_id: bc });
  const lang = /[а-яё]/i.test(m.text || m.caption || "") ? "ru" : await userLang(env, m.from);
  const me = await getCustomer(env, m.from.id).catch(() => null);
  const ctx = {
    env, tg: btg, S, lang,
    biz: true,
    botUser: await botUsername(env),
    mainApp: !!(await botMe(env)).has_main_web_app,
    app: appUrl(env, origin),
    ch: chName(S),
    phone: me?.phone_view,
    notifyAdmins: (x) => notifyAdmins(env, x),
    limited: async (k, max, win) => {
      const l = await rateLimited(env, k, max, win);
      await bump(env, k, false, win);
      return l;
    },
  };
  await handleSalesMessage(ctx, m).catch((e) => console.log("biz sales", e.message));
}

async function handleUpdate(env, u, origin) {
  const S = await getSettings(env);
  if (u.business_connection || u.business_message) return handleBusiness(env, u, origin, S);
  if (u.callback_query) {
    const cq = u.callback_query;
    const lm = /^l:(uz|ru)$/.exec(cq.data || "");
    if (lm) {
      const lang = lm[1];
      await saveLang(env, cq.from.id, lang);
      await tg(env, "answerCallbackQuery", { callback_query_id: cq.id, text: lang === "ru" ? "✅ Язык: Русский" : "✅ Til: O‘zbekcha" });
      const msg = cq.message;
      if (msg) {
        const caption = welcomeText(S, cq.from.first_name, lang);
        const kb = mainKeyboard(env, origin, S, lang);
        const r = await tg(env, msg.photo ? "editMessageCaption" : "editMessageText", { chat_id: msg.chat.id, message_id: msg.message_id, [msg.photo ? "caption" : "text"]: caption, parse_mode: "HTML", reply_markup: kb });
        if (!r.ok) await sendWelcome(env, origin, S, msg.chat.id, cq.from, lang);
      }
      return;
    }
    const m2 = /^o:(\d+):(\w+)$/.exec(cq.data || "");
    const adm = await env.DB.prepare("SELECT 1 FROM admins WHERE tg_id=?").bind(cq.from.id).first();
    if (m2 && adm) {
      const o = await setStatus(env, Number(m2[1]), m2[2]);
      await tg(env, "answerCallbackQuery", { callback_query_id: cq.id, text: o ? STATUS_TXT[m2[2]] : "Topilmadi" });
    } else await tg(env, "answerCallbackQuery", { callback_query_id: cq.id, text: m2 ? "Faqat adminlar uchun" : "" });
    return;
  }
  if (u.channel_post || u.edited_channel_post) return handleChannelPost(env, u.channel_post || u.edited_channel_post, !!u.edited_channel_post);
  const m = u.message;
  if (!m) return;
  const chat = m.chat.id;
  if (m.chat.type !== "private") return;
  trackBotUser(env, m.from).catch((e) => console.log("track bot", e.message));
  const t = (m.text || "").trim();
  const lang = await userLang(env, m.from);
  if (m.contact) {
    if (m.contact.user_id === m.from.id) {
      const old = await getCustomer(env, m.from.id);
      const nm = old?.name || [m.contact.first_name, m.contact.last_name].filter(Boolean).join(" ");
      await saveCustomer(env, m.from, { name: nm, phone: normPhone(m.contact.phone_number), lang, verified: true });
    }
    return;
  }

  if (t.startsWith("/admin")) {
    const pw = t.replace(/^\/admin(@\w+)?\s*/, "");
    tg(env, "deleteMessage", { chat_id: chat, message_id: m.message_id });
    if (!pw) return tg(env, "sendMessage", { chat_id: chat, text: "🔐 Admin kirishi: /admin <parol>" });
    if (!allowedAdminId(env, m.from.id)) return tg(env, "sendMessage", { chat_id: chat, text: "🔒 Sizga ruxsat yo‘q." });
    const r = await passwordAttempt(env, m.from.id, pw);
    if (r.limited) return tg(env, "sendMessage", { chat_id: chat, text: "⏳ Ko‘p urinish. 15 daqiqadan so‘ng qayta urinib ko‘ring." });
    if (!r.ok) return tg(env, "sendMessage", { chat_id: chat, text: "🔒 Parol noto‘g‘ri." });
    await registerAdmin(env, m.from);
    return tg(env, "sendMessage", {
      chat_id: chat,
      text: "🔐 Siz admin sifatida tasdiqlandingiz.\nYangi buyurtmalar, trade-in so‘rovlari va haftalik hisobot shu yerga keladi.",
      reply_markup: { inline_keyboard: [[{ text: "⚙️ Admin panel", web_app: { url: appUrl(env, origin) + "admin.html" } }]] },
    });
  }
  if (t.startsWith("/ai_off") || t.startsWith("/ai_on")) {
    const a = await env.DB.prepare("SELECT 1 FROM admins WHERE tg_id=?").bind(m.from.id).first();
    if (a) {
      const off = t.startsWith("/ai_off");
      if (off) await env.IMG.put("bizoff", "1");
      else {
        await env.IMG.delete("bizoff");
        // barcha chatlardagi "egasi yozgani uchun" pauzani ham bekor qilamiz
        const ls = await env.IMG.list({ prefix: "bizp:" });
        await Promise.all(ls.keys.map((k) => env.IMG.delete(k.name)));
      }
      return tg(env, "sendMessage", { chat_id: chat, text: off ? "⏸ AI-sotuvchi shaxsiy profilingizda vaqtincha o‘chirildi. Yoqish: /ai_on" : "▶️ AI-sotuvchi shaxsiy profilingizda yana ishlayapti (barcha chatlarda pauza ham olib tashlandi)." });
    }
  }
  if (t.startsWith("/hisobot") || t.startsWith("/panel")) {
    const a = await env.DB.prepare("SELECT 1 FROM admins WHERE tg_id=?").bind(m.from.id).first();
    if (a && t.startsWith("/hisobot")) return tg(env, "sendMessage", { chat_id: chat, text: await weeklyReport(env), parse_mode: "HTML" });
    if (a) return tg(env, "sendMessage", { chat_id: chat, text: "⚙️ Admin panel", reply_markup: { inline_keyboard: [[{ text: "⚙️ Admin panelni ochish", web_app: { url: appUrl(env, origin) + "admin.html" } }]] } });
  }
  if (t.startsWith("/aloqa") || t.startsWith("/contact")) {
    return tg(env, "sendMessage", {
      chat_id: chat,
      parse_mode: "HTML",
      text: `📍 <b>${L(lang, "Manzil")}:</b> ${esc(S.address)}\n📞 <b>${L(lang, "Telefon")}:</b> ${esc(S.phone_view)}\n💬 <b>Telegram:</b> @${esc(S.telegram)}${S.hours ? `\n🕘 <b>${L(lang, "Ish vaqti")}:</b> ${esc(S.hours)}` : ""}`,
      reply_markup: mainKeyboard(env, origin, S, lang),
    });
  }
  if (t.startsWith("/til") || t.startsWith("/lang")) {
    return tg(env, "sendMessage", { chat_id: chat, text: "🌐 Tilni tanlang / Выберите язык:", reply_markup: { inline_keyboard: [[{ text: "🇺🇿 O‘zbekcha", callback_data: "l:uz" }, { text: "🇷🇺 Русский", callback_data: "l:ru" }]] } });
  }
  // Admin faqat maxsus emoji yuborsa (masalan "СОТИЛДИ" belgisi) — uni "sotildi" belgisi sifatida eslab qolamiz
  const ce = (m.entities || []).filter((e) => e.type === "custom_emoji");
  if (ce.length && !t.startsWith("/")) {
    let rest = m.text || "";
    for (const e of [...ce].sort((a, b) => b.offset - a.offset)) rest = rest.slice(0, e.offset) + rest.slice(e.offset + e.length);
    if (!rest.replace(/[\s!.,]/g, "") && (await env.DB.prepare("SELECT 1 FROM admins WHERE tg_id=?").bind(m.from.id).first())) {
      const ids = [...new Set(ce.map((e) => e.custom_emoji_id))];
      const cur = await soldEmojiSet(env);
      ids.forEach((x) => cur.add(x));
      await env.IMG.put("sold_emoji", JSON.stringify([...cur].slice(-60)));
      return tg(env, "sendMessage", {
        chat_id: chat,
        text: `✅ Bu belgi endi <b>SOTILDI</b> deb taniladi (${ids.length} ta emoji saqlandi).\n\nKanalda postga shu belgini qo‘shsangiz yoki postga javob qilib yuborsangiz — telefon do‘kondan avtomatik olinadi.`,
        parse_mode: "HTML",
      });
    }
  }
  // /start p_12 — ulashilgan mahsulot havolasi
  const deep = /^\/start\s+p_(\d+)/.exec(t);
  if (deep && !(await env.DB.prepare("SELECT 1 FROM products WHERE id=? AND active=1").bind(Number(deep[1])).first())) {
    await tg(env, "sendMessage", { chat_id: chat, text: L(lang, "😔 Bu telefon allaqachon sotilgan. Mavjud telefonlarni ko‘ring 👇"), reply_markup: { inline_keyboard: [[{ text: L(lang, "🛍 Do‘konni ochish"), web_app: { url: appUrl(env, origin) + `?lang=${lang}` } }]] } });
    return;
  }
  if (deep) {
    const p = await env.DB.prepare("SELECT * FROM products WHERE id=? AND active=1").bind(Number(deep[1])).first();
    if (p) {
      const img = parse(p.images, [])[0];
      const caption = `📱 <b>${esc(p.name)}</b>${p.mem ? ` · ${esc(p.mem)}` : ""}\n💰 <b>${usd(p.price)}</b>\n\n${L(lang, "Batafsil ko‘rish va muddatli to‘lovni hisoblash uchun tugmani bosing 👇")}`;
      const kb = { inline_keyboard: [[{ text: L(lang, "📱 Ko‘rish va buyurtma berish"), web_app: { url: appUrl(env, origin) + `?lang=${lang}#p=${p.id}` } }]] };
      const r = img ? await tg(env, "sendPhoto", { chat_id: chat, photo: origin + img, caption, parse_mode: "HTML", reply_markup: kb }) : { ok: false };
      if (!r.ok) await tg(env, "sendMessage", { chat_id: chat, text: caption, parse_mode: "HTML", reply_markup: kb });
      return;
    }
  }
  // AI sotuvchi: oddiy savollar va kanaldan forward qilingan postlar
  if (!t.startsWith("/") && (t || m.caption || m.forward_origin || m.forward_from_chat)) {
    const me = await getCustomer(env, m.from.id).catch(() => null);
    const ctx = {
      env, tg, S, lang,
      botUser: await botUsername(env),
      app: appUrl(env, origin),
      ch: chName(S),
      phone: me?.phone_view,
      notifyAdmins: (x) => notifyAdmins(env, x),
      limited: async (k, max, win) => {
        const l = await rateLimited(env, k, max, win);
        await bump(env, k, false, win);
        return l;
      },
    };
    const done = await handleSalesMessage(ctx, m).catch((e) => (console.log("sales", e.message), false));
    if (done) return;
  }
  if (t.startsWith("/start")) {
    await forgetAI(env, m.from.id).catch(() => {});
    await markGreeted(env, chat).catch(() => {}); // /start da xush kelibsiz matni bor — qayta salom bermaymiz
  }
  await sendWelcome(env, origin, S, chat, m.from, lang);
}

async function setupBot(env, origin) {
  const S = await getSettings(env);
  const secret = (await sha(env.BOT_TOKEN + ":wh")).slice(0, 24);
  const name = bold(S.shop_name);
  const out = {};
  out.webhook = await tg(env, "setWebhook", { url: `${origin}/api/tg/webhook/${secret}`, allowed_updates: ["message", "callback_query", "channel_post", "edited_channel_post", "business_connection", "business_message"] });
  out.menu = await tg(env, "setChatMenuButton", { menu_button: { type: "web_app", text: "Do‘kon", web_app: { url: appUrl(env, origin) } } });
  const cmds = (lg) => [
    { command: "start", description: L(lg, "Do‘konni ochish") },
    { command: "aloqa", description: L(lg, "Manzil va aloqa") },
    { command: "til", description: L(lg, "Tilni o‘zgartirish") },
  ];
  out.commands = await tg(env, "setMyCommands", { commands: cmds("uz") });
  out.commands_ru = await tg(env, "setMyCommands", { commands: cmds("ru"), language_code: "ru" });
  out.name = await tg(env, "setMyName", { name });
  out.description = await tg(env, "setMyDescription", {
    description: `${bold(S.shop_name)} — ${S.tagline.toLowerCase()}.\n\n📱 iPhone 11 dan eng so‘nggi modellargacha\n✅ IMEI ro‘yxatdan o‘tgan telefonlar\n🔄 Trade-in mavjud\n💳 Muddatli to‘lov\n\n📞 ${S.phone_view}`,
  });
  out.description_ru = await tg(env, "setMyDescription", {
    language_code: "ru",
    description: `${bold(S.shop_name)} — ${L("ru", S.tagline).toLowerCase()}.\n\n📱 От iPhone 11 до новейших моделей\n✅ Телефоны с регистрацией IMEI\n🔄 Есть Trade-in\n💳 Рассрочка\n\n📞 ${S.phone_view}`,
  });
  out.short = await tg(env, "setMyShortDescription", { short_description: `${bold(S.shop_name)} — iPhone do‘koni. Muddatli to‘lov va trade-in. 📞 ${S.phone_view}` });
  out.short_ru = await tg(env, "setMyShortDescription", { language_code: "ru", short_description: `${bold(S.shop_name)} — магазин iPhone. Рассрочка и trade-in. 📞 ${S.phone_view}` });
  return out;
}

/* ---------------- API ---------------- */
let BOT_USER = null;
async function botUsername(env) {
  if (!BOT_USER) {
    const r = await tg(env, "getMe", {});
    if (r.ok) BOT_USER = r.result.username;
  }
  return BOT_USER;
}

async function api(req, env, url) {
  const path = url.pathname.replace(/^\/api/, "");
  const method = req.method;
  const origin = url.origin;

  if (method === "GET" && path.startsWith("/img/")) {
    const { value, metadata } = await env.IMG.getWithMetadata(path.slice(5), "arrayBuffer");
    if (!value) return new Response("yo‘q", { status: 404 });
    return new Response(value, { headers: { "content-type": metadata?.type || "image/jpeg", "cache-control": "public, max-age=31536000, immutable" } });
  }
  if (method === "GET" && path === "/call") {
    // Mini-ilovadan ochiladigan qo'ng'iroq sahifasi: darhol telefon raqamini teradi
    const n = (url.searchParams.get("n") || "").replace(/[^\d+]/g, "").slice(0, 16);
    if (n.replace(/\D/g, "").length < 7) return new Response("Raqam noto‘g‘ri", { status: 400 });
    const view = n.replace(/^\+?998(\d{2})(\d{3})(\d{2})(\d{2})$/, "+998 $1 $2 $3 $4");
    const html = `<!doctype html><html lang="uz"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Qo‘ng‘iroq</title>
<style>body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#010e33;color:#fff;font:16px -apple-system,system-ui,sans-serif;text-align:center}
a{display:inline-block;margin-top:18px;padding:16px 28px;border-radius:16px;background:#fff;color:#010e33;font-weight:700;font-size:20px;text-decoration:none}p{opacity:.7}</style></head>
<body><div><div style="font-size:44px">📞</div><h2>${view}</h2><a href="tel:${n}">Qo‘ng‘iroq qilish</a><p>Agar qo‘ng‘iroq o‘zi boshlanmasa — tugmani bosing</p></div>
<script>setTimeout(function(){location.href="tel:${n}"},150)</script></body></html>`;
    return new Response(html, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } });
  }
  if (method === "GET" && path === "/rate") {
    const S = await getSettings(env);
    return J({ usd: await usdRate(env, S), own: Number(S.usd_rate) > 0 });
  }
  if (method === "GET" && path === "/catalog") {
    const [c, p, S, bot] = await Promise.all([
      env.DB.prepare("SELECT * FROM categories ORDER BY sort,id").all(),
      env.DB.prepare("SELECT * FROM products WHERE active=1 ORDER BY sort,created_at DESC").all(),
      getSettings(env),
      botUsername(env),
    ]);
    const { last_sync, sync_enabled, ...pub } = S;
    return J({ settings: pub, bot, categories: c.results, products: p.results.map(rowToProduct) }, 200, { "cache-control": "public, max-age=15" });
  }
  if (method === "POST" && path === "/visit") {
    const user = await verifyInitData(env, req.headers.get("x-init-data"));
    if (user) await trackVisit(env, user).catch((e) => console.log("visit", e.message));
    return J({ ok: true });
  }
  if (method === "POST" && path === "/orders") return createOrder(env, req);
  if (method === "POST" && path === "/tradein") return createTradein(env, req);
  if (method === "POST" && path === "/lang") {
    const user = await verifyInitData(env, req.headers.get("x-init-data"));
    if (user) await saveLang(env, user.id, reqLang(req));
    return J({ ok: true });
  }
  if (path === "/me") {
    const lang = reqLang(req);
    const user = await verifyInitData(env, req.headers.get("x-init-data"));
    if (!user) return method === "GET" ? J({ me: null }) : err(L(lang, "Do‘konni Telegram orqali oching"), 401);
    if (method === "GET") return J({ me: await getCustomer(env, user.id) });
    if (method === "POST") {
      const b = await req.json().catch(() => ({}));
      const name = str(b.name, 80).replace(/\s+/g, " ").trim();
      const phone = normPhone(b.phone);
      if (name.length < 2) return err(L(lang, "Ism va familiyangizni kiriting"));
      if (phone.replace(/\D/g, "").length < 11 || phone.replace(/\D/g, "").length > 15) return err(L(lang, "Telefon raqamini to‘liq kiriting"));
      if (await rateLimited(env, `reg:${user.id}`, 20, 36e5)) return err(L(lang, "Juda ko‘p so‘rov. Birozdan so‘ng urinib ko‘ring."), 429);
      await bump(env, `reg:${user.id}`, false, 36e5);
      await saveCustomer(env, user, { name, phone, lang });
      return J({ me: await getCustomer(env, user.id) });
    }
  }
  if (method === "GET" && path === "/orders/mine") {
    const user = await verifyInitData(env, req.headers.get("x-init-data"));
    if (!user) return J({ orders: [] });
    const { results } = await env.DB.prepare("SELECT id,created_at,items,total,pay,term,monthly,down,status,kind,extra FROM orders WHERE tg_id=? ORDER BY id DESC LIMIT 30").bind(user.id).all();
    return J({ orders: results.map((o) => ({ ...o, items: parse(o.items, []), extra: parse(o.extra, {}) })) });
  }
  if (method === "POST" && path.startsWith("/tg/webhook/")) {
    if (path.split("/")[3] !== (await sha(env.BOT_TOKEN + ":wh")).slice(0, 24)) return err("x", 403);
    const u = await req.json().catch(() => null);
    if (u) await handleUpdate(env, u, origin).catch((e) => console.error(e));
    return J({ ok: true });
  }
  if (method === "POST" && path === "/admin/login") {
    const b = await req.json().catch(() => ({}));
    const user = await verifyInitData(env, req.headers.get("x-init-data"));
    if (!user) return err("Admin panelni @apple_bagdad_bot ichidan oching", 403);
    if (!allowedAdminId(env, user.id)) return err("Sizga ruxsat yo‘q", 403);
    const r = await passwordAttempt(env, user.id, b.password);
    if (r.limited) return err("Ko‘p urinish. 15 daqiqadan so‘ng urinib ko‘ring.", 429);
    if (!r.ok) return err("Parol noto‘g‘ri", 401);
    await registerAdmin(env, user);
    return J({ token: await makeToken(env, user.id), user: { id: user.id, name: user.first_name } });
  }
  if (path.startsWith("/admin/")) return adminApi(req, env, url, path.slice(6), origin);
  return err("Topilmadi", 404);
}

async function adminApi(req, env, url, path, origin) {
  const me = await adminOf(env, req);
  if (!me) return err("Avtorizatsiya kerak", 401);
  const method = req.method;
  const body = async () => await req.json().catch(() => ({}));
  let m;

  if (method === "GET" && path === "/me") {
    const sch = await ensureSchedule(env);
    return J({ ok: true, me: me.tg, next_report: sch?.next, admins: (await env.DB.prepare("SELECT * FROM admins ORDER BY added_at").all()).results });
  }
  if (method === "GET" && path === "/data") {
    const [c, p, S, n] = await Promise.all([
      env.DB.prepare("SELECT * FROM categories ORDER BY sort,id").all(),
      env.DB.prepare("SELECT * FROM products ORDER BY sort,created_at DESC").all(),
      getSettings(env),
      env.DB.prepare("SELECT COUNT(*) c FROM orders WHERE status='new'").first(),
    ]);
    return J({ categories: c.results, products: p.results.map(rowToProduct), settings: S, new_orders: n.c });
  }
  if (method === "POST" && path === "/upload") {
    const type = (req.headers.get("content-type") || "").split(";")[0];
    if (!/^image\/(webp|jpeg|png)$/.test(type)) return err("Faqat rasm (webp/jpg/png)");
    const buf = await req.arrayBuffer();
    if (buf.byteLength > 3e6 || buf.byteLength < 100) return err("Rasm hajmi 3 MB dan oshmasin");
    const key = crypto.randomUUID().replace(/-/g, "") + "." + type.split("/")[1];
    await env.IMG.put(key, buf, { metadata: { type } });
    return J({ url: `/api/img/${key}` });
  }
  if (method === "POST" && path === "/import") {
    const b = await body();
    return J(await syncChannel(env, Math.max(1, Math.min(5, Number(b.pages) || 2)), { notify: false }));
  }
  if (method === "POST" && path === "/products") {
    let c;
    try {
      c = cleanProduct(await body());
    } catch (e) {
      return err(e.message);
    }
    const mn = await env.DB.prepare("SELECT COALESCE(MIN(sort),0) m FROM products").first();
    const r = await env.DB.prepare(
      "INSERT INTO products(category_id,name,price,old_price,description,specs,mem,color,cond,tag,hl,images,glow,hit,is_new,active,sort,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)"
    )
      .bind(c.category_id, c.name, c.price, c.old_price, c.description, c.specs, c.mem, c.color, c.cond, c.tag, "[]", c.images, null, c.hit, c.is_new, c.active, mn.m - 1, Date.now())
      .run();
    return J({ id: r.meta.last_row_id });
  }
  if ((m = /^\/products\/(\d+)$/.exec(path))) {
    const id = Number(m[1]);
    if (method === "PUT") {
      const old = await env.DB.prepare("SELECT images FROM products WHERE id=?").bind(id).first();
      if (!old) return err("Topilmadi", 404);
      let c;
      try {
        c = cleanProduct(await body());
      } catch (e) {
        return err(e.message);
      }
      await env.DB.prepare("UPDATE products SET category_id=?,name=?,price=?,old_price=?,description=?,specs=?,mem=?,color=?,cond=?,tag=?,images=?,hit=?,is_new=?,active=? WHERE id=?")
        .bind(c.category_id, c.name, c.price, c.old_price, c.description, c.specs, c.mem, c.color, c.cond, c.tag, c.images, c.hit, c.is_new, c.active, id)
        .run();
      const keep = new Set(JSON.parse(c.images));
      await dropImages(env, parse(old.images, []).filter((u) => !keep.has(u)));
      return J({ ok: true });
    }
    if (method === "PATCH") {
      const b = await body();
      if ("active" in b) await env.DB.prepare("UPDATE products SET active=? WHERE id=?").bind(b.active ? 1 : 0, id).run();
      if (b.sold === true) {
        await env.DB.prepare("UPDATE products SET active=0 WHERE id=?").bind(id).run();
        await recordProductSale(env, id, "admin");
      } else if (b.sold === false) await undoProductSale(env, id);
      if ("price" in b && num(b.price) > 0) await env.DB.prepare("UPDATE products SET price=? WHERE id=?").bind(Math.round(num(b.price)), id).run();
      if (b.top) {
        const mn = await env.DB.prepare("SELECT COALESCE(MIN(sort),0) m FROM products").first();
        await env.DB.prepare("UPDATE products SET sort=? WHERE id=?").bind(mn.m - 1, id).run();
      }
      return J({ ok: true });
    }
    if (method === "DELETE") {
      const old = await env.DB.prepare("SELECT images FROM products WHERE id=?").bind(id).first();
      await env.DB.prepare("DELETE FROM products WHERE id=?").bind(id).run();
      // Buyurtmalar tarixida ishlatilgan rasm saqlanib qoladi
      if (old) {
        const used = await env.DB.prepare("SELECT items FROM orders WHERE items LIKE ?").bind(`%"id":${id},%`).all();
        const keep = new Set(used.results.flatMap((o) => parse(o.items, []).map((i) => i.img)));
        await dropImages(env, parse(old.images, []).filter((u) => !keep.has(u)));
      }
      return J({ ok: true });
    }
  }
  if (method === "POST" && path === "/categories") {
    const b = await body();
    const name = str(b.name, 40);
    if (!name) return err("Nomini kiriting");
    const r = await env.DB.prepare("INSERT INTO categories(name,icon,sort) VALUES(?,?,(SELECT COALESCE(MAX(sort),0)+1 FROM categories))").bind(name, str(b.icon, 8)).run();
    return J({ id: r.meta.last_row_id });
  }
  if ((m = /^\/categories\/(\d+)$/.exec(path))) {
    const id = Number(m[1]);
    if (method === "PUT") {
      const b = await body();
      const name = str(b.name, 40);
      if (!name) return err("Nomini kiriting");
      await env.DB.prepare("UPDATE categories SET name=?,icon=? WHERE id=?").bind(name, str(b.icon, 8), id).run();
      return J({ ok: true });
    }
    if (method === "DELETE") {
      const n = await env.DB.prepare("SELECT COUNT(*) c FROM products WHERE category_id=?").bind(id).first();
      if (n.c) return err(`Bu kategoriyada ${n.c} ta mahsulot bor. Avval ularni boshqa kategoriyaga o‘tkazing.`);
      await env.DB.prepare("DELETE FROM categories WHERE id=?").bind(id).run();
      return J({ ok: true });
    }
  }
  if (method === "GET" && path === "/customers") {
    await ensureCustomers(env);
    const { results } = await env.DB.prepare(
      `SELECT c.tg_id,c.name,c.phone,c.username,c.lang,c.verified,c.created_at,
        (SELECT COUNT(*) FROM orders o WHERE o.tg_id=c.tg_id) AS orders,
        (SELECT COUNT(*) FROM orders o WHERE o.tg_id=c.tg_id AND o.status='done') AS done,
        (SELECT COALESCE(SUM(total),0) FROM orders o WHERE o.tg_id=c.tg_id AND o.status='done') AS spent
       FROM customers c ORDER BY c.created_at DESC LIMIT 1000`
    ).all();
    const now = Date.now();
    return J({
      customers: results.map((c) => ({ ...c, phone_view: phoneView(c.phone) })),
      total: results.length,
      week: results.filter((c) => now - c.created_at < 7 * 864e5).length,
      buyers: results.filter((c) => c.orders > 0).length,
    });
  }
  if (method === "GET" && path === "/orders") {
    const st = url.searchParams.get("status");
    const q = st
      ? env.DB.prepare("SELECT * FROM orders WHERE status=? ORDER BY id DESC LIMIT 300").bind(st)
      : env.DB.prepare("SELECT * FROM orders ORDER BY id DESC LIMIT 300");
    const { results } = await q.all();
    const counts = await env.DB.prepare("SELECT status, COUNT(*) c FROM orders GROUP BY status").all();
    return J({
      orders: results.map((o) => ({ ...o, items: parse(o.items, []), extra: parse(o.extra, {}), notif: undefined })),
      counts: Object.fromEntries(counts.results.map((r) => [r.status, r.c])),
    });
  }
  if ((m = /^\/orders\/(\d+)$/.exec(path))) {
    const id = Number(m[1]);
    if (method === "PUT") {
      const o = await setStatus(env, id, (await body()).status);
      return o ? J({ ok: true }) : err("Topilmadi", 404);
    }
    if (method === "DELETE") {
      const o = await env.DB.prepare("SELECT notif FROM orders WHERE id=?").bind(id).first();
      for (const [chat, mid] of parse(o?.notif, [])) await tg(env, "deleteMessage", { chat_id: chat, message_id: mid });
      await env.DB.prepare("DELETE FROM orders WHERE id=?").bind(id).run();
      return J({ ok: true });
    }
  }
  if (method === "GET" && path === "/traffic") return J(await traffic(env));
  if (method === "GET" && path === "/analytics") return J(await analytics(env, url.searchParams.get("period"), url.searchParams.get("off")));
  if ((m = /^\/sales\/(\d+)$/.exec(path)) && method === "DELETE") {
    await ensureSales(env);
    await env.DB.prepare("DELETE FROM sales WHERE id=?").bind(Number(m[1])).run();
    return J({ ok: true });
  }
  if (method === "GET" && path === "/stats") return J(await stats(env, Math.min(365, Math.max(1, Number(url.searchParams.get("days")) || 30))));
  if (method === "PUT" && path === "/settings") {
    const b = await body();
    const stmts = [];
    const put = (k, v) => stmts.push(env.DB.prepare("INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").bind(k, String(v)));
    for (const k of TEXT_KEYS) if (k in b) put(k, str(b[k], 300));
    if ("usd_rate" in b) put("usd_rate", Math.max(0, Math.min(1e6, Math.round(num(b.usd_rate)))));
    if ("min_down_pct" in b) put("min_down_pct", Math.max(0, Math.min(90, num(b.min_down_pct))));
    if ("max_down_pct" in b) put("max_down_pct", Math.max(10, Math.min(95, num(b.max_down_pct))));
    if ("sync_enabled" in b) put("sync_enabled", b.sync_enabled ? "1" : "0");
    if ("plans" in b) {
      const plans = {};
      for (const [k, v] of Object.entries(b.plans || {})) {
        const mo = Math.round(num(k)), pc = num(v);
        if (mo >= 1 && mo <= 36 && pc >= 0 && pc <= 200) plans[mo] = Math.round(pc * 10) / 10;
      }
      if (!Object.keys(plans).length) return err("Kamida bitta muddat bo‘lishi kerak");
      put("plans", JSON.stringify(plans));
    }
    if (stmts.length) await env.DB.batch(stmts);
    return J({ ok: true });
  }
  if (method === "POST" && path === "/report") return J({ sent: await notifyAdmins(env, await weeklyReport(env)) });
  if (method === "POST" && path === "/setup-bot") return J(await setupBot(env, origin));
  if ((m = /^\/admins\/(\d+)$/.exec(path)) && method === "DELETE") {
    await env.DB.prepare("DELETE FROM admins WHERE tg_id=?").bind(Number(m[1])).run();
    return J({ ok: true });
  }
  return err("Topilmadi", 404);
}

/* ---------------- Haftalik hisobot (yakshanba 20:00 Toshkent) ---------------- */
const nextRun = () => {
  const n = new Date();
  let days = (7 - n.getUTCDay()) % 7;
  if (days === 0 && n.getUTCHours() >= 15) days = 7;
  return Date.UTC(n.getUTCFullYear(), n.getUTCMonth(), n.getUTCDate() + days, 15, 0, 0);
};
export class Scheduler {
  constructor(state, env) {
    this.state = state;
    this.env = env;
  }
  async fetch() {
    if (!(await this.state.storage.getAlarm())) await this.state.storage.setAlarm(nextRun());
    return J({ next: new Date((await this.state.storage.getAlarm()) || 0).toISOString() });
  }
  async alarm() {
    try {
      await notifyAdmins(this.env, await weeklyReport(this.env));
    } catch (e) {
      console.error(e);
    }
    await this.state.storage.setAlarm(nextRun());
  }
}
const ensureSchedule = (env) =>
  env.SCHED.get(env.SCHED.idFromName("weekly")).fetch("https://sched/ensure").then((r) => r.json()).catch(() => null);

const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "authorization,content-type,x-init-data",
  "access-control-allow-methods": "GET,POST,PUT,PATCH,DELETE,OPTIONS",
  "access-control-max-age": "86400",
};
const withCors = (r) => {
  const x = new Response(r.body, r);
  for (const [k, v] of Object.entries(CORS)) x.headers.set(k, v);
  return x;
};

export default {
  async scheduled(event, env, ctx) {
    ctx.waitUntil(
      (async () => {
        const S = await getSettings(env);
        if (S.sync_enabled !== "0") await syncChannel(env, 2);
      })().catch((e) => console.error("sync", e))
    );
  },
  async fetch(req, env, ctx) {
    const url = new URL(req.url);
    if (!url.pathname.startsWith("/api/")) return serveStatic(req);
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
    try {
      ctx.waitUntil(ensureSchedule(env));
      return withCors(await api(req, env, url));
    } catch (e) {
      console.error(e);
      return withCors(err("Server xatosi", 500));
    }
  },
};
