/// <reference types="@cloudflare/workers-types" />
import { createSeedState, seedChannels } from "../src/lib/seed";
import type { ChannelId, Product, Role, State } from "../src/lib/types";
import { generate, type ContentKind } from "../src/lib/ai";
import { adminCookie, adminRoute, isAdmin } from "./admin";
import { ASSETS, INLINE_SCRIPT_HASHES } from "./assets.generated";
import { Store, storeDb } from "./store";

export { Store };
import { handleUpdate } from "./bot";
import { MARKETPLACES, MpError, fetchOrders, mpToInbox, publishMarketplace, syncMarketplace, verifyMarketplace, wbSubjects, type InboxOrder, type MpId, type MpItem } from "./marketplaces";
import { ensureTables, getLink, handlePlatformUpdate, notifyOrders, saveLink, setupBot, type PDeps } from "./platform-bot";
import { OlxError, olxAccount, olxAuthorizeUrl, olxExchange, olxFresh, olxPublish, olxThreads, type OlxCreds } from "./olx";

export interface Env {
  DB: D1Database; // D1, or a Durable Object SQLite store via STORE (see store.ts)
  STORE?: DurableObjectNamespace;
  AI?: Ai;
  ADMIN_KEY?: string; // platform owner panel (wrangler secret put ADMIN_KEY)
  ENC_KEY: string; // base64, 32 bayt — kanal kalitlarini shifrlash uchun
  TG_BOT_TOKEN?: string; // platforma boti (@improai_bot): wrangler secret put TG_BOT_TOKEN
  PUBLIC_ORIGIN?: string; // site address used in bot links, Mini App and image URLs
  HOOK_ORIGIN?: string; // address Telegram calls for webhooks (see hook-proxy/)
  TG_API?: string; // faqat lokal test: soxta Telegram API manzili
}

type Ctx = { req: Request; env: Env; url: URL; user?: SessionUser };
interface SessionUser {
  id: string;
  email: string;
  name: string;
  workspaceId: string;
  role: Role;
}

const ROLE_WRITE: Role[] = ["owner", "admin", "manager", "content"];
const ROLE_CHANNELS: Role[] = ["owner", "admin"];
const ROLE_TEAM: Role[] = ["owner"];
const MAX_STATE = 1_800_000;
const MAX_IMAGE = 1_500_000;
const SESSION_DAYS = 30;

/* ---------------- helpers ---------------- */

class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

const json = (data: unknown, status = 200, headers: HeadersInit = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...headers },
  });

const now = () => new Date().toISOString();
const rid = (n = 16) => {
  const b = crypto.getRandomValues(new Uint8Array(n));
  return [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
};
const b64 = (u: ArrayBuffer | Uint8Array) => {
  const a = u instanceof Uint8Array ? u : new Uint8Array(u);
  let s = "";
  for (let i = 0; i < a.length; i += 0x8000) s += String.fromCharCode(...a.subarray(i, i + 0x8000));
  return btoa(s);
};
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const hex = (u: ArrayBuffer) => [...new Uint8Array(u)].map((x) => x.toString(16).padStart(2, "0")).join("");
const sha256 = async (s: string) => hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));

async function body<T>(req: Request, max = 2_000_000): Promise<T> {
  const len = Number(req.headers.get("content-length") || 0);
  if (len > max) throw new HttpError(413, "So‘rov hajmi juda katta");
  const text = await req.text();
  if (text.length > max) throw new HttpError(413, "So‘rov hajmi juda katta");
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new HttpError(400, "Noto‘g‘ri JSON");
  }
}

function str(v: unknown, field: string, min = 1, max = 500): string {
  if (typeof v !== "string") throw new HttpError(400, `${field} kiritilmagan`);
  const s = v.trim();
  if (s.length < min || s.length > max) throw new HttpError(400, `${field} uzunligi noto‘g‘ri`);
  return s;
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/* ---------------- crypto ---------------- */

/** The bytes must really be the image type they claim to be (no disguised HTML/SVG/scripts). */
function imageMagicOk(b: Uint8Array, mime: string) {
  if (mime === "image/jpeg") return b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
  if (mime === "image/png") return b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47;
  if (mime === "image/webp") return String.fromCharCode(...b.slice(0, 4)) === "RIFF" && String.fromCharCode(...b.slice(8, 12)) === "WEBP";
  return false;
}

async function hashPassword(password: string, salt: string) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", salt: unb64(salt), iterations: 100_000, hash: "SHA-256" }, key, 256);
  return b64(bits);
}

function safeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

async function encKey(env: Env) {
  if (!env.ENC_KEY) throw new HttpError(500, "Shifrlash kaliti sozlanmagan");
  return crypto.subtle.importKey("raw", unb64(env.ENC_KEY), "AES-GCM", false, ["encrypt", "decrypt"]);
}
async function encrypt(env: Env, data: unknown) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await encKey(env), new TextEncoder().encode(JSON.stringify(data)));
  return { iv: b64(iv), data: b64(ct) };
}
async function decrypt<T>(env: Env, iv: string, data: string): Promise<T> {
  const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(iv) }, await encKey(env), unb64(data));
  return JSON.parse(new TextDecoder().decode(pt)) as T;
}

/* ---------------- sessions ---------------- */

function cookie(req: Request, name: string) {
  const c = req.headers.get("cookie") || "";
  const m = c.match(new RegExp(`(?:^|;\\s*)${name}=([^;]+)`));
  return m ? decodeURIComponent(m[1]) : null;
}

/** Inside the Telegram Mini App (x-tg-webapp header) the page can be framed by web.telegram.org, so the cookie must be cross-site capable. */
const sessionCookie = (token: string, maxAge: number, req: Request) =>
  `omx_s=${token}; HttpOnly; Secure; ${req.headers.get("x-tg-webapp") === "1" ? "SameSite=None; Partitioned" : "SameSite=Lax"}; Path=/; Max-Age=${maxAge}`;

async function createSession(env: Env, userId: string, workspaceId: string) {
  const token = rid(32);
  await env.DB.prepare("INSERT INTO sessions (token_hash, user_id, workspace_id, expires_at) VALUES (?, ?, ?, ?)")
    .bind(await sha256(token), userId, workspaceId, Date.now() + SESSION_DAYS * 864e5)
    .run();
  return token;
}

async function loadUser(ctx: Ctx): Promise<SessionUser | undefined> {
  const token = cookie(ctx.req, "omx_s");
  if (!token) return;
  const row = await ctx.env.DB.prepare(
    `SELECT u.id, u.email, u.name, s.workspace_id, m.role, s.expires_at
     FROM sessions s JOIN users u ON u.id = s.user_id
     JOIN memberships m ON m.user_id = u.id AND m.workspace_id = s.workspace_id
     WHERE s.token_hash = ?`,
  )
    .bind(await sha256(token))
    .first<{ id: string; email: string; name: string; workspace_id: string; role: Role; expires_at: number }>();
  if (!row || row.expires_at < Date.now()) return;
  return { id: row.id, email: row.email, name: row.name, workspaceId: row.workspace_id, role: row.role };
}

function need(ctx: Ctx, roles?: Role[]): SessionUser {
  if (!ctx.user) throw new HttpError(401, "Tizimga kiring");
  if (roles && !roles.includes(ctx.user.role)) throw new HttpError(403, "Rolingizda bu amal uchun ruxsat yo‘q");
  return ctx.user;
}

async function rateLimit(env: Env, key: string, limit: number, windowMs: number) {
  const t = Date.now();
  const row = await env.DB.prepare("SELECT count, window_start FROM login_attempts WHERE key = ?").bind(key).first<{ count: number; window_start: number }>();
  if (!row || t - row.window_start > windowMs) {
    await env.DB.prepare("INSERT OR REPLACE INTO login_attempts (key, count, window_start) VALUES (?, 1, ?)").bind(key, t).run();
    return;
  }
  if (row.count >= limit) throw new HttpError(429, "Juda ko‘p urinish. Birozdan so‘ng qayta urinib ko‘ring.");
  await env.DB.prepare("UPDATE login_attempts SET count = count + 1 WHERE key = ?").bind(key).run();
}

/* ---------------- state ---------------- */

function emptyState(company: string): State {
  const s = createSeedState();
  return {
    ...s,
    products: [],
    orders: [],
    members: [],
    activity: [{ id: "a_start", at: now(), text: "Ish maydoni yaratildi", kind: "info" }],
    channels: seedChannels().map((c) => ({ ...c, connected: false })),
    settings: { ...s.settings, company, onboarded: false },
  };
}

async function readState(env: Env, workspaceId: string) {
  const row = await env.DB.prepare("SELECT state, version, name FROM workspaces WHERE id = ?").bind(workspaceId).first<{ state: string; version: number; name: string }>();
  if (!row) throw new HttpError(404, "Ish maydoni topilmadi");
  const state = JSON.parse(row.state) as State;
  // Instagram and Facebook were removed as channels: hide them from older workspaces.
  if (Array.isArray(state.channels)) state.channels = state.channels.filter((c) => !["instagram", "facebook"].includes(c.id as string));
  return { state, version: row.version, name: row.name };
}

async function writeState(env: Env, workspaceId: string, state: State, baseVersion: number) {
  const text = JSON.stringify(state);
  if (text.length > MAX_STATE) throw new HttpError(413, "Ma’lumotlar hajmi chegaradan oshdi (rasmlar faylga yuklanishi kerak)");
  const r = await env.DB.prepare("UPDATE workspaces SET state = ?, version = version + 1, updated_at = ?, name = ? WHERE id = ? AND version = ?")
    .bind(text, now(), state.settings?.company || "Ish maydoni", workspaceId, baseVersion)
    .run();
  if (!r.meta.changes) return null;
  return baseVersion + 1;
}

async function members(env: Env, workspaceId: string) {
  const m = await env.DB.prepare(
    "SELECT u.id, u.name, u.email, m.role FROM memberships m JOIN users u ON u.id = m.user_id WHERE m.workspace_id = ? ORDER BY m.role = 'owner' DESC, u.created_at",
  )
    .bind(workspaceId)
    .all<{ id: string; name: string; email: string; role: Role }>();
  const inv = await env.DB.prepare("SELECT email, role, created_at FROM invites WHERE workspace_id = ? ORDER BY created_at").bind(workspaceId).all<{ email: string; role: Role; created_at: string }>();
  return { members: m.results, invites: inv.results };
}

/* ---------------- channels: real API calls ---------------- */

type Creds = Record<string, string>;
interface PublishItem {
  productId: string;
  name: string;
  caption: string;
  price: number;
  sku: string;
  image?: string; // /api/images/<id> yoki data: URL
  product?: unknown;
}

async function imageBytes(env: Env, src: string): Promise<{ bytes: Uint8Array; mime: string } | null> {
  if (src.startsWith("data:")) {
    const m = src.match(/^data:([^;,]+)(;base64)?,(.*)$/);
    if (!m) return null;
    if (m[1] === "image/svg+xml") return null; // namuna maket — joylanmaydi
    return { bytes: m[2] ? unb64(m[3]) : new TextEncoder().encode(decodeURIComponent(m[3])), mime: m[1] };
  }
  const id = src.match(/\/api\/images\/([a-f0-9]+)/)?.[1];
  if (!id) return null;
  const row = await env.DB.prepare("SELECT mime, data FROM images WHERE id = ?").bind(id).first<{ mime: string; data: ArrayBuffer }>();
  return row ? { bytes: new Uint8Array(row.data), mime: row.mime } : null;
}

/** Telegram Bot API base; TG_API overrides it for local end-to-end tests only. */
let TG_BASE = "https://api.telegram.org";

async function tg(token: string, method: string, payload: Record<string, unknown> | FormData) {
  const isForm = payload instanceof FormData;
  const r = await fetch(`${TG_BASE}/bot${token}/${method}`, {
    method: "POST",
    headers: isForm ? undefined : { "content-type": "application/json" },
    body: isForm ? payload : JSON.stringify(payload),
  });
  const d = (await r.json().catch(() => ({}))) as { ok?: boolean; description?: string; result?: Record<string, unknown> };
  if (!d.ok) throw new Error(`Telegram: ${d.description || r.status}`);
  return d.result!;
}

async function hmac(secret: string, data: string) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return hex(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(data)));
}

function assertPublicHttps(raw: string) {
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    throw new HttpError(400, "URL noto‘g‘ri");
  }
  if (u.protocol !== "https:") throw new HttpError(400, "Faqat https:// manzil qabul qilinadi");
  const h = u.hostname;
  if (h === "localhost" || /^(127\.|10\.|192\.168\.|169\.254\.|0\.)/.test(h) || /^172\.(1[6-9]|2\d|3[01])\./.test(h) || h.endsWith(".internal") || h.endsWith(".local"))
    throw new HttpError(400, "Ichki tarmoq manzillariga ruxsat yo‘q");
  return u.toString();
}

async function postWebhook(url: string, secret: string, payload: unknown) {
  const text = JSON.stringify(payload);
  const r = await fetch(assertPublicHttps(url), {
    method: "POST",
    headers: { "content-type": "application/json", "x-impro-signature": `sha256=${await hmac(secret, text)}`, "x-omnix-signature": `sha256=${await hmac(secret, text)}`, "user-agent": "Impro-AI-Webhook/1.0" },
    body: text,
  });
  if (!r.ok) throw new Error(`Webhook javobi: HTTP ${r.status}`);
}

async function channelCreds(env: Env, workspaceId: string, channel: string) {
  const row = await env.DB.prepare("SELECT iv, data FROM secrets WHERE workspace_id = ? AND channel = ?").bind(workspaceId, channel).first<{ iv: string; data: string }>();
  if (!row) throw new HttpError(400, "Kanal ulanmagan");
  return decrypt<Creds>(env, row.iv, row.data);
}

async function logPublish(env: Env, workspaceId: string, channel: string, results: { productId: string; ok: boolean; detail: string }[]) {
  if (!results.length) return;
  await env.DB.batch(results.map((r) => env.DB.prepare("INSERT INTO publish_log (id, workspace_id, channel, product_id, ok, detail, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)").bind(rid(8), workspaceId, channel, r.productId, r.ok ? 1 : 0, r.detail.slice(0, 500), now())));
}

async function saveCreds(env: Env, workspaceId: string, channel: string, creds: unknown, meta?: Record<string, string>) {
  const enc = await encrypt(env, creds);
  if (meta) {
    await env.DB.prepare("INSERT OR REPLACE INTO secrets (workspace_id, channel, iv, data, meta, updated_at) VALUES (?, ?, ?, ?, ?, ?)").bind(workspaceId, channel, enc.iv, enc.data, JSON.stringify(meta), now()).run();
  } else {
    await env.DB.prepare("UPDATE secrets SET iv = ?, data = ? WHERE workspace_id = ? AND channel = ?").bind(enc.iv, enc.data, workspaceId, channel).run();
  }
}

/* ---------------- inbox: incoming orders from bots, OLX and marketplaces ---------------- */

async function addInbox(env: Env, workspaceId: string, orders: InboxOrder[]) {
  if (!orders.length) return 0;
  const r = await env.DB.batch(
    orders.map((o) => env.DB.prepare("INSERT OR IGNORE INTO inbox (workspace_id, ext_id, channel, data, created_at, taken) VALUES (?, ?, ?, ?, ?, 0)").bind(workspaceId, o.externalId, o.channel, JSON.stringify(o), now())),
  );
  const added = orders.filter((_, i) => (r[i]?.meta.changes || 0) > 0);
  if (added.length && env.TG_BOT_TOKEN) {
    try {
      await tables(env);
      await notifyOrders({ db: env.DB, tg: (m, p) => tg(env.TG_BOT_TOKEN!, m, p) }, workspaceId, added);
    } catch (e) {
      console.error("notify", e instanceof Error ? e.message : e);
    }
  }
  return added.length;
}

async function olxCreds(env: Env, workspaceId: string) {
  const c = (await channelCreds(env, workspaceId, "olx")) as unknown as OlxCreds;
  const f = await olxFresh(c);
  if (f.changed) await saveCreds(env, workspaceId, "olx", f.creds);
  return f.creds;
}

/** Fetches new orders of one connected marketplace / OLX account into the inbox. */
async function pollChannel(env: Env, workspaceId: string, channel: string, since?: string) {
  let found: InboxOrder[];
  if (channel === "olx") {
    const c = await olxCreds(env, workspaceId);
    const known = await env.DB.prepare("SELECT ext_id FROM inbox WHERE workspace_id = ? AND channel = 'olx' ORDER BY created_at DESC LIMIT 1000").bind(workspaceId).all<{ ext_id: string }>();
    found = await olxThreads(c, new Set(known.results.map((x) => x.ext_id)));
  } else {
    const creds = await channelCreds(env, workspaceId, channel);
    const cur = await env.DB.prepare("SELECT since FROM poll_cursor WHERE workspace_id = ? AND channel = ?").bind(workspaceId, channel).first<{ since: string }>();
    const from = since ?? cur?.since ?? new Date(Date.now() - 30 * 86400_000).toISOString();
    found = (await fetchOrders(channel as MpId, creds, from)).map((o) => mpToInbox(channel as MpId, o));
  }
  const added = await addInbox(env, workspaceId, found);
  await env.DB.prepare("INSERT OR REPLACE INTO poll_cursor (workspace_id, channel, since, polled_at) VALUES (?, ?, ?, ?)")
    .bind(workspaceId, channel, new Date(Date.now() - 2 * 3600_000).toISOString(), Date.now())
    .run();
  return { found: found.length, added };
}

/** Cron: a few connections per run (oldest first), to stay inside the subrequest budget. */
async function pollAll(env: Env) {
  const rows = await env.DB.prepare(
    `SELECT s.workspace_id, s.channel FROM secrets s LEFT JOIN poll_cursor c ON c.workspace_id = s.workspace_id AND c.channel = s.channel
     WHERE s.channel IN ('uzum','wildberries','yandex','olx') ORDER BY COALESCE(c.polled_at, 0) LIMIT 6`,
  ).all<{ workspace_id: string; channel: string }>();
  for (const r of rows.results) {
    try {
      await pollChannel(env, r.workspace_id, r.channel);
    } catch (e) {
      console.error("poll", r.channel, e instanceof Error ? e.message : e);
      await env.DB.prepare("INSERT OR REPLACE INTO poll_cursor (workspace_id, channel, since, polled_at) VALUES (?, ?, COALESCE((SELECT since FROM poll_cursor WHERE workspace_id = ? AND channel = ?), ?), ?)")
        .bind(r.workspace_id, r.channel, r.workspace_id, r.channel, new Date(Date.now() - 30 * 86400_000).toISOString(), Date.now())
        .run();
    }
  }
  await env.DB.prepare("DELETE FROM bot_sessions WHERE updated_at < ?").bind(Date.now() - 14 * 86400_000).run();
  await env.DB.prepare("DELETE FROM oauth_states WHERE expires_at < ?").bind(Date.now()).run();
}

/** Product fields sent by the client → marketplace item. Only images served by this app are public URLs. */
function toMpItem(it: PublishItem, origin: string): MpItem {
  const p = (it.product ?? {}) as Record<string, unknown>;
  const images = (Array.isArray(p.images) ? (p.images as unknown[]) : [it.image]).filter((x): x is string => typeof x === "string" && x.startsWith("/api/images/")).map((x) => origin + x);
  const attrs = (p.attrs && typeof p.attrs === "object" ? p.attrs : {}) as Record<string, string>;
  return {
    productId: String(it.productId),
    sku: String(it.sku || p.sku || "").slice(0, 72),
    barcode: String(p.barcode || "").trim(),
    name: String(it.name || p.name || ""),
    brand: String(p.brand || ""),
    description: String(p.description || it.caption || ""),
    price: Number(it.price) || 0,
    stock: Math.max(0, Math.floor(Number(p.stock) || 0)),
    images,
    attrs,
  };
}

async function verifyChannel(channel: string, c: Creds): Promise<Record<string, string>> {
  switch (channel) {
    case "telegram": {
      const me = await tg(c.botToken, "getMe", {});
      const chat = await tg(c.botToken, "getChat", { chat_id: c.chatId });
      return { account: `@${me.username}`, target: String(chat.title || chat.username || c.chatId) };
    }
    case "website": {
      if (c.secret.trim().length < 16) throw new HttpError(400, "Imzo kaliti kamida 16 belgidan iborat bo‘lishi kerak");
      await postWebhook(c.url, c.secret, { event: "ping", at: now() });
      return { account: new URL(c.url).hostname, target: "webhook" };
    }
    default:
      throw new HttpError(400, "Bu kanal uchun API ulanish hali mavjud emas");
  }
}

/** "Buy" button under a channel post: opens the shop bot on this product. */
function orderButton(c: Creds, it: PublishItem) {
  if (!c.botUsername || !c.webhookSecret || !/^[\w-]{1,60}$/.test(it.productId)) return null;
  return { inline_keyboard: [[{ text: "🛒 Buyurtma berish", url: `https://t.me/${c.botUsername}?start=${it.productId}` }]] };
}

async function publishOne(env: Env, origin: string, channel: string, c: Creds, it: PublishItem): Promise<string> {
  const img = it.image ? await imageBytes(env, it.image) : null;
  switch (channel) {
    case "telegram": {
      if (img) {
        const fd = new FormData();
        fd.set("chat_id", c.chatId);
        fd.set("photo", new Blob([img.bytes], { type: img.mime }), "product.jpg");
        if (it.caption.length <= 1024) fd.set("caption", it.caption);
        if (orderButton(c, it)) fd.set("reply_markup", JSON.stringify(orderButton(c, it)));
        const r = await tg(c.botToken, "sendPhoto", fd);
        if (it.caption.length > 1024) await tg(c.botToken, "sendMessage", { chat_id: c.chatId, text: it.caption.slice(0, 4096) });
        return `message_id ${r.message_id}`;
      }
      const r = await tg(c.botToken, "sendMessage", { chat_id: c.chatId, text: it.caption.slice(0, 4096), ...(orderButton(c, it) ? { reply_markup: orderButton(c, it) } : {}) });
      return `message_id ${r.message_id}`;
    }
    case "website": {
      await postWebhook(c.url, c.secret, {
        event: "product.upsert",
        at: now(),
        product: it.product,
        content: it.caption,
        image_url: it.image?.startsWith("/api/images/") ? origin + it.image : null,
      });
      return "webhook 2xx";
    }
  }
  throw new Error("Kanal qo‘llab-quvvatlanmaydi");
}

/* ---------------- AI ---------------- */

const LANG_NAME: Record<string, string> = { uz: "Uzbek (Latin script, use the ‘ character in o‘ and g‘)", ru: "Russian", en: "English" };
const KIND_PROMPT: Record<string, string> = {
  marketplace: "a marketplace product card description: a title line, 2–3 short sentences, then a bullet list of specifications",
  telegram: "a Telegram channel post: product name on the first line, short description, key specs as lines, price line if provided, ordering line with the shop handle",
  seo: "SEO content with exactly these labelled lines: Title (max 60 chars), Meta description (max 155 chars), H1, URL slug, Keywords (comma-separated)",
};
const TONE: Record<string, string> = { neutral: "neutral and informative", friendly: "warm and friendly", premium: "premium and elegant" };

type PubRes = { productId: string; ok: boolean; detail: string };

/** Publishes items to one connected channel of a workspace and logs the result. */
async function publishTo(env: Env, origin: string, ws: string, channel: string, items: PublishItem[]): Promise<PubRes[]> {
  const row = await env.DB.prepare("SELECT iv, data FROM secrets WHERE workspace_id = ? AND channel = ?").bind(ws, channel).first<{ iv: string; data: string }>();
  if (!row) throw new HttpError(400, "Kanal ulanmagan");
  const creds = await decrypt<Creds>(env, row.iv, row.data);
  if (channel === "olx") {
    try {
      const results = await olxPublish(await olxCreds(env, ws), items.map((it) => toMpItem(it, origin)));
      await logPublish(env, ws, "olx", results);
      return results;
    } catch (e) {
      if (e instanceof OlxError) throw new HttpError(502, e.message);
      throw e;
    }
  }
  if ((MARKETPLACES as string[]).includes(channel)) {
    try {
      const results = await publishMarketplace(channel as MpId, creds, items.map((it) => toMpItem(it, origin)));
      await logPublish(env, ws, channel, results);
      return results;
    } catch (e) {
      if (e instanceof MpError) throw new HttpError(502, e.message);
      throw e;
    }
  }
  if (!["telegram", "website"].includes(channel)) throw new HttpError(400, "Noma’lum kanal");
  const results: PubRes[] = [];
  for (const it of items) {
    try {
      const detail = await publishOne(env, origin, channel, creds, { ...it, caption: String(it.caption || it.name).slice(0, 5000) });
      results.push({ productId: it.productId, ok: true, detail });
    } catch (e) {
      results.push({ productId: it.productId, ok: false, detail: e instanceof Error ? e.message : String(e) });
    }
  }
  await logPublish(env, ws, channel, results);
  return results;
}

const CAPTION_KIND: Record<string, ContentKind> = { telegram: "telegram", website: "marketplace" };

/** What a channel still needs before a product can go there (empty = ready). */
function missingFor(p: Product, ch: string) {
  const miss: string[] = [];
  if (!p.name) miss.push("nom");
  if (!p.price) miss.push("narx");
  if (!p.sku) miss.push("SKU");
  if ((ch === "uzum" || ch === "wildberries") && !p.barcode) miss.push("shtrix-kod");
  if (((MARKETPLACES as string[]).includes(ch) || ch === "olx") && !p.images.some((i) => i.startsWith("/api/images/"))) miss.push("yuklangan rasm");
  return miss;
}

export interface EverywhereResult {
  channels: { channel: string; name: string; ok: number; failed: number; detail: string }[];
  products: number;
}

/**
 * One product (or several) to every connected channel at once: builds each channel's price,
 * caption and listing payload from the workspace state, publishes, and records the listing statuses.
 */
async function publishEverywhere(env: Env, origin: string, ws: string, productIds: string[]): Promise<EverywhereResult> {
  const { state } = await readState(env, ws);
  const products = productIds.map((id) => state.products.find((x) => x.id === id)).filter((x): x is Product => !!x);
  if (!products.length) throw new HttpError(404, "Mahsulot topilmadi");
  const conn = await env.DB.prepare("SELECT channel FROM secrets WHERE workspace_id = ?").bind(ws).all<{ channel: string }>();
  const connected = conn.results.map((r) => r.channel).filter((c) => state.channels.some((x) => x.id === c));
  if (!connected.length) throw new HttpError(400, "Hech qaysi kanal ulanmagan — avval “Kanallar” bo‘limida ulang");
  const lang = state.settings.defaultLang || "uz";
  const out: EverywhereResult = { channels: [], products: products.length };
  const updates: { id: string; channel: string; status: "published" | "error"; detail: string }[] = [];
  await Promise.all(
    connected.map(async (channel) => {
      const ch = state.channels.find((x) => x.id === channel)!;
      const items: PublishItem[] = [];
      let failed = 0;
      let firstErr = "";
      for (const p of products) {
        const miss = missingFor(p, channel);
        if (miss.length) {
          failed++;
          firstErr ||= `Yetishmaydi: ${miss.join(", ")}`;
          updates.push({ id: p.id, channel, status: "error", detail: `Yetishmaydi: ${miss.join(", ")}` });
          continue;
        }
        const price = Math.round((p.price * (1 + (ch.markup || 0) / 100)) / 100) * 100;
        const kind = CAPTION_KIND[channel] ?? "marketplace";
        const caption = p.content[`${kind}_${lang}`] ?? p.content[`${kind}_uz`] ?? generate(kind, { ...p, price }, { tone: "neutral", lang, includePrice: true, shopHandle: "" }).text;
        items.push({
          productId: p.id, name: p.name, sku: p.sku, price, caption,
          image: p.images.find((x) => x.startsWith("/api/images/")) ?? p.images[0],
          product: {
            id: p.id, sku: p.sku, name: p.name, brand: p.brand, category: p.category, barcode: p.barcode,
            stock: p.listings[channel as ChannelId]?.allocated || p.stock, description: p.description, attributes: p.attributes,
            images: p.images.filter((x) => x.startsWith("/api/images/")), attrs: p.channelAttributes[channel as ChannelId] ?? {},
          },
        });
      }
      let ok = 0;
      if (items.length) {
        try {
          for (const r of await publishTo(env, origin, ws, channel, items)) {
            if (r.ok) ok++;
            else { failed++; firstErr ||= r.detail; }
            updates.push({ id: r.productId, channel, status: r.ok ? "published" : "error", detail: r.detail.slice(0, 300) });
          }
        } catch (e) {
          const msg = e instanceof Error ? e.message : String(e);
          failed += items.length;
          firstErr ||= msg;
          for (const it of items) updates.push({ id: it.productId, channel, status: "error", detail: msg.slice(0, 300) });
        }
      }
      out.channels.push({ channel, name: ch.name, ok, failed, detail: firstErr.slice(0, 200) });
    }),
  );
  for (let attempt = 0; attempt < 4; attempt++) {
    const cur = await readState(env, ws);
    const s = cur.state;
    const ts = now();
    s.products = s.products.map((p) => {
      const mine = updates.filter((u) => u.id === p.id);
      if (!mine.length) return p;
      const listings = { ...p.listings };
      for (const u of mine) listings[u.channel as ChannelId] = { allocated: 0, ...listings[u.channel as ChannelId], status: u.status, detail: u.detail, updatedAt: ts };
      return { ...p, listings };
    });
    const okN = out.channels.reduce((a, c) => a + c.ok, 0);
    s.activity = [{ id: rid(8), at: ts, text: `Hamma kanallarga joylash: ${okN} ta muvaffaqiyatli (${out.channels.map((c) => c.name).join(", ")})`, kind: (okN ? "success" : "warning") as "success" | "warning" }, ...(s.activity || [])].slice(0, 200);
    if ((await writeState(env, ws, s, cur.version)) !== null) break;
  }
  out.channels.sort((a, b) => a.name.localeCompare(b.name));
  return out;
}

async function aiGenerate(env: Env, input: { kind: string; lang: string; tone: string; includePrice: boolean; shop: string; product: Record<string, unknown> }) {
  const p = input.product;
  const fallback = () => {
    const kind = (["marketplace", "telegram", "seo"].includes(input.kind) ? input.kind : "marketplace") as ContentKind;
    const prod = { name: "", brand: "", category: "", description: "", attributes: {}, ...p, price: Number(p.price) || 0 } as unknown as Product;
    const lang = (["uz", "ru", "en"].includes(input.lang) ? input.lang : "uz") as "uz" | "ru" | "en";
    const tone = (["neutral", "friendly", "premium"].includes(input.tone) ? input.tone : "neutral") as "neutral" | "friendly" | "premium";
    return { text: generate(kind, prod, { tone, lang, includePrice: input.includePrice, shopHandle: input.shop || "" }).text, model: "template" };
  };
  if (!env.AI) return fallback();
  const facts = {
    name: p.name, brand: p.brand, category: p.category, sku: p.sku, barcode: p.barcode,
    description: p.description, attributes: p.attributes,
    price: input.includePrice ? `${p.price} UZS` : undefined,
    shop_handle: input.kind === "telegram" ? input.shop : undefined,
  };
  const system = [
    "You are a senior e-commerce copywriter for merchants in Uzbekistan.",
    "STRICT RULES: use ONLY the facts in the JSON. Never invent ingredients, effects, certifications, awards, discounts, delivery terms, reviews or numbers.",
    "If a fact is missing, simply leave it out. Never describe the packaging differently from the facts. Values in square brackets are unverified: omit them.",
    "Output only the final text, no preface, no markdown headings, no quotes around it. Write natural, grammatically correct text in the requested language; for Uzbek use Latin script with ‘ and ’ apostrophes.",
  ].join(" ");
  const user = `Write ${KIND_PROMPT[input.kind] ?? KIND_PROMPT.marketplace} in ${LANG_NAME[input.lang] ?? LANG_NAME.uz}. Tone: ${TONE[input.tone] ?? TONE.neutral}.\nFacts JSON:\n${JSON.stringify(facts)}`;
  const models = ["@cf/meta/llama-3.3-70b-instruct-fp8-fast", "@cf/meta/llama-3.1-8b-instruct"];
  let last = "";
  for (const model of models) {
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const r = (await (env.AI as any).run(model, { messages: [{ role: "system", content: system }, { role: "user", content: user }], max_tokens: 700, temperature: 0.25 })) as { response?: string };
      const text = (r.response || "").trim();
      if (text) return { text, model };
    } catch (e) {
      last = e instanceof Error ? e.message : String(e);
    }
  }
  console.warn("AI unavailable, template used:", last.slice(0, 200));
  return fallback();
}

/* ---------------- AI assistant: free text → complete, platform-ready product card ---------------- */

export const AI_LANGS: Record<string, string> = {
  uz: "Uzbek (Latin script, use ‘ in o‘ and g‘)", ru: "Russian", en: "English", kk: "Kazakh (Cyrillic)", ky: "Kyrgyz", tg: "Tajik",
  tr: "Turkish", zh: "Chinese (Simplified)", ar: "Arabic", de: "German", ko: "Korean", uzc: "Uzbek (Cyrillic script)",
};

const AS_BASE = [
  "You are an expert e-commerce product manager and copywriter for sellers in Uzbekistan (Uzum Market, Wildberries, Yandex Market, OLX.uz, Telegram, own website).",
  "STRICT FACTS: use ONLY facts the seller gave. Never invent ingredients, materials, composition, usage instructions, effects, certificates, country, warranty, discounts or numbers. Do not write phrases like 'for daily use' or 'manufacturer:' unless the seller said so. Unknown → leave it out; never output placeholders like 'unknown', 'noma’lum', 'N/A' or '-'. Never claim the product is safe, effective, hypoallergenic, natural, best or ideal unless the seller said it.",
  "QUALITY: persuasive but honest; explain who the product is for and the benefit that follows directly from the given facts. Never repeat the same sentence. No markdown, no '#', no lists with '-' in titles, no quotes around values.",
  "Fill EVERY key of the JSON schema with a non-empty value. Return ONLY valid JSON.",
].join(" ");

const AS_SYSTEM_UZ = AS_BASE + " LANGUAGE: every text value MUST be in Uzbek, Latin script, with ‘ in o‘ and g‘ (even if the seller wrote in another language). Rules: name_uz and uzum_title_uz = brand + product type + key attribute (volume/size/colour), max 90 chars, no emojis, no CAPS. uzum_short_uz max 300 chars, 1–2 sentences. uzum_desc_uz 3–5 short paragraphs separated by blank lines, without the price. olx_title max 70 chars; olx_desc friendly, includes price if known. telegram_post: 4–8 short lines, 2–5 tasteful emojis, price if known, ends with a call to action. seo_title max 60 chars; meta max 155 chars; site_desc 2–4 paragraphs. category: short Uzbek category (e.g. 'Yuz uchun krem'). attributes: only facts the seller gave, Uzbek keys (e.g. Hajm, Rang, O‘lcham, Material). price: number in UZS, 0 if not given. missing: up to 4 short Uzbek questions about facts marketplaces usually require that the seller did not give.";

const AS_SYSTEM_RU = AS_BASE + " LANGUAGE: every text value MUST be in Russian (Cyrillic), even if the seller wrote in Uzbek. Rules: uzum_title_ru = бренд + тип товара + ключевой параметр, max 90 chars, no emojis. uzum_short_ru max 300 chars. uzum_desc_ru 3–5 short paragraphs separated by blank lines. wb_title max 60 chars, no brand duplication, no emojis. wb_desc up to 1500 chars, no emojis, no links. ym_title max 120 chars: тип товара + бренд + модель/параметр. ym_desc 2–4 paragraphs. Do not put the price in any Russian text (marketplaces show price separately).";

const S = { type: "string" } as const;
const AS_SCHEMA_UZ = {
  type: "object",
  properties: {
    name_uz: S, brand: S, category: S, price: { type: "number" },
    attributes: { type: "object", additionalProperties: S },
    uzum_title_uz: S, uzum_short_uz: S, uzum_desc_uz: S, olx_title: S, olx_desc: S, telegram_post: S, seo_title: S, meta: S, site_desc: S,
    missing: { type: "array", items: S },
  },
  required: ["name_uz", "brand", "category", "price", "attributes", "uzum_title_uz", "uzum_short_uz", "uzum_desc_uz", "olx_title", "olx_desc", "telegram_post", "seo_title", "meta", "site_desc", "missing"],
};
const AS_SCHEMA_RU = {
  type: "object",
  properties: { uzum_title_ru: S, uzum_short_ru: S, uzum_desc_ru: S, wb_title: S, wb_desc: S, ym_title: S, ym_desc: S },
  required: ["uzum_title_ru", "uzum_short_ru", "uzum_desc_ru", "wb_title", "wb_desc", "ym_title", "ym_desc"],
};

const CYR = /[А-Яа-яЁё]/g;
const isRu = (t: string) => (t.match(CYR)?.length ?? 0) > t.replace(/\s/g, "").length * 0.4;
const isUzLatin = (t: string) => !!t && !isRu(t);
/** First non-empty value that passes the language check. */
const first = (ok: (t: string) => boolean, ...v: unknown[]) => v.map((x) => String(x ?? "").trim()).find((x) => x && ok(x)) ?? "";
function priceFrom(text: string) {
  const m = text.match(/(\d[\d\s.,]{1,12})\s*(so‘m|so'm|soʻm|сум|sum|uzs|so`m)/i) || text.match(/narx[a-z‘']*\s*[:\-]?\s*(\d[\d\s.,]{2,12})/i);
  return m ? Number(m[1].replace(/\D/g, "")) || 0 : 0;
}

function pickJson(raw: unknown): Record<string, any> | null {
  if (raw && typeof raw === "object") return raw as Record<string, any>;
  const t = String(raw ?? "");
  const a = t.indexOf("{"), b = t.lastIndexOf("}");
  if (a < 0 || b <= a) return null;
  try { return JSON.parse(t.slice(a, b + 1)); } catch { return null; }
}

const clip = (v: unknown, n: number) => String(v ?? "").replace(/\s+\n/g, "\n").trim().slice(0, n);

async function aiJson(env: Env, system: string, user: string, schema: object, maxTokens: number) {
  const models = ["@cf/meta/llama-3.3-70b-instruct-fp8-fast", "@cf/meta/llama-3.1-8b-instruct-fast"];
  let last = "";
  for (const model of models) {
    for (const structured of [true, false]) {
      try {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const r = (await (env.AI as any).run(model, {
          messages: [{ role: "system", content: system }, { role: "user", content: user }],
          max_tokens: maxTokens, temperature: 0.2,
          ...(structured ? { response_format: { type: "json_schema", json_schema: schema } } : {}),
        })) as { response?: unknown };
        const j = pickJson(r.response);
        if (j) return { j, model };
      } catch (e) {
        last = e instanceof Error ? e.message : String(e);
      }
    }
  }
  console.warn("AI JSON failed:", last.slice(0, 200));
  throw new HttpError(503, "AI hozir javob bermadi. Birozdan keyin qayta urinib ko‘ring.");
}

async function aiAssistant(env: Env, input: { text: string; langs: string[]; shop?: string; facts?: Record<string, unknown> }) {
  if (!env.AI) throw new HttpError(503, "AI ulanmagan");
  const text = clip(input.text, 4000);
  if (text.length < 3 && !input.facts) throw new HttpError(400, "Mahsulot haqida bir-ikki gap yozing");
  const user = `Seller's message (may be in any language):\n"""${text}"""\n${input.facts ? `Existing product facts JSON:\n${JSON.stringify(input.facts).slice(0, 3000)}\n` : ""}${input.shop ? `Telegram shop handle: ${input.shop}\n` : ""}`;
  const extra = [...new Set(input.langs || [])].filter((l) => AI_LANGS[l] && l !== "uz" && l !== "ru").slice(0, 6);

  // Uzbek and Russian are written in parallel (smaller schemas fill far more reliably than one big one).
  const uzP = aiJson(env, AS_SYSTEM_UZ, user + "Write the Uzbek product card.", AS_SCHEMA_UZ, 2200);
  const ruP = aiJson(env, AS_SYSTEM_RU, user + "Write the Russian marketplace texts.", AS_SCHEMA_RU, 2200).catch(() => null);
  const { j: u, model } = await uzP;
  const trP = extra.length
    ? aiTranslate(env, { name: first(isUzLatin, u.uzum_title_uz, u.name_uz), desc: first(isUzLatin, u.uzum_desc_uz, u.site_desc) || text }, extra).catch(() => ({}))
    : Promise.resolve({});
  const [ruR, translations] = await Promise.all([ruP, trP]);
  const r = (ruR?.j ?? {}) as Record<string, unknown>;

  const attrs: Record<string, string> = {};
  const ao = u.attributes && typeof u.attributes === "object" ? (u.attributes as Record<string, unknown>) : {};
  const junk = /^[:\s-]*(unknown|n\/?a|none|null|noma[’'‘`]?lum|неизвестно|нет данных|-+|—)?[\s.]*$/i;
  for (const [k, v] of Object.entries(ao).slice(0, 20)) if (k.trim() && !junk.test(String(v ?? ""))) attrs[clip(k, 40)] = clip(v, 120);

  const titleUz = first(isUzLatin, u.uzum_title_uz, u.name_uz, u.olx_title, u.seo_title) || clip(text.split(/[.,\n]/)[0], 90);
  const descUz = first(isUzLatin, u.uzum_desc_uz, u.site_desc, u.olx_desc) || text;
  const shortUz = first(isUzLatin, u.uzum_short_uz, u.meta) || clip(descUz, 300);
  const titleRu = first(isRu, r.uzum_title_ru, r.ym_title, r.wb_title);
  const descRu = first(isRu, r.uzum_desc_ru, r.ym_desc, r.wb_desc);
  const card = {
    name: clip(first(isUzLatin, u.name_uz) || titleUz, 140), brand: clip(u.brand, 60), category: clip(u.category, 80),
    price: Math.max(0, Math.round(Number(u.price) || 0)) || priceFrom(text), attributes: attrs,
    uzum: { title_uz: clip(titleUz, 90), title_ru: clip(titleRu, 90), short_uz: clip(shortUz, 350), short_ru: clip(first(isRu, r.uzum_short_ru) || descRu, 350), desc_uz: clip(descUz, 4000), desc_ru: clip(descRu, 4000) },
    wildberries: { title: clip(first(isRu, r.wb_title, r.uzum_title_ru), 60), desc: clip(first(isRu, r.wb_desc, r.uzum_desc_ru), 1500) },
    yandex: { title: clip(first(isRu, r.ym_title, r.uzum_title_ru), 120), desc: clip(first(isRu, r.ym_desc, r.uzum_desc_ru), 3000) },
    olx: { title: clip(first(isUzLatin, u.olx_title) || titleUz, 70), desc: clip(first(isUzLatin, u.olx_desc) || descUz, 3000) },
    telegram: { post: clip(first(isUzLatin, u.telegram_post) || `${titleUz}\n\n${shortUz}`, 1000) },
    website: { seo_title: clip(first(isUzLatin, u.seo_title) || titleUz, 60), meta: clip(first(isUzLatin, u.meta) || shortUz, 155), desc: clip(first(isUzLatin, u.site_desc) || descUz, 4000) },
    missing: (Array.isArray(u.missing) ? u.missing : []).map((x: unknown) => clip(String(x ?? "").replace(/:?\s*unknown\s*/gi, " ").replace(/^[\s,;.•\-–]+/, ""), 160).trim()).filter((x: string) => x.length > 3).slice(0, 4),
  };
  if (!ruR) card.missing.unshift("Ruscha matnlar tayyorlanmadi — “Qayta yaratish”ni bosing.");
  return { card, translations: translations as Record<string, { name: string; desc: string }>, model };
}

async function aiTranslate(env: Env, src: { name: string; desc: string }, langs: string[]) {
  const props: Record<string, unknown> = {};
  for (const l of langs) props[l] = { type: "object", properties: { name: { type: "string" }, desc: { type: "string" } }, required: ["name", "desc"] };
  const system = "You are a professional e-commerce translator. Translate the product name and description faithfully and naturally, keeping brand names, numbers and units unchanged. Do not add or remove facts. Return ONLY JSON.";
  const user = `Translate into: ${langs.map((l) => `${l} = ${AI_LANGS[l]}`).join("; ")}.\nSource JSON:\n${JSON.stringify(src)}`;
  const { j } = await aiJson(env, system, user, { type: "object", properties: props, required: langs }, 400 + langs.length * 700);
  const out: Record<string, { name: string; desc: string }> = {};
  for (const l of langs) {
    const v = j[l] as Record<string, unknown> | undefined;
    if (v && (v.name || v.desc)) out[l] = { name: clip(v.name, 160), desc: clip(v.desc, 4000) };
  }
  return out;
}

async function aiTranslateText(env: Env, text: string, to: string) {
  if (!env.AI) throw new HttpError(503, "AI ulanmagan");
  if (!AI_LANGS[to]) throw new HttpError(400, "Til noto‘g‘ri");
  const { j } = await aiJson(env, "You are a professional translator. Translate faithfully and naturally; keep brand names, numbers, units, emojis and line breaks. Return ONLY JSON {\"text\": \"...\"}.", `Translate into ${AI_LANGS[to]}:\n"""${clip(text, 4000)}"""`, { type: "object", properties: { text: { type: "string" } }, required: ["text"] }, 1800);
  return { text: clip(j.text, 6000) };
}

/* ---------------- platform bot (@improai_bot) + Telegram Mini App ---------------- */

let tablesReady = false;
async function tables(env: Env) {
  if (tablesReady) return;
  await ensureTables(env.DB);
  tablesReady = true;
}
const hookSecret = async (token: string) => (await sha256(`impro-platform-hook:${token}`)).slice(0, 48);
let botUser = "";
async function botUsername(env: Env) {
  if (!botUser && env.TG_BOT_TOKEN) botUser = String((await tg(env.TG_BOT_TOKEN, "getMe", {})).username || "");
  return botUser;
}

/** Validates Telegram.WebApp.initData (HMAC with key "WebAppData"), returns the Telegram user. */
async function verifyInitData(token: string, initData: string) {
  const params = new URLSearchParams(initData);
  const hash = params.get("hash") || "";
  params.delete("hash");
  const check = [...params.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)).map(([k, v]) => `${k}=${v}`).join("\n");
  const k1 = await crypto.subtle.importKey("raw", new TextEncoder().encode("WebAppData"), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const secret = await crypto.subtle.sign("HMAC", k1, new TextEncoder().encode(token));
  const k2 = await crypto.subtle.importKey("raw", secret, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = hex(await crypto.subtle.sign("HMAC", k2, new TextEncoder().encode(check)));
  if (!hash || !safeEqual(sig, hash)) throw new HttpError(401, "Telegram ma’lumotlari tasdiqlanmadi");
  const authDate = Number(params.get("auth_date") || 0);
  if (!authDate || Date.now() / 1000 - authDate > 86400) throw new HttpError(401, "Telegram sessiyasi eskirgan — Mini App’ni qayta oching");
  const user = JSON.parse(params.get("user") || "null") as { id: number; first_name?: string; last_name?: string; username?: string } | null;
  if (!user?.id) throw new HttpError(400, "Telegram foydalanuvchisi topilmadi");
  return user;
}

type TgUser = { id: number; first_name?: string; last_name?: string; username?: string };

/** Telegram-only account: a user, an owner workspace and the bot link in one step. */
async function registerTg(env: Env, tu: TgUser, companyRaw: string, phone = "") {
  const tgId = String(tu.id);
  const existing = await getLink(env.DB, tgId);
  if (existing) return { userId: existing.userId, workspaceId: existing.workspaceId, created: false };
  const email = `tg${tgId}@telegram.impro`;
  const name = [tu.first_name, tu.last_name].filter(Boolean).join(" ").slice(0, 80) || (tu.username ? `@${tu.username}` : `Telegram ${tgId}`);
  const company = companyRaw.trim().slice(0, 100) || `${name} do‘koni`;
  const old = await env.DB.prepare("SELECT u.id, m.workspace_id FROM users u JOIN memberships m ON m.user_id = u.id WHERE u.email = ? LIMIT 1").bind(email).first<{ id: string; workspace_id: string }>();
  if (old) {
    await saveLink(env.DB, tgId, old.id, old.workspace_id);
    return { userId: old.id, workspaceId: old.workspace_id, created: false };
  }
  const salt = b64(crypto.getRandomValues(new Uint8Array(16)));
  const userId = `u_${rid(8)}`;
  const wsId = `w_${rid(8)}`;
  const t = now();
  const state = emptyState(company);
  state.settings.company = company;
  if (phone) (state.settings as { phone?: string }).phone = phone.slice(0, 40);
  await env.DB.batch([
    env.DB.prepare("INSERT INTO users (id, email, name, pass_hash, salt, created_at) VALUES (?, ?, ?, ?, ?, ?)").bind(userId, email, name, await hashPassword(rid(24), salt), salt, t),
    env.DB.prepare("INSERT INTO workspaces (id, name, owner_id, state, version, updated_at) VALUES (?, ?, ?, ?, 1, ?)").bind(wsId, company, userId, JSON.stringify(state), t),
    env.DB.prepare("INSERT INTO memberships (workspace_id, user_id, role) VALUES (?, ?, 'owner')").bind(wsId, userId),
    env.DB.prepare("INSERT OR REPLACE INTO tg_links (tg_id, user_id, workspace_id, notify, created_at) VALUES (?, ?, ?, 1, ?)").bind(tgId, userId, wsId, t),
  ]);
  await notifyAdmins(env, `🆕 <b>Yangi ro‘yxatdan o‘tish</b> (Telegram)\n👤 ${escHtml(name)}${tu.username ? ` · @${escHtml(tu.username)}` : ""}\n🏪 ${escHtml(company)}${phone ? `\n📱 ${escHtml(phone)}` : ""}`);
  return { userId, workspaceId: wsId, created: true };
}

const escHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Sends a short message to every platform admin who registered in the bot. Never throws. */
async function notifyAdmins(env: Env, html: string) {
  if (!env.TG_BOT_TOKEN) return;
  try {
    await tables(env);
    const r = await env.DB.prepare("SELECT tg_id FROM tg_admins LIMIT 20").all<{ tg_id: string }>();
    for (const a of r.results) await tg(env.TG_BOT_TOKEN, "sendMessage", { chat_id: a.tg_id, text: html, parse_mode: "HTML" }).catch(() => undefined);
  } catch {
    /* notification is best-effort */
  }
}

/** Every admin login (and failed attempt) is reported to the platform admins in Telegram. */
async function adminAlert(env: Env, req: Request, kind: "ok" | "fail" | "blocked", via: string) {
  const ip = req.headers.get("cf-connecting-ip") || "?";
  const cf = (req as Request & { cf?: { country?: string; city?: string } }).cf;
  const where = [cf?.city, cf?.country].filter(Boolean).join(", ");
  const ua = (req.headers.get("user-agent") || "").slice(0, 80);
  const head = kind === "ok" ? "🔐 <b>Admin panelga kirildi</b>" : kind === "blocked" ? "⛔️ <b>Admin panel: urinishlar bloklandi</b>" : "⚠️ <b>Admin panel: noto‘g‘ri parol</b>";
  await notifyAdmins(env, `${head}\n🧭 ${escHtml(via)}\n🌐 IP ${escHtml(ip)}${where ? ` · ${escHtml(where)}` : ""}\n📱 ${escHtml(ua)}\n\nSiz bo‘lmasangiz — darhol admin parolini almashtiring.`);
}

/** Platform numbers for the admin view in the bot. */
async function adminStats(env: Env) {
  const day = new Date(Date.now() - 864e5).toISOString();
  const week = new Date(Date.now() - 7 * 864e5).toISOString();
  const one = async (sql: string, ...a: unknown[]) => (await env.DB.prepare(sql).bind(...a).first<{ n: number }>())?.n ?? 0;
  const [users, users1, users7, wss, tgUsers, conns, leads, pubs] = await Promise.all([
    one("SELECT COUNT(*) AS n FROM users"),
    one("SELECT COUNT(*) AS n FROM users WHERE created_at > ?", day),
    one("SELECT COUNT(*) AS n FROM users WHERE created_at > ?", week),
    one("SELECT COUNT(*) AS n FROM workspaces"),
    one("SELECT COUNT(*) AS n FROM tg_links"),
    one("SELECT COUNT(*) AS n FROM secrets"),
    one("SELECT COUNT(*) AS n FROM waitlist"),
    one("SELECT COUNT(*) AS n FROM publish_log WHERE ok = 1"),
  ]);
  const recent = await env.DB.prepare("SELECT u.name, u.email, u.created_at, w.name AS company FROM users u LEFT JOIN workspaces w ON w.owner_id = u.id ORDER BY u.created_at DESC LIMIT 8").all<{ name: string; email: string; created_at: string; company: string | null }>();
  const lead = await env.DB.prepare("SELECT name, company, phone, created_at FROM waitlist ORDER BY created_at DESC LIMIT 5").all<{ name: string; company: string; phone: string; created_at: string }>();
  return { users, users1, users7, wss, tgUsers, conns, leads, pubs, recent: recent.results, recentLeads: lead.results };
}

function platformDeps(env: Env, origin: string, username: string): PDeps {
  const token = env.TG_BOT_TOKEN!;
  return {
    db: env.DB,
    origin,
    botUsername: username,
    tg: (m, p) => tg(token, m, p),
    fileBytes: async (fileId) => {
      const f = await tg(token, "getFile", { file_id: fileId });
      if (!f.file_path || Number(f.file_size || 0) > MAX_IMAGE) return null;
      const r = await fetch(`${TG_BASE}/file/bot${token}/${f.file_path}`);
      if (!r.ok) return null;
      const bytes = new Uint8Array(await r.arrayBuffer());
      const ext = String(f.file_path).split(".").pop()?.toLowerCase();
      return { bytes, mime: ext === "png" ? "image/png" : ext === "webp" ? "image/webp" : "image/jpeg" };
    },
    readState: async (ws) => {
      const s = await readState(env, ws);
      return { state: s.state, version: s.version };
    },
    writeState: (ws, state, base) => writeState(env, ws, state, base),
    ai: (input) => aiGenerate(env, input),
    publishTelegram: async (ws, p, caption) => {
      const creds = await channelCreds(env, ws, "telegram");
      const detail = await publishOne(env, origin, "telegram", creds, { productId: p.id, name: p.name, caption: caption.slice(0, 5000), price: p.price, sku: p.sku, image: p.images[0], product: p });
      await logPublish(env, ws, "telegram", [{ productId: p.id, ok: true, detail }]);
      return detail;
    },
    publishAll: (ws, ids) => publishEverywhere(env, origin, ws, ids),
    register: async (from, company, phone) => {
      const r = await registerTg(env, from, company, phone);
      return r.created;
    },
    isAdmin: async (tgId) => !!(await env.DB.prepare("SELECT 1 FROM tg_admins WHERE tg_id = ?").bind(tgId).first()),
    claimAdmin: async (tgId, key) => {
      await rateLimit(env, `tgadm:${tgId}`, 5, 3600_000);
      if (!env.ADMIN_KEY || !safeEqual(await sha256(key), await sha256(env.ADMIN_KEY))) return false;
      await env.DB.prepare("INSERT OR REPLACE INTO tg_admins (tg_id, created_at) VALUES (?, ?)").bind(tgId, now()).run();
      return true;
    },
    adminStats: () => adminStats(env),
    connections: async (ws) => {
      const r = await env.DB.prepare("SELECT channel, meta, updated_at FROM secrets WHERE workspace_id = ?").bind(ws).all<{ channel: string; meta: string; updated_at: string }>();
      return r.results.map((x) => ({ channel: x.channel, ...(JSON.parse(x.meta) as Record<string, string>), updatedAt: x.updated_at }));
    },
    pendingInbox: async (ws) => {
      const r = await env.DB.prepare("SELECT data FROM inbox WHERE workspace_id = ? AND taken = 0 ORDER BY created_at LIMIT 200").bind(ws).all<{ data: string }>();
      return r.results.map((x) => JSON.parse(x.data) as InboxOrder);
    },
    takeInbox: async (ws, ids) => {
      if (ids.length) await env.DB.batch(ids.slice(0, 200).map((id) => env.DB.prepare("UPDATE inbox SET taken = 1 WHERE workspace_id = ? AND ext_id = ?").bind(ws, id)));
    },
    saveImage: async (ws, bytes, mime) => {
      if (bytes.length > MAX_IMAGE) throw new HttpError(413, "Rasm 1,5 MB dan katta");
      const id = rid(16);
      await env.DB.prepare("INSERT INTO images (id, workspace_id, mime, data, created_at) VALUES (?, ?, ?, ?, ?)").bind(id, ws, mime, bytes, now()).run();
      return `/api/images/${id}.${mime.split("/")[1].replace("jpeg", "jpg")}`;
    },
  };
}

/* ---------------- routes ---------------- */

async function route(ctx: Ctx): Promise<Response> {
  const { req, env, url } = ctx;
  const m = req.method;
  const p = url.pathname;

  if (m !== "GET" && m !== "HEAD" && p !== "/api/auth/logout") {
    const ct = req.headers.get("content-type") || "";
    if (!ct.includes("application/json")) throw new HttpError(415, "JSON kutilgan");
    const origin = req.headers.get("origin");
    if (origin && origin !== url.origin) throw new HttpError(403, "Boshqa manbadan so‘rov rad etildi");
  }

  if (p === "/api/health") return json({ ok: true, ai: !!env.AI, time: now() });

  /* ---- platform bot + Telegram Mini App ---- */
  if (p === "/api/hook/platform" && m === "POST") {
    if (!env.TG_BOT_TOKEN) return json({ ok: true });
    const sent = req.headers.get("x-telegram-bot-api-secret-token") || "";
    if (!safeEqual(sent, await hookSecret(env.TG_BOT_TOKEN))) throw new HttpError(403, "Ruxsat yo‘q");
    const upd = await body<Record<string, unknown>>(req, 200_000);
    try {
      await tables(env);
      await handlePlatformUpdate(platformDeps(env, env.PUBLIC_ORIGIN || url.origin, await botUsername(env).catch(() => "")), upd);
    } catch (e) {
      console.error("platform bot", e instanceof Error ? e.message : e);
    }
    return json({ ok: true });
  }
  if (p.startsWith("/api/tg/")) {
    if (!env.TG_BOT_TOKEN) throw new HttpError(503, "Telegram bot serverda sozlanmagan");
    await tables(env);
    if (p === "/api/tg/webapp" && m === "POST") {
      const b = await body<{ initData: string }>(req, 10_000);
      await rateLimit(env, `tgwa:${req.headers.get("cf-connecting-ip") || "x"}`, 60, 600_000);
      const tu = await verifyInitData(env.TG_BOT_TOKEN, str(b.initData, "initData", 10, 8000));
      const tgId = String(tu.id);
      if (ctx.user) {
        const cur = await getLink(env.DB, tgId);
        if (!cur || cur.userId !== ctx.user.id || cur.workspaceId !== ctx.user.workspaceId) await saveLink(env.DB, tgId, ctx.user.id, ctx.user.workspaceId);
        return json({ linked: true, loggedIn: true });
      }
      const l = await getLink(env.DB, tgId);
      if (!l) return json({ linked: false, loggedIn: false, name: tu.first_name || "" });
      const token = await createSession(env, l.userId, l.workspaceId);
      return json({ linked: true, loggedIn: true }, 200, { "set-cookie": sessionCookie(token, SESSION_DAYS * 86400, req) });
    }
    if (p === "/api/tg/register" && m === "POST") {
      const b = await body<{ initData: string; company?: string }>(req, 10_000);
      await rateLimit(env, `tgreg:${req.headers.get("cf-connecting-ip") || "x"}`, 10, 3600_000);
      const tu = await verifyInitData(env.TG_BOT_TOKEN, str(b.initData, "initData", 10, 8000));
      const r = await registerTg(env, tu, typeof b.company === "string" ? b.company : "");
      const token = await createSession(env, r.userId, r.workspaceId);
      return json({ ok: true, created: r.created }, 201, { "set-cookie": sessionCookie(token, SESSION_DAYS * 86400, req) });
    }
    const u = need(ctx);
    if (p === "/api/tg/status" && m === "GET") {
      const r = await env.DB.prepare("SELECT tg_id, notify FROM tg_links WHERE user_id = ? AND workspace_id = ?").bind(u.id, u.workspaceId).all<{ tg_id: string; notify: number }>();
      return json({ bot: await botUsername(env), linked: r.results.length > 0, accounts: r.results.length });
    }
    if (p === "/api/tg/link-code" && m === "POST") {
      const code = rid(12);
      await env.DB.prepare("DELETE FROM tg_link_codes WHERE expires_at < ?").bind(Date.now()).run();
      await env.DB.prepare("INSERT INTO tg_link_codes (code, user_id, workspace_id, expires_at) VALUES (?, ?, ?, ?)").bind(code, u.id, u.workspaceId, Date.now() + 15 * 60_000).run();
      return json({ url: `https://t.me/${await botUsername(env)}?start=link_${code}` });
    }
    if (p === "/api/tg/unlink" && m === "POST") {
      await env.DB.prepare("DELETE FROM tg_links WHERE user_id = ? AND workspace_id = ?").bind(u.id, u.workspaceId).run();
      return json({ ok: true });
    }
    throw new HttpError(404, "Topilmadi");
  }
  if (p === "/api/admin/tg-login" && m === "POST") {
    if (!env.TG_BOT_TOKEN || !env.ADMIN_KEY) throw new HttpError(503, "Admin yoki bot sozlanmagan");
    // Two factors: a verified Telegram admin account AND the admin key, every time.
    const b = await body<{ initData: string; key: string }>(req, 10_000);
    const tu = await verifyInitData(env.TG_BOT_TOKEN, str(b.initData, "initData", 10, 8000));
    await rateLimit(env, `tgadm-login:${tu.id}`, 6, 900_000);
    await tables(env);
    if (!(await env.DB.prepare("SELECT 1 FROM tg_admins WHERE tg_id = ?").bind(String(tu.id)).first())) throw new HttpError(403, "Bu Telegram hisobi admin emas");
    if (typeof b.key !== "string" || !safeEqual(await sha256(b.key.trim()), await sha256(env.ADMIN_KEY))) {
      await adminAlert(env, req, "fail", `Telegram ${tu.first_name || ""} (${tu.id})`);
      throw new HttpError(401, "Parol noto‘g‘ri");
    }
    await adminAlert(env, req, "ok", `Telegram ${tu.first_name || ""} (${tu.id})`);
    return json({ ok: true }, 200, { "set-cookie": await adminCookie(env.ADMIN_KEY, req) });
  }
  if (p === "/api/admin/bot/setup" && m === "POST") {
    if (!(await isAdmin(req, env.ADMIN_KEY))) throw new HttpError(401, "Admin sifatida kiring");
    if (!env.TG_BOT_TOKEN) throw new HttpError(503, "TG_BOT_TOKEN sozlanmagan");
    return json(await setupBot((mm, pp) => tg(env.TG_BOT_TOKEN!, mm, pp), env.HOOK_ORIGIN || url.origin, await hookSecret(env.TG_BOT_TOKEN), env.PUBLIC_ORIGIN || url.origin));
  }

  /* ---- platform owner panel ---- */
  const adm = await adminRoute(req, env.DB, env.ADMIN_KEY, url, (k, n, ms) => rateLimit(env, k, n, ms));
  if (adm) {
    if (p === "/api/admin/login" && m === "POST") await adminAlert(env, req, adm.status === 200 ? "ok" : adm.status === 429 ? "blocked" : "fail", "sayt");
    return adm;
  }

  /* ---- auth ---- */
  if (p === "/api/auth/signup" && m === "POST") {
    const b = await body<{ name: string; email: string; password: string; company?: string; demo?: boolean }>(req, 10_000);
    const name = str(b.name, "Ism", 2, 80);
    const email = str(b.email, "E-pochta", 5, 120).toLowerCase();
    if (!EMAIL.test(email)) throw new HttpError(400, "E-pochta noto‘g‘ri");
    const password = str(b.password, "Parol", 8, 200);
    await rateLimit(env, `signup:${req.headers.get("cf-connecting-ip") || "x"}`, 10, 3600_000);
    if (await env.DB.prepare("SELECT 1 FROM users WHERE email = ?").bind(email).first()) throw new HttpError(409, "Bu e-pochta bilan hisob mavjud");
    const salt = b64(crypto.getRandomValues(new Uint8Array(16)));
    const userId = `u_${rid(8)}`;
    const t = now();
    const stmts: D1PreparedStatement[] = [
      env.DB.prepare("INSERT INTO users (id, email, name, pass_hash, salt, created_at) VALUES (?, ?, ?, ?, ?, ?)").bind(userId, email, name, await hashPassword(password, salt), salt, t),
    ];
    const invite = await env.DB.prepare("SELECT workspace_id, role FROM invites WHERE email = ? ORDER BY created_at LIMIT 1").bind(email).first<{ workspace_id: string; role: Role }>();
    let wsId: string;
    if (invite) {
      wsId = invite.workspace_id;
      stmts.push(env.DB.prepare("INSERT INTO memberships (workspace_id, user_id, role) VALUES (?, ?, ?)").bind(wsId, userId, invite.role));
      stmts.push(env.DB.prepare("DELETE FROM invites WHERE email = ?").bind(email));
    } else {
      wsId = `w_${rid(8)}`;
      const company = (typeof b.company === "string" && b.company.trim().slice(0, 100)) || `${name} kompaniyasi`;
      const state = emptyState(company);
      state.settings.company = company;
      stmts.push(env.DB.prepare("INSERT INTO workspaces (id, name, owner_id, state, version, updated_at) VALUES (?, ?, ?, ?, 1, ?)").bind(wsId, company, userId, JSON.stringify(state), t));
      stmts.push(env.DB.prepare("INSERT INTO memberships (workspace_id, user_id, role) VALUES (?, ?, 'owner')").bind(wsId, userId));
    }
    await env.DB.batch(stmts);
    await notifyAdmins(env, `🆕 <b>Yangi ro‘yxatdan o‘tish</b> (sayt)\n👤 ${escHtml(name)} · ${escHtml(email)}`);
    const token = await createSession(env, userId, wsId);
    return json({ ok: true }, 201, { "set-cookie": sessionCookie(token, SESSION_DAYS * 86400, req) });
  }

  if (p === "/api/auth/login" && m === "POST") {
    const b = await body<{ email: string; password: string }>(req, 10_000);
    const email = str(b.email, "E-pochta", 3, 120).toLowerCase();
    const password = str(b.password, "Parol", 1, 200);
    await rateLimit(env, `login-ip:${req.headers.get("cf-connecting-ip") || "x"}`, 30, 900_000);
    await rateLimit(env, `login:${email}`, 8, 900_000);
    const u = await env.DB.prepare("SELECT id, pass_hash, salt FROM users WHERE email = ?").bind(email).first<{ id: string; pass_hash: string; salt: string }>();
    const ok = u ? safeEqual(await hashPassword(password, u.salt), u.pass_hash) : (await hashPassword(password, "AAAAAAAAAAAAAAAAAAAAAA=="), false);
    if (!u || !ok) throw new HttpError(401, "E-pochta yoki parol noto‘g‘ri");
    const ms = await env.DB.prepare("SELECT workspace_id FROM memberships WHERE user_id = ? LIMIT 1").bind(u.id).first<{ workspace_id: string }>();
    if (!ms) throw new HttpError(403, "Hisob hech qaysi ish maydoniga biriktirilmagan");
    await env.DB.prepare("DELETE FROM login_attempts WHERE key = ?").bind(`login:${email}`).run();
    const token = await createSession(env, u.id, ms.workspace_id);
    return json({ ok: true }, 200, { "set-cookie": sessionCookie(token, SESSION_DAYS * 86400, req) });
  }

  if (p === "/api/auth/logout" && m === "POST") {
    const token = cookie(req, "omx_s");
    if (token) await env.DB.prepare("DELETE FROM sessions WHERE token_hash = ?").bind(await sha256(token)).run();
    return json({ ok: true }, 200, { "set-cookie": sessionCookie("", 0, req) });
  }

  if (p === "/api/me" && m === "GET") {
    if (!ctx.user) return json({ user: null });
    const ws = await env.DB.prepare("SELECT name FROM workspaces WHERE id = ?").bind(ctx.user.workspaceId).first<{ name: string }>();
    return json({ user: ctx.user, workspace: { id: ctx.user.workspaceId, name: ws?.name } });
  }

  /* ---- waitlist (public) ---- */
  if (p === "/api/waitlist" && m === "POST") {
    const b = await body<Record<string, string>>(req, 5_000);
    await rateLimit(env, `wait:${req.headers.get("cf-connecting-ip") || "x"}`, 5, 3600_000);
    await env.DB.prepare("INSERT INTO waitlist (id, name, company, phone, segment, created_at) VALUES (?, ?, ?, ?, ?, ?)")
      .bind(rid(8), str(b.name, "Ism", 2, 80), (b.company || "").slice(0, 120), str(b.phone, "Telefon", 7, 30), (b.segment || "").slice(0, 60), now())
      .run();
    return json({ ok: true }, 201);
  }

  /* ---- images ---- */
  const img = p.match(/^\/api\/images\/([a-f0-9]{32})(\.\w+)?$/);
  if (img && m === "GET") {
    const row = await env.DB.prepare("SELECT mime, data FROM images WHERE id = ?").bind(img[1]).first<{ mime: string; data: ArrayBuffer | number[] }>();
    if (!row) return new Response("Topilmadi", { status: 404 });
    // D1 returns BLOB columns as a plain number array; turn it back into bytes.
    const bytes = row.data instanceof ArrayBuffer ? new Uint8Array(row.data) : Uint8Array.from(row.data as number[]);
    return new Response(bytes, { headers: { "content-type": row.mime, "cache-control": "public, max-age=31536000, immutable", "x-content-type-options": "nosniff" } });
  }
  if (p === "/api/images" && m === "POST") {
    const u = need(ctx, ROLE_WRITE);
    const b = await body<{ dataUrl: string }>(req, MAX_IMAGE * 1.4);
    const mm = typeof b.dataUrl === "string" && b.dataUrl.match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/);
    if (!mm) throw new HttpError(400, "Faqat JPEG, PNG yoki WEBP rasm");
    const bytes = unb64(mm[2]);
    if (bytes.length > MAX_IMAGE) throw new HttpError(413, "Rasm 1,5 MB dan katta");
    if (!imageMagicOk(bytes, mm[1])) throw new HttpError(400, "Fayl haqiqiy rasm emas");
    const id = rid(16);
    await env.DB.prepare("INSERT INTO images (id, workspace_id, mime, data, created_at) VALUES (?, ?, ?, ?, ?)").bind(id, u.workspaceId, mm[1], bytes, now()).run();
    return json({ url: `/api/images/${id}.${mm[1].split("/")[1].replace("jpeg", "jpg")}` }, 201);
  }

  /* ---- Telegram shop bot webhook (one bot per workspace) ---- */
  const hook = p.match(/^\/api\/hook\/telegram\/([\w-]{3,40})$/);
  if (hook && m === "POST") {
    const ws = hook[1];
    const row = await env.DB.prepare("SELECT iv, data FROM secrets WHERE workspace_id = ? AND channel = 'telegram'").bind(ws).first<{ iv: string; data: string }>();
    if (!row) return json({ ok: true });
    const c = await decrypt<Creds>(env, row.iv, row.data);
    const sent = req.headers.get("x-telegram-bot-api-secret-token") || "";
    if (!c.webhookSecret || !safeEqual(sent, c.webhookSecret)) throw new HttpError(403, "Ruxsat yo‘q");
    const upd = await body<Record<string, unknown>>(req, 200_000);
    try {
      await handleUpdate(
        {
          db: env.DB,
          workspaceId: ws,
          origin: env.PUBLIC_ORIGIN || url.origin,
          adminChatId: c.adminChatId,
          readState: async () => (await readState(env, ws)).state,
          addInbox: async (o) => {
            await addInbox(env, ws, o);
          },
          tg: (method, payload) => tg(c.botToken, method, payload),
        },
        upd,
      );
    } catch (e) {
      console.error("bot", e instanceof Error ? e.message : e);
    }
    return json({ ok: true });
  }

  /* ---- inbox ---- */
  if (p === "/api/inbox" && m === "GET") {
    const u = need(ctx);
    const r = await env.DB.prepare("SELECT data FROM inbox WHERE workspace_id = ? AND taken = 0 ORDER BY created_at LIMIT 200").bind(u.workspaceId).all<{ data: string }>();
    return json({ orders: r.results.map((x) => JSON.parse(x.data)) });
  }
  if (p === "/api/inbox/ack" && m === "POST") {
    const u = need(ctx, ROLE_WRITE);
    const b = await body<{ ids: string[] }>(req, 50_000);
    const ids = (Array.isArray(b.ids) ? b.ids : []).filter((x) => typeof x === "string").slice(0, 200);
    if (ids.length) await env.DB.batch(ids.map((id) => env.DB.prepare("UPDATE inbox SET taken = 1 WHERE workspace_id = ? AND ext_id = ?").bind(u.workspaceId, id)));
    return json({ ok: true });
  }

  /* ---- OLX: OAuth connect ---- */
  if (p === "/api/olx/start" && m === "POST") {
    const u = need(ctx, ROLE_CHANNELS);
    const b = await body<{ credentials: Creds }>(req, 5_000);
    const c = b.credentials || {};
    const pending = {
      clientId: str(c.clientId, "Client ID", 1, 200),
      clientSecret: str(c.clientSecret, "Client Secret", 1, 500),
      cityId: str(c.cityId, "Shahar ID", 1, 20),
      contactName: str(c.contactName, "Aloqa ismi", 2, 80),
      phone: typeof c.phone === "string" ? c.phone.trim().slice(0, 30) : "",
    };
    if (!/^\d+$/.test(pending.cityId)) throw new HttpError(400, "Shahar ID raqam bo‘lishi kerak");
    const state = rid(16);
    const enc = await encrypt(env, pending);
    await env.DB.prepare("INSERT INTO oauth_states (state, workspace_id, data, expires_at) VALUES (?, ?, ?, ?)").bind(state, u.workspaceId, JSON.stringify(enc), Date.now() + 15 * 60_000).run();
    return json({ url: olxAuthorizeUrl(pending.clientId, state, `${url.origin}/api/olx/callback`) });
  }
  if (p === "/api/olx/callback" && m === "GET") {
    const back = (q: string) => new Response(null, { status: 302, headers: { location: `/#/app/channels?${q}` } });
    const st = url.searchParams.get("state") || "";
    const row = st ? await env.DB.prepare("SELECT workspace_id, data, expires_at FROM oauth_states WHERE state = ?").bind(st).first<{ workspace_id: string; data: string; expires_at: number }>() : null;
    if (st) await env.DB.prepare("DELETE FROM oauth_states WHERE state = ?").bind(st).run();
    if (!row || row.expires_at < Date.now()) return back("olx=err&msg=" + encodeURIComponent("Ulanish muddati o‘tgan, qaytadan urinib ko‘ring"));
    if (!ctx.user || ctx.user.workspaceId !== row.workspace_id) return back("olx=err&msg=" + encodeURIComponent("Avval Impro hisobingizga kiring"));
    const code = url.searchParams.get("code");
    if (!code) {
      const e = url.searchParams.get("error") || "";
      const msg = e === "access_denied" ? "OLX’da ruxsat berilmadi — qayta urinib, “Ruxsat berish” tugmasini bosing" : url.searchParams.get("error_description") || e || "OLX ruxsat bermadi";
      return back("olx=err&msg=" + encodeURIComponent(msg));
    }
    try {
      const enc = JSON.parse(row.data) as { iv: string; data: string };
      const pend = await decrypt<Omit<OlxCreds, "accessToken" | "refreshToken" | "expiresAt">>(env, enc.iv, enc.data);
      const t = await olxExchange(pend.clientId, pend.clientSecret, code, `${url.origin}/api/olx/callback`);
      const creds: OlxCreds = { ...pend, ...t };
      const account = await olxAccount(creds);
      await saveCreds(env, row.workspace_id, "olx", { ...creds, account }, { account, target: `Shahar ID ${pend.cityId}` });
      return back("olx=ok");
    } catch (e) {
      return back("olx=err&msg=" + encodeURIComponent(e instanceof Error ? e.message : "OLX ulanmadi"));
    }
  }
  const olxa = p.match(/^\/api\/mp\/olx\/(sync|orders)$/);
  if (olxa && m === "POST") {
    const u = need(ctx, ROLE_CHANNELS);
    try {
      if (olxa[1] === "orders") {
        await rateLimit(env, `orders:${u.workspaceId}:olx`, 20, 3600_000);
        return json(await pollChannel(env, u.workspaceId, "olx"));
      }
      const b = await body<{ items: PublishItem[] }>(req, 3_000_000);
      if (!Array.isArray(b.items) || !b.items.length || b.items.length > 50) throw new HttpError(400, "1–50 ta mahsulot yuboring");
      const results = await olxPublish(await olxCreds(env, u.workspaceId), b.items.map((it) => toMpItem(it, url.origin)));
      await logPublish(env, u.workspaceId, "olx", results);
      return json({ results });
    } catch (e) {
      if (e instanceof OlxError) throw new HttpError(502, e.message);
      throw e;
    }
  }

  /* ---- state ---- */
  if (p === "/api/state" && m === "GET") {
    const u = need(ctx);
    const s = await readState(env, u.workspaceId);
    return json({ state: s.state, version: s.version });
  }
  if (p === "/api/state" && m === "PUT") {
    const u = need(ctx, ROLE_WRITE);
    const b = await body<{ state: State; baseVersion: number }>(req, MAX_STATE + 10_000);
    if (!b.state || !Array.isArray(b.state.products) || !Array.isArray(b.state.orders)) throw new HttpError(400, "Ma’lumotlar tuzilmasi noto‘g‘ri");
    const v = await writeState(env, u.workspaceId, b.state, Number(b.baseVersion));
    if (v === null) {
      const cur = await readState(env, u.workspaceId);
      return json({ error: "Ma’lumotlar boshqa qurilmada o‘zgargan — yangi versiya yuklandi", state: cur.state, version: cur.version }, 409);
    }
    const ext = new Set(b.state.orders.map((o) => o.externalId).filter(Boolean));
    if (ext.size) {
      const pend = await env.DB.prepare("SELECT ext_id FROM inbox WHERE workspace_id = ? AND taken = 0 LIMIT 500").bind(u.workspaceId).all<{ ext_id: string }>();
      const done = pend.results.filter((x) => ext.has(x.ext_id));
      if (done.length) await env.DB.batch(done.map((x) => env.DB.prepare("UPDATE inbox SET taken = 1 WHERE workspace_id = ? AND ext_id = ?").bind(u.workspaceId, x.ext_id)));
    }
    return json({ version: v });
  }

  /* ---- team ---- */
  if (p === "/api/members" && m === "GET") {
    const u = need(ctx);
    return json(await members(env, u.workspaceId));
  }
  if (p === "/api/members/invite" && m === "POST") {
    const u = need(ctx, ROLE_TEAM);
    const b = await body<{ email: string; role: Role }>(req, 2_000);
    const email = str(b.email, "E-pochta", 5, 120).toLowerCase();
    if (!EMAIL.test(email)) throw new HttpError(400, "E-pochta noto‘g‘ri");
    if (!["admin", "manager", "content", "viewer"].includes(b.role)) throw new HttpError(400, "Rol noto‘g‘ri");
    const existing = await env.DB.prepare("SELECT id FROM users WHERE email = ?").bind(email).first<{ id: string }>();
    if (existing) {
      await env.DB.prepare("INSERT OR REPLACE INTO memberships (workspace_id, user_id, role) VALUES (?, ?, ?)").bind(u.workspaceId, existing.id, b.role).run();
    } else {
      await env.DB.prepare("INSERT OR REPLACE INTO invites (workspace_id, email, role, created_at) VALUES (?, ?, ?, ?)").bind(u.workspaceId, email, b.role, now()).run();
    }
    return json({ ok: true, joined: !!existing, ...(await members(env, u.workspaceId)) });
  }
  const mem = p.match(/^\/api\/members\/([\w@.+-]+)$/);
  if (mem && (m === "PATCH" || m === "DELETE")) {
    const u = need(ctx, ROLE_TEAM);
    const target = decodeURIComponent(mem[1]);
    if (target === u.id) throw new HttpError(400, "O‘z rolingizni o‘zgartira olmaysiz");
    if (target.includes("@")) {
      await env.DB.prepare("DELETE FROM invites WHERE workspace_id = ? AND email = ?").bind(u.workspaceId, target).run();
    } else if (m === "PATCH") {
      const b = await body<{ role: Role }>(req, 1_000);
      if (!["admin", "manager", "content", "viewer"].includes(b.role)) throw new HttpError(400, "Rol noto‘g‘ri");
      await env.DB.prepare("UPDATE memberships SET role = ? WHERE workspace_id = ? AND user_id = ? AND role != 'owner'").bind(b.role, u.workspaceId, target).run();
    } else {
      await env.DB.batch([
        env.DB.prepare("DELETE FROM memberships WHERE workspace_id = ? AND user_id = ? AND role != 'owner'").bind(u.workspaceId, target),
        env.DB.prepare("DELETE FROM sessions WHERE user_id = ? AND workspace_id = ?").bind(target, u.workspaceId),
      ]);
    }
    return json({ ok: true, ...(await members(env, u.workspaceId)) });
  }

  /* ---- channels ---- */
  if (p === "/api/channels" && m === "GET") {
    const u = need(ctx);
    const r = await env.DB.prepare("SELECT channel, meta, updated_at FROM secrets WHERE workspace_id = ?").bind(u.workspaceId).all<{ channel: string; meta: string; updated_at: string }>();
    return json({ connections: r.results.map((x) => ({ channel: x.channel, ...JSON.parse(x.meta), updatedAt: x.updated_at })) });
  }
  const mpc = p.match(/^\/api\/channels\/(uzum|wildberries|yandex)$/);
  if (mpc && m === "POST") {
    const u = need(ctx, ROLE_CHANNELS);
    const b = await body<{ credentials: Creds }>(req, 10_000);
    const c = b.credentials || {};
    for (const [k, v] of Object.entries(c)) if (typeof v !== "string" || v.length > 2000) throw new HttpError(400, `${k} noto‘g‘ri`);
    let r: Awaited<ReturnType<typeof verifyMarketplace>>;
    try {
      r = await verifyMarketplace(mpc[1] as MpId, { ...c, token: (c.token || "").trim() });
    } catch (e) {
      throw new HttpError(400, `Ulanish tekshiruvdan o‘tmadi — ${e instanceof Error ? e.message : e}`);
    }
    const enc = await encrypt(env, r.creds);
    await env.DB.prepare("INSERT OR REPLACE INTO secrets (workspace_id, channel, iv, data, meta, updated_at) VALUES (?, ?, ?, ?, ?, ?)")
      .bind(u.workspaceId, mpc[1], enc.iv, enc.data, JSON.stringify(r.meta), now())
      .run();
    return json({ ok: true, ...r.meta });
  }

  const mpa = p.match(/^\/api\/mp\/(uzum|wildberries|yandex)\/(sync|orders|subjects)$/);
  if (mpa) {
    const ch = mpa[1] as MpId;
    const u = need(ctx, mpa[2] === "subjects" ? ROLE_WRITE : ROLE_CHANNELS);
    const creds = await channelCreds(env, u.workspaceId, ch);
    try {
      if (mpa[2] === "subjects" && m === "GET") {
        if (ch !== "wildberries") throw new HttpError(404, "Topilmadi");
        return json({ subjects: await wbSubjects(creds, str(url.searchParams.get("q"), "Qidiruv", 2, 80)) });
      }
      if (mpa[2] === "sync" && m === "POST") {
        const b = await body<{ items: PublishItem[] }>(req, 3_000_000);
        if (!Array.isArray(b.items) || !b.items.length || b.items.length > 100) throw new HttpError(400, "1–100 ta mahsulot yuboring");
        const results = await syncMarketplace(ch, creds, b.items.map((it) => toMpItem(it, url.origin)));
        await logPublish(env, u.workspaceId, ch, results);
        return json({ results });
      }
      if (mpa[2] === "orders" && m === "POST") {
        await rateLimit(env, `orders:${u.workspaceId}:${ch}`, 20, 3600_000);
        const b = await body<{ since?: string }>(req, 2_000);
        const since = b.since && !isNaN(Date.parse(b.since)) ? b.since : new Date(Date.now() - 30 * 86400_000).toISOString();
        return json(await pollChannel(env, u.workspaceId, ch, since));
      }
    } catch (e) {
      if (e instanceof MpError) throw new HttpError(502, e.message);
      throw e;
    }
    throw new HttpError(404, "Topilmadi");
  }

  const chc = p.match(/^\/api\/channels\/(telegram|website)$/);
  if (chc && m === "POST") {
    const u = need(ctx, ROLE_CHANNELS);
    const b = await body<{ credentials: Creds }>(req, 10_000);
    const c = b.credentials || {};
    const required: Record<string, string[]> = { telegram: ["botToken", "chatId"], website: ["url", "secret"] };
    for (const f of required[chc[1]]) if (!c[f] || typeof c[f] !== "string" || c[f].length > 1000) throw new HttpError(400, `${f} kiritilmagan`);
    let meta: Record<string, string>;
    try {
      meta = await verifyChannel(chc[1], c);
    } catch (e) {
      if (e instanceof HttpError) throw e;
      throw new HttpError(400, `Ulanish tekshiruvdan o‘tmadi — ${e instanceof Error ? e.message : e}`);
    }
    if (chc[1] === "telegram") {
      c.botUsername = meta.account.replace(/^@/, "");
      c.webhookSecret = rid(16);
      if (c.adminChatId) c.adminChatId = c.adminChatId.trim();
      try {
        await tg(c.botToken, "setWebhook", { url: `${env.HOOK_ORIGIN || url.origin}/api/hook/telegram/${u.workspaceId}`, secret_token: c.webhookSecret, allowed_updates: ["message", "callback_query"], drop_pending_updates: true });
        await tg(c.botToken, "setMyCommands", { commands: [{ command: "start", description: "Boshlash" }, { command: "catalog", description: "Katalog" }, { command: "cart", description: "Savat" }] }).catch(() => undefined);
        meta.bot = `Buyurtma boti faol: t.me/${c.botUsername}`;
      } catch (e) {
        meta.bot = `Bot webhook o‘rnatilmadi: ${e instanceof Error ? e.message : e}`;
      }
    }
    await saveCreds(env, u.workspaceId, chc[1], c, meta);
    return json({ ok: true, ...meta });
  }
  const chd = p.match(/^\/api\/channels\/(\w+)\/disconnect$/);
  if (chd && m === "POST") {
    const u = need(ctx, ROLE_CHANNELS);
    if (chd[1] === "telegram") {
      const c = await channelCreds(env, u.workspaceId, "telegram").catch(() => null);
      if (c?.botToken) await tg(c.botToken, "deleteWebhook", {}).catch(() => undefined);
    }
    await env.DB.prepare("DELETE FROM secrets WHERE workspace_id = ? AND channel = ?").bind(u.workspaceId, chd[1]).run();
    return json({ ok: true });
  }

  if (p === "/api/publish" && m === "POST") {
    const u = need(ctx, ROLE_CHANNELS);
    const b = await body<{ channel: string; items: PublishItem[] }>(req, 6_000_000);
    if (!Array.isArray(b.items) || !b.items.length || b.items.length > 50) throw new HttpError(400, "1–50 ta mahsulot yuboring");
    return json({ results: await publishTo(env, url.origin, u.workspaceId, String(b.channel), b.items) });
  }

  if (p === "/api/publish-all" && m === "POST") {
    const u = need(ctx, ROLE_CHANNELS);
    const b = await body<{ productIds: string[] }>(req, 20_000);
    if (!Array.isArray(b.productIds) || !b.productIds.length || b.productIds.length > 20) throw new HttpError(400, "1–20 ta mahsulot tanlang");
    await rateLimit(env, `puball:${u.workspaceId}`, 30, 3600_000);
    return json(await publishEverywhere(env, url.origin, u.workspaceId, b.productIds.map(String)));
  }

  if (p === "/api/erp/test" && m === "POST") {
    need(ctx, ["owner", "admin"]);
    const b = await body<{ url: string }>(req, 2_000);
    const r = await fetch(assertPublicHttps(str(b.url, "URL", 10, 500)), {
      method: "POST",
      headers: { "content-type": "application/json", "user-agent": "Impro-AI-Webhook/1.0" },
      body: JSON.stringify({ event: "test", at: now(), source: "impro-ai" }),
    }).catch((e) => {
      throw new HttpError(502, `Manzilga ulanib bo‘lmadi: ${e instanceof Error ? e.message : e}`);
    });
    return json({ ok: r.ok, status: r.status });
  }

  /* ---- AI ---- */
  if (p === "/api/ai/assistant" && m === "POST") {
    const u = need(ctx, ROLE_WRITE);
    await rateLimit(env, `ai-as:${u.workspaceId}`, 60, 3600_000);
    const b = await body<{ text: string; langs: string[]; shop?: string; facts?: Record<string, unknown> }>(req, 40_000);
    return json(await aiAssistant(env, { text: String(b.text || ""), langs: Array.isArray(b.langs) ? b.langs.map(String) : [], shop: b.shop ? String(b.shop).slice(0, 40) : undefined, facts: b.facts && typeof b.facts === "object" ? b.facts : undefined }));
  }
  if (p === "/api/ai/translate" && m === "POST") {
    const u = need(ctx, ROLE_WRITE);
    await rateLimit(env, `ai-tr:${u.workspaceId}`, 200, 3600_000);
    const b = await body<{ text: string; to: string }>(req, 20_000);
    return json(await aiTranslateText(env, String(b.text || ""), String(b.to || "")));
  }
  if (p === "/api/ai/generate" && m === "POST") {
    const u = need(ctx, ROLE_WRITE);
    await rateLimit(env, `ai:${u.workspaceId}`, 120, 3600_000);
    const b = await body<{ kind: string; lang: string; tone: string; includePrice: boolean; shop: string; product: Record<string, unknown> }>(req, 30_000);
    if (!KIND_PROMPT[b.kind]) throw new HttpError(400, "Kontent turi noto‘g‘ri");
    if (!b.product || typeof b.product.name !== "string") throw new HttpError(400, "Mahsulot ma’lumotlari yo‘q");
    return json(await aiGenerate(env, b));
  }

  throw new HttpError(404, "Topilmadi");
}

const CSP = [
  "default-src 'self'",
  `script-src 'self' ${INLINE_SCRIPT_HASHES.join(" ")} https://telegram.org`,
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com data:",
  "img-src 'self' data: blob: https:",
  "connect-src 'self'",
  "frame-src 'none'",
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'self'",
  "frame-ancestors 'self' https://web.telegram.org https://*.telegram.org",
  "upgrade-insecure-requests",
].join("; ");

const SECURITY_HEADERS: Record<string, string> = {
  "x-content-type-options": "nosniff",
  "referrer-policy": "strict-origin-when-cross-origin",
  "content-security-policy": CSP,
  "permissions-policy": "camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()",
  "strict-transport-security": "max-age=63072000; includeSubDomains; preload",
  "cross-origin-opener-policy": "same-origin-allow-popups",
  "x-permitted-cross-domain-policies": "none",
};

/** API responses are data, never documents: nothing may run or be framed from them. */
const API_HEADERS: Record<string, string> = {
  "x-content-type-options": "nosniff",
  "content-security-policy": "default-src 'none'; frame-ancestors 'none'; sandbox",
  "referrer-policy": "no-referrer",
  "strict-transport-security": "max-age=63072000; includeSubDomains; preload",
  "cross-origin-resource-policy": "same-site",
};

function withApiHeaders(res: Response) {
  const out = new Response(res.body, res);
  for (const [k, v] of Object.entries(API_HEADERS)) out.headers.set(k, v);
  // Images are fetched by marketplaces (Meta, Uzum, WB…) from their servers: allow cross-site loading of those only.
  if ((out.headers.get("content-type") || "").startsWith("image/")) out.headers.set("cross-origin-resource-policy", "cross-origin");
  return out;
}

function serveAsset(path: string): Response {
  const hit = ASSETS[path];
  const file = hit ?? ASSETS["/index.html"];
  const immutable = !!hit && path.startsWith("/assets/");
  const body = file.b64 ? Uint8Array.from(atob(file.body), (c) => c.charCodeAt(0)) : file.body;
  return new Response(body, {
    status: hit || !/\.[a-z0-9]+$/i.test(path) ? 200 : 404,
    headers: { "content-type": file.type, "cache-control": immutable ? "public, max-age=31536000, immutable" : "no-cache", ...SECURITY_HEADERS },
  });
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    if (env.TG_API && /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(env.TG_API)) TG_BASE = env.TG_API;
    if (!env.DB && env.STORE) env = { ...env, DB: storeDb(env.STORE) }; // per request: stubs are bound to the request context
    const url = new URL(req.url);
    if (!url.pathname.startsWith("/api/")) return serveAsset(url.pathname);
    const ctx: Ctx = { req, env, url };
    try {
      ctx.user = await loadUser(ctx);
      return withApiHeaders(await route(ctx));
    } catch (e) {
      if (e instanceof HttpError) return withApiHeaders(json({ error: e.message }, e.status));
      console.error(e);
      return withApiHeaders(json({ error: "Serverda kutilmagan xato" }, 500));
    }
  },
  async scheduled(_e: ScheduledController, env: Env, ctx: ExecutionContext) {
    if (!env.DB && env.STORE) env = { ...env, DB: storeDb(env.STORE) }; // per request: stubs are bound to the request context
    ctx.waitUntil(pollAll(env));
  },
} satisfies ExportedHandler<Env>;

