import type { ChannelId, Order, Product, State } from "./types";
import { orderTotal } from "./store";

export const DAY = 864e5;

export function ordersInRange(orders: Order[], fromDaysAgo: number, toDaysAgo = 0) {
  const now = Date.now();
  const from = now - fromDaysAgo * DAY;
  const to = now - toDaysAgo * DAY;
  return orders.filter((o) => {
    const t = new Date(o.date).getTime();
    return t >= from && t < to && o.status !== "cancelled";
  });
}

export function revenue(orders: Order[]) {
  return orders.reduce((s, o) => s + orderTotal(o), 0);
}

export function profit(orders: Order[], products: Product[]) {
  const cost = new Map(products.map((p) => [p.id, p.cost]));
  return orders.reduce((s, o) => s + o.items.reduce((a, it) => a + it.qty * (it.price - (cost.get(it.productId) ?? it.price * 0.6)), 0), 0);
}

export function cogs(orders: Order[], products: Product[]) {
  const cost = new Map(products.map((p) => [p.id, p.cost]));
  return orders.reduce((s, o) => s + o.items.reduce((a, it) => a + it.qty * (cost.get(it.productId) ?? it.price * 0.6), 0), 0);
}

export function dailySeries(orders: Order[], days: number) {
  const labels: string[] = [];
  const rev: number[] = [];
  const cnt: number[] = [];
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  for (let i = days - 1; i >= 0; i--) {
    const d0 = start.getTime() - i * DAY;
    const d1 = d0 + DAY;
    const day = orders.filter((o) => {
      const t = new Date(o.date).getTime();
      return t >= d0 && t < d1 && o.status !== "cancelled";
    });
    const d = new Date(d0);
    labels.push(`${String(d.getDate()).padStart(2, "0")}.${String(d.getMonth() + 1).padStart(2, "0")}`);
    rev.push(revenue(day));
    cnt.push(day.length);
  }
  return { labels, rev, cnt };
}

export function weeklyCounts(orders: Order[], weeks: number) {
  const labels: string[] = [];
  const values: number[] = [];
  for (let w = weeks - 1; w >= 0; w--) {
    values.push(ordersInRange(orders, (w + 1) * 7, w * 7).length);
    labels.push(w === 0 ? "Shu hafta" : `-${w} h`);
  }
  return { labels, values };
}

export function byChannel(orders: Order[], state: State) {
  const map = new Map<ChannelId, number>();
  for (const o of orders) map.set(o.channel, (map.get(o.channel) ?? 0) + orderTotal(o));
  return state.channels
    .map((c) => ({ id: c.id, name: c.name, value: map.get(c.id) ?? 0 }))
    .filter((x) => x.value > 0)
    .sort((a, b) => b.value - a.value);
}

export function topProducts(orders: Order[], products: Product[], n = 5) {
  const qty = new Map<string, { qty: number; rev: number }>();
  for (const o of orders)
    for (const it of o.items) {
      const v = qty.get(it.productId) ?? { qty: 0, rev: 0 };
      v.qty += it.qty;
      v.rev += it.qty * it.price;
      qty.set(it.productId, v);
    }
  return products
    .map((p) => ({ p, ...(qty.get(p.id) ?? { qty: 0, rev: 0 }) }))
    .map((x) => ({ ...x, profit: x.rev - x.qty * x.p.cost }))
    .sort((a, b) => b.rev - a.rev)
    .slice(0, n);
}

export function pctChange(a: number, b: number) {
  if (!b) return 0;
  return ((a - b) / b) * 100;
}
