import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useRef, useState, type ReactNode } from "react";
import { ApiError, api, getConnections, putState, type Connection, type MeUser } from "./api";
import type { Activity, Channel, ChannelId, Listing, Member, Order, OrderStatus, Product, Role, Settings, State } from "./types";
import { createSeedState, STATE_VERSION } from "./seed";
import { nowIso, uid } from "./utils";

const KEY = "omnix-demo-state";

export type Permission =
  | "products.edit"
  | "content.edit"
  | "channels.manage"
  | "inventory.edit"
  | "orders.manage"
  | "settings.manage"
  | "team.manage";

export const ROLE_LABEL: Record<Role, string> = {
  owner: "Egasi",
  admin: "Administrator",
  manager: "Savdo / ombor menejeri",
  content: "Kontent menejeri",
  viewer: "Kuzatuvchi",
};

export const ROLE_PERMS: Record<Role, Permission[]> = {
  owner: ["products.edit", "content.edit", "channels.manage", "inventory.edit", "orders.manage", "settings.manage", "team.manage"],
  admin: ["products.edit", "content.edit", "channels.manage", "inventory.edit", "orders.manage", "settings.manage"],
  manager: ["products.edit", "inventory.edit", "orders.manage"],
  content: ["products.edit", "content.edit"],
  viewer: [],
};

export const PERM_LABEL: Record<Permission, string> = {
  "products.edit": "Mahsulotlarni tahrirlash",
  "content.edit": "AI kontentni saqlash",
  "channels.manage": "Kanallarni boshqarish",
  "inventory.edit": "Qoldiq va narxlar",
  "orders.manage": "Buyurtmalarni boshqarish",
  "settings.manage": "Sozlamalar",
  "team.manage": "Jamoa va rollar",
};

type Action =
  | { type: "product/upsert"; product: Product }
  | { type: "product/delete"; ids: string[] }
  | { type: "product/import"; products: Product[]; mode: "add" | "upsert" }
  | { type: "product/content"; id: string; key: string; text: string }
  | { type: "listing/set"; id: string; channel: ChannelId; patch: Partial<Listing> }
  | { type: "stock/adjust"; id: string; delta: number; reason: string }
  | { type: "stock/allocate"; id: string; channel: ChannelId; qty: number }
  | { type: "stock/autoAllocate"; id: string }
  | { type: "price/set"; id: string; price: number }
  | { type: "channel/update"; id: ChannelId; patch: Partial<Channel> }
  | { type: "channel/sync"; id: ChannelId }
  | { type: "order/create"; order: Order }
  | { type: "order/import"; orders: Order[]; channelName: string }
  | { type: "order/status"; id: string; status: OrderStatus }
  | { type: "member/add"; member: Member }
  | { type: "member/role"; id: string; role: Role }
  | { type: "member/remove"; id: string }
  | { type: "member/switch"; id: string }
  | { type: "settings/update"; patch: Partial<Settings> }
  | { type: "log"; text: string; kind?: Activity["kind"] }
  | { type: "reset" }
  | { type: "replace"; state: State };

function log(state: State, text: string, kind: Activity["kind"] = "info"): State {
  const activity = [{ id: uid("a"), at: nowIso(), text, kind }, ...state.activity].slice(0, 80);
  return { ...state, activity };
}

function mapProduct(state: State, id: string, fn: (p: Product) => Product): State {
  return { ...state, products: state.products.map((p) => (p.id === id ? { ...fn(p), updatedAt: nowIso() } : p)) };
}

function allocatedTotal(p: Product, except?: ChannelId) {
  return Object.entries(p.listings).reduce((s, [c, l]) => (c === except ? s : s + (l?.allocated ?? 0)), 0);
}

/** Ombordagi qoldiq kamayganda kanal ajratmalarini moslashtiradi (umumiy ajratma ombordan oshmasin). */
function fitAllocations(p: Product): Product {
  let over = allocatedTotal(p) - p.stock;
  if (over <= 0) return p;
  const listings = { ...p.listings };
  const sorted = (Object.keys(listings) as ChannelId[]).sort((a, b) => (listings[b]?.allocated ?? 0) - (listings[a]?.allocated ?? 0));
  for (const c of sorted) {
    if (over <= 0) break;
    const l = listings[c]!;
    const cut = Math.min(l.allocated, over);
    listings[c] = { ...l, allocated: l.allocated - cut };
    over -= cut;
  }
  return { ...p, listings };
}

function reducer(state: State, a: Action): State {
  switch (a.type) {
    case "product/upsert": {
      const exists = state.products.some((p) => p.id === a.product.id);
      const product = fitAllocations({ ...a.product, updatedAt: nowIso() });
      const products = exists ? state.products.map((p) => (p.id === product.id ? product : p)) : [product, ...state.products];
      return log({ ...state, products }, `${exists ? "Yangilandi" : "Qo‘shildi"}: ${product.name} (${product.sku})`, "success");
    }
    case "product/delete": {
      const ids = new Set(a.ids);
      return log({ ...state, products: state.products.filter((p) => !ids.has(p.id)) }, `${a.ids.length} ta mahsulot o‘chirildi`, "warning");
    }
    case "product/import": {
      let products = [...state.products];
      let added = 0;
      let updated = 0;
      for (const np of a.products) {
        const idx = a.mode === "upsert" ? products.findIndex((p) => p.sku && p.sku === np.sku) : -1;
        if (idx >= 0) {
          products[idx] = fitAllocations({ ...products[idx], ...np, id: products[idx].id, listings: products[idx].listings, content: products[idx].content, images: products[idx].images.length ? products[idx].images : np.images, updatedAt: nowIso() });
          updated++;
        } else {
          products = [np, ...products];
          added++;
        }
      }
      return log({ ...state, products }, `Import: ${added} ta qo‘shildi, ${updated} ta yangilandi`, "success");
    }
    case "product/content":
      return mapProduct(state, a.id, (p) => ({ ...p, content: { ...p.content, [a.key]: a.text } }));
    case "listing/set":
      return mapProduct(state, a.id, (p) => ({
        ...p,
        listings: { ...p.listings, [a.channel]: { status: "draft", allocated: 0, ...p.listings[a.channel], ...a.patch, updatedAt: nowIso() } },
      }));
    case "stock/adjust": {
      const p = state.products.find((x) => x.id === a.id);
      if (!p) return state;
      const next = mapProduct(state, a.id, (x) => fitAllocations({ ...x, stock: Math.max(0, x.stock + a.delta) }));
      return log(next, `Qoldiq ${a.delta > 0 ? "+" : ""}${a.delta}: ${p.name} — ${a.reason}`, a.delta < 0 ? "warning" : "success");
    }
    case "stock/allocate":
      return mapProduct(state, a.id, (p) => {
        const free = p.stock - allocatedTotal(p, a.channel);
        const qty = Math.max(0, Math.min(a.qty, free));
        return { ...p, listings: { ...p.listings, [a.channel]: { status: "draft", ...p.listings[a.channel], allocated: qty, updatedAt: nowIso() } } };
      });
    case "stock/autoAllocate": {
      const connected = state.channels.filter((c) => c.connected && c.mode !== "planned").map((c) => c.id);
      return mapProduct(state, a.id, (p) => {
        const active = connected.filter((c) => p.listings[c]);
        if (!active.length) return p;
        const listings = { ...p.listings };
        const each = Math.floor(p.stock / active.length);
        let rest = p.stock - each * active.length;
        for (const c of active) {
          listings[c] = { ...listings[c]!, allocated: each + (rest-- > 0 ? 1 : 0), updatedAt: nowIso() };
        }
        return { ...p, listings };
      });
    }
    case "price/set": {
      const p = state.products.find((x) => x.id === a.id);
      const next = mapProduct(state, a.id, (x) => ({ ...x, price: Math.max(0, a.price) }));
      return log(next, `Narx yangilandi: ${p?.name} → ${a.price.toLocaleString("ru-RU")} so‘m (barcha kanallarga sinxronlash navbatida)`, "info");
    }
    case "channel/update": {
      const ch = state.channels.find((c) => c.id === a.id);
      const next = { ...state, channels: state.channels.map((c) => (c.id === a.id ? { ...c, ...a.patch } : c)) };
      if (a.patch.connected !== undefined && ch) return log(next, `${ch.name}: ${a.patch.connected ? "ulandi" : "uzildi"}`, a.patch.connected ? "success" : "warning");
      return next;
    }
    case "channel/sync": {
      const ch = state.channels.find((c) => c.id === a.id);
      const next = { ...state, channels: state.channels.map((c) => (c.id === a.id ? { ...c, lastSync: nowIso() } : c)) };
      return log(next, `${ch?.name}: narx va qoldiq sinxronlandi`, "success");
    }
    case "order/import": {
      const known = new Set(state.orders.map((o) => o.externalId).filter(Boolean));
      const fresh = a.orders.filter((o) => o.externalId && !known.has(o.externalId));
      if (!fresh.length) return log(state, `${a.channelName}: yangi buyurtma yo‘q`, "info");
      let next: State = { ...state, orders: [...fresh, ...state.orders].sort((x, y) => y.date.localeCompare(x.date)) };
      for (const o of fresh) {
        if (o.status === "cancelled") continue;
        for (const it of o.items) next = mapProduct(next, it.productId, (p) => fitAllocations({ ...p, stock: Math.max(0, p.stock - it.qty) }));
      }
      return log(next, `${a.channelName}: ${fresh.length} ta buyurtma import qilindi, markaziy qoldiq yangilandi`, "success");
    }
    case "order/create": {
      let next: State = { ...state, orders: [a.order, ...state.orders] };
      for (const it of a.order.items) {
        next = mapProduct(next, it.productId, (p) => {
          const l = p.listings[a.order.channel];
          const listings = l ? { ...p.listings, [a.order.channel]: { ...l, allocated: Math.max(0, l.allocated - it.qty) } } : p.listings;
          return fitAllocations({ ...p, stock: Math.max(0, p.stock - it.qty), listings });
        });
      }
      next = log(next, `Yangi buyurtma #${a.order.number} (${a.order.customer}) — qoldiq barcha kanallarda yangilandi`, "success");
      for (const it of a.order.items) {
        const p = next.products.find((x) => x.id === it.productId);
        if (p && p.stock <= next.settings.lowStock) next = log(next, `Kam qoldiq: ${p.name} — ${p.stock} dona qoldi`, "warning");
      }
      return next;
    }
    case "order/status": {
      const o = state.orders.find((x) => x.id === a.id);
      if (!o || o.status === a.status) return state;
      const at = nowIso();
      let next: State = { ...state, orders: state.orders.map((x) => (x.id === a.id ? { ...x, status: a.status, history: [...(x.history ?? [{ status: x.status, at: x.date }]), { status: a.status, at }].slice(-12) } : x)) };
      if (a.status === "cancelled" && o.status !== "cancelled") {
        for (const it of o.items) next = mapProduct(next, it.productId, (p) => ({ ...p, stock: p.stock + it.qty }));
        next = log(next, `Buyurtma #${o.number} bekor qilindi — mahsulotlar omborga qaytarildi`, "warning");
      } else {
        next = log(next, `Buyurtma #${o.number}: ${({ new: "yangi", confirmed: "tasdiqlandi", shipped: "jo‘natildi", delivered: "yetkazildi", cancelled: "bekor qilindi" } as const)[a.status]}`, a.status === "delivered" ? "success" : "info");
      }
      return next;
    }
    case "member/add":
      return log({ ...state, members: [...state.members, a.member] }, `Jamoaga qo‘shildi: ${a.member.name} (${ROLE_LABEL[a.member.role]})`, "success");
    case "member/role":
      return { ...state, members: state.members.map((m) => (m.id === a.id ? { ...m, role: a.role } : m)) };
    case "member/remove":
      return { ...state, members: state.members.filter((m) => m.id !== a.id) };
    case "member/switch":
      return { ...state, currentUserId: a.id };
    case "settings/update":
      return { ...state, settings: { ...state.settings, ...a.patch } };
    case "log":
      return log(state, a.text, a.kind);
    case "reset":
      return createSeedState();
    case "replace":
      return a.state;
  }
}

function load(): State {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const s = JSON.parse(raw) as State;
      if (s.version === STATE_VERSION) return s;
    }
  } catch {
    /* buzilgan saqlama — yangidan boshlaymiz */
  }
  return createSeedState();
}

export type Mode = "demo" | "cloud";

/** Channels that have a real server-side integration in cloud mode. */
export const REAL_API: ChannelId[] = ["telegram", "website", "uzum", "wildberries", "yandex", "olx"];
/** Marketplaces: listings, price/stock sync and order import through seller APIs. */
export const MARKETPLACE: ChannelId[] = ["uzum", "wildberries", "yandex", "olx"];

interface Ctx {
  state: State;
  dispatch: (a: Action) => void;
  me: Member;
  can: (p: Permission) => boolean;
  mode: Mode;
  base: string;
  cloud?: CloudCtx;
}

export interface CloudCtx {
  user: MeUser;
  connections: Connection[];
  refreshConnections: () => Promise<void>;
  saving: "idle" | "saving" | "saved" | "error";
  logout: () => Promise<void>;
}

const StoreCtx = createContext<Ctx | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, undefined, load);
  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
    } catch {
      /* rasmlar sababli joy tugashi mumkin */
    }
  }, [state]);
  const value = useMemo<Ctx>(() => {
    const me = state.members.find((m) => m.id === state.currentUserId) ?? state.members[0];
    return { state, dispatch, me, can: (p) => ROLE_PERMS[me.role].includes(p), mode: "demo", base: "/demo" };
  }, [state]);
  return <StoreCtx.Provider value={value}>{children}</StoreCtx.Provider>;
}

/** Haqiqiy hisob: holat Cloudflare D1 da saqlanadi, o‘zgarishlar avtomatik sinxronlanadi. */
export interface InboxOrder {
  externalId: string;
  channel: ChannelId;
  date: string;
  customer: string;
  phone: string;
  address?: string;
  note?: string;
  items: { productId?: string; sku?: string; barcode?: string; title?: string; qty: number; price: number }[];
  status: OrderStatus;
}

/** Inbox entries → orders: items are matched to the catalog by id, SKU or barcode. */
export function inboxToOrders(s: State, list: InboxOrder[]): Order[] {
  const byId = new Map(s.products.map((p) => [p.id, p]));
  const bySku = new Map(s.products.map((p) => [p.sku.toLowerCase(), p]));
  const byBarcode = new Map(s.products.filter((p) => p.barcode).map((p) => [p.barcode, p]));
  let number = Math.max(1000, ...s.orders.map((o) => o.number));
  return list.map((o) => ({
    id: uid("o"),
    number: ++number,
    date: o.date,
    channel: o.channel,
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

export function CloudStoreProvider({ user, initial, version, children }: { user: MeUser; initial: State; version: number; children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, initial);
  const [connections, setConnections] = useState<Connection[]>([]);
  const [saving, setSaving] = useState<CloudCtx["saving"]>("idle");
  const ver = useRef(version);
  const skip = useRef(true);
  const timer = useRef<number>();
  const pending = useRef(false);
  const ended = useRef(false); // session closed: stop saving and polling
  const latest = useRef(state);
  latest.current = state;
  const canWrite = user.role !== "viewer";

  const [connLoaded, setConnLoaded] = useState(false);
  const refreshConnections = useCallback(async () => {
    try {
      const r = await getConnections();
      setConnections(r.connections);
      setConnLoaded(true);
    } catch {
      /* ko‘rsatilmaydi */
    }
  }, []);
  // Keep the stored "connected" flag of real-API channels in step with server credentials.
  useEffect(() => {
    if (!connLoaded || !canWrite) return;
    for (const c of latest.current.channels) {
      if (!REAL_API.includes(c.id)) continue;
      const on = connections.some((x) => x.channel === c.id);
      if (c.connected !== on) dispatch({ type: "channel/update", id: c.id, patch: { connected: on } });
    }
  }, [connections, connLoaded, canWrite]);
  useEffect(() => {
    refreshConnections();
  }, [refreshConnections]);

  // Incoming orders (Telegram bot, OLX, marketplaces) wait in the server inbox until this panel takes them in.
  const inboxBusy = useRef(false);
  const pullInbox = useCallback(async () => {
    if (!canWrite || inboxBusy.current || document.hidden || ended.current) return;
    inboxBusy.current = true;
    try {
      const r = await api<{ orders: InboxOrder[] }>("/api/inbox");
      if (!r.orders.length) return;
      const cur = latest.current;
      const known = new Set(cur.orders.map((o) => o.externalId).filter(Boolean));
      const dup = r.orders.filter((o) => known.has(o.externalId)).map((o) => o.externalId);
      if (dup.length) api("/api/inbox/ack", { body: { ids: dup } }).catch(() => undefined);
      const fresh = r.orders.filter((o) => !known.has(o.externalId));
      if (!fresh.length) return;
      const orders = inboxToOrders(cur, fresh);
      const names = [...new Set(fresh.map((o) => cur.channels.find((c) => c.id === o.channel)?.name ?? o.channel))].join(", ");
      dispatch({ type: "order/import", orders, channelName: names });
      const live = fresh.filter((o) => o.status === "new").length;
      window.dispatchEvent(new CustomEvent("omnix-toast", { detail: { text: live ? `🔔 ${live} ta yangi buyurtma: ${names}` : `${fresh.length} ta buyurtma olindi: ${names}`, kind: "success" } }));
    } catch (e) {
      if (e instanceof ApiError && e.status === 401 && !ended.current) {
        ended.current = true;
        window.dispatchEvent(new CustomEvent("omnix-toast", { detail: { text: "Sessiya tugadi — qaytadan kiring.", kind: "warning" } }));
        window.location.hash = "/login";
      }
      /* boshqa xatolar: keyingi urinishda */
    } finally {
      inboxBusy.current = false;
    }
  }, [canWrite]);
  useEffect(() => {
    const first = window.setTimeout(pullInbox, 1500);
    const every = window.setInterval(pullInbox, 20_000);
    const now = () => pullInbox();
    window.addEventListener("omnix-inbox-pull", now);
    window.addEventListener("focus", now);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(every);
      window.removeEventListener("omnix-inbox-pull", now);
      window.removeEventListener("focus", now);
    };
  }, [pullInbox]);

  const inflight = useRef(false);
  const flush = useCallback(async (): Promise<void> => {
    if (!canWrite || ended.current) return;
    if (inflight.current) {
      pending.current = true; // re-run when the current request finishes
      return;
    }
    inflight.current = true;
    pending.current = false;
    setSaving("saving");
    try {
      const r = await putState(latest.current, ver.current);
      ver.current = r.version;
      inflight.current = false;
      if (pending.current) return flush();
      setSaving("saved");
    } catch (e) {
      inflight.current = false;
      if (e instanceof ApiError && e.status === 409) {
        const d = e.data as { state: State; version: number };
        ver.current = d.version;
        skip.current = true;
        dispatch({ type: "replace", state: d.state });
        setSaving("error");
        window.dispatchEvent(new CustomEvent("omnix-toast", { detail: { text: e.message, kind: "warning" } }));
      } else if (e instanceof ApiError && e.status === 401) {
        ended.current = true;
        setSaving("error");
        window.dispatchEvent(new CustomEvent("omnix-toast", { detail: { text: "Sessiya tugadi — qaytadan kiring. Oxirgi o‘zgarish saqlanmagan bo‘lishi mumkin.", kind: "warning" } }));
        window.location.hash = "/login";
      } else {
        pending.current = true;
        setSaving("error");
        window.clearTimeout(timer.current);
        timer.current = window.setTimeout(flush, 5000); // retry
        window.dispatchEvent(new CustomEvent("omnix-toast", { detail: { text: `Saqlanmadi (qayta urinilmoqda): ${e instanceof Error ? e.message : e}`, kind: "warning" } }));
      }
    }
  }, [canWrite]);

  useEffect(() => {
    if (skip.current) {
      skip.current = false;
      return;
    }
    if (!canWrite) return;
    window.clearTimeout(timer.current);
    pending.current = true;
    setSaving("saving");
    timer.current = window.setTimeout(flush, 700);
  }, [state, flush, canWrite]);

  useEffect(() => {
    const before = (e: BeforeUnloadEvent) => {
      if (pending.current) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", before);
    return () => window.removeEventListener("beforeunload", before);
  }, []);

  const value = useMemo<Ctx>(() => {
    const me: Member = { id: user.id, name: user.name, email: user.email, role: user.role };
    return {
      state,
      dispatch: (a: Action) => {
        if (a.type === "reset" || a.type === "member/switch") return;
        dispatch(a);
      },
      me,
      can: (p) => ROLE_PERMS[user.role].includes(p),
      mode: "cloud",
      base: "/app",
      cloud: {
        user,
        connections,
        refreshConnections,
        saving,
        logout: async () => {
          // Save anything still waiting before the session is closed.
          window.clearTimeout(timer.current);
          if (pending.current && !inflight.current) await flush();
          for (let i = 0; i < 50 && inflight.current; i++) await new Promise((r) => setTimeout(r, 100));
          ended.current = true;
          window.clearTimeout(timer.current);
          await api("/api/auth/logout", { method: "POST", body: {} }).catch(() => undefined);
          window.location.hash = "/login";
        },
      },
    };
  }, [state, user, connections, refreshConnections, saving, flush]);
  return <StoreCtx.Provider value={value}>{children}</StoreCtx.Provider>;
}

export function useStore() {
  const c = useContext(StoreCtx);
  if (!c) throw new Error("StoreProvider yo‘q");
  return c;
}

export function channelPrice(p: Product, ch: Channel) {
  return Math.round((p.price * (1 + ch.markup / 100)) / 100) * 100;
}

export function freeStock(p: Product) {
  return p.stock - allocatedTotal(p);
}

export function orderTotal(o: Order) {
  return o.items.reduce((s, it) => s + it.qty * it.price, 0);
}
