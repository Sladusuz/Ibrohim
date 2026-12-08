/**
 * Telegram shop bot: customers browse the catalog, add to cart, share a phone number and an address;
 * the order goes to the server inbox and from there into the seller's admin panel.
 * Every workspace uses its own bot (its own token), so each seller has a separate shop.
 */
import type { Product, State } from "../src/lib/types";
import type { InboxOrder } from "./marketplaces";

export interface BotDeps {
  db: D1Database;
  workspaceId: string;
  origin: string;
  adminChatId?: string;
  readState: () => Promise<State>;
  addInbox: (orders: InboxOrder[]) => Promise<void>;
  tg: (method: string, payload: Record<string, unknown>) => Promise<Record<string, unknown>>;
}

interface Sess {
  cart: { id: string; q: number }[];
  step?: "phone" | "address";
  phone?: string;
}

const PER = 8;
const MENU = { keyboard: [[{ text: "🛍 Katalog" }, { text: "🧺 Savat" }]], resize_keyboard: true };
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const sum = (n: number) => `${String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, " ")} so‘m`;

async function getSess(d: BotDeps, chat: string): Promise<Sess> {
  const r = await d.db.prepare("SELECT data FROM bot_sessions WHERE workspace_id = ? AND chat_id = ?").bind(d.workspaceId, chat).first<{ data: string }>();
  try {
    return r ? (JSON.parse(r.data) as Sess) : { cart: [] };
  } catch {
    return { cart: [] };
  }
}
const saveSess = (d: BotDeps, chat: string, s: Sess) =>
  d.db.prepare("INSERT OR REPLACE INTO bot_sessions (workspace_id, chat_id, data, updated_at) VALUES (?, ?, ?, ?)").bind(d.workspaceId, chat, JSON.stringify(s), Date.now()).run();

function catalog(s: State) {
  const markup = s.channels.find((c) => c.id === "telegram")?.markup ?? 0;
  const inStock = s.products.filter((p) => p.stock > 0 && p.price > 0);
  const listed = inStock.filter((p) => p.listings.telegram);
  const list = listed.length ? listed : inStock;
  const price = (p: Product) => Math.round((p.price * (1 + markup / 100)) / 100) * 100;
  return { list, price };
}

function imageUrl(d: BotDeps, p: Product) {
  const img = p.images[0];
  if (!img) return null;
  if (img.startsWith("/api/images/")) return d.origin + img;
  if (img.startsWith("https://")) return img;
  return null;
}

async function showCatalog(d: BotDeps, chat: string, page: number) {
  const s = await d.readState();
  const { list, price } = catalog(s);
  if (!list.length) return d.tg("sendMessage", { chat_id: chat, text: "Hozircha sotuvdagi mahsulot yo‘q.", reply_markup: MENU });
  const pages = Math.ceil(list.length / PER);
  const pg = Math.min(Math.max(0, page), pages - 1);
  const rows = list.slice(pg * PER, pg * PER + PER).map((p) => [{ text: `${p.name} — ${sum(price(p))}`.slice(0, 60), callback_data: `p:${p.id}` }]);
  const nav = [];
  if (pg > 0) nav.push({ text: "⬅️", callback_data: `c:${pg - 1}` });
  if (pg < pages - 1) nav.push({ text: "➡️", callback_data: `c:${pg + 1}` });
  if (nav.length) rows.push(nav);
  return d.tg("sendMessage", { chat_id: chat, text: `🛍 <b>${esc(s.settings.company || "Katalog")}</b> — ${list.length} ta mahsulot${pages > 1 ? ` (${pg + 1}/${pages})` : ""}`, parse_mode: "HTML", reply_markup: { inline_keyboard: rows } });
}

async function showProduct(d: BotDeps, chat: string, id: string) {
  const s = await d.readState();
  const { list, price } = catalog(s);
  const p = list.find((x) => x.id === id);
  if (!p) return d.tg("sendMessage", { chat_id: chat, text: "Bu mahsulot hozir sotuvda yo‘q.", reply_markup: MENU });
  const caption = [`<b>${esc(p.name)}</b>`, p.brand ? esc(p.brand) : "", "", `💰 <b>${sum(price(p))}</b>`, `📦 Mavjud: ${p.stock} dona`, p.description ? `\n${esc(p.description.slice(0, 600))}` : ""].filter((x, i) => x || i === 2).join("\n");
  const qtys = [1, 2, 3, 5].filter((q) => q <= p.stock).map((q) => ({ text: `+${q}`, callback_data: `a:${p.id}:${q}` }));
  const reply_markup = { inline_keyboard: [qtys, [{ text: "🛍 Katalog", callback_data: "c:0" }, { text: "🧺 Savat", callback_data: "cart" }]] };
  const photo = imageUrl(d, p);
  if (photo) {
    try {
      return await d.tg("sendPhoto", { chat_id: chat, photo, caption: caption.slice(0, 1024), parse_mode: "HTML", reply_markup });
    } catch {
      /* rasm yuklanmasa matn yuboriladi */
    }
  }
  return d.tg("sendMessage", { chat_id: chat, text: caption.slice(0, 4096), parse_mode: "HTML", reply_markup });
}

async function showCart(d: BotDeps, chat: string, sess: Sess) {
  const s = await d.readState();
  const { list, price } = catalog(s);
  const lines = sess.cart.map((c) => ({ c, p: list.find((x) => x.id === c.id) })).filter((x) => x.p);
  if (!lines.length) return d.tg("sendMessage", { chat_id: chat, text: "🧺 Savat bo‘sh. Katalogdan mahsulot tanlang.", reply_markup: { inline_keyboard: [[{ text: "🛍 Katalog", callback_data: "c:0" }]] } });
  const total = lines.reduce((t, x) => t + price(x.p!) * x.c.q, 0);
  const text = ["🧺 <b>Savat</b>", "", ...lines.map((x) => `• ${esc(x.p!.name)} × ${x.c.q} = ${sum(price(x.p!) * x.c.q)}`), "", `Jami: <b>${sum(total)}</b>`].join("\n");
  return d.tg("sendMessage", { chat_id: chat, text, parse_mode: "HTML", reply_markup: { inline_keyboard: [[{ text: "✅ Buyurtma berish", callback_data: "co" }], [{ text: "🛍 Davom etish", callback_data: "c:0" }, { text: "🗑 Tozalash", callback_data: "clr" }]] } });
}

async function placeOrder(d: BotDeps, chat: string, sess: Sess, address: string, from: Record<string, any>) {
  const s = await d.readState();
  const { list, price } = catalog(s);
  const items = [];
  for (const c of sess.cart) {
    const p = list.find((x) => x.id === c.id);
    if (!p) continue;
    if (c.q > p.stock) return d.tg("sendMessage", { chat_id: chat, text: `“${p.name}” dan faqat ${p.stock} dona qoldi. Savatni o‘zgartiring.`, reply_markup: MENU });
    items.push({ productId: p.id, sku: p.sku, title: p.name, qty: c.q, price: price(p) });
  }
  if (!items.length) {
    await saveSess(d, chat, { cart: [] });
    return d.tg("sendMessage", { chat_id: chat, text: "Savatdagi mahsulotlar sotuvda qolmadi.", reply_markup: MENU });
  }
  const code = Date.now().toString(36).toUpperCase().slice(-6);
  const name = [from.first_name, from.last_name].filter(Boolean).join(" ") || "Telegram mijozi";
  const order: InboxOrder = {
    externalId: `tg:${chat}:${code}`,
    channel: "telegram",
    date: new Date().toISOString(),
    customer: from.username ? `${name} (@${from.username})` : name,
    phone: sess.phone || "—",
    address,
    note: `Telegram bot buyurtmasi ${code}`,
    items,
    status: "new",
  };
  await d.addInbox([order]);
  await saveSess(d, chat, { cart: [] });
  const total = items.reduce((t, i) => t + i.qty * i.price, 0);
  const body = [...items.map((i) => `• ${esc(i.title)} × ${i.qty} = ${sum(i.qty * i.price)}`), `Jami: <b>${sum(total)}</b>`].join("\n");
  await d.tg("sendMessage", { chat_id: chat, text: `✅ <b>Buyurtmangiz qabul qilindi!</b>\nRaqam: <b>${code}</b>\n\n${body}\n\nTez orada siz bilan bog‘lanamiz.`, parse_mode: "HTML", reply_markup: MENU });
  if (d.adminChatId) {
    await d.tg("sendMessage", { chat_id: d.adminChatId, text: `🔔 <b>Yangi buyurtma ${code}</b> (Telegram bot)\n👤 ${esc(order.customer)}\n📱 ${esc(order.phone)}\n📍 ${esc(address)}\n\n${body}`, parse_mode: "HTML" }).catch(() => undefined);
  }
}

const askPhone = (d: BotDeps, chat: string) =>
  d.tg("sendMessage", { chat_id: chat, text: "📱 Telefon raqamingizni yuboring (pastdagi tugma) yoki +998… ko‘rinishida yozing.", reply_markup: { keyboard: [[{ text: "📱 Raqamni yuborish", request_contact: true }]], resize_keyboard: true, one_time_keyboard: true } });
const askAddress = (d: BotDeps, chat: string) =>
  d.tg("sendMessage", { chat_id: chat, text: "📍 Yetkazib berish manzilini yozing (shahar, ko‘cha, uy).", reply_markup: { keyboard: [[{ text: "🚶 O‘zim olib ketaman" }]], resize_keyboard: true, one_time_keyboard: true } });

export async function handleUpdate(d: BotDeps, u: any) {
  if (u.callback_query) {
    const q = u.callback_query;
    const chat = String(q.message?.chat?.id ?? q.from.id);
    const data = String(q.data || "");
    await d.tg("answerCallbackQuery", { callback_query_id: q.id }).catch(() => undefined);
    const sess = await getSess(d, chat);
    if (data.startsWith("c:")) return showCatalog(d, chat, Number(data.slice(2)) || 0);
    if (data.startsWith("p:")) return showProduct(d, chat, data.slice(2));
    if (data === "cart") return showCart(d, chat, sess);
    if (data === "clr") {
      await saveSess(d, chat, { cart: [] });
      return d.tg("sendMessage", { chat_id: chat, text: "🗑 Savat tozalandi.", reply_markup: MENU });
    }
    if (data === "co") {
      if (!sess.cart.length) return showCart(d, chat, sess);
      await saveSess(d, chat, { ...sess, step: "phone" });
      return askPhone(d, chat);
    }
    const a = data.match(/^a:(.+):(\d+)$/);
    if (a) {
      const s = await d.readState();
      const { list, price } = catalog(s);
      const p = list.find((x) => x.id === a[1]);
      if (!p) return d.tg("sendMessage", { chat_id: chat, text: "Bu mahsulot hozir sotuvda yo‘q." });
      const cart = [...sess.cart];
      const row = cart.find((c) => c.id === p.id);
      const q2 = Math.min(p.stock, (row?.q ?? 0) + Number(a[2]));
      if (row) row.q = q2;
      else cart.push({ id: p.id, q: q2 });
      await saveSess(d, chat, { ...sess, cart, step: undefined });
      const total = cart.reduce((t, c) => {
        const x = list.find((y) => y.id === c.id);
        return t + (x ? price(x) * c.q : 0);
      }, 0);
      return d.tg("sendMessage", { chat_id: chat, text: `✅ ${p.name} — savatda ${q2} dona.\nSavat jami: ${sum(total)}`, reply_markup: { inline_keyboard: [[{ text: "✅ Buyurtma berish", callback_data: "co" }], [{ text: "🛍 Davom etish", callback_data: "c:0" }, { text: "🧺 Savat", callback_data: "cart" }]] } });
    }
    return;
  }

  const msg = u.message;
  if (!msg?.chat) return;
  const chat = String(msg.chat.id);
  const text = String(msg.text || "").trim();
  if (text === "/id" || text.startsWith("/id@")) return d.tg("sendMessage", { chat_id: chat, text: `Bu chat ID: ${chat}\nBuyurtma xabarlari shu yerga kelishi uchun uni Impro → Kanallar → Telegram → “Admin chat ID” maydoniga kiriting.` });
  if (msg.chat.type !== "private") return;

  const sess = await getSess(d, chat);
  if (msg.contact?.phone_number && sess.step === "phone") {
    await saveSess(d, chat, { ...sess, phone: String(msg.contact.phone_number), step: "address" });
    return askAddress(d, chat);
  }
  if (text.startsWith("/start")) {
    const param = text.split(/\s+/)[1];
    await saveSess(d, chat, { ...sess, step: undefined });
    if (param) return showProduct(d, chat, param);
    const s = await d.readState();
    await d.tg("sendMessage", { chat_id: chat, text: `Assalomu alaykum! 👋\n<b>${esc(s.settings.company || "Do‘kon")}</b> botiga xush kelibsiz. Mahsulotni tanlang, savatga qo‘shing va buyurtma bering.`, parse_mode: "HTML", reply_markup: MENU });
    return showCatalog(d, chat, 0);
  }
  if (text === "🛍 Katalog" || text === "/catalog") return showCatalog(d, chat, 0);
  if (text === "🧺 Savat" || text === "/cart") return showCart(d, chat, sess);
  if (sess.step === "phone") {
    if (/^\+?[\d\s()-]{9,18}$/.test(text)) {
      await saveSess(d, chat, { ...sess, phone: text, step: "address" });
      return askAddress(d, chat);
    }
    return askPhone(d, chat);
  }
  if (sess.step === "address" && text) {
    return placeOrder(d, chat, sess, text === "🚶 O‘zim olib ketaman" ? "Olib ketish (do‘kondan)" : text.slice(0, 300), msg.from ?? {});
  }
  return d.tg("sendMessage", { chat_id: chat, text: "Katalogni ko‘rish uchun “🛍 Katalog” tugmasini bosing.", reply_markup: MENU });
}
