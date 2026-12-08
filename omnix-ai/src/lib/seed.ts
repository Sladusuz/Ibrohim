import type { Channel, ChannelId, Order, OrderStatus, Product, State, Listing } from "./types";
import { ean13CheckDigit, seeded } from "./utils";

export const CHANNEL_META: Record<ChannelId, { short: string; color: string }> = {
  website: { short: "WEB", color: "#3478F6" },
  telegram: { short: "TG", color: "#229ED9" },
  instagram: { short: "IG", color: "#D946EF" },
  facebook: { short: "FB", color: "#4F6BED" },
  uzum: { short: "UZ", color: "#7000FF" },
  olx: { short: "OLX", color: "#0EA5A4" },
  yandex: { short: "YM", color: "#FC3F1D" },
  wildberries: { short: "WB", color: "#A21CAF" },
};

export const seedChannels = (): Channel[] => [
  { id: "website", name: "Veb-sayt", mode: "api", connected: true, markup: 0, note: "O‘z internet-do‘koningiz: REST API / webhook orqali." },
  { id: "telegram", name: "Telegram", mode: "api", connected: true, markup: 0, note: "Kanalga post joylash + do‘kon boti: mijozlar botda buyurtma beradi, buyurtma avtomatik panelga tushadi." },
  { id: "instagram", name: "Instagram", mode: "api", connected: true, markup: 0, note: "Meta Graph API — Business yoki Creator akkaunt talab etiladi." },
  { id: "facebook", name: "Facebook", mode: "api", connected: false, markup: 0, note: "Meta Graph API — Facebook sahifa ulanishi talab etiladi." },
  { id: "uzum", name: "Uzum Market", mode: "api", connected: true, markup: 12, note: "Seller OpenAPI: narx, FBS qoldiq va buyurtmalar. Kartochka Uzum kabinetida yaratiladi va shtrix-kod orqali bog‘lanadi." },
  { id: "wildberries", name: "Wildberries", mode: "api", connected: true, markup: 15, note: "Seller API: kartochka yaratish, rasm, narx, FBS qoldiq va buyurtmalar statistikasi." },
  { id: "yandex", name: "Yandex Market", mode: "api", connected: false, markup: 10, note: "Partner API: katalogga qo‘shish, narx, qoldiq va buyurtmalar statistikasi." },
  { id: "olx", name: "OLX", mode: "api", connected: true, markup: 0, note: "OLX Partner API (OAuth): e’lon joylash va yangilash; xaridor xabarlari buyurtma sifatida olinadi." },
];

interface Raw {
  name: string;
  brand: string;
  category: string;
  price: number;
  cost: number;
  stock: number;
  volume: string;
  desc: string;
}

const RAW: Raw[] = [
  { name: "Namlantiruvchi yuz kremi", brand: "Lumina Skin", category: "Yuz parvarishi", price: 89000, cost: 52000, stock: 120, volume: "50 ml", desc: "Gialuron kislotali yengil krem. Barcha teri turlari uchun, kunlik foydalanishga mos." },
  { name: "Quyoshdan himoya kremi SPF50", brand: "Lumina Skin", category: "Quyoshdan himoya", price: 115000, cost: 68000, stock: 9, volume: "50 ml", desc: "Keng spektrli UVA/UVB himoya. Yog‘siz tekstura, oq iz qoldirmaydi." },
  { name: "Tozalovchi ko‘pik", brand: "PureLeaf", category: "Yuz parvarishi", price: 64000, cost: 35000, stock: 86, volume: "150 ml", desc: "Yumshoq tozalovchi ko‘pik. Terini quritmaydi, kundalik yuvinish uchun." },
  { name: "Tonik niacinamid bilan", brand: "PureLeaf", category: "Yuz parvarishi", price: 72000, cost: 41000, stock: 54, volume: "200 ml", desc: "Niacinamidli tonik teri rangini tekislashga yordam beradi." },
  { name: "Gilli yuz niqobi", brand: "Terra Botanica", category: "Niqoblar", price: 58000, cost: 30000, stock: 4, volume: "75 ml", desc: "Kaolin gilli niqob. Haftada 1–2 marta qo‘llash tavsiya etiladi." },
  { name: "Argan yog‘li shampun", brand: "Terra Botanica", category: "Soch parvarishi", price: 69000, cost: 38000, stock: 140, volume: "400 ml", desc: "Argan yog‘li shampun quruq va shikastlangan sochlar uchun." },
  { name: "Soch balzami", brand: "Terra Botanica", category: "Soch parvarishi", price: 66000, cost: 36000, stock: 97, volume: "400 ml", desc: "Sochni yumshatadi va taralishini osonlashtiradi." },
  { name: "Lab balzami", brand: "Lumina Skin", category: "Lab parvarishi", price: 29000, cost: 14000, stock: 210, volume: "4,5 g", desc: "Shiya moyli lab balzami, quruqlikdan himoya qiladi." },
  { name: "Qo‘l kremi", brand: "PureLeaf", category: "Tana parvarishi", price: 35000, cost: 18000, stock: 13, volume: "75 ml", desc: "Tez so‘riladigan qo‘l kremi, yopishqoqlik qoldirmaydi." },
  { name: "Tana losyoni", brand: "PureLeaf", category: "Tana parvarishi", price: 79000, cost: 44000, stock: 65, volume: "250 ml", desc: "Kun bo‘yi namlik beruvchi tana losyoni." },
  { name: "Mitsellyar suv", brand: "Lumina Skin", category: "Yuz parvarishi", price: 55000, cost: 29000, stock: 132, volume: "400 ml", desc: "Makiyajni yumshoq ketkazuvchi mitsellyar suv." },
  { name: "Ko‘z atrofi uchun krem", brand: "Lumina Skin", category: "Yuz parvarishi", price: 98000, cost: 57000, stock: 28, volume: "15 ml", desc: "Kofeinli krem ko‘z atrofidagi shishlarni kamaytirishga yordam beradi." },
];

const ALL_CH: ChannelId[] = ["website", "telegram", "instagram", "facebook", "uzum", "wildberries", "yandex", "olx"];

/** Sample product photos: Unsplash (Unsplash License, free for commercial use), no third-party brands visible. */
export const SAMPLE_PHOTOS = ["https://images.unsplash.com/photo-1763503839418-2b45c3d7a3c3?w=800&h=800&fit=crop&q=80&auto=format", "https://images.unsplash.com/photo-1616750819456-5cdee9b85d22?w=800&h=800&fit=crop&q=80&auto=format", "https://images.unsplash.com/photo-1623143445418-40c192fa3d11?w=800&h=800&fit=crop&q=80&auto=format", "https://images.unsplash.com/photo-1781344116880-029945a42b75?w=800&h=800&fit=crop&q=80&auto=format", "https://images.unsplash.com/photo-1626783416763-67a92e5e7266?w=800&h=800&fit=crop&q=80&auto=format", "https://images.unsplash.com/photo-1597931752949-98c74b5b159f?w=800&h=800&fit=crop&q=80&auto=format", "https://images.unsplash.com/photo-1597317628840-d3472f7aa7fc?w=800&h=800&fit=crop&q=80&auto=format", "https://images.unsplash.com/photo-1611080541599-8c6dbde6ed28?w=800&h=800&fit=crop&q=80&auto=format", "https://images.unsplash.com/photo-1737007516314-27508948ab4e?w=800&h=800&fit=crop&q=80&auto=format", "https://images.unsplash.com/photo-1718210719980-1f159546aeb2?w=800&h=800&fit=crop&q=80&auto=format", "https://images.unsplash.com/photo-1724085339140-531fe39625f7?w=800&h=800&fit=crop&q=80&auto=format", "https://images.unsplash.com/photo-1768235146463-328c98e7234d?w=800&h=800&fit=crop&q=80&auto=format"];

function seedProducts(): Product[] {
  const created = new Date(Date.now() - 95 * 864e5).toISOString();
  return RAW.map((r, i) => {
    const base = `47800${String(1000000 + i * 7919).slice(-7)}`; // 12 raqam
    const barcode = base + ean13CheckDigit(base);
    const listings: Partial<Record<ChannelId, Listing>> = {};
    const alloc = allocate(r.stock);
    (["website", "telegram", "instagram", "uzum", "wildberries"] as ChannelId[]).forEach((c) => {
      listings[c] = { status: i % 5 === 3 && c === "uzum" ? "ready" : "published", allocated: alloc[c] ?? 0, updatedAt: created };
    });
    listings.olx = { status: i % 3 === 0 ? "published" : "draft", allocated: 0 };
    return {
      id: `p_${i + 1}`,
      name: `${r.name} ${r.volume}`,
      sku: `${r.brand.split(" ")[0].slice(0, 3).toUpperCase()}-${String(1001 + i)}`,
      barcode,
      brand: r.brand,
      category: r.category,
      price: r.price,
      cost: r.cost,
      stock: r.stock,
      description: r.desc,
      language: "uz",
      images: [SAMPLE_PHOTOS[i]],
      attributes: { "Hajm": r.volume, "Ishlab chiqaruvchi mamlakat": "[tasdiqlanadi]" },
      channelAttributes: {
        uzum: { "Kategoriya ID": "[Uzum kategoriyasi]", "Kafolat": "Yo‘q" },
        instagram: { "Hashteglar": "#gozallik #teriparvarishi" },
      },
      listings,
      content: {},
      createdAt: created,
      updatedAt: created,
    };
  });
}

function allocate(stock: number): Partial<Record<ChannelId, number>> {
  const uz = Math.floor(stock * 0.3);
  const wb = Math.floor(stock * 0.2);
  const web = Math.floor(stock * 0.2);
  const ig = Math.floor(stock * 0.12);
  const tg = Math.floor(stock * 0.12);
  return { uzum: uz, wildberries: wb, website: web, instagram: ig, telegram: tg };
}

const NAMES = ["Dilnoza R.", "Aziz K.", "Malika T.", "Jasur N.", "Shahnoza A.", "Bekzod M.", "Nilufar S.", "Sardor U.", "Gulnora X.", "Otabek Y.", "Madina I.", "Javohir E."];

function seedOrders(products: Product[]): Order[] {
  const rnd = seeded(20261208);
  const orders: Order[] = [];
  const weights: [ChannelId, number][] = [["uzum", 0.3], ["wildberries", 0.2], ["website", 0.18], ["instagram", 0.14], ["telegram", 0.12], ["olx", 0.06]];
  let n = 1000;
  for (let day = 89; day >= 0; day--) {
    const growth = 1 + (89 - day) / 120;
    const count = Math.floor((4 + rnd() * 6) * growth);
    for (let k = 0; k < count; k++) {
      let r = rnd();
      let ch: ChannelId = "uzum";
      for (const [c, w] of weights) {
        if (r < w) { ch = c; break; }
        r -= w;
      }
      const itemsCount = 1 + Math.floor(rnd() * 2.2);
      const items = Array.from({ length: itemsCount }, () => {
        const p = products[Math.floor(rnd() ** 1.6 * products.length)];
        return { productId: p.id, qty: 1 + Math.floor(rnd() * 2), price: p.price };
      });
      const d = new Date(Date.now() - day * 864e5 - Math.floor(rnd() * 12) * 36e5);
      let status: OrderStatus = "delivered";
      if (day <= 1) status = rnd() < 0.6 ? "new" : "confirmed";
      else if (day <= 4) status = rnd() < 0.5 ? "shipped" : "confirmed";
      else if (rnd() < 0.05) status = "cancelled";
      orders.push({
        id: `o_${n}`,
        number: n++,
        date: d.toISOString(),
        channel: ch,
        customer: NAMES[Math.floor(rnd() * NAMES.length)],
        phone: `+998 9${Math.floor(rnd() * 10)} ${String(100 + Math.floor(rnd() * 900))} ${String(10 + Math.floor(rnd() * 90))} ${String(10 + Math.floor(rnd() * 90))}`,
        items,
        status,
      });
    }
  }
  return orders.sort((a, b) => b.date.localeCompare(a.date));
}

export const STATE_VERSION = 7;

export function createSeedState(): State {
  const products = seedProducts();
  const now = new Date().toISOString();
  return {
    version: STATE_VERSION,
    products,
    channels: seedChannels(),
    orders: seedOrders(products),
    members: [
      { id: "u_1", name: "Siz (egasi)", email: "owner@demo.impro", role: "owner" },
      { id: "u_2", name: "Kontent menejer", email: "content@demo.impro", role: "content" },
      { id: "u_3", name: "Ombor menejeri", email: "stock@demo.impro", role: "manager" },
    ],
    activity: [
      { id: "a_1", at: now, text: "Demo ish maydoni yaratildi. Barcha ma’lumotlar namuna (illustrativ).", kind: "info" },
    ],
    settings: { company: "Demo kosmetika distribyutori", lowStock: 15, defaultLang: "uz", currency: "UZS", erpWebhook: "" },
    currentUserId: "u_1",
  };
}

export { ALL_CH };
