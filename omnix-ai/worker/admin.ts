/**
 * Platform-owner panel API. Separate from workspace roles: access is granted by
 * the ADMIN_KEY secret (wrangler secret put ADMIN_KEY), exchanged for a signed,
 * HttpOnly cookie. Read-only by design; channel credentials are never returned.
 */

const COOKIE = "omx_a";
const TTL_MS = 12 * 3600_000;
const DAY = 864e5;
const SESSION_DAYS = 30;

type Json = Record<string, unknown>;
interface Item { qty?: number; price?: number }
interface StateLite {
  settings?: { company?: string; businessType?: string; city?: string; phone?: string; focusChannels?: string[]; onboarded?: boolean };
  products?: { id: string; name: string; sku: string; brand?: string; category?: string; price: number; stock: number; listings?: Record<string, { status?: string } | undefined> }[];
  orders?: { id: string; number: number; date: string; channel: string; customer: string; phone?: string; status: string; items?: Item[]; address?: string }[];
}

const enc = new TextEncoder();
async function hmac(key: string, msg: string) {
  const k = await crypto.subtle.importKey("raw", enc.encode(key), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", k, enc.encode(msg));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
function eq(a: string, b: string) {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}
function readCookie(req: Request) {
  const m = (req.headers.get("cookie") || "").match(new RegExp(`(?:^|;\\s*)${COOKIE}=([^;]+)`));
  return m ? decodeURIComponent(m[1]) : "";
}
const total = (o: { items?: Item[] }) => (o.items ?? []).reduce((s, i) => s + (Number(i.qty) || 0) * (Number(i.price) || 0), 0);
function parse(s: string): StateLite {
  try {
    return JSON.parse(s) as StateLite;
  } catch {
    return {};
  }
}
function out(data: unknown, status = 200, headers: Record<string, string> = {}) {
  return new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...headers } });
}

/** Signed admin cookie; inside the Telegram Mini App it must be SameSite=None (embedded webview). */
export async function adminCookie(key: string, req: Request) {
  // Inside Telegram the session is short (30 min) and the password is asked again after that.
  const tgw = req.headers.get("x-tg-webapp") === "1";
  const ttl = tgw ? 30 * 60_000 : TTL_MS;
  const exp = Date.now() + ttl;
  const v = `${exp}.${await hmac(key, `admin:${exp}`)}`;
  return `${COOKIE}=${v}; HttpOnly; Secure; ${tgw ? "SameSite=None; Partitioned" : "SameSite=Strict"}; Path=/api/admin; Max-Age=${ttl / 1000}`;
}

export async function isAdmin(req: Request, key?: string) {
  if (!key) return false;
  const [exp, sig] = readCookie(req).split(".");
  if (!exp || !sig || Number(exp) < Date.now()) return false;
  return eq(sig, await hmac(key, `admin:${exp}`));
}

/** Returns a Response for /api/admin/* paths, or null when the path is not an admin route. */
export async function adminRoute(
  req: Request,
  db: D1Database,
  key: string | undefined,
  url: URL,
  limit: (k: string, n: number, ms: number) => Promise<void>,
): Promise<Response | null> {
  const p = url.pathname;
  if (!p.startsWith("/api/admin/")) return null;
  if (!key) return out({ error: "Admin kaliti serverda sozlanmagan" }, 503);
  const m = req.method;

  if (p === "/api/admin/login" && m === "POST") {
    await limit(`admin:${req.headers.get("cf-connecting-ip") || "x"}`, 6, 900_000);
    const b = (await req.json().catch(() => ({}))) as { key?: string };
    if (typeof b.key !== "string" || !eq(await hmac(key, b.key), await hmac(key, key))) return out({ error: "Kalit noto‘g‘ri" }, 401);
    return out({ ok: true }, 200, { "set-cookie": await adminCookie(key, req) });
  }
  if (p === "/api/admin/logout" && m === "POST") return out({ ok: true }, 200, { "set-cookie": `${COOKIE}=; HttpOnly; Secure; ${req.headers.get("x-tg-webapp") === "1" ? "SameSite=None; Partitioned" : "SameSite=Strict"}; Path=/api/admin; Max-Age=0` });

  if (!(await isAdmin(req, key))) return out({ error: "Admin sifatida kiring" }, 401);

  if (p === "/api/admin/overview" && m === "GET") {
    const [users, wss, members, sess, secrets, waitlist, inbox, pubs] = await Promise.all([
      db.prepare("SELECT id, email, name, created_at FROM users ORDER BY created_at DESC LIMIT 2000").all<{ id: string; email: string; name: string; created_at: string }>(),
      db.prepare("SELECT id, name, owner_id, state, updated_at FROM workspaces LIMIT 2000").all<{ id: string; name: string; owner_id: string; state: string; updated_at: string }>(),
      db.prepare("SELECT workspace_id, user_id, role FROM memberships").all<{ workspace_id: string; user_id: string; role: string }>(),
      db.prepare("SELECT user_id, MAX(expires_at) AS exp FROM sessions GROUP BY user_id").all<{ user_id: string; exp: number }>(),
      db.prepare("SELECT workspace_id, channel, updated_at FROM secrets").all<{ workspace_id: string; channel: string; updated_at: string }>(),
      db.prepare("SELECT id, name, company, phone, segment, created_at FROM waitlist ORDER BY created_at DESC LIMIT 500").all(),
      db.prepare("SELECT workspace_id, channel, COUNT(*) AS n FROM inbox GROUP BY workspace_id, channel").all<{ workspace_id: string; channel: string; n: number }>(),
      db.prepare("SELECT workspace_id, SUM(ok) AS ok, COUNT(*) AS n FROM publish_log GROUP BY workspace_id").all<{ workspace_id: string; ok: number; n: number }>(),
    ]);
    const lastLogin = new Map(sess.results.map((s) => [s.user_id, new Date(s.exp - SESSION_DAYS * DAY).toISOString()]));
    const conns = new Map<string, string[]>();
    for (const s of secrets.results) conns.set(s.workspace_id, [...(conns.get(s.workspace_id) ?? []), s.channel]);
    const inboxBy = new Map<string, number>();
    for (const r of inbox.results) inboxBy.set(r.workspace_id, (inboxBy.get(r.workspace_id) ?? 0) + r.n);
    const pubBy = new Map(pubs.results.map((r) => [r.workspace_id, { ok: r.ok, n: r.n }]));

    const t = Date.now();
    const byChannel: Record<string, { orders: number; revenue: number }> = {};
    let products = 0, orders = 0, revenue = 0, orders30 = 0, revenue30 = 0;
    const workspaces = wss.results.map((w) => {
      const s = parse(w.state);
      const os = s.orders ?? [];
      let rev = 0, last: string | null = null;
      for (const o of os) {
        if (o.status === "cancelled") continue;
        const v = total(o);
        rev += v;
        const c = (byChannel[o.channel] ??= { orders: 0, revenue: 0 });
        c.orders++;
        c.revenue += v;
        if (t - Date.parse(o.date) < 30 * DAY) { orders30++; revenue30 += v; }
        if (!last || o.date > last) last = o.date;
      }
      products += s.products?.length ?? 0;
      orders += os.length;
      revenue += rev;
      const team = members.results.filter((x) => x.workspace_id === w.id).length;
      return {
        id: w.id, name: w.name, ownerId: w.owner_id, updatedAt: w.updated_at, team,
        businessType: s.settings?.businessType ?? "", city: s.settings?.city ?? "", phone: s.settings?.phone ?? "",
        onboarded: !!s.settings?.onboarded, focus: s.settings?.focusChannels ?? [],
        products: s.products?.length ?? 0,
        listed: (s.products ?? []).filter((p) => Object.values(p.listings ?? {}).some((l) => l?.status === "published")).length,
        orders: os.length, revenue: rev, lastOrder: last,
        connections: conns.get(w.id) ?? [], inbox: inboxBy.get(w.id) ?? 0, publish: pubBy.get(w.id) ?? { ok: 0, n: 0 },
      };
    });
    const wsName = new Map(workspaces.map((w) => [w.id, w.name]));
    const userList = users.results.map((u) => {
      const ms = members.results.find((x) => x.user_id === u.id);
      return { id: u.id, email: u.email, name: u.name, createdAt: u.created_at, lastLogin: lastLogin.get(u.id) ?? null, workspaceId: ms?.workspace_id ?? null, workspace: ms ? wsName.get(ms.workspace_id) ?? "" : "", role: ms?.role ?? "" };
    });

    const days: { day: string; n: number }[] = [];
    for (let i = 29; i >= 0; i--) {
      const d = new Date(t - i * DAY).toISOString().slice(0, 10);
      days.push({ day: d, n: userList.filter((u) => u.createdAt.slice(0, 10) === d).length });
    }
    const since = (ms: number) => userList.filter((u) => t - Date.parse(u.createdAt) < ms).length;
    const active7 = userList.filter((u) => u.lastLogin && t - Date.parse(u.lastLogin) < 7 * DAY).length;
    const chCount: Record<string, number> = {};
    for (const s of secrets.results) chCount[s.channel] = (chCount[s.channel] ?? 0) + 1;

    return out({
      totals: {
        users: userList.length, workspaces: workspaces.length, today: since(DAY), week: since(7 * DAY), month: since(30 * DAY), active7,
        onboarded: workspaces.filter((w) => w.onboarded).length, withProducts: workspaces.filter((w) => w.products > 0).length,
        withChannel: workspaces.filter((w) => w.connections.length > 0).length,
        products, orders, revenue, orders30, revenue30, waitlist: waitlist.results.length,
      },
      signups: days, channels: chCount, byChannel, users: userList, workspaces, waitlist: waitlist.results,
    });
  }

  const wm = p.match(/^\/api\/admin\/workspace\/(w_[a-f0-9]{8,40})$/);
  if (wm && m === "GET") {
    const w = await db.prepare("SELECT id, name, state, updated_at FROM workspaces WHERE id = ?").bind(wm[1]).first<{ id: string; name: string; state: string; updated_at: string }>();
    if (!w) return out({ error: "Topilmadi" }, 404);
    const s = parse(w.state);
    const [team, logs, conns] = await Promise.all([
      db.prepare("SELECT u.email, u.name, m.role, u.created_at FROM memberships m JOIN users u ON u.id = m.user_id WHERE m.workspace_id = ?").bind(w.id).all(),
      db.prepare("SELECT channel, product_id, ok, detail, created_at FROM publish_log WHERE workspace_id = ? ORDER BY created_at DESC LIMIT 30").bind(w.id).all(),
      db.prepare("SELECT channel, meta, updated_at FROM secrets WHERE workspace_id = ?").bind(w.id).all<{ channel: string; meta: string; updated_at: string }>(),
    ]);
    return out({
      id: w.id, name: w.name, updatedAt: w.updated_at, settings: s.settings ?? {},
      team: team.results,
      connections: conns.results.map((c) => {
        const meta = parse(c.meta) as Json;
        return { channel: c.channel, account: typeof meta.account === "string" ? meta.account : "", updatedAt: c.updated_at };
      }),
      products: (s.products ?? []).slice(0, 500).map((p) => ({ id: p.id, name: p.name, sku: p.sku, brand: p.brand ?? "", category: p.category ?? "", price: p.price, stock: p.stock, channels: Object.entries(p.listings ?? {}).filter(([, l]) => l?.status === "published").map(([c]) => c) })),
      orders: (s.orders ?? []).slice().sort((a, b) => b.date.localeCompare(a.date)).slice(0, 200).map((o) => ({ id: o.id, number: o.number, date: o.date, channel: o.channel, customer: o.customer, phone: o.phone ?? "", status: o.status, total: total(o), items: o.items?.length ?? 0 })),
      publishLog: logs.results,
    });
  }
  return out({ error: "Topilmadi" }, 404);
}
