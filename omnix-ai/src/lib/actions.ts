import { useCallback } from "react";
import { REAL_API, channelPrice, useStore } from "./store";
import { useToast } from "../components/ui";
import { generate, type ContentKind } from "./ai";
import { api } from "./api";
import type { Channel, ChannelId, Order, Product, State } from "./types";
import { nowIso, uid } from "./utils";

const NAMES = ["Dilnoza R.", "Aziz K.", "Malika T.", "Jasur N.", "Shahnoza A.", "Bekzod M.", "Nilufar S.", "Sardor U."];

export { REAL_API };

export function makeRandomOrder(state: State, channel?: ChannelId): Order | null {
  const chans = state.channels.filter((c) => c.connected && c.mode !== "planned").map((c) => c.id);
  const ch = channel ?? chans[Math.floor(Math.random() * chans.length)];
  const inStock = state.products.filter((p) => p.stock > 0);
  if (!ch || !inStock.length) return null;
  const p = inStock[Math.floor(Math.random() * inStock.length)];
  const qty = Math.min(p.stock, 1 + Math.floor(Math.random() * 2));
  const number = Math.max(1000, ...state.orders.map((o) => o.number)) + 1;
  return {
    id: uid("o"),
    number,
    date: nowIso(),
    channel: ch,
    customer: NAMES[Math.floor(Math.random() * NAMES.length)],
    phone: "+998 90 000 00 00",
    items: [{ productId: p.id, qty, price: p.price }],
    status: "new",
  };
}

/** Whether a channel is connected: in cloud mode real-API channels use server-side credentials. */
export function useIsConnected() {
  const { mode, cloud } = useStore();
  return useCallback(
    (ch: Channel) => (mode === "cloud" && REAL_API.includes(ch.id) ? !!cloud?.connections.some((c) => c.channel === ch.id) : ch.connected),
    [mode, cloud],
  );
}

const CAPTION_KIND: Record<string, ContentKind> = { telegram: "telegram", instagram: "instagram", facebook: "instagram", website: "marketplace" };

function captionFor(p: Product, channel: ChannelId, lang: State["settings"]["defaultLang"], price: number) {
  const kind = CAPTION_KIND[channel] ?? "marketplace";
  return p.content[`${kind}_${lang}`] ?? p.content[`${kind}_uz`] ?? generate(kind, { ...p, price }, { tone: "neutral", lang, includePrice: true, shopHandle: "" }).text;
}

/**
 * Publishing flow.
 * Demo: API channels are simulated. Cloud: telegram/website/facebook/instagram go through the server;
 * assisted channels produce a manual package; planned channels only export.
 */
export function usePublish() {
  const { state, dispatch, mode } = useStore();
  const isConnected = useIsConnected();
  const toast = useToast();
  return useCallback(
    async (products: Product[], channelId: ChannelId, opts: { approve?: boolean } = {}) => {
      const ch = state.channels.find((c) => c.id === channelId)!;
      if (ch.mode === "planned") {
        toast(`${ch.name}: integratsiya rejalashtirilgan — hamkor ruxsati kerak. Eksport faylidan foydalaning.`, "warning");
        return;
      }
      if (!isConnected(ch)) {
        toast(`${ch.name} ulanmagan. Avval “Kanallar” bo‘limida ulang.`, "warning");
        return;
      }
      const valid: Product[] = [];
      for (const p of products) {
        const missing: string[] = [];
        if (!p.name) missing.push("nom");
        if (!p.price) missing.push("narx");
        if (channelId === "uzum" && !p.barcode) missing.push("shtrix-kod");
        if (channelId === "instagram" && mode === "cloud" && !p.images.some((i) => i.startsWith("/api/images/"))) missing.push("rasm");
        if (missing.length) dispatch({ type: "listing/set", id: p.id, channel: channelId, patch: { status: "error", detail: `Yetishmaydi: ${missing.join(", ")}` } });
        else valid.push(p);
      }
      const errors = products.length - valid.length;
      if (errors) toast(`${errors} ta mahsulotda majburiy maydon yetishmaydi (nom, narx, shtrix-kod yoki rasm)`, "warning");
      if (!valid.length) return;

      if (ch.mode === "assisted") {
        valid.forEach((p) => dispatch({ type: "listing/set", id: p.id, channel: channelId, patch: { status: "manual", detail: "Qo‘lda joylash paketi tayyor" } }));
        toast(`${ch.name}: ${valid.length} ta mahsulot uchun qo‘lda joylash paketi tayyor — “Eksport paketi” tugmasi orqali yuklab oling`, "info");
        return;
      }
      if (opts.approve) {
        valid.forEach((p) => dispatch({ type: "listing/set", id: p.id, channel: channelId, patch: { status: "ready" } }));
        toast(`${ch.name}: ${valid.length} ta mahsulot tasdiqlash navbatiga qo‘yildi`, "info");
        return;
      }
      valid.forEach((p) => dispatch({ type: "listing/set", id: p.id, channel: channelId, patch: { status: "publishing", detail: "" } }));

      if (mode !== "cloud") {
        for (const p of valid) {
          const delay = 700 + Math.random() * 900;
          setTimeout(() => dispatch({ type: "listing/set", id: p.id, channel: channelId, patch: { status: "published", detail: "Demo simulyatsiya" } }), delay);
        }
        toast(`${ch.name}: ${valid.length} ta mahsulot yuborilmoqda (demo simulyatsiya)`, "success");
        dispatch({ type: "log", text: `${ch.name}: ${valid.length} ta mahsulot joylashtirishga yuborildi (demo)`, kind: "info" });
        return;
      }

      let ok = 0;
      let firstErr = "";
      for (let i = 0; i < valid.length; i += 10) {
        const batch = valid.slice(i, i + 10);
        const items = batch.map((p) => {
          const price = channelPrice(p, ch);
          const image = p.images.find((x) => x.startsWith("/api/images/")) ?? p.images.find((x) => x.startsWith("data:"));
          return {
            productId: p.id,
            name: p.name,
            sku: p.sku,
            price,
            caption: captionFor(p, channelId, state.settings.defaultLang, price),
            image,
            product: { id: p.id, sku: p.sku, name: p.name, brand: p.brand, category: p.category, barcode: p.barcode, price, stock: p.listings[channelId]?.allocated ?? p.stock, description: p.description, attributes: p.attributes },
          };
        });
        try {
          const r = await api<{ results: { productId: string; ok: boolean; detail: string }[] }>("/api/publish", { body: { channel: channelId, items } });
          for (const res of r.results) {
            if (res.ok) ok++;
            else firstErr ||= res.detail;
            dispatch({ type: "listing/set", id: res.productId, channel: channelId, patch: { status: res.ok ? "published" : "error", detail: res.detail } });
          }
        } catch (e) {
          const msg = e instanceof Error ? e.message : "Tarmoq xatosi";
          firstErr ||= msg;
          batch.forEach((p) => dispatch({ type: "listing/set", id: p.id, channel: channelId, patch: { status: "error", detail: msg } }));
        }
      }
      if (ok) toast(`${ch.name}: ${ok} ta mahsulot muvaffaqiyatli joylandi`, "success");
      if (ok < valid.length) toast(`${ch.name}: ${valid.length - ok} ta mahsulot joylanmadi — ${firstErr}`, "warning");
      dispatch({ type: "log", text: `${ch.name}: ${ok}/${valid.length} ta mahsulot joylandi`, kind: ok === valid.length ? "success" : "warning" });
    },
    [state.channels, state.settings.defaultLang, dispatch, toast, mode, isConnected],
  );
}
