/**
 * Impro AI platform bot (@improai_bot): the seller's own control panel in Telegram.
 *
 * - The menu button opens the full web app as a Telegram Mini App (login via initData).
 * - Linked users get the whole workspace in chat: report, orders (incoming + status changes),
 *   products (search, price, stock, delete, new product with photo), low stock, AI content,
 *   publishing to the connected Telegram channel, channels overview and settings.
 * - New incoming orders (shop bot, OLX, marketplaces) are pushed to linked users.
 *
 * Workspace data is one versioned JSON state; every change here is a read → modify → write
 * with the version check, so the web panel and the bot never overwrite each other.
 */
import type { ChannelId, Order, OrderStatus, Product, Role, State } from "../src/lib/types";
import type { InboxOrder } from "./marketplaces";

export interface Link {
  tgId: string;
  userId: string;
  workspaceId: string;
  role: Role;
  name: string;
  email: string;
  notify: boolean;
  admin: boolean;
}

export interface EverywhereResult {
  channels: { channel: string; name: string; ok: number; failed: number; detail: string }[];
  products: number;
}

export interface AdminStats {
  users: number; users1: number; users7: number; wss: number; tgUsers: number; conns: number; leads: number; pubs: number;
  recent: { name: string; email: string; created_at: string; company: string | null }[];
  recentLeads: { name: string; company: string; phone: string; created_at: string }[];
}

export interface PDeps {
  db: D1Database;
  origin: string;
  botUsername: string;
  tg: (method: string, payload: Record<string, unknown>) => Promise<any>; // eslint-disable-line @typescript-eslint/no-explicit-any
  fileBytes: (fileId: string) => Promise<{ bytes: Uint8Array; mime: string } | null>;
  readState: (ws: string) => Promise<{ state: State; version: number }>;
  writeState: (ws: string, state: State, base: number) => Promise<number | null>;
  ai: (input: { kind: string; lang: string; tone: string; includePrice: boolean; shop: string; product: Record<string, unknown> }) => Promise<{ text: string }>;
  publishTelegram: (ws: string, p: Product, caption: string) => Promise<string>;
  publishAll: (ws: string, productIds: string[]) => Promise<EverywhereResult>;
  /** Creates a Telegram-only account (user + workspace + link). Returns true when it was new. */
  register: (from: { id: number; first_name?: string; last_name?: string; username?: string }, company: string, phone: string) => Promise<boolean>;
  isAdmin: (tgId: string) => Promise<boolean>;
  claimAdmin: (tgId: string, key: string) => Promise<boolean>;
  adminStats: () => Promise<AdminStats>;
  connections: (ws: string) => Promise<{ channel: string; account?: string; target?: string; updatedAt?: string }[]>;
  pendingInbox: (ws: string) => Promise<InboxOrder[]>;
  takeInbox: (ws: string, ids: string[]) => Promise<void>;
  saveImage: (ws: string, bytes: Uint8Array, mime: string) => Promise<string>;
}

interface Sess {
  step?: string;
  pid?: string;
  draft?: { name?: string; price?: number; stock?: number };
  ai?: { pid: string; kind: string; text: string };
  reg?: { company?: string };
}

class BotErr extends Error {}

const SESS_WS = "_platform";
const PER = 8;
const WRITE: Role[] = ["owner", "admin", "manager", "content"];
const CHANNELS: Role[] = ["owner", "admin"];
const SETTINGS: Role[] = ["owner", "admin"];
const ROLE_UZ: Record<Role, string> = { owner: "Egasi", admin: "Admin", manager: "Menejer", content: "Kontent", viewer: "Ko‘ruvchi" };
const STATUS_UZ: Record<OrderStatus, string> = { new: "🆕 Yangi", confirmed: "✔️ Tasdiqlangan", shipped: "🚚 Jo‘natilgan", delivered: "✅ Yetkazilgan", cancelled: "❌ Bekor qilingan" };
const CH_UZ: Record<string, string> = { website: "Veb-sayt", telegram: "Telegram", uzum: "Uzum Market", olx: "OLX", yandex: "Yandex Market", wildberries: "Wildberries" };
const AI_KINDS: Record<string, string> = { marketplace: "🛒 Marketpleys tavsifi", telegram: "✈️ Telegram post", seo: "🔎 SEO matn" };

const B = {
  report: "📊 Hisobot",
  orders: "🧾 Buyurtmalar",
  products: "📦 Mahsulotlar",
  low: "⚠️ Kam qolgan",
  add: "➕ Yangi mahsulot",
  ai: "✨ AI kontent",
  channels: "📢 Kanallar",
  settings: "⚙️ Sozlamalar",
  link: "🔗 Hisobni ulash",
  about: "ℹ️ Imkoniyatlar",
  help: "❓ Yordam",
  cancel: "✖️ Bekor qilish",
  admin: "🛡 Admin",
  register: "✅ Ro‘yxatdan o‘tish",
  skip: "⏭ O‘tkazib yuborish",
};

const esc = (s: unknown) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const num = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
const sum = (n: number) => `${num(n)} so‘m`;
const nowIso = () => new Date().toISOString();
const uid = (p: string) => `${p}_${Math.random().toString(36).slice(2, 8)}${Date.now().toString(36).slice(-4)}`;
const orderTotal = (o: Order) => o.items.reduce((t, i) => t + i.qty * i.price, 0);
const fmtDate = (iso: string) => {
  const d = new Date(new Date(iso).getTime() + 5 * 3600_000); // Toshkent vaqti (UTC+5)
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(d.getUTCDate())}.${p(d.getUTCMonth() + 1)} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}`;
};
/** Reads numbers the way people type them: 125000, 125 000, 125.000, 125 ming, 1,5 mln, 125000 so‘m, 20 ta. */
const parseNum = (t: string) => {
  let s = t.toLowerCase().replace(/[\s'’‘`ʻ_]/g, "").replace(/(so[‘'’`ʻ]?m|sum|сум|uzs|dona|ta|шт)\.?$/i, "");
  let mul = 1;
  const m = s.match(/^(.*?)(ming|тыс\.?|k|mln|million|млн|mlrd)$/);
  if (m) {
    s = m[1];
    mul = m[2] === "mlrd" ? 1e9 : /^(mln|million|млн)$/.test(m[2]) ? 1e6 : 1e3;
    if (!/^\d{1,6}([.,]\d{1,3})?$/.test(s)) return NaN;
    return Math.round(Number(s.replace(",", ".")) * mul);
  }
  if (/^\d{1,3}([.,]\d{3})+$/.test(s)) s = s.replace(/[.,]/g, ""); // 125.000 / 1,250,000
  return /^\d{1,12}$/.test(s) ? Number(s) : NaN;
};
/** Uzbek numbers: 90 123 45 67 → +998901234567. */
const normPhone = (raw: string) => {
  const d = raw.replace(/\D/g, "");
  if (d.length === 9) return `+998${d}`;
  return d ? `+${d}` : "";
};
/* ---------------- keyboards ---------------- */

const appUrl = (d: PDeps, page = "") => `${d.origin}/?tg=1${page ? `&page=${encodeURIComponent(page)}` : ""}`;
const webBtn = (d: PDeps, text: string, page = "") => ({ text, web_app: { url: appUrl(d, page) } });

const mainKb = (d: PDeps, l?: { admin?: boolean }) => ({
  keyboard: [
    [{ text: B.report }, { text: B.orders }],
    [{ text: B.products }, { text: B.low }],
    [{ text: B.add }, { text: B.ai }],
    [{ text: B.channels }, { text: B.settings }],
    ...(l?.admin ? [[{ text: B.admin }]] : []),
    [webBtn(d, "🚀 Impro AI ilovasini ochish")],
  ],
  resize_keyboard: true,
  is_persistent: true,
  input_field_placeholder: "Mahsulot nomi yoki SKU bilan qidiring…",
});
const guestKb = (d: PDeps) => ({
  keyboard: [[{ text: B.register }], [{ text: B.link }, { text: B.about }], [webBtn(d, "🚀 Impro AI ilovasini ochish")]],
  resize_keyboard: true,
  is_persistent: true,
});
const cancelKb = { keyboard: [[{ text: B.cancel }]], resize_keyboard: true, one_time_keyboard: true };

/* ---------------- storage ---------------- */

export async function ensureTables(db: D1Database) {
  await db.batch([
    db.prepare("CREATE TABLE IF NOT EXISTS tg_links (tg_id TEXT PRIMARY KEY, user_id TEXT NOT NULL, workspace_id TEXT NOT NULL, notify INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL)"),
    db.prepare("CREATE INDEX IF NOT EXISTS idx_tg_links_ws ON tg_links(workspace_id)"),
    db.prepare("CREATE TABLE IF NOT EXISTS tg_admins (tg_id TEXT PRIMARY KEY, created_at TEXT NOT NULL)"),
    db.prepare("CREATE TABLE IF NOT EXISTS tg_link_codes (code TEXT PRIMARY KEY, user_id TEXT NOT NULL, workspace_id TEXT NOT NULL, expires_at INTEGER NOT NULL)"),
  ]);
}

export async function getLink(db: D1Database, tgId: string): Promise<Link | null> {
  const r = await db
    .prepare(
      `SELECT l.tg_id, l.user_id, l.workspace_id, l.notify, m.role, u.name, u.email, (SELECT COUNT(*) FROM tg_admins a WHERE a.tg_id = l.tg_id) AS adm FROM tg_links l
       JOIN memberships m ON m.user_id = l.user_id AND m.workspace_id = l.workspace_id
       JOIN users u ON u.id = l.user_id WHERE l.tg_id = ?`,
    )
    .bind(tgId)
    .first<{ tg_id: string; user_id: string; workspace_id: string; notify: number; role: Role; name: string; email: string; adm: number }>();
  if (!r) return null;
  return { tgId: r.tg_id, userId: r.user_id, workspaceId: r.workspace_id, role: r.role, name: r.name, email: r.email.endsWith("@telegram.impro") ? "Telegram hisobi" : r.email, notify: !!r.notify, admin: !!r.adm };
}

export const saveLink = (db: D1Database, tgId: string, userId: string, workspaceId: string) =>
  db.prepare("INSERT OR REPLACE INTO tg_links (tg_id, user_id, workspace_id, notify, created_at) VALUES (?, ?, ?, 1, ?)").bind(tgId, userId, workspaceId, nowIso()).run();

async function getSess(d: PDeps, chat: string): Promise<Sess> {
  const r = await d.db.prepare("SELECT data FROM bot_sessions WHERE workspace_id = ? AND chat_id = ?").bind(SESS_WS, chat).first<{ data: string }>();
  try {
    return r ? (JSON.parse(r.data) as Sess) : {};
  } catch {
    return {};
  }
}
const saveSess = (d: PDeps, chat: string, s: Sess) =>
  d.db.prepare("INSERT OR REPLACE INTO bot_sessions (workspace_id, chat_id, data, updated_at) VALUES (?, ?, ?, ?)").bind(SESS_WS, chat, JSON.stringify(s), Date.now()).run();

/* ---------------- state helpers (mirror the web app reducer) ---------------- */

function log(s: State, text: string, kind: "info" | "success" | "warning" = "info"): State {
  return { ...s, activity: [{ id: uid("a"), at: nowIso(), text: `Telegram bot: ${text}`, kind }, ...s.activity].slice(0, 80) };
}
function fitAllocations(p: Product): Product {
  const alloc = Object.values(p.listings).reduce((t, l) => t + (l?.allocated ?? 0), 0);
  let over = alloc - p.stock;
  if (over <= 0) return p;
  const listings = { ...p.listings };
  for (const c of (Object.keys(listings) as ChannelId[]).sort((a, b) => (listings[b]?.allocated ?? 0) - (listings[a]?.allocated ?? 0))) {
    if (over <= 0) break;
    const l = listings[c]!;
    const cut = Math.min(l.allocated, over);
    listings[c] = { ...l, allocated: l.allocated - cut };
    over -= cut;
  }
  return { ...p, listings };
}
function mapProduct(s: State, id: string, fn: (p: Product) => Product): State {
  return { ...s, products: s.products.map((p) => (p.id === id ? { ...fn(p), updatedAt: nowIso() } : p)) };
}

/** Read → modify → write with version check (retries when the web panel saved in between). */
async function mutate<T>(d: PDeps, ws: string, fn: (s: State) => { state: State; result: T }): Promise<T> {
  for (let i = 0; i < 4; i++) {
    const cur = await d.readState(ws);
    const { state, result } = fn(cur.state);
    if (state === cur.state) return result;
    if ((await d.writeState(ws, state, cur.version)) !== null) return result;
  }
  throw new BotErr("Ma’lumotlar hozir boshqa joyda o‘zgarmoqda. Birozdan so‘ng qayta urinib ko‘ring.");
}

function inboxToOrders(s: State, list: InboxOrder[]): Order[] {
  const byId = new Map(s.products.map((p) => [p.id, p]));
  const bySku = new Map(s.products.map((p) => [p.sku.toLowerCase(), p]));
  const byBarcode = new Map(s.products.filter((p) => p.barcode).map((p) => [p.barcode, p]));
  let n = Math.max(1000, ...s.orders.map((o) => o.number));
  return list.map((o) => ({
    id: uid("o"),
    number: ++n,
    date: o.date,
    channel: o.channel as ChannelId,
    customer: o.customer,
    phone: o.phone,
    address: o.address,
    note: o.note,
    status: o.status,
    externalId: o.externalId,
    items: o.items.map((i) => {
      const p = (i.productId && byId.get(i.productId)) || (i.sku && bySku.get(i.sku.toLowerCase())) || (i.barcode && byBarcode.get(i.barcode)) || undefined;
      return { productId: p?.id ?? "", qty: i.qty, price: i.price, title: p ? undefined : i.title || i.sku || "Katalogda yo‘q mahsulot" };
    }),
  }));
}

/* ---------------- views ---------------- */

const send = (d: PDeps, chat: string, text: string, reply_markup?: unknown) =>
  d.tg("sendMessage", { chat_id: chat, text: text.slice(0, 4096), parse_mode: "HTML", disable_web_page_preview: true, ...(reply_markup ? { reply_markup } : {}) });

/** Edits the message the button belongs to; falls back to a new message. */
async function show(d: PDeps, chat: string, msgId: number | undefined, text: string, inline: unknown[][]) {
  const reply_markup = { inline_keyboard: inline };
  if (msgId) {
    try {
      return await d.tg("editMessageText", { chat_id: chat, message_id: msgId, text: text.slice(0, 4096), parse_mode: "HTML", disable_web_page_preview: true, reply_markup });
    } catch (e) {
      if (e instanceof Error && /not modified/i.test(e.message)) return;
    }
  }
  return send(d, chat, text, reply_markup);
}

function need(l: Link, roles: Role[]) {
  if (!roles.includes(l.role)) throw new BotErr(`Bu amal uchun rolingizda ruxsat yo‘q (siz: ${ROLE_UZ[l.role]}).`);
}

async function welcomeGuest(d: PDeps, chat: string, from: Record<string, any>) {
  const text = [
    `Assalomu alaykum, <b>${esc(from.first_name || "do‘st")}</b>! 👋`,
    "",
    "<b>Impro AI</b> — mahsulotni bir marta kiriting, hamma joyda soting:",
    "Telegram · Uzum · Wildberries · Yandex Market · OLX",
    "",
    "✅ <b>Ro‘yxatdan o‘tish 20 soniya</b> — parol va e-pochta shart emas.",
    "Do‘koningiz (kompaniyangiz) nomini yozing 👇",
  ].join("\n");
  await saveSess(d, chat, { step: "reg_company", reg: {} });
  return send(d, chat, text, { keyboard: [[{ text: from.first_name ? `${String(from.first_name).slice(0, 40)} do‘koni` : "Mening do‘konim" }], [{ text: B.link }, { text: B.about }]], resize_keyboard: true, one_time_keyboard: true, input_field_placeholder: "Masalan: Ziyo Textile" });
}

/** Guest flow: company → phone (optional) → account. */
async function guestStep(d: PDeps, chat: string, msg: any, sess: Sess): Promise<unknown> {
  const from = msg.from ?? {};
  const text = String(msg.text || "").trim();
  if (sess.step === "reg_company") {
    if (text.length < 2 || text.length > 100 || text.startsWith("/")) return send(d, chat, "Do‘kon nomi 2–100 belgi bo‘lsin. Masalan: <b>Ziyo Textile</b>");
    await saveSess(d, chat, { step: "reg_phone", reg: { company: text } });
    return send(d, chat, `🏪 <b>${esc(text)}</b>\n\n📱 Telefon raqamingizni yuboring — mijozlar va buyurtmalar uchun. Pastdagi tugmani bosing yoki o‘tkazib yuboring.`, {
      keyboard: [[{ text: "📱 Raqamni yuborish", request_contact: true }], [{ text: B.skip }]],
      resize_keyboard: true,
      one_time_keyboard: true,
    });
  }
  if (sess.step === "reg_phone") {
    let phone = "";
    if (msg.contact) {
      if (msg.contact.user_id && String(msg.contact.user_id) !== String(from.id)) return send(d, chat, "Iltimos, o‘zingizning raqamingizni yuboring.");
      phone = normPhone(String(msg.contact.phone_number || ""));
    } else if (text !== B.skip) {
      const t = text.replace(/[\s()-]/g, "");
      if (!/^\+?\d{9,15}$/.test(t)) return send(d, chat, "Raqamni tugma orqali yuboring (masalan 90 123 45 67) yoki “⏭ O‘tkazib yuborish” ni bosing.");
      phone = normPhone(t);
    }
    await d.tg("sendChatAction", { chat_id: chat, action: "typing" }).catch(() => undefined);
    await d.register(from, sess.reg?.company || "", phone);
    await saveSess(d, chat, {});
    const l = await getLink(d.db, String(from.id));
    if (!l) throw new BotErr("Ro‘yxatdan o‘tib bo‘lmadi, qayta urinib ko‘ring.");
    await send(
      d,
      chat,
      [
        "🎉 <b>Tayyor! Hisobingiz ochildi.</b>",
        "",
        "Keyingi qadamlar:",
        "1️⃣ ➕ <b>Yangi mahsulot</b> — nomi, narxi, rasmi (30 soniya)",
        "2️⃣ 📢 <b>Kanallar</b> — Telegram, Uzum, WB, Yandex, OLX ni bir joyda ulang",
        "3️⃣ 🚀 <b>Hamma kanallarga joylash</b> — bitta tugma bilan",
      ].join("\n"),
      { inline_keyboard: [[{ text: "➕ Birinchi mahsulotni qo‘shish", callback_data: "np" }], [webBtn(d, "📢 Kanallarni ulash", "channels")]] },
    );
    return home(d, chat, l);
  }
  return welcomeGuest(d, chat, from);
}

function linkHelp(d: PDeps, chat: string) {
  return send(
    d,
    chat,
    [
      "🔗 <b>Hisobni ulash</b>",
      "",
      "1️⃣ “🚀 Ilovani ochish” tugmasini bosing.",
      "2️⃣ Hisobingizga kiring yoki ro‘yxatdan o‘ting — Telegram hisobingiz avtomatik ulanadi.",
      "3️⃣ Botga qayting va /start ni bosing.",
      "",
      "Yoki saytda: <b>Sozlamalar → Telegram bot → Botga ulash</b>.",
    ].join("\n"),
    { inline_keyboard: [[webBtn(d, "🚀 Ilovani ochish")]] },
  );
}

function about(d: PDeps, chat: string) {
  return send(
    d,
    chat,
    [
      "ℹ️ <b>Bot orqali nimalar qilish mumkin</b>",
      "",
      "📊 Hisobot — bugun / 7 kun / 30 kun: buyurtmalar, tushum, o‘rtacha chek, eng ko‘p sotilganlar",
      "🧾 Buyurtmalar — kelgan buyurtmalarni qabul qilish, holatini o‘zgartirish, mijozga qo‘ng‘iroq",
      "📦 Mahsulotlar — qidirish, nomi, tavsifi, narxi, qoldig‘i va rasmini o‘zgartirish, o‘chirish",
      "➕ Yangi mahsulot — nomi, narxi, soni va rasmi bilan 30 soniyada",
      "⚠️ Kam qolgan — tugayotgan mahsulotlar va tez to‘ldirish",
      "✨ AI kontent — marketpleys, Telegram, SEO matnlar",
      "📢 Kanallar — Telegram, Uzum, Wildberries, Yandex Market, OLX bir joyda",
      "🚀 Hamma kanallarga joylash — bitta mahsulot, bitta tugma, barcha platformalar",
      "🔔 Yangi buyurtmalar haqida darhol xabar",
      "🚀 Mini App — to‘liq platforma (import, kanallarni ulash, jamoa, tahlil)",
    ].join("\n"),
    { inline_keyboard: [[webBtn(d, "🚀 Ilovani ochish")]] },
  );
}

async function home(d: PDeps, chat: string, l: Link) {
  const { state } = await d.readState(l.workspaceId);
  const inbox = await d.pendingInbox(l.workspaceId);
  const low = state.products.filter((p) => p.stock <= state.settings.lowStock).length;
  const fresh = state.orders.filter((o) => o.status === "new").length;
  const text = [
    `🏪 <b>${esc(state.settings.company)}</b>`,
    `👤 ${esc(l.name)} · ${ROLE_UZ[l.role]}`,
    "",
    `📦 Mahsulotlar: <b>${state.products.length}</b>`,
    `🆕 Yangi buyurtmalar: <b>${fresh}</b>${inbox.length ? ` · 📥 kelib tushgan: <b>${inbox.length}</b>` : ""}`,
    `⚠️ Kam qolgan: <b>${low}</b>`,
    "",
    "Pastdagi menyudan bo‘limni tanlang yoki mahsulot nomini yozib qidiring.",
  ].join("\n");
  return send(d, chat, text, mainKb(d, l));
}

async function report(d: PDeps, chat: string, msgId: number | undefined, l: Link, days: number) {
  const { state } = await d.readState(l.workspaceId);
  const since = days === 1 ? new Date(new Date(Date.now() + 5 * 3600_000).toISOString().slice(0, 10) + "T00:00:00+05:00").getTime() : Date.now() - days * 864e5;
  const os = state.orders.filter((o) => new Date(o.date).getTime() >= since);
  const ok = os.filter((o) => o.status !== "cancelled");
  const revenue = ok.reduce((t, o) => t + orderTotal(o), 0);
  const cost = ok.reduce((t, o) => t + o.items.reduce((x, i) => x + i.qty * (state.products.find((p) => p.id === i.productId)?.cost ?? 0), 0), 0);
  const byCh = new Map<string, { n: number; s: number }>();
  for (const o of ok) {
    const r = byCh.get(o.channel) ?? { n: 0, s: 0 };
    r.n++;
    r.s += orderTotal(o);
    byCh.set(o.channel, r);
  }
  const top = new Map<string, { q: number; s: number }>();
  for (const o of ok)
    for (const i of o.items) {
      const k = i.productId ? state.products.find((p) => p.id === i.productId)?.name ?? i.title ?? "—" : i.title ?? "—";
      const r = top.get(k) ?? { q: 0, s: 0 };
      r.q += i.qty;
      r.s += i.qty * i.price;
      top.set(k, r);
    }
  const stockValue = state.products.reduce((t, p) => t + p.stock * p.price, 0);
  const label = days === 1 ? "Bugun" : `Oxirgi ${days} kun`;
  const lines = [
    `📊 <b>Hisobot — ${label}</b>`,
    "",
    `🧾 Buyurtmalar: <b>${os.length}</b>${os.length - ok.length ? ` (bekor: ${os.length - ok.length})` : ""}`,
    `💰 Tushum: <b>${sum(revenue)}</b>`,
    `🧮 O‘rtacha chek: <b>${sum(ok.length ? revenue / ok.length : 0)}</b>`,
    cost > 0 ? `📈 Yalpi foyda (taxminiy): <b>${sum(revenue - cost)}</b>` : "",
    `🆕 Ishlov kutayotgan: <b>${state.orders.filter((o) => o.status === "new").length}</b>`,
    "",
    byCh.size ? "<b>Kanallar bo‘yicha</b>" : "",
    ...[...byCh.entries()].sort((a, b) => b[1].s - a[1].s).map(([c, r]) => `• ${CH_UZ[c] ?? c}: ${r.n} ta · ${sum(r.s)}`),
    top.size ? "\n<b>Eng ko‘p sotilgan</b>" : "",
    ...[...top.entries()].sort((a, b) => b[1].q - a[1].q).slice(0, 5).map(([n, r], i) => `${i + 1}. ${esc(n)} — ${r.q} dona`),
    "",
    `📦 Ombor: ${state.products.length} mahsulot · ${num(state.products.reduce((t, p) => t + p.stock, 0))} dona · ${sum(stockValue)}`,
  ].filter((x) => x !== "");
  const tab = (n: number, t: string) => ({ text: n === days ? `• ${t} •` : t, callback_data: `rp:${n}` });
  return show(d, chat, msgId, lines.join("\n"), [[tab(1, "Bugun"), tab(7, "7 kun"), tab(30, "30 kun"), tab(90, "90 kun")], [webBtn(d, "📈 To‘liq tahlil", "analytics")]]);
}

/* ---- orders ---- */

const ORDER_FILTERS: Record<string, { label: string; fn: (o: Order) => boolean }> = {
  n: { label: "🆕 Yangi", fn: (o) => o.status === "new" },
  a: { label: "🔄 Jarayonda", fn: (o) => o.status === "confirmed" || o.status === "shipped" },
  d: { label: "✅ Yakunlangan", fn: (o) => o.status === "delivered" || o.status === "cancelled" },
  all: { label: "📋 Barchasi", fn: () => true },
};

async function ordersList(d: PDeps, chat: string, msgId: number | undefined, l: Link, f: string, page: number) {
  const { state } = await d.readState(l.workspaceId);
  const inbox = await d.pendingInbox(l.workspaceId);
  const flt = ORDER_FILTERS[f] ?? ORDER_FILTERS.n;
  const list = state.orders.filter(flt.fn).sort((a, b) => b.date.localeCompare(a.date));
  const pages = Math.max(1, Math.ceil(list.length / PER));
  const pg = Math.min(Math.max(0, page), pages - 1);
  const rows: unknown[][] = [];
  if (inbox.length) rows.push([{ text: `📥 Kelib tushgan: ${inbox.length} ta — qabul qilish`, callback_data: "ib" }]);
  for (const o of list.slice(pg * PER, pg * PER + PER)) rows.push([{ text: `#${o.number} · ${o.customer} · ${sum(orderTotal(o))}`.slice(0, 60), callback_data: `ov:${o.id}` }]);
  const nav = [];
  if (pg > 0) nav.push({ text: "⬅️", callback_data: `ol:${f}:${pg - 1}` });
  if (pg < pages - 1) nav.push({ text: "➡️", callback_data: `ol:${f}:${pg + 1}` });
  if (nav.length) rows.push(nav);
  rows.push(Object.entries(ORDER_FILTERS).map(([k, v]) => ({ text: k === f ? `• ${v.label.split(" ")[0]} •` : v.label.split(" ")[0], callback_data: `ol:${k}:0` })));
  rows.push([webBtn(d, "🧾 Ilovada ochish", "orders")]);
  const text = `🧾 <b>Buyurtmalar — ${flt.label}</b>\n${list.length ? `${list.length} ta${pages > 1 ? ` · sahifa ${pg + 1}/${pages}` : ""}` : "Bu bo‘limda buyurtma yo‘q."}${inbox.length ? `\n\n📥 Saytga hali olinmagan <b>${inbox.length}</b> ta yangi buyurtma bor.` : ""}`;
  return show(d, chat, msgId, text, rows);
}

function orderText(s: State, o: Order) {
  const items = o.items.map((i) => {
    const p = s.products.find((x) => x.id === i.productId);
    return `• ${esc(p?.name ?? i.title ?? "—")} × ${i.qty} = ${sum(i.qty * i.price)}`;
  });
  return [
    `🧾 <b>Buyurtma #${o.number}</b>`,
    `${STATUS_UZ[o.status]} · ${CH_UZ[o.channel] ?? o.channel} · ${fmtDate(o.date)}`,
    "",
    `👤 ${esc(o.customer)}`,
    o.phone && o.phone !== "—" ? `📱 ${esc(o.phone)}` : "",
    o.address ? `📍 ${esc(o.address)}` : "",
    o.note ? `📝 ${esc(o.note)}` : "",
    "",
    ...items,
    `\nJami: <b>${sum(orderTotal(o))}</b>`,
  ]
    .filter((x) => x !== "")
    .join("\n");
}

const NEXT: Record<OrderStatus, OrderStatus[]> = { new: ["confirmed", "cancelled"], confirmed: ["shipped", "cancelled"], shipped: ["delivered", "cancelled"], delivered: [], cancelled: [] };
const NEXT_LABEL: Record<OrderStatus, string> = { new: "Yangi", confirmed: "✔️ Tasdiqlash", shipped: "🚚 Jo‘natildi", delivered: "✅ Yetkazildi", cancelled: "❌ Bekor qilish" };

async function orderView(d: PDeps, chat: string, msgId: number | undefined, l: Link, id: string) {
  const { state } = await d.readState(l.workspaceId);
  const o = state.orders.find((x) => x.id === id);
  if (!o) return show(d, chat, msgId, "Buyurtma topilmadi.", [[{ text: "⬅️ Buyurtmalar", callback_data: "ol:n:0" }]]);
  const rows: unknown[][] = [];
  const next = NEXT[o.status].map((s) => ({ text: NEXT_LABEL[s], callback_data: s === "cancelled" ? `ox:${o.id}` : `os:${o.id}:${s}` }));
  if (next.length && WRITE.includes(l.role)) rows.push(next);
  rows.push([{ text: "⬅️ Buyurtmalar", callback_data: "ol:n:0" }]);
  return show(d, chat, msgId, orderText(state, o), rows);
}

async function orderStatus(d: PDeps, chat: string, msgId: number | undefined, l: Link, id: string, status: OrderStatus) {
  need(l, WRITE);
  const msg = await mutate(d, l.workspaceId, (s) => {
    const o = s.orders.find((x) => x.id === id);
    if (!o) throw new BotErr("Buyurtma topilmadi.");
    if (!NEXT[o.status].includes(status)) return { state: s, result: `Holat allaqachon: ${STATUS_UZ[o.status]}` };
    let next: State = { ...s, orders: s.orders.map((x) => (x.id === id ? { ...x, status } : x)) };
    if (status === "cancelled") {
      for (const it of o.items) next = mapProduct(next, it.productId, (p) => ({ ...p, stock: p.stock + it.qty }));
      next = log(next, `Buyurtma #${o.number} bekor qilindi — mahsulotlar omborga qaytarildi`, "warning");
    } else next = log(next, `Buyurtma #${o.number}: ${STATUS_UZ[status]}`, "info");
    return { state: next, result: `#${o.number}: ${STATUS_UZ[status]}` };
  });
  await d.tg("sendMessage", { chat_id: chat, text: `✅ ${msg}` }).catch(() => undefined);
  return orderView(d, chat, msgId, l, id);
}

async function acceptInbox(d: PDeps, chat: string, msgId: number | undefined, l: Link) {
  need(l, WRITE);
  const pend = await d.pendingInbox(l.workspaceId);
  if (!pend.length) return ordersList(d, chat, msgId, l, "n", 0);
  const res = await mutate(d, l.workspaceId, (s) => {
    const known = new Set(s.orders.map((o) => o.externalId).filter(Boolean));
    const fresh = inboxToOrders(s, pend.filter((o) => !known.has(o.externalId)));
    if (!fresh.length) return { state: s, result: 0 };
    let next: State = { ...s, orders: [...fresh, ...s.orders].sort((x, y) => y.date.localeCompare(x.date)) };
    for (const o of fresh) {
      if (o.status === "cancelled") continue;
      for (const it of o.items) next = mapProduct(next, it.productId, (p) => fitAllocations({ ...p, stock: Math.max(0, p.stock - it.qty) }));
    }
    return { state: log(next, `${fresh.length} ta kelgan buyurtma qabul qilindi, qoldiq yangilandi`, "success"), result: fresh.length };
  });
  await d.takeInbox(l.workspaceId, pend.map((o) => o.externalId));
  await d.tg("sendMessage", { chat_id: chat, text: res ? `✅ ${res} ta buyurtma qabul qilindi va ombor qoldig‘i yangilandi.` : "Bu buyurtmalar allaqachon qabul qilingan." });
  return ordersList(d, chat, msgId, l, "n", 0);
}

/* ---- products ---- */

function productList(state: State, q?: string) {
  const t = (q || "").trim().toLowerCase();
  const list = t ? state.products.filter((p) => [p.name, p.sku, p.barcode, p.brand, p.category].some((x) => (x || "").toLowerCase().includes(t))) : state.products;
  return [...list].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

async function productsView(d: PDeps, chat: string, msgId: number | undefined, l: Link, page: number, q = "", mode: "all" | "low" = "all") {
  const { state } = await d.readState(l.workspaceId);
  let list = productList(state, q);
  if (mode === "low") list = list.filter((p) => p.stock <= state.settings.lowStock).sort((a, b) => a.stock - b.stock);
  const pages = Math.max(1, Math.ceil(list.length / PER));
  const pg = Math.min(Math.max(0, page), pages - 1);
  const cb = mode === "low" ? "lo" : q ? "sq" : "pl";
  const rows: unknown[][] = list.slice(pg * PER, pg * PER + PER).map((p) => [{ text: `${p.stock <= state.settings.lowStock ? "⚠️ " : ""}${p.name} · ${sum(p.price)} · ${p.stock} dona`.slice(0, 60), callback_data: `pv:${p.id}` }]);
  const nav = [];
  if (pg > 0) nav.push({ text: "⬅️", callback_data: `${cb}:${pg - 1}` });
  if (pg < pages - 1) nav.push({ text: "➡️", callback_data: `${cb}:${pg + 1}` });
  if (nav.length) rows.push(nav);
  rows.push([{ text: "🔍 Qidirish", callback_data: "sr" }, { text: "➕ Yangi", callback_data: "np" }]);
  rows.push([webBtn(d, "📦 Ilovada katalog", "products")]);
  const head = mode === "low" ? `⚠️ <b>Kam qolgan mahsulotlar</b> (≤ ${state.settings.lowStock} dona)` : q ? `🔍 <b>“${esc(q)}”</b> bo‘yicha` : "📦 <b>Mahsulotlar</b>";
  const empty = mode === "low" ? "Hamma mahsulot yetarli. 👍" : q ? "Hech narsa topilmadi." : "Katalog bo‘sh. “➕ Yangi” tugmasi bilan qo‘shing yoki ilovada Excel/CSV import qiling.";
  return show(d, chat, msgId, `${head}\n${list.length ? `${list.length} ta${pages > 1 ? ` · sahifa ${pg + 1}/${pages}` : ""}` : empty}`, rows);
}

function imageUrl(d: PDeps, p: Product) {
  const img = p.images[0];
  if (!img) return null;
  if (img.startsWith("/api/images/")) return d.origin + img;
  if (img.startsWith("https://")) return img;
  return null;
}

async function productView(d: PDeps, chat: string, msgId: number | undefined, l: Link, id: string, fresh = false) {
  const { state } = await d.readState(l.workspaceId);
  const p = state.products.find((x) => x.id === id);
  if (!p) return show(d, chat, msgId, "Mahsulot topilmadi (o‘chirilgan bo‘lishi mumkin).", [[{ text: "⬅️ Mahsulotlar", callback_data: "pl:0" }]]);
  const listings = Object.entries(p.listings)
    .filter(([, v]) => v)
    .map(([c, v]) => `${v!.status === "published" ? "🟢" : v!.status === "error" ? "🔴" : "⚪️"} ${CH_UZ[c] ?? c}`);
  const sold = state.orders.filter((o) => o.status !== "cancelled").reduce((t, o) => t + o.items.filter((i) => i.productId === p.id).reduce((x, i) => x + i.qty, 0), 0);
  const text = [
    `<b>${esc(p.name)}</b>`,
    [p.brand, p.category].filter(Boolean).map(esc).join(" · "),
    "",
    `💰 Narx: <b>${sum(p.price)}</b>${p.cost ? ` · tannarx ${sum(p.cost)}` : ""}`,
    `📦 Qoldiq: <b>${p.stock} dona</b>${p.stock <= state.settings.lowStock ? " ⚠️" : ""}`,
    `🏷 SKU: <code>${esc(p.sku)}</code>${p.barcode ? ` · 🔢 ${esc(p.barcode)}` : ""}`,
    `🛒 Sotilgan: ${sold} dona`,
    listings.length ? `📢 ${listings.join(" · ")}` : "📢 Kanallarga hali joylanmagan",
    p.description ? `\n${esc(p.description.slice(0, 500))}${p.description.length > 500 ? "…" : ""}` : "",
  ]
    .filter((x, i) => x !== "" || i === 2)
    .join("\n");
  const rows: unknown[][] = [];
  if (WRITE.includes(l.role)) {
    rows.push([{ text: "−1", callback_data: `sa:${p.id}:-1` }, { text: "+1", callback_data: `sa:${p.id}:1` }, { text: "+5", callback_data: `sa:${p.id}:5` }, { text: "+10", callback_data: `sa:${p.id}:10` }]);
    rows.push([{ text: "💰 Narx", callback_data: `pp:${p.id}` }, { text: "📦 Qoldiq", callback_data: `ps:${p.id}` }, { text: "🖼 Rasm", callback_data: `pi:${p.id}` }]);
    rows.push([{ text: "✏️ Nomi", callback_data: `pn:${p.id}` }, { text: "📝 Tavsif", callback_data: `pe:${p.id}` }]);
    if (CHANNELS.includes(l.role)) rows.push([{ text: "🚀 Hamma kanallarga joylash", callback_data: `pa:${p.id}` }]);
    rows.push([{ text: "✨ AI matn", callback_data: `ai:${p.id}` }, ...(CHANNELS.includes(l.role) ? [{ text: "✈️ Faqat Telegram", callback_data: `pt:${p.id}` }] : [])]);
    rows.push([{ text: "🗑 O‘chirish", callback_data: `pd:${p.id}` }, webBtn(d, "✏️ Ilovada tahrirlash", "products")]);
  }
  rows.push([{ text: "⬅️ Mahsulotlar", callback_data: "pl:0" }]);
  const photo = imageUrl(d, p);
  if (photo && (fresh || !msgId)) {
    try {
      return await d.tg("sendPhoto", { chat_id: chat, photo, caption: text.slice(0, 1024), parse_mode: "HTML", reply_markup: { inline_keyboard: rows } });
    } catch {
      /* rasm ochilmasa matn */
    }
  }
  if (photo && msgId) {
    // tugma rasmli xabarda bosilgan bo‘lishi mumkin: caption tahrirlanadi
    try {
      return await d.tg("editMessageCaption", { chat_id: chat, message_id: msgId, caption: text.slice(0, 1024), parse_mode: "HTML", reply_markup: { inline_keyboard: rows } });
    } catch (e) {
      if (e instanceof Error && /not modified/i.test(e.message)) return;
    }
  }
  return show(d, chat, msgId, text, rows);
}

async function stockAdjust(d: PDeps, l: Link, id: string, delta: number, set?: number) {
  need(l, WRITE);
  return mutate(d, l.workspaceId, (s) => {
    const p = s.products.find((x) => x.id === id);
    if (!p) throw new BotErr("Mahsulot topilmadi.");
    const target = Math.max(0, set ?? p.stock + delta);
    if (target === p.stock) return { state: s, result: p.stock };
    const next = mapProduct(s, id, (x) => fitAllocations({ ...x, stock: target }));
    return { state: log(next, `Qoldiq ${p.name}: ${p.stock} → ${target}`, target < p.stock ? "warning" : "success"), result: target };
  });
}

async function setPrice(d: PDeps, l: Link, id: string, price: number) {
  need(l, WRITE);
  return mutate(d, l.workspaceId, (s) => {
    const p = s.products.find((x) => x.id === id);
    if (!p) throw new BotErr("Mahsulot topilmadi.");
    const next = mapProduct(s, id, (x) => ({ ...x, price }));
    return { state: log(next, `Narx yangilandi: ${p.name} → ${num(price)} so‘m`), result: p.name };
  });
}

async function publishTg(d: PDeps, chat: string, l: Link, id: string) {
  need(l, CHANNELS);
  const { state } = await d.readState(l.workspaceId);
  const p = state.products.find((x) => x.id === id);
  if (!p) throw new BotErr("Mahsulot topilmadi.");
  const lang = state.settings.defaultLang || "uz";
  const caption = p.content[`telegram_${lang}`] || p.content.telegram_uz || [p.name, "", p.description.slice(0, 700), "", `💰 ${sum(p.price)}`].filter((x, i) => x || i === 1).join("\n");
  await d.tg("sendChatAction", { chat_id: chat, action: "upload_photo" }).catch(() => undefined);
  try {
    const detail = await d.publishTelegram(l.workspaceId, p, caption);
    await mutate(d, l.workspaceId, (s) => ({
      state: log(mapProduct(s, id, (x) => ({ ...x, listings: { ...x.listings, telegram: { status: "published", allocated: x.listings.telegram?.allocated ?? 0, ...x.listings.telegram, updatedAt: nowIso(), detail } } })), `${p.name} Telegram kanalga joylandi`, "success"),
      result: null,
    })).catch(() => undefined);
    return send(d, chat, `✅ <b>${esc(p.name)}</b> Telegram kanalga joylandi.`);
  } catch (e) {
    const m = e instanceof Error ? e.message : String(e);
    if (/ulanmagan/i.test(m)) return send(d, chat, "Telegram kanal hali ulanmagan. Ilovada <b>Kanallar → Telegram</b> bo‘limida bot tokeni va kanalni ulang.", { inline_keyboard: [[webBtn(d, "📢 Kanallarni ulash", "channels")]] });
    throw new BotErr(`Joylab bo‘lmadi: ${m}`);
  }
}

async function publishAll(d: PDeps, chat: string, l: Link, id: string) {
  need(l, CHANNELS);
  const conns = await d.connections(l.workspaceId);
  if (!conns.length)
    return send(d, chat, "📢 Hali birorta kanal ulanmagan.\nUzum, Wildberries, Yandex Market, OLX, Telegram — barchasini ilovadagi <b>Kanallar</b> bo‘limida bir joyda ulang.", { inline_keyboard: [[webBtn(d, "📢 Kanallarni ulash", "channels")]] });
  const wait = await send(d, chat, `⏳ ${conns.length} ta kanalga joylanmoqda: ${conns.map((c) => CH_UZ[c.channel] ?? c.channel).join(", ")}…`);
  let r: EverywhereResult;
  try {
    r = await d.publishAll(l.workspaceId, [id]);
  } catch (e) {
    throw new BotErr(`Joylab bo‘lmadi: ${e instanceof Error ? e.message : e}`);
  }
  const okN = r.channels.filter((c) => c.ok > 0).length;
  const text = [
    okN === r.channels.length ? "✅ <b>Hamma kanallarga joylandi</b>" : okN ? `⚠️ <b>${okN}/${r.channels.length} kanalga joylandi</b>` : "❌ <b>Joylanmadi</b>",
    "",
    ...r.channels.map((c) => (c.ok ? `🟢 ${esc(c.name)}` : `🔴 ${esc(c.name)} — ${esc(c.detail || "xato")}`)),
  ].join("\n");
  const rows: unknown[][] = [[{ text: "⬅️ Mahsulot", callback_data: `pv:${id}` }]];
  if (okN < r.channels.length) rows.unshift([webBtn(d, "✏️ Ilovada to‘ldirish", "products")]);
  return show(d, chat, wait?.message_id, text, rows);
}

/* ---- AI ---- */

async function aiPick(d: PDeps, chat: string, msgId: number | undefined, l: Link, page: number) {
  const { state } = await d.readState(l.workspaceId);
  const list = productList(state);
  if (!list.length) return show(d, chat, msgId, "✨ AI kontent uchun avval mahsulot qo‘shing.", [[{ text: "➕ Yangi mahsulot", callback_data: "np" }]]);
  const pages = Math.ceil(list.length / PER);
  const pg = Math.min(Math.max(0, page), pages - 1);
  const rows: unknown[][] = list.slice(pg * PER, pg * PER + PER).map((p) => [{ text: p.name.slice(0, 60), callback_data: `ai:${p.id}` }]);
  const nav = [];
  if (pg > 0) nav.push({ text: "⬅️", callback_data: `ap:${pg - 1}` });
  if (pg < pages - 1) nav.push({ text: "➡️", callback_data: `ap:${pg + 1}` });
  if (nav.length) rows.push(nav);
  rows.push([webBtn(d, "✨ AI Studio (ilovada)", "studio")]);
  return show(d, chat, msgId, "✨ <b>AI kontent</b>\nQaysi mahsulot uchun matn yozamiz?", rows);
}

async function aiKinds(d: PDeps, chat: string, msgId: number | undefined, l: Link, id: string) {
  const { state } = await d.readState(l.workspaceId);
  const p = state.products.find((x) => x.id === id);
  if (!p) throw new BotErr("Mahsulot topilmadi.");
  const rows = Object.entries(AI_KINDS).map(([k, v]) => [{ text: v, callback_data: `ag:${id}:${k}` }]);
  rows.push([{ text: "⬅️ Mahsulot", callback_data: `pv:${id}` }]);
  return show(d, chat, msgId, `✨ <b>${esc(p.name)}</b>\nQanday matn kerak?`, rows);
}

async function aiGen(d: PDeps, chat: string, l: Link, id: string, kind: string) {
  need(l, WRITE);
  const { state } = await d.readState(l.workspaceId);
  const p = state.products.find((x) => x.id === id);
  if (!p) throw new BotErr("Mahsulot topilmadi.");
  await d.tg("sendChatAction", { chat_id: chat, action: "typing" }).catch(() => undefined);
  const lang = state.settings.defaultLang || "uz";
  const tgCh = (await d.connections(l.workspaceId)).find((c) => c.channel === "telegram");
  let text: string;
  try {
    text = (
      await d.ai({
        kind,
        lang,
        tone: "friendly",
        includePrice: kind !== "seo",
        shop: tgCh?.account || state.settings.company,
        product: { name: p.name, brand: p.brand, category: p.category, sku: p.sku, barcode: p.barcode, description: p.description, attributes: p.attributes, price: p.price },
      })
    ).text;
  } catch (e) {
    throw new BotErr(`AI javob bermadi: ${e instanceof Error ? e.message : e}`);
  }
  const sess = await getSess(d, chat);
  await saveSess(d, chat, { ...sess, ai: { pid: id, kind, text: text.slice(0, 3500) } });
  return send(d, chat, `${AI_KINDS[kind] ?? "✨"} — <b>${esc(p.name)}</b>\n\n${esc(text.slice(0, 3600))}`, {
    inline_keyboard: [
      [{ text: "💾 Saqlash", callback_data: "as" }, { text: "🔄 Qayta yozish", callback_data: `ag:${id}:${kind}` }],
      ...(kind === "marketplace" ? [[{ text: "📝 Tavsif sifatida saqlash", callback_data: "ad" }]] : []),
      [{ text: "⬅️ Mahsulot", callback_data: `pv:${id}` }],
    ],
  });
}

async function aiSave(d: PDeps, chat: string, l: Link, asDescription: boolean) {
  need(l, WRITE);
  const sess = await getSess(d, chat);
  if (!sess.ai) throw new BotErr("Saqlanadigan matn topilmadi — qaytadan yarating.");
  const { pid, kind, text } = sess.ai;
  const name = await mutate(d, l.workspaceId, (s) => {
    const p = s.products.find((x) => x.id === pid);
    if (!p) throw new BotErr("Mahsulot topilmadi.");
    const key = `${kind}_${s.settings.defaultLang || "uz"}`;
    const next = mapProduct(s, pid, (x) => ({ ...x, content: { ...x.content, [key]: text }, ...(asDescription ? { description: text } : {}) }));
    return { state: log(next, `AI matn saqlandi: ${p.name} (${AI_KINDS[kind] ?? kind})`, "success"), result: p.name };
  });
  return send(d, chat, `💾 Saqlandi: <b>${esc(name)}</b>${asDescription ? " — mahsulot tavsifi yangilandi" : " — ilovadagi AI Studio’da ham ko‘rinadi"}.`);
}

/* ---- new product wizard ---- */

async function newProductFinish(d: PDeps, chat: string, l: Link, sess: Sess, image?: string) {
  const dr = sess.draft || {};
  if (!dr.name || dr.price === undefined) throw new BotErr("Ma’lumot yetarli emas — qaytadan boshlang.");
  const p = await mutate(d, l.workspaceId, (s) => {
    const t = nowIso();
    const product: Product = {
      id: uid("p"),
      name: dr.name!,
      sku: `TG-${Date.now().toString(36).toUpperCase().slice(-6)}`,
      barcode: "",
      brand: "",
      category: "",
      price: dr.price!,
      cost: 0,
      stock: dr.stock ?? 0,
      description: "",
      language: s.settings.defaultLang || "uz",
      images: image ? [image] : [],
      attributes: {},
      channelAttributes: {},
      listings: {},
      content: {},
      createdAt: t,
      updatedAt: t,
    };
    return { state: log({ ...s, products: [product, ...s.products] }, `Qo‘shildi: ${product.name} (${product.sku})`, "success"), result: product };
  });
  await saveSess(d, chat, {});
  await send(d, chat, `✅ <b>${esc(p.name)}</b> katalogga qo‘shildi.\nSKU: <code>${esc(p.sku)}</code>`, mainKb(d, l));
  return productView(d, chat, undefined, l, p.id, true);
}

async function bestPhoto(d: PDeps, photos: { file_id: string; file_size?: number }[]) {
  const sorted = [...photos].sort((a, b) => (b.file_size ?? 0) - (a.file_size ?? 0));
  const pick = sorted.find((p) => (p.file_size ?? 0) <= 1_400_000) ?? sorted[sorted.length - 1];
  return pick ? d.fileBytes(pick.file_id) : null;
}

/* ---- channels & settings ---- */

async function channelsView(d: PDeps, chat: string, msgId: number | undefined, l: Link) {
  const conns = await d.connections(l.workspaceId);
  const { state } = await d.readState(l.workspaceId);
  const published = (c: string) => state.products.filter((p) => p.listings[c as ChannelId]?.status === "published").length;
  const lines = Object.keys(CH_UZ).map((c) => {
    const k = conns.find((x) => x.channel === c);
    return k ? `🟢 <b>${CH_UZ[c]}</b> — ${esc(k.account || "ulangan")}${k.target ? ` → ${esc(k.target)}` : ""} · ${published(c)} ta joylangan` : `⚪️ ${CH_UZ[c]} — ulanmagan`;
  });
  return show(d, chat, msgId, `📢 <b>Savdo kanallari</b>\n\n${lines.join("\n")}\n\n🚀 Mahsulotni ochib <b>“Hamma kanallarga joylash”</b> ni bosing — barcha ulangan kanallarga birdan chiqadi.\nKanal ulash — ilovada, bitta sahifada.`, [[webBtn(d, conns.length ? "📢 Kanallarni boshqarish" : "🔌 Kanallarni ulash", "channels")], [{ text: "📦 Mahsulotni tanlash", callback_data: "pl:0" }]]);
}

async function settingsView(d: PDeps, chat: string, msgId: number | undefined, l: Link) {
  const { state } = await d.readState(l.workspaceId);
  const fresh = await getLink(d.db, l.tgId);
  const notify = fresh?.notify ?? l.notify;
  const text = [
    "⚙️ <b>Sozlamalar</b>",
    "",
    `🏪 Kompaniya: <b>${esc(state.settings.company)}</b>`,
    `⚠️ Kam qoldiq chegarasi: <b>${state.settings.lowStock} dona</b>`,
    `🔔 Yangi buyurtma xabarlari: <b>${notify ? "yoqilgan" : "o‘chirilgan"}</b>`,
    `👤 Hisob: ${esc(l.name)} (${esc(l.email)}) · ${ROLE_UZ[l.role]}`,
  ].join("\n");
  const rows: unknown[][] = [[{ text: notify ? "🔕 Xabarlarni o‘chirish" : "🔔 Xabarlarni yoqish", callback_data: "nt" }]];
  if (SETTINGS.includes(l.role)) rows.push([{ text: "🏪 Kompaniya nomi", callback_data: "cn" }, { text: "⚠️ Chegara", callback_data: "lt" }]);
  rows.push([webBtn(d, "⚙️ Barcha sozlamalar", "settings")]);
  rows.push([{ text: "🔌 Hisobni botdan uzish", callback_data: "un" }]);
  return show(d, chat, msgId, text, rows);
}

/* ---------------- platform admin ---------------- */

async function adminView(d: PDeps, chat: string, msgId: number | undefined) {
  const a = await d.adminStats();
  const text = [
    "🛡 <b>Platforma admin paneli</b>",
    "",
    `👥 Foydalanuvchilar: <b>${num(a.users)}</b> · bugun +${a.users1} · 7 kun +${a.users7}`,
    `🏪 Ish maydonlari: <b>${num(a.wss)}</b>`,
    `✈️ Bot orqali ulangan: <b>${num(a.tgUsers)}</b>`,
    `🔌 Ulangan kanallar: <b>${num(a.conns)}</b>`,
    `🚀 Muvaffaqiyatli joylashlar: <b>${num(a.pubs)}</b>`,
    `📝 Arizalar (lead): <b>${num(a.leads)}</b>`,
    "",
    "<b>So‘nggi ro‘yxatdan o‘tganlar</b>",
    ...(a.recent.length ? a.recent.map((u) => `• ${fmtDate(u.created_at)} — ${esc(u.name)}${u.company ? ` · ${esc(u.company)}` : ""}${u.email.endsWith("@telegram.impro") ? " ✈️" : ""}`) : ["—"]),
    ...(a.recentLeads.length ? ["", "<b>So‘nggi arizalar</b>", ...a.recentLeads.map((x) => `• ${fmtDate(x.created_at)} — ${esc(x.name)} · ${esc(x.company)} · ${esc(x.phone)}`)] : []),
  ].join("\n");
  return show(d, chat, msgId, text, [[{ text: "🔄 Yangilash", callback_data: "ad:r" }], [webBtn(d, "🛡 To‘liq admin panel", "admin")]]);
}

async function adminCommand(d: PDeps, chat: string, from: Record<string, any>, text: string) {
  const key = text.split(/\s+/)[1] || "";
  const tgId = String(from.id);
  if (key) {
    if (!(await d.claimAdmin(tgId, key))) return send(d, chat, "⛔️ Kalit noto‘g‘ri.");
    const l = await getLink(d.db, tgId);
    await send(d, chat, "✅ Siz platforma adminisiz. “🛡 Admin” tugmasi menyuga qo‘shildi.", l ? mainKb(d, l) : undefined);
    return adminView(d, chat, undefined);
  }
  if (!(await d.isAdmin(tgId))) return send(d, chat, "Admin bo‘lish uchun: <code>/admin KALIT</code> (ADMIN_KEY) yuboring.");
  return adminView(d, chat, undefined);
}

/* ---------------- entry ---------------- */

async function startLink(d: PDeps, chat: string, from: Record<string, any>, code: string) {
  const row = await d.db.prepare("SELECT user_id, workspace_id, expires_at FROM tg_link_codes WHERE code = ?").bind(code).first<{ user_id: string; workspace_id: string; expires_at: number }>();
  await d.db.prepare("DELETE FROM tg_link_codes WHERE code = ?").bind(code).run();
  if (!row || row.expires_at < Date.now()) return send(d, chat, "⏳ Ulash havolasi eskirgan. Saytda <b>Sozlamalar → Telegram bot</b> bo‘limidan yangisini oling.", guestKb(d));
  await saveLink(d.db, String(from.id), row.user_id, row.workspace_id);
  const l = await getLink(d.db, String(from.id));
  if (!l) return send(d, chat, "Hisob topilmadi.", guestKb(d));
  await send(d, chat, `🎉 Hisobingiz ulandi! Endi <b>${esc(l.name)}</b> sifatida bot orqali ishlashingiz mumkin.`);
  return home(d, chat, l);
}

async function onCallback(d: PDeps, q: any) {
  const chat = String(q.message?.chat?.id ?? q.from.id);
  const msgId = q.message?.message_id as number | undefined;
  const data = String(q.data || "");
  const l = await getLink(d.db, String(q.from.id));
  if (data === "ad:r") {
    await d.tg("answerCallbackQuery", { callback_query_id: q.id }).catch(() => undefined);
    if (!(await d.isAdmin(String(q.from.id)))) return;
    return adminView(d, chat, msgId);
  }
  if (data === "rg" && !l) {
    await d.tg("answerCallbackQuery", { callback_query_id: q.id }).catch(() => undefined);
    return welcomeGuest(d, chat, q.from);
  }
  if (data === "lk" || !l) {
    await d.tg("answerCallbackQuery", { callback_query_id: q.id }).catch(() => undefined);
    return linkHelp(d, chat);
  }
  const [cmd, a = "", b = ""] = data.split(":");
  let toast = "";
  try {
    switch (cmd) {
      case "m":
        return await home(d, chat, l);
      case "pa":
        return await publishAll(d, chat, l, a);
      case "rp":
        return await report(d, chat, msgId, l, Number(a) || 1);
      case "ol":
        return await ordersList(d, chat, msgId, l, a || "n", Number(b) || 0);
      case "ov":
        return await orderView(d, chat, msgId, l, a);
      case "os":
        return await orderStatus(d, chat, msgId, l, a, b as OrderStatus);
      case "ox":
        return await show(d, chat, msgId, "❌ Buyurtmani bekor qilasizmi? Mahsulotlar omborga qaytariladi.", [[{ text: "Ha, bekor qilish", callback_data: `os:${a}:cancelled` }, { text: "Yo‘q", callback_data: `ov:${a}` }]]);
      case "ib":
        return await acceptInbox(d, chat, msgId, l);
      case "pl":
        return await productsView(d, chat, msgId, l, Number(a) || 0);
      case "lo":
        return await productsView(d, chat, msgId, l, Number(a) || 0, "", "low");
      case "sq": {
        const s = await getSess(d, chat);
        return await productsView(d, chat, msgId, l, Number(a) || 0, s.pid || "");
      }
      case "sr":
        await saveSess(d, chat, { step: "search" });
        return await send(d, chat, "🔍 Mahsulot nomi, SKU yoki shtrix-kodni yozing:", cancelKb);
      case "pv":
        return await productView(d, chat, msgId, l, a);
      case "sa": {
        const n = await stockAdjust(d, l, a, Number(b) || 0);
        toast = `Qoldiq: ${n} dona`;
        return await productView(d, chat, msgId, l, a);
      }
      case "pn":
      case "pe": {
        need(l, WRITE);
        const { state } = await d.readState(l.workspaceId);
        const p = state.products.find((x) => x.id === a);
        if (!p) throw new BotErr("Mahsulot topilmadi.");
        await saveSess(d, chat, { step: cmd === "pn" ? "name" : "desc", pid: a });
        const ask = cmd === "pn" ? `✏️ <b>${esc(p.name)}</b>\nYangi nomni yozing:` : `📝 <b>${esc(p.name)}</b>\n${p.description ? `Hozirgi tavsif:\n<i>${esc(p.description.slice(0, 600))}</i>\n\n` : ""}Yangi tavsifni yozing (5000 belgigacha):`;
        return await send(d, chat, ask, cancelKb);
      }
      case "pp":
      case "ps":
      case "pi": {
        need(l, WRITE);
        const { state } = await d.readState(l.workspaceId);
        const p = state.products.find((x) => x.id === a);
        if (!p) throw new BotErr("Mahsulot topilmadi.");
        await saveSess(d, chat, { step: cmd === "pp" ? "price" : cmd === "ps" ? "stock" : "photo", pid: a });
        const ask = cmd === "pp" ? `💰 <b>${esc(p.name)}</b>\nHozirgi narx: ${sum(p.price)}\nYangi narxni yozing (so‘mda, masalan 125000):` : cmd === "ps" ? `📦 <b>${esc(p.name)}</b>\nHozirgi qoldiq: ${p.stock} dona\nYangi qoldiqni yozing (masalan 25):` : `🖼 <b>${esc(p.name)}</b>\nYangi rasmni yuboring (foto sifatida):`;
        return await send(d, chat, ask, cancelKb);
      }
      case "pd":
        need(l, WRITE);
        return await show(d, chat, msgId, "🗑 Mahsulotni o‘chirasizmi? Bu amalni qaytarib bo‘lmaydi.", [[{ text: "Ha, o‘chirish", callback_data: `py:${a}` }, { text: "Yo‘q", callback_data: `pv:${a}` }]]);
      case "py": {
        need(l, WRITE);
        const name = await mutate(d, l.workspaceId, (s) => {
          const p = s.products.find((x) => x.id === a);
          if (!p) return { state: s, result: "" };
          return { state: log({ ...s, products: s.products.filter((x) => x.id !== a) }, `O‘chirildi: ${p.name}`, "warning"), result: p.name };
        });
        await send(d, chat, name ? `🗑 O‘chirildi: <b>${esc(name)}</b>` : "Mahsulot allaqachon o‘chirilgan.");
        return await productsView(d, chat, undefined, l, 0);
      }
      case "pt":
        return await publishTg(d, chat, l, a);
      case "ap":
        return await aiPick(d, chat, msgId, l, Number(a) || 0);
      case "ai":
        return await aiKinds(d, chat, msgId, l, a);
      case "ag":
        return await aiGen(d, chat, l, a, b);
      case "as":
        return await aiSave(d, chat, l, false);
      case "ad":
        return await aiSave(d, chat, l, true);
      case "np":
        need(l, WRITE);
        await saveSess(d, chat, { step: "new_name", draft: {} });
        return await send(d, chat, "➕ <b>Yangi mahsulot</b> (1/4)\nMahsulot nomini yozing:", cancelKb);
      case "nk": {
        const s = await getSess(d, chat);
        return await newProductFinish(d, chat, l, s);
      }
      case "ch":
        return await channelsView(d, chat, msgId, l);
      case "st":
        return await settingsView(d, chat, msgId, l);
      case "nt":
        await d.db.prepare("UPDATE tg_links SET notify = 1 - notify WHERE tg_id = ?").bind(l.tgId).run();
        return await settingsView(d, chat, msgId, l);
      case "cn":
      case "lt":
        need(l, SETTINGS);
        await saveSess(d, chat, { step: cmd === "cn" ? "company" : "lowstock" });
        return await send(d, chat, cmd === "cn" ? "🏪 Yangi kompaniya nomini yozing:" : "⚠️ Kam qoldiq chegarasini yozing (masalan 5):", cancelKb);
      case "un":
        return await show(d, chat, msgId, "🔌 Telegram hisobingizni Impro’dan uzasizmi? Saytdagi hisobingiz va ma’lumotlar saqlanib qoladi.", [[{ text: "Ha, uzish", callback_data: "uy" }, { text: "Yo‘q", callback_data: "st" }]]);
      case "uy":
        await d.db.prepare("DELETE FROM tg_links WHERE tg_id = ?").bind(l.tgId).run();
        return await send(d, chat, "Hisob uzildi. Qayta ulash uchun ilovaga kiring.", guestKb(d));
    }
  } catch (e) {
    toast = e instanceof BotErr ? e.message : "Xatolik yuz berdi, qayta urinib ko‘ring";
    if (!(e instanceof BotErr)) console.error("pbot cb", e instanceof Error ? e.message : e);
  } finally {
    await d.tg("answerCallbackQuery", { callback_query_id: q.id, ...(toast ? { text: toast.slice(0, 190), show_alert: toast.length > 60 } : {}) }).catch(() => undefined);
  }
}

async function onMessage(d: PDeps, msg: any) {
  const chat = String(msg.chat.id);
  const from = msg.from ?? {};
  const text = String(msg.text || msg.caption || "").trim();
  if (msg.chat.type !== "private") {
    if (/^\/id(@\w+)?$/.test(text)) return send(d, chat, `Bu chat ID: <code>${esc(chat)}</code>`);
    return;
  }
  if (text.startsWith("/start")) {
    const param = text.split(/\s+/)[1] || "";
    if (param.startsWith("link_")) return startLink(d, chat, from, param.slice(5));
  }
  if (/^\/admin(@\w+)?(\s|$)/.test(text) || text === B.admin) {
    if (/^\/admin\s+\S/.test(text)) await d.tg("deleteMessage", { chat_id: chat, message_id: msg.message_id }).catch(() => undefined);
    return adminCommand(d, chat, from, text === B.admin ? "/admin" : text);
  }
  const l = await getLink(d.db, String(from.id));
  if (!l) {
    if (text === B.link || text === "/link") return linkHelp(d, chat);
    if (text === B.about || text === "/about") return about(d, chat);
    if (text === B.help || text === "/help") return about(d, chat);
    if (text.startsWith("/start") || text === B.register) return welcomeGuest(d, chat, from);
    const gs = await getSess(d, chat);
    try {
      return await guestStep(d, chat, msg, gs);
    } catch (e) {
      if (e instanceof BotErr) return send(d, chat, `⚠️ ${esc(e.message)}`);
      throw e;
    }
  }

  let sess = await getSess(d, chat);
  if (text === B.cancel || text === "/cancel") {
    await saveSess(d, chat, {});
    return send(d, chat, "Bekor qilindi.", mainKb(d, l));
  }
  // Menu buttons and commands always win over an unfinished step.
  const menu: Record<string, () => Promise<unknown>> = {
    [B.report]: () => report(d, chat, undefined, l, 1),
    "/report": () => report(d, chat, undefined, l, 1),
    [B.orders]: () => ordersList(d, chat, undefined, l, "n", 0),
    "/orders": () => ordersList(d, chat, undefined, l, "n", 0),
    [B.products]: () => productsView(d, chat, undefined, l, 0),
    "/products": () => productsView(d, chat, undefined, l, 0),
    [B.low]: () => productsView(d, chat, undefined, l, 0, "", "low"),
    "/lowstock": () => productsView(d, chat, undefined, l, 0, "", "low"),
    [B.ai]: () => aiPick(d, chat, undefined, l, 0),
    "/ai": () => aiPick(d, chat, undefined, l, 0),
    [B.channels]: () => channelsView(d, chat, undefined, l),
    "/channels": () => channelsView(d, chat, undefined, l),
    [B.settings]: () => settingsView(d, chat, undefined, l),
    "/settings": () => settingsView(d, chat, undefined, l),
    [B.help]: () => about(d, chat),
    "/help": () => about(d, chat),
    [B.about]: () => about(d, chat),
    "/menu": () => home(d, chat, l),
    "/app": () => send(d, chat, "🚀 To‘liq platforma:", { inline_keyboard: [[webBtn(d, "🚀 Impro AI ilovasini ochish")]] }),
  };
  const cmdKey = text.split("@")[0];
  try {
    if (text.startsWith("/start")) {
      await saveSess(d, chat, {});
      const param = text.split(/\s+/)[1] || "";
      if (param.startsWith("p_")) return await productView(d, chat, undefined, l, param);
      return await home(d, chat, l);
    }
    if (text === B.add || cmdKey === "/new") {
      need(l, WRITE);
      await saveSess(d, chat, { step: "new_name", draft: {} });
      return await send(d, chat, "➕ <b>Yangi mahsulot</b> (1/4)\nMahsulot nomini yozing:", cancelKb);
    }
    if (menu[cmdKey]) {
      if (sess.step) await saveSess(d, chat, {});
      return await menu[cmdKey]();
    }

    switch (sess.step) {
      case "search":
        await saveSess(d, chat, { pid: text.slice(0, 60) });
        await send(d, chat, "🔍", mainKb(d, l));
        return await productsView(d, chat, undefined, l, 0, text.slice(0, 60));
      case "price": {
        const n = parseNum(text);
        if (!(n > 0)) return await send(d, chat, "Narxni raqam bilan yozing, masalan: 125000", cancelKb);
        const name = await setPrice(d, l, sess.pid!, n);
        await saveSess(d, chat, {});
        await send(d, chat, `✅ ${esc(name)}: yangi narx <b>${sum(n)}</b>`, mainKb(d, l));
        return await productView(d, chat, undefined, l, sess.pid!, true);
      }
      case "stock": {
        const n = parseNum(text);
        if (!(n >= 0)) return await send(d, chat, "Qoldiqni raqam bilan yozing, masalan: 25", cancelKb);
        const v = await stockAdjust(d, l, sess.pid!, 0, n);
        await saveSess(d, chat, {});
        await send(d, chat, `✅ Qoldiq: <b>${v} dona</b>`, mainKb(d, l));
        return await productView(d, chat, undefined, l, sess.pid!, true);
      }
      case "name":
      case "desc": {
        need(l, WRITE);
        const max = sess.step === "name" ? 200 : 5000;
        if (text.length < 2 || text.length > max) return await send(d, chat, `Matn 2–${max} belgi bo‘lsin.`, cancelKb);
        const field = sess.step === "name" ? "name" : "description";
        const label = await mutate(d, l.workspaceId, (s) => {
          const p = s.products.find((x) => x.id === sess.pid);
          if (!p) throw new BotErr("Mahsulot topilmadi.");
          return { state: log(mapProduct(s, p.id, (x) => ({ ...x, [field]: text })), field === "name" ? `Nomi o‘zgardi: ${p.name} → ${text}` : `Tavsif yangilandi: ${p.name}`), result: p.name };
        });
        await saveSess(d, chat, {});
        await send(d, chat, `✅ ${field === "name" ? "Nomi" : "Tavsif"} saqlandi: <b>${esc(field === "name" ? text : label)}</b>`, mainKb(d, l));
        return await productView(d, chat, undefined, l, sess.pid!, true);
      }
      case "photo": {
        if (!msg.photo?.length) return await send(d, chat, "Rasmni foto sifatida yuboring 🖼", cancelKb);
        need(l, WRITE);
        const f = await bestPhoto(d, msg.photo);
        if (!f) throw new BotErr("Rasmni yuklab bo‘lmadi (1,5 MB dan kichik bo‘lsin).");
        const url = await d.saveImage(l.workspaceId, f.bytes, f.mime);
        await mutate(d, l.workspaceId, (s) => ({ state: log(mapProduct(s, sess.pid!, (p) => ({ ...p, images: [url, ...p.images.filter((x) => x !== url)].slice(0, 10) })), "Mahsulot rasmi yangilandi", "success"), result: null }));
        await saveSess(d, chat, {});
        await send(d, chat, "✅ Rasm yangilandi.", mainKb(d, l));
        return await productView(d, chat, undefined, l, sess.pid!, true);
      }
      case "new_name":
        if (text.length < 2 || text.length > 200) return await send(d, chat, "Nom 2–200 belgi bo‘lsin.", cancelKb);
        sess = { step: "new_price", draft: { name: text } };
        await saveSess(d, chat, sess);
        return await send(d, chat, `➕ <b>${esc(text)}</b> (2/4)\nNarxini yozing (so‘mda, masalan 125000):`, cancelKb);
      case "new_price": {
        const n = parseNum(text);
        if (!(n > 0)) return await send(d, chat, "Narxni raqam bilan yozing, masalan: 125000", cancelKb);
        sess = { step: "new_stock", draft: { ...sess.draft, price: n } };
        await saveSess(d, chat, sess);
        return await send(d, chat, "➕ (3/4) Omborda nechta bor? (masalan 20)", cancelKb);
      }
      case "new_stock": {
        const n = parseNum(text);
        if (!(n >= 0)) return await send(d, chat, "Sonini raqam bilan yozing, masalan: 20", cancelKb);
        sess = { step: "new_photo", draft: { ...sess.draft, stock: n } };
        await saveSess(d, chat, sess);
        return await send(d, chat, "➕ (4/4) Mahsulot rasmini yuboring 🖼 yoki rasmsiz saqlang.", { inline_keyboard: [[{ text: "Rasmsiz saqlash", callback_data: "nk" }]] });
      }
      case "new_photo": {
        if (!msg.photo?.length) return await send(d, chat, "Rasmni foto sifatida yuboring yoki “Rasmsiz saqlash” ni bosing.", { inline_keyboard: [[{ text: "Rasmsiz saqlash", callback_data: "nk" }]] });
        const f = await bestPhoto(d, msg.photo);
        const url = f ? await d.saveImage(l.workspaceId, f.bytes, f.mime) : undefined;
        return await newProductFinish(d, chat, l, sess, url);
      }
      case "company": {
        need(l, SETTINGS);
        if (text.length < 2 || text.length > 100) return await send(d, chat, "Nom 2–100 belgi bo‘lsin.", cancelKb);
        await mutate(d, l.workspaceId, (s) => ({ state: log({ ...s, settings: { ...s.settings, company: text } }, `Kompaniya nomi: ${text}`), result: null }));
        await saveSess(d, chat, {});
        await send(d, chat, "✅ Saqlandi.", mainKb(d, l));
        return await settingsView(d, chat, undefined, l);
      }
      case "lowstock": {
        need(l, SETTINGS);
        const n = parseNum(text);
        if (!(n >= 0 && n <= 100000)) return await send(d, chat, "Raqam yozing, masalan: 5", cancelKb);
        await mutate(d, l.workspaceId, (s) => ({ state: { ...s, settings: { ...s.settings, lowStock: n } }, result: null }));
        await saveSess(d, chat, {});
        await send(d, chat, "✅ Saqlandi.", mainKb(d, l));
        return await settingsView(d, chat, undefined, l);
      }
    }

    if (msg.photo?.length) return await send(d, chat, "Rasmni mahsulotga qo‘shish uchun mahsulotni oching → “🖼 Rasm”, yoki “➕ Yangi mahsulot”.", mainKb(d, l));
    if (text && !text.startsWith("/")) {
      await saveSess(d, chat, { pid: text.slice(0, 60) });
      return await productsView(d, chat, undefined, l, 0, text.slice(0, 60));
    }
    return await home(d, chat, l);
  } catch (e) {
    if (e instanceof BotErr) return send(d, chat, `⚠️ ${esc(e.message)}`, mainKb(d, l));
    throw e;
  }
}

export async function handlePlatformUpdate(d: PDeps, u: any) {
  if (u.callback_query) return onCallback(d, u.callback_query);
  if (u.message?.chat) return onMessage(d, u.message);
}

/* ---------------- notifications & setup ---------------- */

/** Pushes new incoming orders to every linked member of the workspace who has notifications on. */
export async function notifyOrders(d: Pick<PDeps, "db" | "tg">, ws: string, orders: InboxOrder[]) {
  if (!orders.length) return;
  const r = await d.db.prepare("SELECT l.tg_id FROM tg_links l JOIN memberships m ON m.user_id = l.user_id AND m.workspace_id = l.workspace_id WHERE l.workspace_id = ? AND l.notify = 1 LIMIT 20").bind(ws).all<{ tg_id: string }>();
  if (!r.results.length) return;
  for (const o of orders.slice(0, 5)) {
    const total = o.items.reduce((t, i) => t + i.qty * i.price, 0);
    const text = [
      `🔔 <b>Yangi buyurtma</b> · ${CH_UZ[o.channel] ?? o.channel}`,
      `👤 ${esc(o.customer)}${o.phone && o.phone !== "—" ? ` · 📱 ${esc(o.phone)}` : ""}`,
      o.address ? `📍 ${esc(o.address)}` : "",
      ...o.items.slice(0, 8).map((i) => `• ${esc(i.title || i.sku || "Mahsulot")} × ${i.qty} = ${sum(i.qty * i.price)}`),
      `Jami: <b>${sum(total)}</b>`,
    ]
      .filter(Boolean)
      .join("\n");
    for (const x of r.results) {
      await d.tg("sendMessage", { chat_id: x.tg_id, text, parse_mode: "HTML", reply_markup: { inline_keyboard: [[{ text: "📥 Qabul qilish", callback_data: "ib" }, { text: "🧾 Buyurtmalar", callback_data: "ol:n:0" }]] } }).catch(() => undefined);
    }
  }
  if (orders.length > 5) {
    for (const x of r.results) await d.tg("sendMessage", { chat_id: x.tg_id, text: `… va yana ${orders.length - 5} ta buyurtma.`, reply_markup: { inline_keyboard: [[{ text: "🧾 Buyurtmalar", callback_data: "ol:n:0" }]] } }).catch(() => undefined);
  }
}

export const BOT_COMMANDS = [
  { command: "start", description: "Bosh menyu" },
  { command: "app", description: "🚀 Ilovani ochish" },
  { command: "report", description: "📊 Hisobot" },
  { command: "orders", description: "🧾 Buyurtmalar" },
  { command: "products", description: "📦 Mahsulotlar" },
  { command: "new", description: "➕ Yangi mahsulot" },
  { command: "lowstock", description: "⚠️ Kam qolgan mahsulotlar" },
  { command: "ai", description: "✨ AI kontent" },
  { command: "channels", description: "📢 Kanallar" },
  { command: "settings", description: "⚙️ Sozlamalar" },
  { command: "help", description: "❓ Yordam" },
  { command: "admin", description: "🛡 Platforma admini" },
  { command: "cancel", description: "✖️ Bekor qilish" },
];

/** Webhook, commands, menu button (Mini App) and profile texts. Idempotent. */
export async function setupBot(tg: PDeps["tg"], hookOrigin: string, secret: string, appOrigin = hookOrigin) {
  const out: Record<string, string> = {};
  const step = async (k: string, m: string, p: Record<string, unknown>) => {
    try {
      await tg(m, p);
      out[k] = "ok";
    } catch (e) {
      out[k] = e instanceof Error ? e.message : String(e);
    }
  };
  await step("webhook", "setWebhook", { url: `${hookOrigin}/api/hook/platform`, secret_token: secret, allowed_updates: ["message", "callback_query"], max_connections: 40 });
  await step("commands", "setMyCommands", { commands: BOT_COMMANDS });
  await step("menu", "setChatMenuButton", { menu_button: { type: "web_app", text: "Impro AI", web_app: { url: `${appOrigin}/?tg=1` } } });
  await step("description", "setMyDescription", { description: "Impro AI — O‘zbekiston bizneslari uchun AI asosidagi omnikanal savdo platformasi.\n\n📦 Markaziy katalog va ombor\n✨ AI kontent (marketpleys, Telegram, SEO)\n📢 Telegram, Uzum, Wildberries, Yandex Market, OLX\n🧾 Buyurtmalar va darhol bildirishnomalar\n📊 Tahlil\n\n“Start” ni bosing — to‘liq platforma bot ichida ochiladi." });
  await step("short", "setMyShortDescription", { short_description: "Bir marta yuklang — barcha savdo kanallarini boshqaring. Katalog, AI kontent, buyurtmalar, ombor va tahlil." });
  return out;
}
