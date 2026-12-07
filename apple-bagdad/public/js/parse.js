// Telegram kanal post matnidan mahsulot ma'lumotlarini ajratib olish.
// Admin panel ("Post matnidan to'ldirish") va server (kanaldan import) shu funksiyani ishlatadi.

const KEYCAP = { "0️⃣": "0", "1️⃣": "1", "2️⃣": "2", "3️⃣": "3", "4️⃣": "4", "5️⃣": "5", "6️⃣": "6", "7️⃣": "7", "8️⃣": "8", "9️⃣": "9" };
const keycaps = (s) => Object.entries(KEYCAP).reduce((a, [k, v]) => a.split(k).join(v), s);
const cap = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);

export function categoryOf(name) {
  const n = (name || "").toLowerCase();
  if (n.includes("iphone")) return "iPhone";
  if (n.includes("samsung") || n.includes("galaxy")) return "Samsung";
  if (n.includes("honor")) return "Honor";
  if (n.includes("xiaomi") || n.includes("redmi") || n.includes("poco")) return "Xiaomi";
  if (/(ipad|macbook|watch|airpods)/.test(n)) return "Apple qurilmalari";
  return "Aksessuarlar";
}

const URL_RE = /(?:https?:\/\/|\b(?=(?:t\.me|youtu\.be|(?:www\.)?youtube\.com|(?:www\.)?instagram\.com|(?:vm\.)?tiktok\.com)\/))[^\s<>"'«»]+/gi;
const VIDEO_LINE = /(holat|video|vidyo|obzor|ko[ʻ‘’'`]?r|видео|обзор|состояни|🎥|📹|🎬|▶|📽)/i;
const VIDEO_HOST = /(youtu\.?be|youtube\.com|instagram\.com\/(reel|p|tv)\/|tiktok\.com|drive\.google|t\.me\/(c\/)?[\w]+\/\d+)/i;
const cleanUrl = (u) => {
  u = u.replace(/[.,;:!?)\]]+$/, "");
  return /^https?:\/\//i.test(u) ? u : "https://" + u;
};
/** Post ichidan telefon holati videosiga havola (bo'lmasa — "") */
export function videoOf(text) {
  const lines = String(text || "").split("\n");
  const all = [];
  for (const l of lines) for (const m of l.matchAll(URL_RE)) all.push({ u: cleanUrl(m[0]), l });
  // Kanal/sotuvchi profiliga oddiy havolalar (t.me/apple_bagdad) — video emas
  const ok = all.filter(({ u }) => !/^https?:\/\/(t\.me|telegram\.me)\/[\w+]+\/?$/i.test(u) && !/^tel:/i.test(u));
  const hit = ok.find(({ u, l }) => VIDEO_LINE.test(l) && !/^\s*[✈📢]/u.test(l)) || ok.find(({ u }) => VIDEO_HOST.test(u));
  return hit ? hit.u.slice(0, 300) : "";
}

export function parsePost(text) {
  if (!text) return null;
  const t = keycaps(String(text));
  const lines = t.split("\n").map((l) => l.trim()).filter(Boolean);
  const pm = /narxi[^\d]*([\d\s]+)/i.exec(t);
  const price = pm ? Number(pm[1].replace(/\s/g, "")) : 0;

  let name = (lines.find((l) => l.startsWith("#")) || "").replace(/^#/, "");
  if (!name) name = lines.find((l) => !/^😎+$/u.test(l) && !/narxi/i.test(l)) || "";
  name = name
    .replace(/[🖤🍏😎🔥✨]/gu, "")
    .replace(/^SamsungGalaxy/i, "Samsung Galaxy ")
    .replace(/^HONOR/, "Honor")
    .replace(/\s+/g, " ")
    .trim();

  const get = (emoji) => {
    const l = lines.find((x) => x.startsWith(emoji));
    return l ? l.slice(emoji.length).replace(/^️/, "").replace(URL_RE, "").replace(/[:\-–—]\s*$/, "").replace(/\s+/g, " ").trim() : "";
  };
  const mem = get("📂");
  const bat = get("⚡");
  const region = get("🌐");
  const box = get("🔽");
  const condRaw = get("⚙");
  const imei = get("✔");
  const color = get("✨");
  const fresh = get("🆕");

  const specs = {};
  let battery = "", cycle = "";
  if (bat) {
    const m = /(\d{2,3})/.exec(bat);
    const c = /(?:цикл|sikl|cycle)\s*:?\s*(\d+)/i.exec(bat);
    if (m) battery = m[1];
    if (c) cycle = c[1];
  }
  // sikl boshqa qatorda yozilgan bo'lsa ham topamiz: "🔄 Sikl: 320", "320 sikl", "Цикл 150"
  if (!cycle) {
    const c2 = /(?:sikl|cikl|цикл|сикл|cycle)\w*\s*(?:soni)?\s*[:\-–—]?\s*(\d{1,4})\b/i.exec(t) || /\b(\d{1,4})\s*(?:ta\s*)?(?:sikl|cikl|цикл|сикл|cycle)/i.exec(t);
    if (c2 && Number(c2[1]) > 0) cycle = c2[1];
  }
  let cond = "", warranty = "";
  if (/kafolat/i.test(condRaw)) warranty = condRaw.replace(/kafolatli/i, "kafolat");
  else if (condRaw) cond = cap(condRaw.replace(/^holati\s*/i, ""));
  if (fresh) cond = "Yangi";

  if (battery) specs["Batareya"] = battery + "%";
  if (cycle) specs["Zaryad sikli"] = cycle;
  if (region) specs["Region / SIM"] = region;
  if (box) specs["Komplekt"] = cap(box.replace(/xujjat/gi, "hujjat"));
  if (cond) specs["Holati"] = cond;
  if (warranty) specs["Kafolat"] = cap(warranty);
  if (color) specs["Rangi"] = color;
  if (imei) specs["IMEI"] = cap(imei.replace(/roʻyxatidan|roʻyxatdan/gi, "ro‘yxatdan"));
  if (/trade\s*-?in\s*mavjud/i.test(t)) specs["Trade-in"] = "Mavjud";
  const video = videoOf(t);
  if (video) specs["Video"] = video;

  const note = lines.filter((l) => l.startsWith("❕") || l.startsWith("❗")).map((l) => l.replace(/^[❕❗]\s*/u, "")).join("\n");
  const category = categoryOf(name);
  return {
    name: name.slice(0, 120),
    category,
    price,
    mem: mem.slice(0, 30),
    color: color.slice(0, 40),
    cond: cond.slice(0, 30),
    is_new: fresh ? 1 : 0,
    specs,
    description: note,
  };
}

/** Post "sotildi" deb belgilanganmi? */
export const isSold = (text) =>
  /(sotildi|sotilgan|sotib\s*olindi|sotuvdan\s*olindi|\bsold\b|продан|продано|сотилди|сотилган)/i.test(
    String(text || "").normalize("NFKC").replace(/[\u0300-\u036f\u200b-\u200d\ufe0f]/g, ""),
  );
