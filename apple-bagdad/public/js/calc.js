// Muddatli to'lov hisob-kitobi — do'kon (frontend) va server bir xil funksiyadan foydalanadi.
export const DEFAULT_PLANS = { 3: 15, 6: 25, 9: 30, 12: 38 };

/** plans: {"3":15,...} -> [{months:3,pct:15},...] tartiblangan */
export function planList(plans) {
  return Object.entries(plans || DEFAULT_PLANS)
    .map(([m, p]) => ({ months: Number(m), pct: Number(p) }))
    .filter((x) => x.months > 0 && x.pct >= 0)
    .sort((a, b) => a.months - b.months);
}

/** Boshlang'ich to'lov chegaralari (USD) */
export function downLimits(price, s = {}) {
  const minPct = Number(s.min_down_pct ?? 0);
  const maxPct = Number(s.max_down_pct ?? 90);
  return {
    min: Math.ceil((price * minPct) / 100),
    max: Math.floor((price * maxPct) / 100),
  };
}

/**
 * price — telefon narxi, down — boshlang'ich to'lov, months — muddat, pct — ustama foizi
 * Qolgan summaga ustama qo'shiladi va oylarga teng bo'linadi (oylik butun dollarga yaxlitlanadi).
 */
export function calcInstallment(price, down, months, pct) {
  price = Math.max(0, Math.round(Number(price) || 0));
  down = Math.min(price, Math.max(0, Math.round(Number(down) || 0)));
  const rest = price - down;
  const monthly = rest > 0 ? Math.ceil((rest * (1 + pct / 100)) / months) : 0;
  const restTotal = monthly * months;
  return {
    price,
    down,
    rest,
    months,
    pct,
    monthly,
    markup: restTotal - rest,
    restTotal,
    total: down + restTotal,
  };
}

/** Katalog kartochkasi uchun: "oyiga $X dan" (boshlang'ichsiz, eng uzun muddat) */
export function fromMonthly(price, plans, s = {}) {
  const list = planList(plans);
  if (!list.length) return null;
  const longest = list[list.length - 1];
  const { min } = downLimits(price, s);
  return calcInstallment(price, min, longest.months, longest.pct).monthly;
}

export const usd = (n) => Math.round(Number(n) || 0) + "$";
export const som = (n, rate) =>
  rate > 0 ? Math.round(((Number(n) || 0) * rate) / 1000) * 1000 : 0;
export const fmtSom = (n) => Math.round(n).toLocaleString("en-US").replace(/,/g, " ") + " so‘m";

/** Nasiya hamkorlari: har birining o'z muddat/foizlari bor */
export const HAMROH_PLANS = { 1: 6, 3: 15, 6: 28, 9: 35, 12: 42 };
export const PROVIDERS = {
  birzum: { name: "Birzum nasiya", logo: "/brand/birzum.png?v=1" },
  hamroh: { name: "Hamroh nasiya", logo: "/brand/hamroh.png?v=1" },
};
export const provKey = (v) => (v === "hamroh" ? "hamroh" : "birzum");
export const provPlans = (s, prov) => {
  if (provKey(prov) === "hamroh") {
    const p = s?.plans_hamroh;
    return p && typeof p === "object" && Object.keys(p).length ? p : HAMROH_PLANS;
  }
  return s?.plans;
};
