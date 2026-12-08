import { useCallback } from "react";
import { useStore } from "./store";
import { useToast } from "../components/ui";
import type { ChannelId, Order, Product, State } from "./types";
import { nowIso, uid } from "./utils";

const NAMES = ["Dilnoza R.", "Aziz K.", "Malika T.", "Jasur N.", "Shahnoza A.", "Bekzod M.", "Nilufar S.", "Sardor U."];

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

/** Joylashtirish oqimi: API kanallari — simulyatsiya qilingan API chaqiruv; yordamchi — qo‘lda joylash paketi. */
export function usePublish() {
  const { state, dispatch } = useStore();
  const toast = useToast();
  return useCallback(
    (products: Product[], channelId: ChannelId, opts: { approve?: boolean } = {}) => {
      const ch = state.channels.find((c) => c.id === channelId)!;
      if (ch.mode === "planned") {
        toast(`${ch.name}: integratsiya rejalashtirilgan — hamkor ruxsati kerak. Eksport faylidan foydalaning.`, "warning");
        return;
      }
      if (!ch.connected) {
        toast(`${ch.name} ulanmagan. Avval “Kanallar” bo‘limida ulang.`, "warning");
        return;
      }
      let errors = 0;
      for (const p of products) {
        const missing: string[] = [];
        if (!p.name) missing.push("nom");
        if (!p.price) missing.push("narx");
        if (channelId === "uzum" && !p.barcode) missing.push("shtrix-kod");
        if (missing.length) {
          errors++;
          dispatch({ type: "listing/set", id: p.id, channel: channelId, patch: { status: "error" } });
          continue;
        }
        if (ch.mode === "assisted") {
          dispatch({ type: "listing/set", id: p.id, channel: channelId, patch: { status: "manual" } });
          continue;
        }
        if (opts.approve) {
          dispatch({ type: "listing/set", id: p.id, channel: channelId, patch: { status: "ready" } });
          continue;
        }
        dispatch({ type: "listing/set", id: p.id, channel: channelId, patch: { status: "publishing" } });
        const delay = 700 + Math.random() * 900;
        setTimeout(() => dispatch({ type: "listing/set", id: p.id, channel: channelId, patch: { status: "published" } }), delay);
      }
      const ok = products.length - errors;
      if (ch.mode === "assisted") toast(`${ch.name}: ${ok} ta mahsulot uchun qo‘lda joylash paketi tayyor`, "info");
      else if (opts.approve) toast(`${ch.name}: ${ok} ta mahsulot tasdiqlash navbatiga qo‘yildi`, "info");
      else toast(`${ch.name}: ${ok} ta mahsulot API orqali yuborilmoqda (demo simulyatsiya)`, "success");
      if (errors) toast(`${errors} ta mahsulotda majburiy maydon yetishmaydi (masalan, shtrix-kod)`, "warning");
      dispatch({ type: "log", text: `${ch.name}: ${ok} ta mahsulot joylashtirish jarayoniga yuborildi`, kind: "info" });
    },
    [state.channels, dispatch, toast],
  );
}
