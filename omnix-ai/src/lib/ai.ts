import type { Lang, Product } from "./types";

/**
 * Demo kontent generatori.
 * Ishlab chiqarish versiyasida bu qatlam backend orqali OpenAI API ga ulanadi.
 * Demo rejimida faqat mahsulot kartasidagi TASDIQLANGAN maydonlardan shablon asosida matn yig‘iladi —
 * hech qanday yangi fakt (tarkib, sertifikat, natija) qo‘shilmaydi.
 */

export type ContentKind = "marketplace" | "instagram" | "telegram" | "seo";
export type Tone = "neutral" | "friendly" | "premium";

export const KIND_LABEL: Record<ContentKind, string> = {
  marketplace: "Marketpleys tavsifi",
  instagram: "Instagram caption",
  telegram: "Telegram post",
  seo: "SEO kontent",
};

const DICT: Record<string, { ru: string; en: string }> = {
  "namlantiruvchi": { ru: "увлажняющий", en: "moisturizing" },
  "yuz": { ru: "для лица", en: "face" },
  "kremi": { ru: "крем", en: "cream" },
  "krem": { ru: "крем", en: "cream" },
  "quyoshdan": { ru: "солнцезащитный", en: "sun" },
  "himoya": { ru: "защита", en: "protection" },
  "tozalovchi": { ru: "очищающая", en: "cleansing" },
  "ko‘pik": { ru: "пенка", en: "foam" },
  "tonik": { ru: "тоник", en: "toner" },
  "niacinamid": { ru: "ниацинамид", en: "niacinamide" },
  "bilan": { ru: "с", en: "with" },
  "gilli": { ru: "глиняная", en: "clay" },
  "niqobi": { ru: "маска", en: "mask" },
  "argan": { ru: "аргановое", en: "argan" },
  "yog‘li": { ru: "с маслом", en: "oil" },
  "shampun": { ru: "шампунь", en: "shampoo" },
  "soch": { ru: "для волос", en: "hair" },
  "balzami": { ru: "бальзам", en: "conditioner" },
  "lab": { ru: "для губ", en: "lip" },
  "qo‘l": { ru: "для рук", en: "hand" },
  "tana": { ru: "для тела", en: "body" },
  "losyoni": { ru: "лосьон", en: "lotion" },
  "mitsellyar": { ru: "мицеллярная", en: "micellar" },
  "suv": { ru: "вода", en: "water" },
  "ko‘z": { ru: "для глаз", en: "eye" },
  "atrofi": { ru: "вокруг", en: "area" },
  "uchun": { ru: "", en: "" },
  "parvarishi": { ru: "уход", en: "care" },
  "niqoblar": { ru: "маски", en: "masks" },
};

const CAT: Record<string, { ru: string; en: string }> = {
  "Yuz parvarishi": { ru: "Уход за лицом", en: "Face care" },
  "Quyoshdan himoya": { ru: "Защита от солнца", en: "Sun care" },
  "Niqoblar": { ru: "Маски", en: "Masks" },
  "Soch parvarishi": { ru: "Уход за волосами", en: "Hair care" },
  "Lab parvarishi": { ru: "Уход за губами", en: "Lip care" },
  "Tana parvarishi": { ru: "Уход за телом", en: "Body care" },
};

function normalizeApos(s: string) {
  return s.replace(/[ʻ'`’]/g, "‘");
}

export function translateName(name: string, to: Lang): { text: string; unknown: string[] } {
  if (to === "uz") return { text: name, unknown: [] };
  const unknown: string[] = [];
  const out = name.split(/\s+/).map((w) => {
    const key = normalizeApos(w.toLowerCase());
    if (/^[\d.,]+$/.test(w) || /^(ml|g|kg|l|spf\d+)$/i.test(w) || /^\d/.test(w)) return w.replace(/ml$/i, to === "ru" ? "мл" : "ml");
    const hit = DICT[key];
    if (hit) return hit[to];
    if (/^[A-Z]/.test(w)) return w; // brend yoki qisqartma
    unknown.push(w);
    return w;
  });
  let text = out.filter(Boolean).join(" ").replace(/\s+/g, " ").trim();
  text = text.charAt(0).toUpperCase() + text.slice(1);
  return { text, unknown };
}

export function translateCategory(c: string, to: Lang) {
  if (to === "uz") return c;
  return CAT[c]?.[to] ?? c;
}

const price = (n: number) => n.toLocaleString("ru-RU").replace(/ /g, " ");

function attrs(p: Product) {
  return Object.entries(p.attributes).filter(([, v]) => v && !v.includes("["));
}

export interface GenOptions {
  tone: Tone;
  lang: Lang;
  includePrice: boolean;
  shopHandle: string;
}

export interface GenResult {
  text: string;
  warnings: string[];
}

export function generate(kind: ContentKind, p: Product, o: GenOptions): GenResult {
  const warnings: string[] = [];
  const tr = translateName(p.name, o.lang);
  if (tr.unknown.length) warnings.push(`Tarjima lug‘atida topilmagan so‘zlar: ${tr.unknown.join(", ")} — tekshirib chiqing.`);
  const name = tr.text;
  const cat = translateCategory(p.category, o.lang);
  const a = attrs(p);
  if (!p.description) warnings.push("Mahsulot tavsifi bo‘sh — matn faqat nom va atributlardan tuzildi.");
  if (o.lang !== "uz" && p.description) warnings.push("Asl tavsif o‘zbek tilida — ishlab chiqarishda AI tarjima qiladi; demo uni o‘zgarishsiz qo‘shmaydi.");
  const desc = o.lang === "uz" ? p.description : "";
  const L = LOCALE[o.lang];

  const hello = o.tone === "friendly" ? L.friendly : o.tone === "premium" ? L.premium : "";

  switch (kind) {
    case "marketplace": {
      const lines = [
        `${name}`,
        ``,
        hello,
        desc,
        ``,
        `${L.specs}:`,
        `• ${L.brand}: ${p.brand}`,
        `• ${L.category}: ${cat}`,
        ...a.map(([k, v]) => `• ${o.lang === "uz" ? k : L.attr(k)}: ${v}`),
        `• SKU: ${p.sku}`,
        p.barcode ? `• ${L.barcode}: ${p.barcode}` : "",
        o.includePrice ? `\n${L.price}: ${price(p.price)} ${L.sum}` : "",
        ``,
        L.original,
      ];
      return { text: tidy(lines), warnings };
    }
    case "instagram": {
      const tags = [
        "#" + p.brand.replace(/\s+/g, "").toLowerCase(),
        "#" + cat.replace(/\s+/g, "").toLowerCase(),
        ...L.tags,
      ];
      const extra = p.channelAttributes.instagram?.["Hashteglar"];
      const lines = [
        `${hello || L.igHook} ${name}`,
        desc ? desc : "",
        o.includePrice ? `${L.price}: ${price(p.price)} ${L.sum}` : "",
        L.igCta,
        ``,
        [...tags, ...(extra ? extra.split(/\s+/) : [])].filter((t, i, arr) => arr.indexOf(t) === i).join(" "),
      ];
      return { text: tidy(lines), warnings };
    }
    case "telegram": {
      const lines = [
        `🆕 ${name}`,
        ``,
        desc,
        ``,
        p.brand ? `▫️ ${L.brand}: ${p.brand}` : "",
        ...a.map(([k, v]) => `▫️ ${o.lang === "uz" ? k : L.attr(k)}: ${v}`),
        o.includePrice ? `💳 ${L.price}: ${price(p.price)} ${L.sum}` : "",
        ``,
        o.shopHandle ? `${L.tgCta} ${o.shopHandle}` : "",
      ];
      return { text: tidy(lines), warnings };
    }
    case "seo": {
      const title = `${name} — ${p.brand} | ${cat}`.slice(0, 70);
      const meta = `${name}. ${L.metaTail(p.brand)}`.slice(0, 160);
      const words = Array.from(new Set([...name.toLowerCase().split(/\s+/), p.brand.toLowerCase(), cat.toLowerCase()].filter((w) => w.length > 2 && !/^\d/.test(w))));
      const slug = (o.lang === "ru" ? translateName(p.name, "en").text : name)
        .toLowerCase()
        .replace(/[‘’ʻ']/g, "")
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "");
      const lines = [
        `Title (${title.length}/70): ${title}`,
        `Meta description (${meta.length}/160): ${meta}`,
        `H1: ${name}`,
        `URL: /products/${slug || p.sku.toLowerCase()}`,
        `${L.keywords}: ${words.join(", ")}`,
      ];
      return { text: lines.join("\n"), warnings };
    }
  }
}

function tidy(lines: string[]) {
  return lines
    .filter((l, i, arr) => !(l === "" && arr[i - 1] === ""))
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

const LOCALE: Record<Lang, {
  specs: string; brand: string; category: string; barcode: string; price: string; sum: string; original: string;
  friendly: string; premium: string; igHook: string; igCta: string; tgCta: string; tags: string[]; keywords: string;
  attr: (k: string) => string; metaTail: (b: string) => string;
}> = {
  uz: {
    specs: "Xususiyatlari", brand: "Brend", category: "Kategoriya", barcode: "Shtrix-kod", price: "Narxi", sum: "so‘m",
    original: "Rasm va qadoq ishlab chiqaruvchining asl ko‘rinishida taqdim etilgan.",
    friendly: "Sizning kundalik parvarishingiz uchun!", premium: "Har kuni sifatni his qiling.", igHook: "Yangi:",
    igCta: "Buyurtma uchun Direct’ga yozing yoki profil havolasiga o‘ting.", tgCta: "Buyurtma berish:",
    tags: ["#gozallik", "#parvarish", "#uzbekistan"], keywords: "Kalit so‘zlar",
    attr: (k) => k, metaTail: (b) => `${b} brendining asl mahsuloti. O‘zbekiston bo‘ylab yetkazib berish shartlari do‘konda ko‘rsatilgan.`,
  },
  ru: {
    specs: "Характеристики", brand: "Бренд", category: "Категория", barcode: "Штрихкод", price: "Цена", sum: "сум",
    original: "Фото и упаковка представлены в оригинальном виде производителя.",
    friendly: "Для вашего ежедневного ухода!", premium: "Почувствуйте качество каждый день.", igHook: "Новинка:",
    igCta: "Для заказа пишите в Direct или переходите по ссылке в профиле.", tgCta: "Заказать:",
    tags: ["#красота", "#уход", "#ташкент"], keywords: "Ключевые слова",
    attr: (k) => ({ "Hajm": "Объём", "Rang": "Цвет", "Ishlab chiqaruvchi mamlakat": "Страна производства" } as Record<string, string>)[k] ?? k,
    metaTail: (b) => `Оригинальная продукция бренда ${b}. Условия доставки по Узбекистану указаны в магазине.`,
  },
  en: {
    specs: "Specifications", brand: "Brand", category: "Category", barcode: "Barcode", price: "Price", sum: "UZS",
    original: "Photos and packaging are shown exactly as provided by the manufacturer.",
    friendly: "Made for your everyday routine!", premium: "Feel the quality every day.", igHook: "New:",
    igCta: "DM us to order or tap the link in bio.", tgCta: "Order here:",
    tags: ["#beauty", "#skincare", "#uzbekistan"], keywords: "Keywords",
    attr: (k) => ({ "Hajm": "Volume", "Rang": "Color", "Ishlab chiqaruvchi mamlakat": "Country of origin" } as Record<string, string>)[k] ?? k,
    metaTail: (b) => `Original ${b} product. Delivery terms across Uzbekistan are listed in the store.`,
  },
};
