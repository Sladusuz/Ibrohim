/// <reference types="@cloudflare/workers-types" />
/**
 * Marketplace seller API integrations: Uzum Market, Wildberries, Yandex Market.
 *
 * Endpoints follow the sellers' official OpenAPI specs:
 *  - Wildberries: content-api / discounts-prices-api / marketplace-api / statistics-api / common-api (.wildberries.ru),
 *    header `Authorization: <token>`.
 *  - Yandex Market Partner API: https://api.partner.market.yandex.ru, header `Api-Key: <token>`.
 *  - Uzum Seller OpenAPI: https://api-seller.uzum.uz/api/seller-openapi, header `Authorization: <token>`.
 *    Uzum's Open API cannot create product cards: cards are created in the seller cabinet and matched by barcode.
 */

export type MpId = "uzum" | "wildberries" | "yandex";
export const MARKETPLACES: MpId[] = ["uzum", "wildberries", "yandex"];

export type Creds = Record<string, string>;

export interface MpItem {
  productId: string;
  sku: string;
  barcode: string;
  name: string;
  brand: string;
  description: string;
  price: number;
  stock: number;
  images: string[]; // absolute public URLs
  attrs: Record<string, string>; // channel-specific attributes (e.g. WB subjectID, Yandex category)
}

export interface MpResult {
  productId: string;
  ok: boolean;
  status: "published" | "publishing" | "error";
  detail: string;
}

export interface MpOrder {
  externalId: string;
  date: string;
  sku?: string;
  barcode?: string;
  title?: string;
  qty: number;
  total: number;
  cancelled: boolean;
}

/** An incoming order as stored in the server inbox, before the admin panel takes it into the catalog state. */
export interface InboxOrder {
  externalId: string;
  channel: string;
  date: string;
  customer: string;
  phone: string;
  address?: string;
  note?: string;
  items: { productId?: string; sku?: string; barcode?: string; title?: string; qty: number; price: number }[];
  status: "new" | "confirmed" | "delivered" | "cancelled";
}

const MP_NAME: Record<string, string> = { uzum: "Uzum", wildberries: "Wildberries", yandex: "Yandex Market" };

export function mpToInbox(ch: MpId, o: MpOrder): InboxOrder {
  const recent = Date.now() - Date.parse(o.date) < 3 * 86400_000;
  return {
    externalId: o.externalId,
    channel: ch,
    date: o.date,
    customer: `${MP_NAME[ch] ?? ch} xaridori`,
    phone: "—",
    items: [{ sku: o.sku, barcode: o.barcode, title: o.title, qty: o.qty, price: o.qty ? Math.round(o.total / o.qty) : o.total }],
    status: o.cancelled ? "cancelled" : recent ? "confirmed" : "delivered",
  };
}

class MpError extends Error {}

async function call<T>(label: string, url: string, init: RequestInit & { headers: Record<string, string> }): Promise<T> {
  const r = await fetch(url, { ...init, headers: { accept: "application/json", ...init.headers } });
  const text = await r.text();
  let data: unknown = {};
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = { raw: text.slice(0, 200) };
  }
  if (!r.ok) {
    const d = data as { errorText?: string; title?: string; detail?: string; message?: string; errors?: { message?: string; code?: string }[] };
    const msg = d.errorText || d.detail || d.title || d.message || d.errors?.[0]?.message || d.errors?.[0]?.code || "";
    if (r.status === 401 || r.status === 403) throw new MpError(`${label}: token noto‘g‘ri yoki ruxsat yetarli emas (HTTP ${r.status})`);
    if (r.status === 429) throw new MpError(`${label}: so‘rovlar limiti — birozdan keyin qayta urinib ko‘ring`);
    throw new MpError(`${label}: HTTP ${r.status}${msg ? ` — ${String(msg).slice(0, 200)}` : ""}`);
  }
  return data as T;
}

const json = (body: unknown) => ({ "content-type": "application/json", body: JSON.stringify(body) });

/* ---------------- Uzum ---------------- */

const UZ = "https://api-seller.uzum.uz/api/seller-openapi";
const uzH = (c: Creds) => ({ Authorization: c.token });

interface UzSku { skuId: number; barcode?: string | number; skuTitle?: string; price?: number }
interface UzProduct { productId: number; title?: string; skuList?: UzSku[] }

async function uzumProducts(c: Creds) {
  const all: UzProduct[] = [];
  for (let page = 0; page < 20; page++) {
    const d = await call<{ productList?: UzProduct[]; totalProductsAmount?: number }>("Uzum", `${UZ}/v1/product/shop/${c.shopId}?page=${page}&size=100`, { headers: uzH(c) });
    const list = d.productList ?? [];
    all.push(...list);
    if (list.length < 100) break;
  }
  return all;
}

/* ---------------- Wildberries ---------------- */

const wbH = (c: Creds) => ({ Authorization: c.token });

interface WbCard { nmID: number; vendorCode: string; photos?: unknown[]; sizes?: { chrtID: number; skus?: string[] }[] }

async function wbCards(c: Creds, search?: string) {
  const out: WbCard[] = [];
  let cursor: Record<string, unknown> = { limit: 100 };
  for (let i = 0; i < 20; i++) {
    const d = await call<{ cards?: WbCard[]; cursor?: { updatedAt?: string; nmID?: number; total?: number } }>("Wildberries", "https://content-api.wildberries.ru/content/v2/get/cards/list", {
      method: "POST",
      headers: wbH(c),
      ...json({ settings: { cursor, filter: { withPhoto: -1, ...(search ? { textSearch: search } : {}) } } }),
    });
    out.push(...(d.cards ?? []));
    if (!d.cursor || (d.cursor.total ?? 0) < 100) break;
    cursor = { limit: 100, updatedAt: d.cursor.updatedAt, nmID: d.cursor.nmID };
  }
  return out;
}

export async function wbSubjects(c: Creds, q: string) {
  const d = await call<{ data?: { subjectID: number; subjectName: string; parentName: string }[] }>(
    "Wildberries",
    `https://content-api.wildberries.ru/content/v2/object/all?name=${encodeURIComponent(q)}&limit=30`,
    { headers: wbH(c) },
  );
  return (d.data ?? []).map((x) => ({ id: x.subjectID, name: x.subjectName, parent: x.parentName }));
}

/* ---------------- Yandex Market ---------------- */

const YM = "https://api.partner.market.yandex.ru";
const ymH = (c: Creds) => ({ "Api-Key": c.token });

interface YmResult { status?: string; result?: { rejectedOffers?: { offerId: string; errors?: { code: string; message?: string }[] }[] } }

/* ---------------- verify ---------------- */

export async function verifyMarketplace(ch: MpId, c: Creds): Promise<{ meta: Record<string, string>; creds: Creds }> {
  if (!c.token) throw new MpError("API tokenni kiriting");
  if (c.token.length < 10) throw new MpError("API token juda qisqa — kabinetdan to‘liq nusxa olib qo‘ying");
  switch (ch) {
    case "uzum": {
      const shops = await call<{ id: number; name: string }[]>("Uzum", `${UZ}/v1/shops`, { headers: uzH(c) });
      if (!Array.isArray(shops) || !shops.length) throw new MpError("Uzum: bu token bilan do‘kon topilmadi");
      const shop = (c.shopId && shops.find((s) => String(s.id) === c.shopId.trim())) || shops[0];
      if (c.shopId && String(shop.id) !== c.shopId.trim()) throw new MpError(`Uzum: ${c.shopId} ID li do‘kon topilmadi`);
      return { creds: { token: c.token, shopId: String(shop.id) }, meta: { account: shop.name, target: `do‘kon #${shop.id}${shops.length > 1 ? ` (jami ${shops.length})` : ""}` } };
    }
    case "wildberries": {
      const info = await call<{ name?: string; tradeMark?: string }>("Wildberries", "https://common-api.wildberries.ru/api/v1/seller-info", { headers: wbH(c) });
      const whs = await call<{ id: number; name: string; isDeleting?: boolean }[]>("Wildberries", "https://marketplace-api.wildberries.ru/api/v3/warehouses", { headers: wbH(c) }).catch(() => []);
      const wh = (c.warehouseId && whs.find((w) => String(w.id) === c.warehouseId.trim())) || whs.find((w) => !w.isDeleting);
      return {
        creds: { token: c.token, warehouseId: wh ? String(wh.id) : "" },
        meta: { account: info.tradeMark || info.name || "WB sotuvchi", target: wh ? `ombor: ${wh.name}` : "FBS ombor yo‘q — qoldiq yuborilmaydi" },
      };
    }
    case "yandex": {
      const d = await call<{ campaigns?: { id: number; domain?: string; business?: { id: number; name?: string }; apiAvailability?: string }[] }>("Yandex Market", `${YM}/v2/campaigns`, { headers: ymH(c) });
      const list = d.campaigns ?? [];
      const camp = (c.campaignId && list.find((x) => String(x.id) === c.campaignId.trim())) || list[0];
      if (!camp?.business) throw new MpError("Yandex Market: bu token bilan do‘kon (kampaniya) topilmadi");
      const currency = (c.currency || "UZS").toUpperCase() === "RUR" ? "RUR" : "UZS";
      return {
        creds: { token: c.token, campaignId: String(camp.id), businessId: String(camp.business.id), currency },
        meta: { account: camp.business.name || camp.domain || `Kabinet ${camp.business.id}`, target: `${camp.domain || `kampaniya #${camp.id}`} · ${currency}` },
      };
    }
  }
}

/* ---------------- publish (create/update listings) ---------------- */

export async function publishMarketplace(ch: MpId, c: Creds, items: MpItem[]): Promise<MpResult[]> {
  switch (ch) {
    case "uzum":
      return syncMarketplace(ch, c, items, "publish");
    case "wildberries": {
      const results: MpResult[] = [];
      const existing = new Map((await wbCards(c)).map((x) => [x.vendorCode, x]));
      const fresh: MpItem[] = [];
      for (const it of items) {
        if (existing.has(it.sku)) continue; // already on WB — update via sync below
        const subject = Number(it.attrs.subjectID || it.attrs["WB predmet ID"] || 0);
        if (!subject) {
          results.push({ productId: it.productId, ok: false, status: "error", detail: "WB predmeti (kategoriya) tanlanmagan — mahsulot kartasi → Kanallar → Wildberries" });
          continue;
        }
        fresh.push(it);
      }
      if (fresh.length) {
        const groups = new Map<number, MpItem[]>();
        for (const it of fresh) {
          const s = Number(it.attrs.subjectID || it.attrs["WB predmet ID"]);
          groups.set(s, [...(groups.get(s) ?? []), it]);
        }
        const body = [...groups.entries()].flatMap(([subjectID, list]) =>
          list.map((it) => ({
            subjectID,
            variants: [
              {
                vendorCode: it.sku,
                title: it.name.slice(0, 60),
                description: it.description.slice(0, 5000),
                brand: it.brand,
                sizes: [{ price: Math.round(it.price), ...(it.barcode ? { skus: [it.barcode] } : {}) }],
              },
            ],
          })),
        );
        try {
          await call("Wildberries", "https://content-api.wildberries.ru/content/v2/cards/upload", { method: "POST", headers: wbH(c), ...json(body) });
          fresh.forEach((it) =>
            results.push({ productId: it.productId, ok: true, status: "publishing", detail: "Karta yuborildi. WB 30 daqiqagacha qayta ishlaydi — keyin “Sinxronlash” rasm, narx va qoldiqni yuklaydi" }),
          );
        } catch (e) {
          fresh.forEach((it) => results.push({ productId: it.productId, ok: false, status: "error", detail: (e as Error).message }));
        }
      }
      const update = items.filter((it) => existing.has(it.sku));
      if (update.length) results.push(...(await syncMarketplace(ch, c, update, "publish")));
      return results;
    }
    case "yandex": {
      const body = {
        offerMappings: items.map((it) => ({
          offer: {
            offerId: it.sku,
            name: it.name,
            ...(it.attrs.category ? { category: it.attrs.category } : {}),
            ...(Number(it.attrs.marketCategoryId) ? { marketCategoryId: Number(it.attrs.marketCategoryId) } : {}),
            vendor: it.brand || undefined,
            description: it.description || undefined,
            ...(it.barcode ? { barcodes: [it.barcode] } : {}),
            ...(it.images.length ? { pictures: it.images.slice(0, 10) } : {}),
            basicPrice: { value: Math.round(it.price), currencyId: c.currency || "UZS" },
          },
        })),
      };
      const d = await call<{ status?: string; results?: { offerId: string; errors?: { message: string }[]; warnings?: { message: string }[] }[] }>(
        "Yandex Market",
        `${YM}/v2/businesses/${c.businessId}/offer-mappings/update`,
        { method: "POST", headers: ymH(c), ...json(body) },
      );
      const byId = new Map((d.results ?? []).map((r) => [r.offerId, r]));
      const res: MpResult[] = items.map((it) => {
        const r = byId.get(it.sku);
        if (r?.errors?.length) return { productId: it.productId, ok: false, status: "error" as const, detail: r.errors.map((e) => e.message).join("; ").slice(0, 300) };
        return { productId: it.productId, ok: true, status: "published" as const, detail: r?.warnings?.length ? `Qabul qilindi, eslatma: ${r.warnings[0].message}` : "Katalogga qo‘shildi" };
      });
      const okItems = items.filter((it) => !byId.get(it.sku)?.errors?.length);
      if (okItems.length) await ymStocks(c, okItems).catch(() => undefined);
      return res;
    }
  }
}

async function ymStocks(c: Creds, items: MpItem[]) {
  const d = await call<YmResult>("Yandex Market", `${YM}/v4/businesses/${c.businessId}/offers/stocks/update`, {
    method: "POST",
    headers: ymH(c),
    ...json({ offers: items.map((it) => ({ offerId: it.sku, campaignId: Number(c.campaignId), count: Math.max(0, it.stock) })) }),
  });
  return new Map((d.result?.rejectedOffers ?? []).map((r) => [r.offerId, r.errors?.map((e) => e.message || e.code).join("; ") || "rad etildi"]));
}

/* ---------------- sync price + stock ---------------- */

export async function syncMarketplace(ch: MpId, c: Creds, items: MpItem[], why: "publish" | "sync" = "sync"): Promise<MpResult[]> {
  switch (ch) {
    case "uzum": {
      const products = await uzumProducts(c);
      const byBarcode = new Map<string, { productId: number; sku: UzSku }>();
      for (const p of products) for (const s of p.skuList ?? []) if (s.barcode) byBarcode.set(String(s.barcode), { productId: p.productId, sku: s });
      const results: MpResult[] = [];
      const found: { it: MpItem; m: { productId: number; sku: UzSku } }[] = [];
      for (const it of items) {
        const m = it.barcode ? byBarcode.get(it.barcode) : undefined;
        if (!m)
          results.push({
            productId: it.productId,
            ok: false,
            status: "error",
            detail: it.barcode
              ? `Uzum kabinetida ${it.barcode} shtrix-kodli SKU topilmadi. Uzum Open API kartochka yaratmaydi — kartani seller.uzum.uz’da yarating, so‘ng qayta sinxronlang`
              : "Shtrix-kod yo‘q — Uzum’da SKU shtrix-kod orqali topiladi",
          });
        else found.push({ it, m });
      }
      const stocks = found.map(({ it }) => ({ barcode: it.barcode, amount: Math.max(0, it.stock) }));
      let stockErr = "";
      if (stocks.length) await call("Uzum", `${UZ}/v2/fbs/sku/stocks`, { method: "POST", headers: uzH(c), ...json({ skuAmountList: stocks }) }).catch((e) => (stockErr = (e as Error).message));
      for (const { it, m } of found) {
        try {
          const price = Math.round(it.price);
          await call("Uzum", `${UZ}/v1/product/${c.shopId}/sendPriceData`, {
            method: "POST",
            headers: uzH(c),
            ...json({ productId: m.productId, skuList: [{ skuId: m.sku.skuId, fullPrice: price, sellPrice: price }] }),
          });
          results.push({ productId: it.productId, ok: !stockErr, status: stockErr ? "error" : "published", detail: stockErr ? `Narx yangilandi, qoldiq xatosi: ${stockErr}` : `Narx ${price} va FBS qoldiq ${it.stock} yangilandi (SKU ${m.sku.skuId})` });
        } catch (e) {
          results.push({ productId: it.productId, ok: false, status: "error", detail: (e as Error).message });
        }
      }
      return results;
    }
    case "wildberries": {
      const cards = await wbCards(c);
      const byCode = new Map(cards.map((x) => [x.vendorCode, x]));
      const results: MpResult[] = [];
      const ready: { it: MpItem; card: WbCard }[] = [];
      for (const it of items) {
        const card = byCode.get(it.sku);
        if (!card) results.push({ productId: it.productId, ok: false, status: why === "publish" ? "error" : "publishing", detail: "WB’da karta hali paydo bo‘lmadi (moderatsiya yoki xato). WB kabinetidagi “xatoli kartalar” ro‘yxatini tekshiring" });
        else ready.push({ it, card });
      }
      if (!ready.length) return results;
      const errs = new Map<string, string>();
      // photos for cards that have none
      for (const { it, card } of ready.slice(0, 20)) {
        if (!(card.photos?.length) && it.images.length)
          await call("Wildberries", "https://content-api.wildberries.ru/content/v3/media/save", { method: "POST", headers: wbH(c), ...json({ nmId: card.nmID, data: it.images.slice(0, 10) }) }).catch((e) => errs.set(it.productId, `rasm: ${(e as Error).message}`));
      }
      await call("Wildberries", "https://discounts-prices-api.wildberries.ru/api/v2/upload/task", {
        method: "POST",
        headers: wbH(c),
        ...json({ data: ready.map(({ it, card }) => ({ nmID: card.nmID, price: Math.round(it.price), discount: 0 })) }),
      }).catch((e) => ready.forEach(({ it }) => errs.set(it.productId, `narx: ${(e as Error).message}`)));
      if (c.warehouseId) {
        const stocks = ready.flatMap(({ it, card }) => (card.sizes ?? []).slice(0, 1).map((s) => ({ chrtId: s.chrtID, amount: Math.max(0, it.stock) })));
        if (stocks.length)
          await call("Wildberries", `https://marketplace-api.wildberries.ru/api/v3/stocks/${c.warehouseId}`, { method: "PUT", headers: wbH(c), ...json({ stocks }) }).catch((e) =>
            ready.forEach(({ it }) => errs.set(it.productId, `qoldiq: ${(e as Error).message}`)),
          );
      }
      for (const { it, card } of ready) {
        const e = errs.get(it.productId);
        results.push({ productId: it.productId, ok: !e, status: e ? "error" : "published", detail: e ?? `nmID ${card.nmID}: narx ${Math.round(it.price)}${c.warehouseId ? `, qoldiq ${it.stock}` : ""} yangilandi` });
      }
      return results;
    }
    case "yandex": {
      const d = await call<YmResult>("Yandex Market", `${YM}/v3/businesses/${c.businessId}/offer-prices/update`, {
        method: "POST",
        headers: ymH(c),
        ...json({ offers: items.map((it) => ({ offerId: it.sku, price: { value: Math.round(it.price), currencyId: c.currency || "UZS" } })) }),
      });
      const priceErr = new Map((d.result?.rejectedOffers ?? []).map((r) => [r.offerId, r.errors?.map((e) => e.message || e.code).join("; ") || "rad etildi"]));
      const stockErr = await ymStocks(c, items).catch((e) => new Map(items.map((it) => [it.sku, (e as Error).message])));
      return items.map((it) => {
        const e = priceErr.get(it.sku) || stockErr.get(it.sku);
        return { productId: it.productId, ok: !e, status: e ? "error" : "published", detail: e ? String(e).slice(0, 300) : `Narx ${Math.round(it.price)} ${c.currency || "UZS"} va qoldiq ${it.stock} yangilandi` };
      });
    }
  }
}

/* ---------------- orders (for analytics + central stock) ---------------- */

export async function fetchOrders(ch: MpId, c: Creds, sinceIso: string): Promise<MpOrder[]> {
  const since = new Date(sinceIso);
  const nowD = new Date();
  switch (ch) {
    case "wildberries": {
      const rows = await call<{ srid: string; date: string; supplierArticle: string; barcode: string; subject?: string; priceWithDisc: number; isCancel: boolean }[]>(
        "Wildberries",
        `https://statistics-api.wildberries.ru/api/v1/supplier/orders?dateFrom=${encodeURIComponent(since.toISOString().slice(0, 19))}`,
        { headers: wbH(c) },
      );
      return (rows ?? []).map((r) => ({ externalId: `wb:${r.srid}`, date: r.date, sku: r.supplierArticle, barcode: r.barcode, title: r.subject, qty: 1, total: Math.round(r.priceWithDisc || 0), cancelled: !!r.isCancel }));
    }
    case "yandex": {
      const out: MpOrder[] = [];
      let token = "";
      for (let i = 0; i < 10; i++) {
        const d = await call<{
          result?: {
            orders?: { id: number; creationDate: string; status: string; items?: { shopSku?: string; offerName?: string; count?: number; prices?: { type?: string; total?: number; costPerItem?: number }[] }[] }[];
            paging?: { nextPageToken?: string };
          };
        }>("Yandex Market", `${YM}/v2/campaigns/${c.campaignId}/stats/orders?limit=200${token ? `&page_token=${encodeURIComponent(token)}` : ""}`, {
          method: "POST",
          headers: ymH(c),
          ...json({ dateFrom: since.toISOString().slice(0, 10), dateTo: nowD.toISOString().slice(0, 10) }),
        });
        for (const o of d.result?.orders ?? []) {
          (o.items ?? []).forEach((it, idx) => {
            const buyer = it.prices?.find((p) => p.type === "BUYER") ?? it.prices?.[0];
            out.push({
              externalId: `ym:${o.id}:${idx}`,
              date: o.creationDate,
              sku: it.shopSku,
              title: it.offerName,
              qty: it.count ?? 1,
              total: Math.round(buyer?.total ?? (buyer?.costPerItem ?? 0) * (it.count ?? 1)),
              cancelled: /^CANCELLED/.test(o.status),
            });
          });
        }
        token = d.result?.paging?.nextPageToken ?? "";
        if (!token) break;
      }
      return out;
    }
    case "uzum": {
      const products = await uzumProducts(c);
      const skuBarcode = new Map<number, string>();
      for (const p of products) for (const s of p.skuList ?? []) if (s.barcode) skuBarcode.set(s.skuId, String(s.barcode));
      const out: MpOrder[] = [];
      for (let page = 0; page < 10; page++) {
        const d = await call<{ orderItems?: { id: number; orderId: number; skuId?: number; skuTitle?: string; productTitle?: string; sellPrice?: number; amount?: number; status?: string; date?: number | string; cancelled?: number }[] }>(
          "Uzum",
          `${UZ}/v1/finance/orders?shopIds=${c.shopId}&dateFrom=${since.getTime()}&dateTo=${nowD.getTime()}&page=${page}&size=500&group=false`,
          { headers: uzH(c) },
        );
        const rows = d.orderItems ?? [];
        for (const r of rows) {
          const qty = Math.max(1, Number(r.amount) || 1);
          const date = typeof r.date === "number" ? new Date(r.date).toISOString() : r.date ? new Date(r.date).toISOString() : nowD.toISOString();
          out.push({
            externalId: `uz:${r.orderId}:${r.id}`,
            date,
            barcode: r.skuId ? skuBarcode.get(r.skuId) : undefined,
            title: r.productTitle || r.skuTitle,
            qty,
            total: Math.round((Number(r.sellPrice) || 0) * qty),
            cancelled: r.status === "CANCELED",
          });
        }
        if (rows.length < 500) break;
      }
      return out;
    }
  }
}

export { MpError };
