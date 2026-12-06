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
    return l ? l.slice(emoji.length).replace(/^️/, "").replace(/\s+/g, " ").trim() : "";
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
export const isSold = (text) => /(sotildi|sotilgan|sotib\s*olindi|\bsold\b|продан|продано)/i.test(String(text || ""));
