import type { Channel, ChannelId, Order, OrderStatus, Product, State, Listing } from "./types";
import { ean13CheckDigit, seeded } from "./utils";

export const CHANNEL_META: Record<ChannelId, { short: string; color: string }> = {
  website: { short: "WEB", color: "#3478F6" },
  telegram: { short: "TG", color: "#229ED9" },
  instagram: { short: "IG", color: "#D946EF" },
  facebook: { short: "FB", color: "#4F6BED" },
  uzum: { short: "UZ", color: "#7C3AED" },
  olx: { short: "OLX", color: "#0EA5A4" },
  yandex: { short: "YM", color: "#F59E0B" },
};

export const seedChannels = (): Channel[] => [
  { id: "website", name: "Veb-sayt", mode: "api", connected: true, markup: 0, note: "O‘z internet-do‘koningiz: REST API / webhook orqali." },
  { id: "telegram", name: "Telegram", mode: "api", connected: true, markup: 0, note: "Telegram Bot API orqali kanal va botga post joylash." },
  { id: "instagram", name: "Instagram", mode: "api", connected: true, markup: 0, note: "Meta Graph API — Business yoki Creator akkaunt talab etiladi." },
  { id: "facebook", name: "Facebook", mode: "api", connected: false, markup: 0, note: "Meta Graph API — Facebook sahifa ulanishi talab etiladi." },
  { id: "uzum", name: "Uzum Market", mode: "assisted", connected: true, markup: 12, note: "Yordamchi joylashtirish: shtrix-kod, narx va tavsif bilan tayyor paket; sotuvchi kabinetiga yuklanadi. To‘g‘ridan-to‘g‘ri API — Uzum ruxsatidan so‘ng." },
  { id: "olx", name: "OLX", mode: "assisted", connected: true, markup: 0, note: "Yordamchi joylashtirish: tayyor matn va rasmlar paketi, e’lonni sotuvchi tasdiqlaydi. To‘liq API — rasmiy ruxsatdan so‘ng." },
  { id: "yandex", name: "Yandex Market", mode: "planned", connected: false, markup: 10, note: "Rejalashtirilgan: Partner API kirishi va hamkor tasdig‘i talab etiladi. Hozircha eksport fayli tayyorlanadi." },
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

const ALL_CH: ChannelId[] = ["website", "telegram", "instagram", "facebook", "uzum", "olx", "yandex"];

function seedProducts(): Product[] {
  const created = new Date(Date.now() - 95 * 864e5).toISOString();
  return RAW.map((r, i) => {
    const base = `47800${String(1000000 + i * 7919).slice(-7)}`; // 12 raqam
    const barcode = base + ean13CheckDigit(base);
    const listings: Partial<Record<ChannelId, Listing>> = {};
    const alloc = allocate(r.stock);
    (["website", "telegram", "instagram", "uzum"] as ChannelId[]).forEach((c) => {
      listings[c] = { status: i % 5 === 3 && c === "uzum" ? "ready" : "published", allocated: alloc[c] ?? 0, updatedAt: created };
    });
    listings.olx = { status: i % 3 === 0 ? "manual" : "draft", allocated: 0 };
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
      images: [],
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
  const uz = Math.floor(stock * 0.4);
  const web = Math.floor(stock * 0.25);
  const ig = Math.floor(stock * 0.15);
  const tg = Math.floor(stock * 0.15);
  return { uzum: uz, website: web, instagram: ig, telegram: tg };
}

const NAMES = ["Dilnoza R.", "Aziz K.", "Malika T.", "Jasur N.", "Shahnoza A.", "Bekzod M.", "Nilufar S.", "Sardor U.", "Gulnora X.", "Otabek Y.", "Madina I.", "Javohir E."];

function seedOrders(products: Product[]): Order[] {
  const rnd = seeded(20261208);
  const orders: Order[] = [];
  const weights: [ChannelId, number][] = [["uzum", 0.38], ["website", 0.22], ["instagram", 0.18], ["telegram", 0.15], ["olx", 0.07]];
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

export const STATE_VERSION = 5;

export function createSeedState(): State {
  const products = seedProducts();
  const now = new Date().toISOString();
  return {
    version: STATE_VERSION,
    products,
    channels: seedChannels(),
    orders: seedOrders(products),
    members: [
      { id: "u_1", name: "Siz (egasi)", email: "owner@demo.omnix", role: "owner" },
      { id: "u_2", name: "Kontent menejer", email: "content@demo.omnix", role: "content" },
      { id: "u_3", name: "Ombor menejeri", email: "stock@demo.omnix", role: "manager" },
    ],
    activity: [
      { id: "a_1", at: now, text: "Demo ish maydoni yaratildi. Barcha ma’lumotlar namuna (illustrativ).", kind: "info" },
    ],
    settings: { company: "Demo kosmetika distribyutori", lowStock: 15, defaultLang: "uz", currency: "UZS", erpWebhook: "" },
    currentUserId: "u_1",
  };
}

export { ALL_CH };
