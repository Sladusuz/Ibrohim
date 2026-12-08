/**
 * OLX Partner API v2 (olx.uz). Same paths on every OLX market:
 * - OAuth 2.0 authorization code: consent at /oauth/authorize/, token at POST /api/open/oauth/token (JSON),
 *   access token ~24 h, refresh token one month; scopes "v2 read write".
 * - Every Partner API call: Authorization: Bearer <token>, header "Version: 2.0";
 *   Content-Type only on POST/PUT (a GET with it is refused).
 * - Adverts: GET /adverts?external_id=, POST /adverts, PUT /adverts/{id} (full body).
 * - Buyer messages: GET /threads, GET /threads/{id}/messages.
 * OLX has no "orders" endpoint for sellers: a new buyer chat thread is brought in as a new order (lead).
 */
import type { InboxOrder, MpItem, MpResult } from "./marketplaces";

const HOST = "https://www.olx.uz";
export const OLX_SCOPE = "v2 read write";

export interface OlxCreds {
  clientId: string;
  clientSecret: string;
  accessToken: string;
  refreshToken: string;
  expiresAt: number;
  cityId: string;
  contactName: string;
  phone?: string;
  account?: string;
}

export class OlxError extends Error {}

const isoOrNow = (v: unknown) => {
  const d = new Date(String(v ?? "").replace(" ", "T"));
  return isNaN(d.getTime()) ? new Date().toISOString() : d.toISOString();
};

export const olxAuthorizeUrl = (clientId: string, state: string, redirect: string) =>
  `${HOST}/oauth/authorize/?client_id=${encodeURIComponent(clientId)}&response_type=code&state=${encodeURIComponent(state)}&scope=${encodeURIComponent(OLX_SCOPE)}&redirect_uri=${encodeURIComponent(redirect)}`;

async function token(payload: Record<string, string>) {
  const r = await fetch(`${HOST}/api/open/oauth/token`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload) });
  const d = (await r.json().catch(() => ({}))) as { access_token?: string; refresh_token?: string; expires_in?: number; error?: string; error_description?: string };
  if (!r.ok || !d.access_token) throw new OlxError(`OLX avtorizatsiya: ${d.error_description || d.error || `HTTP ${r.status}`}`);
  return { accessToken: d.access_token, refreshToken: d.refresh_token || payload.refresh_token || "", expiresAt: Date.now() + (d.expires_in || 86400) * 1000 };
}

export const olxExchange = (clientId: string, clientSecret: string, code: string, redirect: string) =>
  token({ grant_type: "authorization_code", client_id: clientId, client_secret: clientSecret, code, scope: OLX_SCOPE, redirect_uri: redirect });

/** Refreshes the access token when it is about to expire. `changed` tells the caller to store the new credentials. */
export async function olxFresh(c: OlxCreds): Promise<{ creds: OlxCreds; changed: boolean }> {
  if (c.expiresAt > Date.now() + 120_000) return { creds: c, changed: false };
  const t = await token({ grant_type: "refresh_token", client_id: c.clientId, client_secret: c.clientSecret, refresh_token: c.refreshToken });
  return { creds: { ...c, ...t }, changed: true };
}

async function call<T = any>(c: OlxCreds, path: string, method: "GET" | "POST" | "PUT" = "GET", body?: unknown): Promise<T> {
  const headers: Record<string, string> = { authorization: `Bearer ${c.accessToken}`, version: "2.0", accept: "application/json" };
  if (body !== undefined) headers["content-type"] = "application/json";
  const r = await fetch(`${HOST}/api/partner${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  if (r.status === 204) return {} as T;
  const d = (await r.json().catch(() => ({}))) as any;
  if (!r.ok) {
    const e = d?.error ?? d?.data?.error ?? {};
    const v = Array.isArray(e.validation) ? e.validation.map((x: any) => `${x.field}: ${x.detail || x.title}`).join("; ") : "";
    if (r.status === 401) throw new OlxError("OLX: kirish muddati tugagan yoki ruxsat yetarli emas — qayta ulang");
    if (r.status === 429) throw new OlxError("OLX: so‘rovlar chegarasi oshdi, birozdan so‘ng urinib ko‘ring");
    throw new OlxError(`OLX: ${v || e.detail || e.title || `HTTP ${r.status}`}`);
  }
  return d as T;
}

export async function olxAccount(c: OlxCreds): Promise<string> {
  try {
    const d = await call<{ data?: { name?: string; email?: string; id?: number } }>(c, "/users/me");
    return d.data?.name || d.data?.email || (d.data?.id ? `ID ${d.data.id}` : "OLX hisobi");
  } catch (e) {
    if (e instanceof OlxError && /kirish/.test(e.message)) throw e;
    return "OLX hisobi";
  }
}

/** Creates the advert, or replaces it when one with the same external_id (our SKU) exists. */
export async function olxPublish(c: OlxCreds, items: MpItem[]): Promise<MpResult[]> {
  const out: MpResult[] = [];
  for (const it of items) {
    try {
      const { category_id, ...rest } = it.attrs;
      const cat = Number(category_id);
      if (!cat) throw new OlxError("OLX rubrika ID si (category_id) kiritilmagan — mahsulot → kanal xususiyatlari");
      let title = it.name.trim();
      if (title.length < 16 && it.brand) title = `${it.brand} ${title}`;
      if (title.length < 16) throw new OlxError("Sarlavha kamida 16 belgi bo‘lishi kerak (OLX talabi)");
      const description = it.description.trim();
      if (description.length < 80) throw new OlxError("Tavsif kamida 80 belgi bo‘lishi kerak (OLX talabi)");
      const advert = {
        title: title.slice(0, 150),
        description: description.slice(0, 9000),
        category_id: cat,
        advertiser_type: "business",
        external_id: it.sku,
        contact: { name: c.contactName, ...(c.phone ? { phone: c.phone } : {}) },
        location: { city_id: Number(c.cityId) },
        images: it.images.slice(0, 8).map((url) => ({ url })),
        price: { value: it.price, currency: "UZS", negotiable: false },
        attributes: Object.entries(rest).filter(([, v]) => v).map(([code, value]) => ({ code, value })),
      };
      const found = await call<{ data?: { id: number; external_id?: string }[] }>(c, `/adverts?external_id=${encodeURIComponent(it.sku)}&limit=5`);
      const ex = (found.data ?? []).find((a) => (a.external_id ?? "").toLowerCase() === it.sku.toLowerCase());
      const r = ex ? await call<{ data?: { id: number; status?: string } }>(c, `/adverts/${ex.id}`, "PUT", advert) : await call<{ data?: { id: number; status?: string } }>(c, "/adverts", "POST", advert);
      const st = r.data?.status ?? "new";
      out.push({ productId: it.productId, ok: true, status: st === "active" ? "published" : "publishing", detail: `OLX e’lon ${r.data?.id ?? ""} — holat: ${st}${st === "limited" ? " (paket kerak)" : ""}` });
    } catch (e) {
      out.push({ productId: it.productId, ok: false, status: "error", detail: e instanceof Error ? e.message : String(e) });
    }
  }
  return out;
}

/** New buyer chat threads → new orders. At most `max` new threads per call (each needs two more requests). */
export async function olxThreads(c: OlxCreds, known: Set<string>, max = 8): Promise<InboxOrder[]> {
  const d = await call<{ data?: any[] }>(c, "/threads?limit=50");
  const out: InboxOrder[] = [];
  const adverts = new Map<number, any>();
  for (const t of d.data ?? []) {
    if (out.length >= max) break;
    const key = String(t.uuid ?? t.id);
    if (known.has(`olx:${key}`)) continue;
    let ad = adverts.get(t.advert_id);
    if (!ad && t.advert_id) {
      ad = (await call<{ data?: any }>(c, `/adverts/${t.advert_id}`).catch(() => ({ data: null }))).data ?? {};
      adverts.set(t.advert_id, ad);
    }
    let note = "";
    try {
      const msgs = (await call<{ data?: any[] }>(c, `/threads/${key}/messages`)).data ?? [];
      const last = msgs.filter((m) => typeof m.text === "string" && m.text.trim()).pop();
      note = last ? String(last.text).slice(0, 500) : "";
    } catch {
      /* xabar matnisiz ham buyurtma yaratiladi */
    }
    const price = Number(ad?.price?.value) || 0;
    out.push({
      externalId: `olx:${key}`,
      channel: "olx",
      date: isoOrNow(t.created_at),
      customer: "OLX xaridori",
      phone: "—",
      note: note ? `OLX xabari: ${note}` : `OLX chat: ${t.total_count ?? 1} ta xabar`,
      items: [{ sku: ad?.external_id || undefined, title: ad?.title || `OLX e’lon ${t.advert_id ?? ""}`, qty: 1, price }],
      status: "new",
    });
  }
  return out;
}
