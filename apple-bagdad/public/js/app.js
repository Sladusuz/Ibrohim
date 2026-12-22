// APPLE BAGDAD — Telegram Mini App do'koni
import { calcInstallment, planList, downLimits, fromMonthly, usd, som, fmtSom, PROVIDERS, provKey, provPlans } from "./calc.js";
import { ic, APPLE } from "./icons.js";
import { T, TV, LANG, setLang } from "./i18n.js";

const tg = window.Telegram?.WebApp;
/* Telegram ichida "tel:" havolasi ishlamaydi — raqamni tashqi brauzerda ochib, qo'ng'iroq oynasini chaqiramiz */
function callNumber(n) {
  const num = String(n || "").replace(/[^\d+]/g, "");
  if (!num) return;
  if (tg?.openLink) tg.openLink(`${location.origin}/api/call?n=${encodeURIComponent(num)}`, { try_instant_view: false });
  else location.href = `tel:${num}`;
}
document.addEventListener("click", (e) => {
  const a = e.target.closest?.('a[href^="tel:"]');
  if (!a || !tg?.openLink) return;
  e.preventDefault();
  callNumber(a.getAttribute("href").slice(4));
}, true);

// Kanal tugmasidan (t.me/bot?startapp=p_ID) ochilganda — qaysi telefon ekanini darhol eslab qolamiz
const START_PARAM = tg?.initDataUnsafe?.start_param ||
  (/[#?&]tgWebAppStartParam=([\w-]+)/.exec(location.href) || [])[1] ||
  (/(?:^|&)start_param=([\w-]+)/.exec(decodeURIComponent(tg?.initData || "")) || [])[1] || "";
const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const haptic = (t = "light") => { try { tg?.HapticFeedback?.impactOccurred(t); } catch {} };
const notifyH = (t = "success") => { try { tg?.HapticFeedback?.notificationOccurred(t); } catch {} };
const initData = () => tg?.initData || "";
const STAR = '<svg viewBox="0 0 24 24"><path d="m12 3.5 2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8L3.5 9.7l5.9-.9L12 3.5Z"/></svg>';

const st = {
  data: null,
  me: null,
  tab: "home",
  tile: "all",
  q: "",
  sort: "new",
  f: { cat: "all", mem: "", cond: "", price: "", bat: false },
  favs: new Set(JSON.parse(localStorage.getItem("ab_favs") || "[]")),
  product: null,
  sub: null, // "tradein" | "favs"
  pay: { type: "installment", term: 12, down: 0, prov: "birzum" },
  k: { pid: null, price: 1000, term: 12, down: 0, prov: "birzum" },
  orders: null,
  tradein: { cond: "Ideal", box: "Bor" },
};
const saveFavs = () => localStorage.setItem("ab_favs", JSON.stringify([...st.favs]));
const S = () => st.data?.settings || {};
const products = () => st.data?.products || [];
const byId = (id) => products().find((p) => p.id === Number(id));
const catName = (id) => st.data?.categories.find((c) => c.id === id)?.name || "";
const plans = (prov) => planList(provPlans(S(), prov));

async function api(path, opts = {}) {
  const r = await fetch("/api" + path, { ...opts, headers: { "content-type": "application/json", "x-init-data": initData(), "x-lang": LANG, ...(opts.headers || {}) } });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(j.error || T("Xatolik yuz berdi")), { code: j.code });
  return j;
}
let toastT;
function toast(msg, err = false) {
  const el = $("#toast");
  el.textContent = msg;
  el.className = "toast on" + (err ? " err" : "");
  clearTimeout(toastT);
  toastT = setTimeout(() => (el.className = "toast"), 2600);
  if (err) notifyH("error");
}
const openTg = (u) => (tg?.openTelegramLink ? tg.openTelegramLink(u) : window.open(u, "_blank"));

/* ---------- Helpers ---------- */
const batt = (p) => parseInt(p.specs?.["Batareya"]) || null;
const battCls = (b) => (b >= 80 ? "hi" : "mid");
const isNew = (p) => p.is_new || p.cond === "Yangi";
// "Yangi" belgisi — kanalga yaqinda (3 kun ichida) joylangan tovar (holati emas)
const FRESH_MS = 3 * 864e5;
const isFresh = (p) => Number(p.created_at) > 0 && Date.now() - Number(p.created_at) < FRESH_MS;
const img = (p, i = 0) => p.images?.[i] || "";
const somLine = (n) => (S().usd_rate > 0 ? `≈ ${fmtSom(som(n, S().usd_rate))}` : "");
function imgTag(src, alt) {
  if (!src) return `<div class="noimg">${ic("image")}</div>`;
  return `<img class="lz" src="${esc(src)}" alt="${esc(alt)}" loading="lazy" decoding="async" onload="this.classList.remove('lz')" onerror="this.style.display='none'">`;
}

const boldTxt = (t) => String(t || "").replace(/[A-Za-z0-9]/g, (c) => { const k = c.charCodeAt(0); return String.fromCodePoint(k >= 97 ? 0x1d41a + k - 97 : k >= 65 ? 0x1d400 + k - 65 : 0x1d7ce + k - 48); });
function card(p, i = 0) {
  const b = batt(p);
  const mo = fromMonthly(p.price, S().plans, S());
  const tag = isFresh(p) ? `<span class="tag-c new">${STAR}${T("Yangi")}</span>` : p.hit ? `<span class="tag-c new">${STAR}${T("Hit")}</span>` : "";
  const meta = [p.mem ? `<span class="m">${ic("chip", "xs")}${esc(p.mem)}</span>` : (catName(p.category_id) ? `<span class="m">${esc(TV(catName(p.category_id)))}</span>` : ""),
    b ? `<span class="m bt ${battCls(b)}">${ic("battery", "xs")}${b}%</span>` : ""].join("");
  return `<article class="card" data-act="open" data-id="${p.id}" style="animation-delay:${Math.min(i, 10) * 35}ms">
    <div class="ph">${imgTag(img(p), p.name)}${tag}
      <button class="fav-btn ${st.favs.has(p.id) ? "on" : ""}" data-act="fav" data-id="${p.id}" aria-label="${T("Sevimli")}">${ic("heart", "s")}</button>
    </div>
    <div class="cb">
      <div class="nm">${esc(p.name)}</div>
      ${meta ? `<div class="meta">${meta}</div>` : ""}
      <div class="pr"><div class="pv">${p.old_price ? `<s class="num">${usd(p.old_price)}</s>` : ""}<b class="num">${usd(p.price)}</b></div><span class="add">${ic("arrow", "xs")}</span></div>
      ${mo ? `<div class="mo">${ic("card", "xs")}<span>${T("oyiga {x} dan", { x: `<b class="num">${usd(mo)}</b>` })}</span></div>` : ""}
    </div>
  </article>`;
}
const grid = (list) => (list.length ? `<div class="grid">${list.map(card).join("")}</div>` : emptyBox("search", T("Hech narsa topilmadi"), T("Boshqa so‘z bilan qidiring yoki sotuvchiga yozing — kerakli modelni topib beramiz."), `<button class="btn ghost" data-act="seller">${ic("send", "s")}${T("Sotuvchiga yozish")}</button>`));
const emptyBox = (i, h, p, btn = "") => `<div class="empty"><div class="ic">${ic(i)}</div><h3>${h}</h3><p>${p}</p>${btn}</div>`;

function sorted(list) {
  if (st.sort === "cheap") return [...list].sort((a, b) => a.price - b.price);
  if (st.sort === "exp") return [...list].sort((a, b) => b.price - a.price);
  if (st.sort === "bat") return [...list].sort((a, b) => (batt(b) ?? 101) - (batt(a) ?? 101));
  return list;
}
const matchQ = (p, q) => [p.name, p.mem, p.color, p.cond, catName(p.category_id)].join(" ").toLowerCase().includes(q.toLowerCase());
const sortBox = () => `<label class="sort">${ic("sort", "s")}<span>${T({ new: "Avval yangilari", cheap: "Arzonroq", exp: "Qimmatroq", bat: "Batareya" }[st.sort])}</span>${ic("down", "xs")}
  <select id="sort" aria-label="${T("Saralash")}">${[["new", "Avval yangilari"], ["cheap", "Avval arzonlari"], ["exp", "Avval qimmatlari"], ["bat", "Batareya bo‘yicha"]].map(([k, l]) => `<option value="${k}" ${st.sort === k ? "selected" : ""}>${T(l)}</option>`).join("")}</select></label>`;
const searchBox = (ph = "Telefon qidirish…") => `<label class="search">${ic("search")}<input id="q" type="search" placeholder="${T(ph)}" value="${esc(st.q)}" autocomplete="off" enterkeyhint="search">${st.q ? `<button class="clr" data-act="q-clear" aria-label="${T("Tozalash")}">${ic("close", "s")}</button>` : ""}</label>`;

/* ---------- Asosiy ---------- */
const withImg = () => products().filter((p) => p.images?.length);
function banners() {
  const s = S();
  const fresh = withImg().slice(0, 3);
  const slides = [];
  // 1) Vitrina: so'nggi kelgan telefonlar — katta rasm
  for (const [i, p] of fresh.entries()) {
    const b = batt(p), mo = fromMonthly(p.price, s.plans, s);
    slides.push(`<div class="banner show" data-act="open" data-id="${p.id}">
      <img class="bg" src="${esc(img(p))}" alt="" ${i ? 'loading="lazy"' : 'fetchpriority="high"'}>
      <div class="shade"></div>
      <div class="top-tag"><span class="tag">${ic("spark", "xs")}${T(i === 0 ? "Yangi keldi" : "Vitrinada")}</span></div>
      <div class="bt">
        <h2>${esc(p.name)}</h2>
        <div class="spec">${[p.mem, b ? T("{b}% batareya", { b }) : "", TV(p.cond)].filter(Boolean).map((x) => `<span>${esc(x)}</span>`).join("")}</div>
        <div class="buy"><div><b class="num">${usd(p.price)}</b>${mo ? `<small class="num">${T("yoki oyiga {x} dan", { x: usd(mo) })}</small>` : ""}</div><span class="go">${T("Ko‘rish")} <i>${ic("arrow", "xs")}</i></span></div>
      </div></div>`);
  }
  // 2) Muddatli to'lov — foizlarsiz, misol bilan
  const ex = fresh[0] || products()[0];
  const exMo = ex ? fromMonthly(ex.price, s.plans, s) : 0;
  slides.push(`<div class="banner pay">
    <div class="l"><span class="tag">${ic("card", "xs")}${T("Muddatli to‘lov")}</span>
      <h2>${T("Bugun oling —<br>keyin bo‘lib to‘lang")}</h2>
      <p>${T("Boshlang‘ich to‘lovsiz ham mumkin. Oylik to‘lovni bir daqiqada hisoblang.")}</p>
      <button class="go" data-act="tab" data-id="calc">${T("Hisoblash")} <i>${ic("arrow", "xs")}</i></button></div>
    ${ex && exMo ? `<div class="r"><div class="mock">
      <div class="mh"><img src="${esc(img(ex))}" alt=""><div><b>${esc(ex.name)}</b><small>${esc(ex.mem || "")}</small></div></div>
      <small>${T("Oylik to‘lov")}</small><div class="mv num">${usd(exMo)}</div>
      <div class="mbar"><i></i><i></i><i></i><i></i><i class="o"></i><i class="o"></i></div>
      <div class="mok">${ic("check", "xs")}${T("Tasdiqlandi")}</div></div></div>` : ""}
  </div>`);
  // 2b) Nasiya hamkorlari — logotip va foizlar
  for (const [k, v] of Object.entries(PROVIDERS)) {
    slides.push(`<div class="banner prov">
      <div class="pvtop"><span class="pl"><img src="${v.logo}" alt="${v.name}"></span></div>
      <h2>${T("{n} bilan muddatli to‘lov", { n: v.name })}</h2>
      <div class="pchips">${plans(k).map((x) => `<span><b>${T("{n} oy", { n: x.months })}</b><em>${x.pct}%</em></span>`).join("")}</div>
      <button class="go" data-act="prov-go" data-id="${k}">${T("Hisoblash")} <i>${ic("arrow", "xs")}</i></button>
    </div>`);
  }
  // 3) Trade-in
  slides.push(`<div class="banner trade">
    <div class="l"><span class="tag">${ic("swap", "xs")}Trade-in</span>
      <h2>${T("Eskisini topshiring, yangisini oling")}</h2>
      <p>${T("Telefoningizni bepul baholaymiz — qiymati yangi telefon narxidan ayriladi.")}</p>
      <button class="go" data-act="sub" data-id="tradein">${T("Baholatish")} <i>${ic("arrow", "xs")}</i></button></div>
    <div class="r"><div class="phones"><div class="pp old">${ic("phone")}</div><div class="swp">${ic("swap", "s")}</div><div class="pp new">${APPLE}</div></div></div>
  </div>`);
  return `<div class="banners"><div class="btrack" id="btrack">${slides.join("")}</div><div class="bdots" id="bdots">${slides.map((_, i) => `<i class="${i ? "" : "on"}"></i>`).join("")}</div></div>`;
}

const trust = () => `<div class="trust-strip">
  <div>${ic("shield", "s")}<span><b>IMEI</b>${T("rasmiy")}</span></div>
  <div>${ic("check", "s")}<span><b>${T("Kafolat")}</b>${T("tekshirilgan")}</span></div>
  <div>${ic("swap", "s")}<span><b>Trade-in</b>${T("bepul baho")}</span></div>
</div>`;

function tiles() {
  const cats = st.data.categories;
  const cnt = (id) => products().filter((p) => p.category_id === id).length;
  const mark = {
    iphone: () => APPLE,
    samsung: () => `<span class="wm samsung">S</span>`,
    honor: () => `<span class="wm honor">H</span>`,
    xiaomi: () => `<span class="wm">mi</span>`,
    aksessuarlar: () => ic("box"),
  };
  const b = (id, icon, label, n, extra = "") => `<button class="bub ${String(st.tile) === String(id) ? "on" : ""} ${extra}" data-act="tile" data-id="${id}"><span class="bi">${icon}${n != null ? `<em>${n}</em>` : ""}</span><span class="bl">${label}</span></button>`;
  const t = [b("all", ic("grid"), T("Hammasi"), null)];
  for (const c of cats) {
    const n = cnt(c.id);
    if (!n) continue;
    const k = c.name.toLowerCase();
    t.push(b(c.id, mark[k] ? mark[k]() : `<span class="wm">${esc(c.name[0])}</span>`, esc(TV(c.name)), n, k));
  }
  if (products().some(isNew)) t.push(b("new", ic("star"), T("Yangi"), null, "newb"));
  return `<div class="sec-h small"><h2>${T("Brendlar")}</h2></div><div class="bubs">${t.join("")}</div>`;
}

function budgets() {
  const all = products();
  const rows = [["0-300", "300$ gacha", "Hamyonbop"], ["300-600", "300–600$", "Eng ko‘p tanlanadi"], ["600-0", "600$ dan", "Flagmanlar"]]
    .map(([k, l, d]) => { const [a, b] = k.split("-").map(Number); return [k, l, d, all.filter((p) => p.price >= a && (!b || p.price < b)).length]; })
    .filter((r) => r[3]);
  if (rows.length < 2) return "";
  return `<div class="sec-h small"><h2>${T("Byudjetingiz bo‘yicha")}</h2></div>
    <div class="budgets">${rows.map(([k, l, d, n], i) => `<button class="bud b${i}" data-act="budget" data-id="${k}"><small>${T(d)}</small><b class="num">${T(l)}</b><span>${T("{n} ta telefon", { n })} ${ic("chev", "xs")}</span></button>`).join("")}</div>`;
}

function freshRail() {
  const list = withImg().slice(0, 10);
  if (list.length < 3) return "";
  return `<div class="sec-h small"><h2>${T("Yangi kelganlar")}</h2><button class="more" data-act="tab" data-id="catalog">${T("Barchasi")} ${ic("chev", "xs")}</button></div>
    <div class="rail">${list.map((p) => `<button class="rc" data-act="open" data-id="${p.id}"><div class="rph">${imgTag(img(p), p.name)}${isNew(p) ? `<span class="nb">${T("Yangi")}</span>` : ""}</div><b>${esc(p.name)}</b><span class="num">${usd(p.price)}${p.mem ? ` · ${esc(p.mem)}` : ""}</span></button>`).join("")}</div>`;
}

function homeList() {
  let list = products();
  if (st.tile === "new") list = list.filter(isNew);
  else if (st.tile !== "all") list = list.filter((p) => p.category_id === Number(st.tile));
  if (st.q) list = list.filter((p) => matchQ(p, st.q));
  return sorted(list);
}
function viewHome() {
  const list = homeList();
  const title = st.q ? T("“{q}” bo‘yicha", { q: esc(st.q) }) : st.tile === "all" ? T("Barcha telefonlar") : st.tile === "new" ? T("Yangi telefonlar") : esc(TV(catName(Number(st.tile))));
  const s = S();
  return `${searchBox()}
    ${st.q ? "" : banners() + trust() + tiles() + (st.tile === "all" ? freshRail() + budgets() : "")}
    <div class="sec-h" id="all-h"><div><h2>${title}</h2><div class="sub">${T("{n} ta mahsulot", { n: list.length })}</div></div>${sortBox()}</div>
    ${grid(list)}
    <div class="foot2">
      <img src="/brand/logo-navy.png?v=4" alt="${esc(s.shop_name)}">
      <p>${esc(T(s.tagline || ""))}</p>
      ${s.address ? `<div class="fa">${ic("pin", "s")}<span>${esc(s.address)}</span></div>` : ""}
      <div class="fb"><button data-act="call">${ic("phone", "s")}${T("Qo‘ng‘iroq")}</button><button data-act="channel">${ic("megaphone", "s")}${T("Kanal")}</button></div>
    </div>`;
}

/* ---------- Katalog ---------- */
function catalogList(f = st.f) {
  let list = products();
  if (f.cat !== "all") list = list.filter((p) => p.category_id === Number(f.cat));
  if (f.mem) list = list.filter((p) => (p.mem || "").includes(f.mem));
  if (f.cond) list = list.filter((p) => (f.cond === "Yangi" ? isNew(p) : (p.cond || "").toLowerCase() === f.cond.toLowerCase()));
  if (f.price) {
    const [a, b] = f.price.split("-").map(Number);
    list = list.filter((p) => p.price >= a && (!b || p.price < b));
  }
  if (f.bat) list = list.filter((p) => (batt(p) || (isNew(p) ? 100 : 0)) >= 90);
  if (st.q) list = list.filter((p) => matchQ(p, st.q));
  return sorted(list);
}
const PRICES = [["0-300", "300$ gacha"], ["300-600", "300–600$"], ["600-1000", "600–1000$"], ["1000-0", "1000$ dan yuqori"]];
const filterCount = (f) => [f.mem, f.cond, f.price, f.bat].filter(Boolean).length;
function filterOpts() {
  const all = products();
  const mems = [...new Set(all.map((p) => (/(\d+\s?(GB|TB))/i.exec(p.mem || "") || [])[1]).filter(Boolean).map((m) => m.replace(/\s/, " ")))].sort((a, b) => parseInt(a) * (/TB/i.test(a) ? 1024 : 1) - parseInt(b) * (/TB/i.test(b) ? 1024 : 1));
  const conds = ["Yangi", ...new Set(all.map((p) => p.cond).filter((c) => c && c !== "Yangi" && c.length < 14))];
  return { mems, conds };
}
function viewCatalog() {
  const f = st.f;
  const all = products();
  const list = catalogList();
  const n = filterCount(f);
  const brandChip = (v, l, c) => `<button class="bchip ${String(f.cat) === String(v) ? "on" : ""}" data-act="f" data-k="cat" data-id="${esc(v)}">${l}${c != null ? `<span>${c}</span>` : ""}</button>`;
  const tags = [
    f.mem && [f.mem, "mem"],
    f.price && [T(PRICES.find((x) => x[0] === f.price)?.[1] || "") || T("${x} dan yuqori", { x: f.price.split("-")[0] }), "price"],
    f.cond && [TV(f.cond), "cond"],
    f.bat && [T("Batareya 90%+"), "bat"],
  ].filter(Boolean);
  return `<div class="page-h"><h1>${T("Katalog")}</h1></div>
    <div class="srow">${searchBox("Model, xotira yoki rang…")}
      <button class="fbtn ${n ? "on" : ""}" data-act="fopen" aria-label="${T("Filtr")}">${ic("sliders", "s")}${n ? `<span class="fb">${n}</span>` : ""}</button></div>
    <div class="bchips">${brandChip("all", T("Hammasi"), all.length)}${st.data.categories.filter((c) => all.some((p) => p.category_id === c.id)).map((c) => brandChip(c.id, esc(TV(c.name)), all.filter((p) => p.category_id === c.id).length)).join("")}</div>
    ${tags.length ? `<div class="ftags">${tags.map(([l, k]) => `<button data-act="funset" data-id="${k}">${esc(l)}${ic("close", "xs")}</button>`).join("")}<button class="clr" data-act="freset">${T("Tozalash")}</button></div>` : ""}
    <div class="sec-h"><div><h2>${T("{n} ta topildi", { n: list.length })}</h2><div class="sub">${T(n || f.cat !== "all" || st.q ? "Filtr qo‘llangan" : "Barcha mahsulotlar")}</div></div>${sortBox()}</div>
    ${grid(list)}`;
}
function filterSheetHTML() {
  const d = st.fd;
  const { mems, conds } = filterOpts();
  const opt = (k, v, l) => `<button class="fopt ${d[k] === v ? "on" : ""}" data-act="fd" data-k="${k}" data-id="${esc(v)}">${l}</button>`;
  const cnt = catalogList(d).length;
  return `<div class="fsh">
    <div class="fsh-h"><h2>${T("Filtr")}</h2>${filterCount(d) ? `<button class="reset" data-act="fd-reset">${T("Tozalash")}</button>` : ""}</div>
    ${mems.length ? `<div class="fsec"><h4>${ic("chip", "xs")}${T("Xotira")}</h4><div class="fopts c4">${mems.map((m) => opt("mem", m, m)).join("")}</div></div>` : ""}
    <div class="fsec"><h4>${ic("card", "xs")}${T("Narx")}</h4><div class="fopts c2">${PRICES.map(([v, l]) => opt("price", v, T(l))).join("")}</div></div>
    <div class="fsec"><h4>${ic("star", "xs")}${T("Holati")}</h4><div class="fopts c3">${conds.map((c) => opt("cond", c, esc(TV(c)))).join("")}</div></div>
    <div class="fsec"><div class="frow"><div>${ic("battery", "s")}<span><b>${T("Batareya 90% va yuqori")}</b><small>${T("Faqat sog‘lom batareyali telefonlar")}</small></span></div><button class="sw ${d.bat ? "on" : ""}" data-act="fd-bat" aria-label="Batareya 90%+"></button></div></div>
    <div class="fsh-f"><button class="btn primary block" data-act="fapply" ${cnt ? "" : "disabled"}>${cnt ? T("{n} ta mahsulotni ko‘rsatish", { n: cnt }) : T("Mos mahsulot yo‘q")}</button></div>
  </div>`;
}
const renderFilterSheet = () => { const sh = $("#sheet"); if (sh) sh.innerHTML = `<div class="grab"></div>` + filterSheetHTML(); };

/* ---------- Kalkulyator ---------- */
const provSwitch = (pay, scope) => `<div class="lbl" style="margin-top:0"><span>${T("Nasiya hamkori")}</span></div>
    <div class="provs">${Object.entries(PROVIDERS).map(([k, v]) => `<button class="prov ${provKey(pay.prov) === k ? "on" : ""}" data-act="prov" data-scope="${scope}" data-id="${k}"><span class="pl"><img src="${v.logo}" alt=""></span><b>${v.name}</b></button>`).join("")}</div>`;
function calcBlock(price, pay, scope) {
  const pl = plans(pay.prov);
  const lim = downLimits(price, S());
  const plan = pl.find((x) => x.months === pay.term) || pl[pl.length - 1];
  if (!plan) return "";
  const c = calcInstallment(price, pay.down, plan.months, plan.pct);
  const pct = price ? Math.round((c.down / price) * 100) : 0;
  const quick = [0].map((q) => Math.round((price * q) / 100)).filter((v, i, a) => v >= lim.min && v <= lim.max && a.indexOf(v) === i);
  const now = new Date();
  const sched = Array.from({ length: plan.months }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() + i + 1, Math.min(now.getDate(), 28));
    return `<div><span>${T("{n}-oy", { n: i + 1 })} · ${d.toLocaleDateString("ru-RU")}</span><b class="num">${usd(c.monthly)}</b></div>`;
  }).join("");
  return `${provSwitch(pay, scope)}<div class="lbl" style="margin-top:4px"><span>${T("Muddatni tanlang")}</span><span>${T("Oylik to‘lov")}</span></div>
    <div class="terms">${pl.map((x) => `<button class="term ${x.months === plan.months ? "on" : ""}" data-act="term" data-scope="${scope}" data-id="${x.months}"><b>${T("{n} oy", { n: x.months })}</b><em class="num" data-c="tm" data-m="${x.months}" data-p="${x.pct}">${usd(calcInstallment(price, pay.down, x.months, x.pct).monthly)}</em></button>`).join("")}</div>
    <div class="lbl"><span>${T("Boshlang‘ich to‘lov")}</span><span class="num">${lim.min > 0 ? T("kamida {x}", { x: usd(lim.min) }) : T("ixtiyoriy")}</span></div>
    <div class="down-in"><label class="money"><input class="num" data-down="${scope}" type="text" inputmode="numeric" value="${c.down}" autocomplete="off"><span>$</span></label><div class="pctbox num" data-c="pct">${pct}%</div></div>
    <input type="range" data-range="${scope}" data-price="${price}" data-plan="${plan.months}:${plan.pct}" min="${lim.min}" max="${lim.max}" step="${price > 3000 ? 10 : 5}" value="${c.down}" style="--v:${lim.max > lim.min ? ((c.down - lim.min) / (lim.max - lim.min)) * 100 : 0}%">
    ${quick.length ? `<div class="quick">${quick.map((v) => `<button class="${v === c.down ? "on" : ""}" data-act="down" data-scope="${scope}" data-id="${v}">${v === 0 ? T("Boshlang‘ichsiz") : Math.round((v / price) * 100) + "%"}</button>`).join("")}</div>` : ""}
    <div class="summary">
      <div class="head"><small>${T("Oylik to‘lov")}</small><div class="mo num"><span data-c="monthly">${usd(c.monthly)}</span> <i>× ${T("{n} oy", { n: c.months })}</i></div>${somLine(c.monthly) ? `<div class="mo-som num" data-c="som">${somLine(c.monthly)} ${T("/ oy")}</div>` : ""}</div>
      <div class="rows">
        <div class="r"><span>${T("Telefon narxi")}</span><b class="num">${usd(c.price)}</b></div>
        <div class="r"><span>${T("Boshlang‘ich to‘lov")}</span><b class="num" data-c="down">${usd(c.down)}</b></div>
        <div class="r"><span>${T("Qolgan summa")}</span><b class="num" data-c="rest">${usd(c.rest)}</b></div>
        <div class="r tot"><span>${T("Jami to‘lov")}</span><b class="num" data-c="total">${usd(c.total)}</b></div>
      </div>
      ${c.rest > 0 ? `<details class="sched"><summary>${T("To‘lov jadvali")} ${ic("down", "s")}</summary><div class="sched-list">${c.down ? `<div><span>${T("Bugun · boshlang‘ich")}</span><b class="num">${usd(c.down)}</b></div>` : ""}${sched}</div></details>` : ""}
    </div>
    ${S().docs ? `<p class="fineprint">${esc(S().docs)}</p>` : ""}`;
}
function viewCalc() {
  const k = st.k;
  const p = k.pid ? byId(k.pid) : null;
  const price = p ? p.price : k.price;
  return `<div class="page-h"><h1>${T("Kalkulyator")}</h1><p>${T("Telefonni tanlang yoki narxni kiriting — oylik to‘lovni darhol ko‘rasiz.")}</p></div>
    <div class="sec-h" style="margin-top:16px"><h2 style="font-size:17px">${T("1. Telefonni tanlang")}</h2></div>
    <div class="kpick" id="kpick">
      <button class="kp custom ${!p ? "on" : ""}" data-act="kpick" data-id=""><div class="ic">${ic("edit", "s")}</div>${T("Narxni o‘zim kiritaman")}</button>
      ${products().map((x) => `<button class="kp ${p?.id === x.id ? "on" : ""}" data-act="kpick" data-id="${x.id}">${x.images[0] ? `<img src="${esc(x.images[0])}" alt="" loading="lazy">` : `<div class="ph0">${ic("image")}</div>`}<b>${esc(x.name)}</b><span class="num">${usd(x.price)}</span></button>`).join("")}
    </div>
    <div class="card2">
      <h3>${ic("calc", "s")}${T("2. To‘lovni hisoblang")}</h3>
      ${p ? `<div class="mini" style="margin-bottom:6px"><img src="${esc(img(p))}" alt=""><div><div class="t">${esc(p.name)}</div><div class="s num">${esc(p.mem || "")} · ${usd(p.price)}</div></div></div>`
        : `<div class="field" style="margin:0 0 16px"><label>${T("Telefon narxi ($)")}</label><div class="money"><input class="num" id="kprice" type="text" inputmode="numeric" value="${k.price}"><span>$</span></div></div>`}
      <div id="calc-k">${calcBlock(price, k, "k")}</div>
      ${p ? `<button class="btn primary block" style="margin-top:16px" data-act="k-order">${ic("bag", "s")}${T("Shu telefonga buyurtma berish")}</button>` : `<button class="btn ghost block" style="margin-top:16px" data-act="seller">${ic("send", "s")}${T("Sotuvchiga yozish")}</button>`}
    </div>`;
}

/* ---------- Buyurtmalar ---------- */
const STATUS = { new: "Ko‘rib chiqilmoqda", confirmed: "Tasdiqlandi", done: "Topshirildi", cancelled: "Bekor qilindi" };
function profileHead() {
  const u = tg?.initDataUnsafe?.user;
  const name = st.me?.name || (u ? [u.first_name, u.last_name].filter(Boolean).join(" ") : T("Mehmon"));
  const ava = u?.photo_url ? `<img src="${esc(u.photo_url)}" alt="">` : `<span>${esc((name[0] || "A").toUpperCase())}</span>`;
  const dark = theme() === "dark";
  const favN = st.favs.size;
  return `<div class="page-h"><h1>${T("Profil")}</h1></div>
  <div class="prof">
    <div class="prof-u"><div class="ava">${ava}</div><div><b>${esc(name)}</b><small class="num">${st.me ? esc(st.me.phone_view) : u?.username ? "@" + esc(u.username) : T("Xush kelibsiz!")}</small></div>${st.me ? `<span class="vbadge">${ic("check", "xs")}</span>` : ""}</div>
    ${st.me ? "" : `<div class="reg-cta"><div><b>${T("Ro‘yxatdan o‘ting")}</b><small>${T("Buyurtma berish uchun ism va telefon raqamingiz kerak.")}</small></div><button class="btn primary" data-act="reg">${T("Ro‘yxatdan o‘tish")}</button></div>`}
    <div class="prof-list">
      ${st.me ? `<button class="prow" data-act="reg-edit"><div class="pi">${ic("edit", "s")}</div><span>${T("Ma’lumotlarim")}</span>${ic("arrow", "xs")}</button>` : ""}
      <div class="prow"><div class="pi">${ic("globe", "s")}</div><span>${T("Til")}</span><div class="lang-seg"><button class="${LANG === "uz" ? "on" : ""}" data-act="lang" data-id="uz">O‘zbekcha</button><button class="${LANG === "ru" ? "on" : ""}" data-act="lang" data-id="ru">Русский</button></div></div>
      <button class="prow" data-act="theme"><div class="pi">${dark ? MOON : SUN}</div><span>${T("Tungi rejim")}</span><i class="sw ${dark ? "on" : ""}"></i></button>
      <button class="prow" data-act="sub" data-id="favs"><div class="pi">${ic("heart", "s")}</div><span>${T("Sevimlilar")}</span>${favN ? `<em class="num">${favN}</em>` : ""}${ic("arrow", "xs")}</button>
      <button class="prow" data-act="tab" data-id="contacts"><div class="pi">${ic("chat", "s")}</div><span>${T("Aloqa")}</span>${ic("arrow", "xs")}</button>
    </div>
  </div>`;
}
function viewOrders() {
  const head = profileHead() + `<div class="sec-h prof-sec"><h2>${T("Buyurtmalarim")}</h2><p>${T("Holati o‘zgarganda Telegram orqali xabar olasiz.")}</p></div>`;
  if (!tg?.initData) return head + emptyBox("bag", T("Telegram orqali oching"), T("Buyurtmalar tarixi faqat Telegram ichida ko‘rinadi."));
  if (!st.orders) {
    loadOrders();
    return head + `<div class="olist">${'<div class="sk" style="height:140px"></div>'.repeat(3)}</div>`;
  }
  if (!st.orders.length) return head + emptyBox("bag", T("Hali buyurtma yo‘q"), T("Yoqqan telefoningizni tanlang — naqd yoki muddatli to‘lovga."), `<button class="btn primary" data-act="tab" data-id="home">${T("Telefonlarni ko‘rish")}</button>`);
  const step = { new: 1, confirmed: 2, done: 3, cancelled: 0 };
  return head + `<div class="olist">${st.orders.map((o, i) => {
    const it = o.items?.[0];
    const isTi = o.kind === "tradein";
    return `<div class="ocard" style="animation-delay:${i * 40}ms">
      <div class="top-r"><span>#${o.id} · ${new Date(o.created_at).toLocaleDateString("ru-RU")}</span><span class="pill ${o.status}">${T(STATUS[o.status] || o.status)}</span></div>
      <div class="it">${isTi ? `<div class="ph0">${ic("swap")}</div>` : `<img src="${esc(it?.img || "")}" alt="">`}
        <div><div class="t">${isTi ? "Trade-in: " + esc(o.extra?.model) : esc(it?.name)}</div>
        <div class="s num">${isTi ? (o.extra?.want ? T("Olmoqchi: {x}", { x: esc(o.extra.want) }) : T("Baholash so‘rovi")) : o.pay === "installment" ? T("{n} oy · oyiga {m} · boshl. {d}", { n: o.term, m: usd(o.monthly), d: usd(o.down || 0) }) : T("Naqd · {x}", { x: usd(o.total) })}</div></div>
      </div>
      ${o.status !== "cancelled" ? `<div class="steps">${[1, 2, 3].map((n) => `<i class="${step[o.status] >= n ? "on" : ""}"></i>`).join("")}</div><div class="steps-l"><span>${T("Qabul qilindi")}</span><span>${T("Tasdiqlandi")}</span><span>${T("Topshirildi")}</span></div>` : ""}
    </div>`;
  }).join("")}</div>`;
}
async function loadOrders() {
  try { st.orders = (await api("/orders/mine")).orders; } catch { st.orders = []; }
  if (st.tab === "orders") render();
}

/* ---------- Aloqa ---------- */
function viewContacts() {
  const s = S();
  const rows = [];
  if (s.phone) rows.push(`<a class="li" href="tel:${esc(s.phone)}"><div class="ic">${ic("phone", "s")}</div><div class="tx"><small>${T("Telefon")}</small><b class="num">${esc(s.phone_view || s.phone)}</b></div>${ic("chev", "s")}</a>`);
  if (s.telegram) rows.push(`<button class="li" data-act="seller"><div class="ic">${ic("send", "s")}</div><div class="tx"><small>${T("Sotuvchi bilan yozishish")}</small><b>@${esc(s.telegram)}</b></div>${ic("chev", "s")}</button>`);
  if (s.channel) rows.push(`<button class="li" data-act="channel"><div class="ic">${ic("megaphone", "s")}</div><div class="tx"><small>${T("Telegram kanal — yangi kelganlar")}</small><b>@${esc(s.channel)}</b></div>${ic("chev", "s")}</button>`);
  if (s.address) rows.push(`<button class="li" data-act="map"><div class="ic">${ic("pin", "s")}</div><div class="tx"><small>${T("Manzil")}</small><b>${esc(s.address)}</b></div>${s.map_url ? ic("chev", "s") : ""}</button>`);
  if (s.hours) rows.push(`<div class="li"><div class="ic">${ic("clock", "s")}</div><div class="tx"><small>${T("Ish vaqti")}</small><b>${esc(s.hours)}</b></div></div>`);
  return `<div class="page-h"><h1>${T("Aloqa")}</h1></div>
    <div class="contact-hero"><img src="/brand/logo-white.png?v=4" alt="${esc(s.shop_name)}"><p>${esc(T(s.tagline || ""))}</p>
      <div class="btns"><a href="tel:${esc(s.phone)}">${ic("phone", "s")}${T("Qo‘ng‘iroq")}</a><button data-act="seller">${ic("send", "s")}${T("Yozish")}</button></div></div>
    <button class="promo" data-act="sub" data-id="tradein"><div class="ic">${ic("swap")}</div><div><b>Trade-in</b><span>${T("Eski telefoningizni bepul baholaymiz")}</span></div>${ic("chev", "s")}</button>
    <div class="list">${rows.join("")}</div>
    <div class="list">
      <button class="li" data-act="sub" data-id="favs"><div class="ic">${ic("heart", "s")}</div><div class="tx"><small>${T("Saqlanganlar")}</small><b>${T("Sevimlilar ({n})", { n: st.favs.size })}</b></div>${ic("chev", "s")}</button>
      <div class="li"><div class="ic">${ic("shield", "s")}</div><div class="tx"><small>${T("Kafolat")}</small><b>${T("IMEI ro‘yxatdan o‘tgan telefonlar")}</b></div></div>
      <div class="li"><div class="ic">${ic("card", "s")}</div><div class="tx"><small>${T("Muddatli to‘lov")}</small><b>${plans().map((p) => T("{n} oy", { n: p.months })).join(" · ")}</b></div></div>
    </div>`;
}

/* ---------- Sub-pages: Trade-in, Sevimlilar ---------- */
function viewTradein() {
  const t = st.tradein;
  const opt = (k, v) => `<button type="button" class="opt ${t[k] === v ? "on" : ""}" data-act="ti-opt" data-k="${k}" data-v="${v}">${TV(v)}</button>`;
  return `<div class="banner b2" style="margin:4px 14px 0;width:auto;min-height:0"><div class="l"><span class="tag">Trade-in</span><h2>${T("Bepul baholash")}</h2><p style="margin:0">${T("So‘rov yuboring — sotuvchi tez orada narxini aytadi.")}</p></div><div class="r" style="width:90px"><div class="big-ic" style="width:78px;height:78px;border-radius:24px">${ic("swap")}</div></div></div>
    <div class="how"><div><i>1</i>${T("Telefoningiz haqida yozing")}</div><div><i>2</i>${T("Sotuvchi baholab, narx aytadi")}</div><div><i>3</i>${T("Farqini naqd yoki muddatli to‘laysiz")}</div></div>
    <form class="form" id="ti-form" autocomplete="on">
      <div class="field"><label>${T("Telefoningiz modeli *")}</label><input class="inp" name="model" placeholder="${T("Masalan: iPhone 13 Pro")}" value="${esc(t.model || "")}"></div>
      <div class="row2">
        <div class="field"><label>${T("Xotira")}</label><input class="inp" name="mem" placeholder="128 GB" value="${esc(t.mem || "")}"></div>
        <div class="field"><label>${T("Batareya %")}</label><input class="inp num" name="battery" inputmode="numeric" placeholder="85" value="${esc(t.battery || "")}"></div>
      </div>
      <div class="field"><label>${T("Holati")}</label><div class="opts">${["Ideal", "Yaxshi", "O‘rtacha", "Nosoz"].map((v) => opt("cond", v)).join("")}</div></div>
      <div class="field"><label>${T("Karobka va hujjatlar")}</label><div class="opts">${["Bor", "Yo‘q"].map((v) => opt("box", v)).join("")}</div></div>
      <div class="field"><label>${T("Qaysi telefonni olmoqchisiz?")}</label>
        <select class="inp" name="want"><option value="">${T("Hali tanlamadim")}</option>${products().map((p) => { const v = `${p.name}${p.mem ? " " + p.mem : ""} — ${usd(p.price)}`; return `<option ${t.want === v ? "selected" : ""}>${esc(v)}</option>`; }).join("")}</select></div>
      ${st.me ? `<div class="buyer"><div class="pi">${ic("user", "s")}</div><div><small>${T("Aloqa uchun")}</small><b>${esc(st.me.name)}</b><span class="num">${esc(st.me.phone_view)}</span></div><button type="button" data-act="reg-edit">${T("O‘zgartirish")}</button></div>` : `<p class="fineprint" style="text-align:left">${T("Yuborishdan oldin bir marta ro‘yxatdan o‘tasiz.")}</p>`}
      <button class="btn primary block" style="margin-top:20px" type="submit">${ic("send", "s")}${T("Baholashga yuborish")}</button>
    </form>`;
}
function viewFavs() {
  const list = products().filter((p) => st.favs.has(p.id));
  return list.length ? `<div style="height:6px"></div>${grid(list)}` : emptyBox("heart", T("Hozircha bo‘sh"), T("Telefon kartochkasidagi yurakcha tugmasini bosing."), `<button class="btn primary" data-act="sub-close">${T("Telefonlarni ko‘rish")}</button>`);
}
function openSub(name) {
  st.sub = name;
  const title = T({ tradein: "Trade-in", favs: "Sevimlilar" }[name]);
  const body = name === "tradein" ? viewTradein() : viewFavs();
  let page = $("#page");
  if (!page) { page = document.createElement("div"); page.id = "page"; page.className = "page"; document.body.appendChild(page); }
  page.innerHTML = `<div class="ptop"><button class="hbtn" data-act="sub-close" aria-label="${T("Orqaga")}">${ic("back")}</button><h3>${title}</h3><span style="width:46px"></span></div>${body}`;
  page.scrollTop = 0;
  $("#tabbar").classList.add("away");
  if (!location.hash) history.pushState({ sub: name }, "", "#" + name);
  tg?.BackButton?.show();
  haptic();
}

/* ---------- Product page ---------- */
function openProduct(id, push = true) {
  const p = byId(id);
  if (!p) return toast(T("Bu mahsulot sotuvdan olingan"), true);
  st.product = p;
  st.sub = null;
  const pv = provKey(st.pay.prov), pl = plans(pv);
  st.pay = { type: pl.length ? "installment" : "cash", term: pl.find((x) => x.months === st.pay.term)?.months || pl[pl.length - 1]?.months, down: downLimits(p.price, S()).min, prov: pv };
  if (push) history.pushState({ p: p.id }, "", "#p=" + p.id);
  renderProduct();
  $("#tabbar").classList.add("away");
  tg?.BackButton?.show();
  haptic();
}
function closePage(fromPop = false) {
  const el = $("#page");
  if (!el) return;
  el.classList.add("out");
  $("#cta")?.remove();
  setTimeout(() => el.remove(), 260);
  const had = st.product || st.sub;
  st.product = null;
  st.sub = null;
  $("#tabbar").classList.remove("away");
  tg?.BackButton?.hide();
  if (!fromPop && had && location.hash) history.back();
  render();
}
function specRows(p) {
  const rows = [];
  if (p.mem) rows.push([T("Xotira"), p.mem, "mem"]);
  if (p.color) rows.push([T("Rangi"), p.color, "Rangi"]);
  for (const [k, v] of Object.entries(p.specs || {})) if (!(k === "Rangi" && p.color) && k !== "Video") rows.push([TV(k), TV(v), k]);
  return rows;
}
const videoUrl = (p) => {
  const v = p.specs?.Video;
  return typeof v === "string" && /^https:\/\//i.test(v) ? v : "";
};
const PLAY = '<svg viewBox="0 0 24 24"><path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.6-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5Z" fill="currentColor"/></svg>';
function videoCard() {
  return `<button class="vcard" data-act="video"><span class="play">${PLAY}</span><span class="tx"><b>${T("Holatini videoda ko‘ring")}</b><small>${T("Telefonning haqiqiy holati — videoda")}</small></span>${ic("arrow", "s")}</button>`;
}
function specsHTML(p) {
  const rows = specRows(p);
  const vid = videoUrl(p);
  if (!rows.length && !vid) return "";
  let placed = false;
  const body = rows.map(([k, v, raw]) => {
    const row = `<div><span>${esc(k)}</span><b>${esc(v)}</b></div>`;
    if (vid && raw === "Holati") { placed = true; return row + videoCard(); }
    return row;
  }).join("");
  return `<div class="card2"><h3>${ic("chip", "s")}${T("Xususiyatlari")}</h3>${vid && !placed ? videoCard() : ""}<div class="specs">${body}</div></div>`;
}
function highlights(p) {
  const h = [];
  const b = batt(p);
  if (p.mem) h.push(["chip", p.mem.replace(/\s?GB/i, "GB"), T("Xotira")]);
  if (b) h.push(["battery", b + "%", T("Batareya")]);
  if (p.cond) h.push(["spark", TV(p.cond), T("Holati")]);
  const reg = p.specs?.["Region / SIM"];
  if (reg) h.push(["globe", reg.split(" ")[0], T("Region")]);
  else if (p.specs?.["Kafolat"]) h.push(["shield", p.specs["Kafolat"].split(" ").slice(0, 2).join(" "), T("Kafolat")]);
  return h.slice(0, 4);
}
function payArea(p) {
  if (st.pay.type === "cash" || !plans(st.pay.prov).length) return `<div class="cash-box"><div><small>${T("Naqd to‘lov")}</small><b class="num">${usd(p.price)}</b>${somLine(p.price) ? `<small class="num">${somLine(p.price)}</small>` : ""}</div>${ic("check")}</div>`;
  return calcBlock(p.price, st.pay, "p");
}
function ctaHTML(p) {
  const plan = plans(st.pay.prov).find((x) => x.months === st.pay.term);
  if (st.pay.type === "installment" && plan) {
    const c = calcInstallment(p.price, st.pay.down, plan.months, plan.pct);
    return `<div class="sum"><small>${T("{n} oy · boshl. {d}", { n: c.months, d: usd(c.down) })}</small><b class="num">${T("{x}/oy", { x: usd(c.monthly) })}</b></div><button class="btn primary" data-act="checkout">${ic("bag", "s")}${T("Buyurtma berish")}</button>`;
  }
  return `<div class="sum"><small>${T("Naqd to‘lov")}</small><b class="num">${usd(p.price)}</b></div><button class="btn primary" data-act="checkout">${ic("bag", "s")}${T("Buyurtma berish")}</button>`;
}
function renderProduct() {
  const p = st.product;
  const imgs = p.images?.length ? p.images : [""];
  const hl = highlights(p);
  const html = `
    <div class="ptop"><button class="hbtn" data-act="close" aria-label="${T("Orqaga")}">${ic("back")}</button>
      <div class="r"><button class="hbtn" data-act="share" aria-label="${T("Ulashish")}">${ic("share", "s")}</button><button class="hbtn ${st.favs.has(p.id) ? "fav-on" : ""}" data-act="fav" data-id="${p.id}" aria-label="${T("Sevimli")}" style="${st.favs.has(p.id) ? "color:var(--red)" : ""}">${ic("heart", "s")}</button></div></div>
    <div class="gallery"><div class="gal-track" id="gal">${imgs.map((u) => (u ? `<img src="${esc(u)}" alt="${esc(p.name)}">` : `<div class="ph" style="flex:none;width:100%"><div class="noimg">${ic("image")}</div></div>`)).join("")}</div>
      ${imgs.length > 1 ? `<div class="gal-dots">${imgs.map((_, i) => `<i class="${i ? "" : "on"}"></i>`).join("")}</div>` : ""}
      ${isFresh(p) ? `<span class="badge-new" style="left:12px;top:12px">${STAR}${T("Yangi").toUpperCase()}</span>` : ""}
      ${videoUrl(p) ? `<button class="gal-video" data-act="video">${PLAY}${T("Holati videoda")}</button>` : ""}</div>
    <div class="pinfo">
      <div class="cat">${catName(p.category_id).toLowerCase() === "iphone" ? APPLE.replace('class="i apple"', 'class="i apple" style="width:14px;height:14px;fill:currentColor;stroke:none"') : ""}${esc(TV(catName(p.category_id)))}</div>
      <h1>${esc(p.name)}</h1>
      ${p.color ? `<div class="sub">${esc(p.color)}</div>` : ""}
      <div class="pboxes">
        <div class="bx mem"><small>${T(p.mem ? "Xotira" : "Turi")}</small><b>${esc(p.mem || TV(catName(p.category_id)))}</b></div>
        <div class="bx price"><small>${T("Narxi")}${p.old_price ? ` <span class="old">${usd(p.old_price)}</span>` : ""}</small><b class="num">${usd(p.price)}</b>${somLine(p.price) ? `<div class="som num">${somLine(p.price)}</div>` : ""}</div>
      </div>
      ${hl.length ? `<div class="hl" style="grid-template-columns:repeat(${hl.length},1fr)">${hl.map(([i, b, s]) => `<div>${ic(i, "s")}<b>${esc(b)}</b><span>${esc(s)}</span></div>`).join("")}</div>` : ""}
      ${p.description ? `<div class="desc">${esc(p.description)}</div>` : ""}
    </div>
    <div class="card2"><h3>${ic("card", "s")}${T("To‘lov usuli")}</h3>
      ${plans().length ? `<div class="seg"><div class="knob ${st.pay.type === "cash" ? "r" : ""}"></div><button class="${st.pay.type === "installment" ? "on" : ""}" data-act="paytype" data-id="installment">${T("Muddatli to‘lov")}</button><button class="${st.pay.type === "cash" ? "on" : ""}" data-act="paytype" data-id="cash">${T("Naqd")}</button></div>` : ""}
      <div id="calc-p" style="margin-top:6px">${payArea(p)}</div>
    </div>
    ${specsHTML(p)}
    <div class="card2"><div class="trust">
      <div>${ic("shield", "s")}${T("IMEI ro‘yxatdan o‘tgan")}</div><div>${ic("swap", "s")}${T("Trade-in mavjud")}</div>
      <div>${ic("check", "s")}${T("Holati tekshirilgan")}</div><div>${ic("pin", "s")}${T("Do‘konda ko‘rish mumkin")}</div>
    </div></div>`;
  let page = $("#page");
  if (!page) { page = document.createElement("div"); page.id = "page"; page.className = "page"; document.body.appendChild(page); }
  page.innerHTML = html;
  page.scrollTop = 0;
  let cta = $("#cta");
  if (!cta) { cta = document.createElement("div"); cta.id = "cta"; cta.className = "cta"; document.body.appendChild(cta); }
  cta.innerHTML = ctaHTML(p);
  const gal = $("#gal");
  gal?.addEventListener("scroll", () => {
    const i = Math.round(gal.scrollLeft / gal.clientWidth);
    page.querySelectorAll(".gal-dots i").forEach((d, j) => d.classList.toggle("on", i === j));
  }, { passive: true });
}

/* ---------- Calculator state updates ---------- */
const scopeState = (scope) => (scope === "p" ? st.pay : st.k);
const scopePrice = (scope) => (scope === "p" ? st.product.price : st.k.pid ? byId(st.k.pid)?.price || st.k.price : st.k.price);
function setDown(scope, v, clamp = true) {
  const lim = downLimits(scopePrice(scope), S());
  v = Math.round(Number(String(v).replace(/\D/g, "")) || 0);
  scopeState(scope).down = clamp ? Math.max(lim.min, Math.min(lim.max, v)) : v;
}
/** Slayder/maydon o'zgarganda — blokni qayta chizmasdan faqat raqamlarni yangilash (tez, silliq) */
function patchCalc(scope) {
  const box = $(scope === "p" ? "#calc-p" : "#calc-k");
  const r = box?.querySelector("[data-range]");
  if (!r) return refreshCalc(scope);
  const price = Number(r.dataset.price), [m, pc] = r.dataset.plan.split(":").map(Number);
  const down = scopeState(scope).down;
  const c = calcInstallment(price, down, m, pc);
  const set = (k, v) => { const el = box.querySelector(`[data-c="${k}"]`); if (el && el.textContent !== v) el.textContent = v; };
  set("pct", (price ? Math.round((c.down / price) * 100) : 0) + "%");
  set("monthly", usd(c.monthly));
  set("down", usd(c.down)); set("rest", usd(c.rest)); set("markup", usd(c.markup)); set("total", usd(c.total));
  const sl = somLine(c.monthly); if (sl) set("som", sl + " / oy");
  box.querySelectorAll('[data-c="tm"]').forEach((el) => { const v = usd(calcInstallment(price, down, Number(el.dataset.m), Number(el.dataset.p)).monthly); if (el.textContent !== v) el.textContent = v; });
  const min = Number(r.min), max = Number(r.max);
  r.style.setProperty("--v", (max > min ? ((c.down - min) / (max - min)) * 100 : 0) + "%");
  if (document.activeElement !== r && Number(r.value) !== c.down) r.value = c.down;
  const di = box.querySelector(`[data-down="${scope}"]`);
  if (di && document.activeElement !== di) di.value = c.down;
  box.querySelectorAll(".quick button").forEach((b) => b.classList.toggle("on", Number(b.dataset.id) === c.down));
  if (scope === "p") { clearTimeout(st._ct); st._ct = setTimeout(() => ($("#cta").innerHTML = ctaHTML(st.product)), 60); }
}
function refreshCalc(scope) {
  const box = $(scope === "p" ? "#calc-p" : "#calc-k");
  if (!box) return;
  const focused = document.activeElement?.dataset?.down === scope;
  box.innerHTML = scope === "p" ? payArea(st.product) : calcBlock(scopePrice("k"), st.k, "k");
  if (scope === "p") $("#cta").innerHTML = ctaHTML(st.product);
  if (focused) {
    const el = box.querySelector(`[data-down="${scope}"]`);
    el.focus();
    el.setSelectionRange(el.value.length, el.value.length);
  }
}

/* ---------- Sheets / checkout ---------- */
function openSheet(html) {
  closeSheet(true);
  const bd = document.createElement("div");
  bd.className = "backdrop";
  bd.dataset.act = "sheet-close";
  const sh = document.createElement("div");
  sh.className = "sheet";
  sh.id = "sheet";
  sh.innerHTML = `<div class="grab"></div>` + html;
  document.body.append(bd, sh);
  tg?.BackButton?.show();
}
function closeSheet(instant = false) {
  const sh = $("#sheet"), bd = $(".backdrop");
  if (!sh) return;
  if (instant) return sh.remove(), bd?.remove();
  sh.classList.add("out");
  bd?.classList.add("out");
  setTimeout(() => (sh.remove(), bd?.remove()), 260);
  if (!st.product && !st.sub) tg?.BackButton?.hide();
}
function payRows(p) {
  const plan = plans(st.pay.prov).find((x) => x.months === st.pay.term);
  if (st.pay.type === "installment" && plan) {
    const c = calcInstallment(p.price, st.pay.down, plan.months, plan.pct);
    return `<div class="r"><span>${T("Hamkor")}</span><b>${PROVIDERS[provKey(st.pay.prov)].name}</b></div><div class="r"><span>${T("Muddatli to‘lov")}</span><b>${T("{n} oy", { n: c.months })}</b></div><div class="r"><span>${T("Boshlang‘ich")}</span><b class="num">${usd(c.down)}</b></div><div class="r"><span>${T("Oylik")}</span><b class="num">${usd(c.monthly)}</b></div><div class="r"><span>${T("Jami")}</span><b class="num">${usd(c.total)}</b></div>`;
  }
  return `<div class="r"><span>${T("Naqd to‘lov")}</span><b class="num">${usd(p.price)}</b></div>`;
}
/* ---------- Ro'yxatdan o'tish ---------- */
let afterReg = null;
async function loadMe() {
  if (!tg?.initData) return;
  try { st.me = (await api("/me")).me; } catch {}
  if (st.tab === "orders" && !st.product && !st.sub) render();
}
/** Ro'yxatdan o'tmagan bo'lsa — oynani ochadi va keyin `next` ni bajaradi */
function needReg(next) {
  if (st.me) return next();
  if (!tg?.initData) return toast(T("Do‘konni Telegram orqali oching"), true);
  openRegister(next);
}
function openRegister(next = null, edit = false) {
  afterReg = next;
  const u = tg?.initDataUnsafe?.user;
  const name = st.me?.name || [u?.first_name, u?.last_name].filter(Boolean).join(" ");
  const phone = st.me?.phone_view || "";
  openSheet(`<div class="reg-h"><div class="reg-ic">${ic("user")}</div><h2>${edit ? T("Ma’lumotlarim") : T("Ro‘yxatdan o‘tish")}</h2>
    <p class="lead">${edit ? T("Ism va telefon raqamingizni yangilang.") : T("Buyurtma berish uchun bir marta ro‘yxatdan o‘ting — keyingi safar hech narsa so‘ralmaydi.")}</p></div>
    <form id="reg-form" autocomplete="on">
      <div class="field"><label>${T("Ism va familiya")}</label><input class="inp" name="name" autocomplete="name" placeholder="${T("Masalan: Aziz Karimov")}" value="${esc(name)}"></div>
      <div class="field"><label>${T("Telefon raqam")}</label><input class="inp num" name="phone" type="tel" inputmode="tel" autocomplete="tel" placeholder="+998 __ ___ __ __" value="${esc(phone)}"></div>
      ${tg?.requestContact ? `<button type="button" class="btn ghost block tgc" data-act="contact" data-form="reg-form">${ic("send", "s")}${T("Telegram raqamimni ulashish")}</button>` : ""}
      <button class="btn primary block" style="margin-top:12px" type="submit">${ic("check", "s")}${edit ? T("Saqlash") : afterReg ? T("Ro‘yxatdan o‘tish va davom etish") : T("Ro‘yxatdan o‘tish")}</button>
      <p class="fineprint">${T("Ma’lumotlaringiz faqat buyurtmani rasmiylashtirish uchun ishlatiladi.")}</p>
    </form>`);
}
async function submitRegister(form) {
  const f = Object.fromEntries(new FormData(form));
  form.querySelectorAll(".inp").forEach((i) => i.classList.remove("bad"));
  if (f.name.trim().length < 2) return form.name.classList.add("bad"), toast(T("Ism va familiyangizni kiriting"), true);
  if (!phoneOk(f.phone)) return form.phone.classList.add("bad"), toast(T("Telefon raqamini to‘liq kiriting"), true);
  const btn = form.querySelector("button[type=submit]");
  btn.disabled = true;
  try {
    st.me = (await api("/me", { method: "POST", body: JSON.stringify({ name: f.name, phone: f.phone }) })).me;
    notifyH("success");
    const next = afterReg;
    afterReg = null;
    closeSheet(true);
    if (!st.product && !st.sub) render();
    if (next) next();
    else toast(T("Ma’lumotlar saqlandi ✅"));
  } catch (e) {
    btn.disabled = false;
    toast(e.message, true);
  }
}
function openCheckout() {
  const p = st.product;
  if (!st.me) return needReg(openCheckout);
  openSheet(`<h2>${T("Buyurtmani rasmiylashtirish")}</h2><p class="lead">${T("Tekshiring va tasdiqlang — sotuvchi siz bilan bog‘lanadi.")}</p>
    <div class="mini"><img src="${esc(img(p))}" alt=""><div><div class="t">${esc(p.name)}</div><div class="s">${esc([p.mem, p.color].filter(Boolean).join(" · "))}</div></div></div>
    <div class="paybox">${payRows(p)}</div>
    <form id="co-form" autocomplete="on">
      <div class="buyer"><div class="pi">${ic("user", "s")}</div><div><small>${T("Buyurtmachi")}</small><b>${esc(st.me.name)}</b><span class="num">${esc(st.me.phone_view)}</span></div><button type="button" data-act="reg-edit-co">${T("O‘zgartirish")}</button></div>
      <div class="field"><label>${T("Izoh (ixtiyoriy)")}</label><textarea class="inp" name="note" placeholder="${T("Qulay vaqt, savollar…")}"></textarea></div>
      <button class="btn primary block" style="margin-top:18px" type="submit">${ic("check", "s")}${T("Buyurtmani tasdiqlash")}</button>
      <p class="fineprint">${T("Oldindan hech qanday to‘lov talab qilinmaydi.")}</p>
    </form>`);
}
const phoneOk = (v) => String(v).replace(/\D/g, "").length >= 9;
const successHTML = (title, text, extra = "") => `<div class="success"><div class="ok"><svg class="i" viewBox="0 0 24 24"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg></div><h2>${title}</h2><p>${text}</p>${extra}`;
async function submitCheckout(form) {
  const p = st.product;
  const f = Object.fromEntries(new FormData(form));
  const btn = form.querySelector("button[type=submit]");
  btn.disabled = true;
  btn.textContent = T("Yuborilmoqda…");
  try {
    const r = await api("/orders", { method: "POST", body: JSON.stringify({ product_id: p.id, note: f.note, pay: st.pay.type === "installment" ? { type: "installment", term: st.pay.term, down: st.pay.down, prov: provKey(st.pay.prov) } : { type: "cash" } }) });
    st.orders = null;
    notifyH("success");
    $("#sheet").innerHTML = `<div class="grab"></div>` + successHTML(T("Buyurtma #{n} qabul qilindi!", { n: r.id }), T("Sotuvchi tez orada {p} raqamiga qo‘ng‘iroq qiladi.", { p: esc(st.me.phone_view) }),
      `<div class="paybox" style="text-align:left;margin-bottom:18px">${payRows(p)}</div><div class="btns"><button class="btn primary block" data-act="go-orders">${T("Buyurtmalarim")}</button><button class="btn ghost block" data-act="go-home">${T("Bosh sahifaga")}</button></div></div>`);
  } catch (e) {
    btn.disabled = false;
    btn.innerHTML = `${ic("check", "s")}${T("Buyurtmani tasdiqlash")}`;
    if (e.code === "register") { st.me = null; return openRegister(openCheckout); }
    toast(e.message, true);
  }
}
async function submitTradein(form) {
  const f = Object.fromEntries(new FormData(form));
  Object.assign(st.tradein, f);
  form.querySelectorAll(".inp").forEach((i) => i.classList.remove("bad"));
  if (!f.model.trim()) return form.model.classList.add("bad"), toast(T("Telefoningiz modelini yozing"), true);
  if (!st.me) return needReg(() => submitTradein(form));
  const btn = form.querySelector("button[type=submit]");
  btn.disabled = true;
  try {
    const r = await api("/tradein", { method: "POST", body: JSON.stringify({ ...f, cond: st.tradein.cond, box: st.tradein.box }) });
    st.tradein = { cond: "Ideal", box: "Bor" };
    st.orders = null;
    notifyH("success");
    openSheet(successHTML(T("So‘rov #{n} yuborildi!", { n: r.id }), T("Sotuvchi telefoningizni baholab, siz bilan bog‘lanadi."), `<div class="btns"><button class="btn primary block" data-act="go-home">${T("Bosh sahifaga")}</button></div></div>`));
  } catch (e) {
    btn.disabled = false;
    if (e.code === "register") { st.me = null; return openRegister(() => submitTradein(form)); }
    toast(e.message, true);
  }
}

/* ---------- Til va mavzu ---------- */
const MOON = '<svg class="i" viewBox="0 0 24 24"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z"/></svg>';
const SUN = '<svg class="i" viewBox="0 0 24 24"><circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M4.6 4.6l1.4 1.4M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4 6 18M18 6l1.4-1.4"/></svg>';
const theme = () => document.documentElement.dataset.theme || "light";
function applyTheme(t, save = false) {
  document.documentElement.dataset.theme = t;
  if (save) localStorage.setItem("ab_theme", t);
  const dark = t === "dark";
  const bg = dark ? "#060b16" : "#eef2f7";
  try {
    tg?.setHeaderColor?.(bg);
    tg?.setBackgroundColor?.(bg);
    tg?.setBottomBarColor?.(dark ? "#0c1422" : "#ffffff");
  } catch {}
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", bg);
}
function renderHeader() {
  applyTheme(theme());
}

/* ---------- Render ---------- */
const TABS = [["home", "home", "Asosiy"], ["catalog", "grid", "Katalog"], ["calc", "calc", "Kalkulyator"], ["orders", "user", "Profil"], ["contacts", "send", "Aloqa"]];
function renderTabs() {
  renderHeader();
  $("#tabbar").innerHTML = TABS.map(([k, i, l]) => `<button class="tab ${st.tab === k ? "on" : ""}" data-act="tab" data-id="${k}">${ic(i)}${T(l)}</button>`).join("");
  const fb = $("#fav-n");
  if (fb) { fb.textContent = st.favs.size; fb.classList.toggle("hidden", !st.favs.size); }
}
let bTimer;
function render() {
  const v = { home: viewHome, catalog: viewCatalog, calc: viewCalc, orders: viewOrders, contacts: viewContacts }[st.tab];
  $("#view").innerHTML = v();
  renderTabs();
  setupBanners();
}
function setupBanners() {
  clearInterval(bTimer);
  const tr = $("#btrack");
  if (!tr) return;
  const dots = [...document.querySelectorAll("#bdots i")];
  const idx = () => Math.round(tr.scrollLeft / (tr.clientWidth - 20));
  tr.addEventListener("scroll", () => dots.forEach((d, j) => d.classList.toggle("on", j === Math.min(dots.length - 1, idx()))), { passive: true });
  let paused = false;
  tr.addEventListener("touchstart", () => (paused = true), { passive: true });
  tr.addEventListener("touchend", () => setTimeout(() => (paused = false), 4000), { passive: true });
  bTimer = setInterval(() => {
    if (paused || document.hidden || st.product || st.sub) return;
    const n = (idx() + 1) % dots.length;
    const el = tr.children[n];
    tr.scrollTo({ left: el.offsetLeft - 16, behavior: "smooth" });
  }, 4500);
}
function skeleton() {
  $("#view").innerHTML = `<div class="sk" style="height:54px;margin:4px 16px 14px;border-radius:18px"></div><div class="sk" style="height:186px;margin:0 16px;border-radius:26px"></div>
    <div class="tiles">${'<div class="sk" style="height:62px;border-radius:18px"></div>'.repeat(6)}</div><div class="grid" style="margin-top:24px">${'<div class="sk" style="aspect-ratio:1/1.6"></div>'.repeat(4)}</div>`;
}

/* ---------- Events ---------- */
document.addEventListener("click", (e) => {
  const el = e.target.closest("[data-act]");
  if (!el) return;
  const { act, id, scope } = el.dataset;
  switch (act) {
    case "open": return openProduct(id);
    case "close": return closePage();
    case "sub": return openSub(id);
    case "sub-close": return closePage();
    case "fav": {
      e.stopPropagation();
      const n = Number(id);
      st.favs.has(n) ? st.favs.delete(n) : st.favs.add(n);
      saveFavs();
      haptic("medium");
      document.querySelectorAll(`.fav-btn[data-id="${n}"]`).forEach((b) => b.classList.toggle("on", st.favs.has(n)));
      if (st.product && el.classList.contains("hbtn")) el.style.color = st.favs.has(n) ? "var(--red)" : "";
      if (st.sub === "favs") openSub("favs");
      renderTabs();
      if (!st.favs.has(n)) return;
      return toast(T("Sevimlilarga qo‘shildi ❤️"));
    }
    case "tile": st.tile = id; haptic(); return render();
    case "q-clear": st.q = ""; return render();
    case "lang": {
      if (id === LANG) return;
      setLang(id);
      api("/lang", { method: "POST", body: "{}" }).catch(() => {});
      haptic();
      render();
      if (st.product) renderProduct();
      else if (st.sub) openSub(st.sub);
      return;
    }
    case "theme": {
      applyTheme(theme() === "dark" ? "light" : "dark", true);
      haptic("medium");
      if (st.tab === "orders" && !st.product && !st.sub) render();
      return;
    }
    case "tab":
      if (st.product || st.sub) closePage();
      st.tab = id;
      if (id === "orders") st.orders = null;
      haptic();
      render();
      return window.scrollTo({ top: 0 });
    case "f": st.f[el.dataset.k] = id; haptic(); return render();
    case "budget": {
      st.f = { cat: "all", mem: "", cond: "", price: id, bat: false };
      haptic();
      st.tab = "catalog";
      window.scrollTo(0, 0);
      return render();
    }
    case "fbat": st.f.bat = !st.f.bat; haptic(); return render();
    case "fopen": st.fd = { ...st.f }; haptic(); return openSheet(filterSheetHTML());
    case "fd": st.fd[el.dataset.k] = st.fd[el.dataset.k] === id ? "" : id; haptic(); return renderFilterSheet();
    case "fd-bat": st.fd.bat = !st.fd.bat; haptic(); return renderFilterSheet();
    case "fd-reset": st.fd = { ...st.fd, mem: "", cond: "", price: "", bat: false }; haptic(); return renderFilterSheet();
    case "fapply": st.f = { ...st.fd }; closeSheet(); window.scrollTo({ top: 0, behavior: "smooth" }); return render();
    case "funset": st.f[id] = id === "bat" ? false : ""; haptic(); return render();
    case "freset": st.f = { cat: "all", mem: "", cond: "", price: "", bat: false }; return render();
    case "kpick": {
      st.k.pid = id ? Number(id) : null;
      setDown("k", 0);
      haptic();
      const y = $("#kpick").scrollLeft;
      render();
      $("#kpick").scrollLeft = y;
      return;
    }
    case "k-order": {
      const pid = st.k.pid;
      openProduct(pid);
      st.pay = { type: "installment", term: st.k.term, down: st.k.down, prov: provKey(st.k.prov) };
      return renderProduct();
    }
    case "paytype": {
      st.pay.type = id;
      haptic();
      const seg = el.closest(".seg");
      seg.querySelector(".knob").classList.toggle("r", id === "cash");
      seg.querySelectorAll("button").forEach((b) => b.classList.toggle("on", b === el));
      return refreshCalc("p");
    }
    case "term": scopeState(scope).term = Number(id); haptic(); return refreshCalc(scope);
    case "prov": {
      const ss = scopeState(scope);
      ss.prov = provKey(id);
      const pl = plans(ss.prov);
      if (!pl.some((x) => x.months === ss.term)) ss.term = pl[pl.length - 1]?.months;
      haptic();
      return refreshCalc(scope);
    }
    case "prov-go": {
      st.k.prov = provKey(id);
      const pl = plans(st.k.prov);
      if (!pl.some((x) => x.months === st.k.term)) st.k.term = pl[pl.length - 1]?.months;
      st.tab = "calc"; haptic();
      return render();
    }
    case "down": setDown(scope, id); haptic(); return refreshCalc(scope);
    case "checkout": haptic("medium"); return openCheckout();
    case "sheet-close": return closeSheet();
    case "go-orders": closeSheet(true); closePage(); st.tab = "orders"; st.orders = null; return render();
    case "go-home": closeSheet(true); closePage(); st.tab = "home"; render(); return window.scrollTo({ top: 0 });
    case "share": {
      const p = st.product;
      const bot = st.data?.bot;
      const link = bot ? `https://t.me/${bot}?start=p_${p.id}` : location.href;
      return openTg(`https://t.me/share/url?url=${encodeURIComponent(link)}&text=${encodeURIComponent(`${p.name}${p.mem ? " " + p.mem : ""} — ${usd(p.price)} | ${boldTxt(S().shop_name)}`)}`);
    }
    case "seller": return openTg(`https://t.me/${S().telegram}`);
    case "channel": return openTg(`https://t.me/${S().channel}`);
    case "call": return void callNumber(S().phone);
    case "map":
      if (!S().map_url) { navigator.clipboard?.writeText(S().address); return toast(T("Manzil nusxalandi")); }
      return tg?.openLink ? tg.openLink(S().map_url) : window.open(S().map_url, "_blank");
    case "video": {
      const u = st.product && videoUrl(st.product);
      if (!u) return;
      haptic("medium");
      if (/^https:\/\/t\.me\//i.test(u)) return openTg(u);
      return tg?.openLink ? tg.openLink(u) : window.open(u, "_blank");
    }
    case "contact":
      return tg.requestContact((ok, res) => {
        const c = res?.responseUnsafe?.contact;
        const phone = c?.phone_number;
        if (ok && phone) {
          const form = $(`#${el.dataset.form}`);
          const inp = form?.querySelector("[name=phone]");
          if (inp) inp.value = (phone.startsWith("+") ? "" : "+") + phone;
          const nm = form?.querySelector("[name=name]");
          if (nm && !nm.value.trim()) nm.value = [c.first_name, c.last_name].filter(Boolean).join(" ");
          notifyH("success");
          if (form?.id === "reg-form" && nm?.value.trim()) form.requestSubmit();
        }
      });
    case "reg": haptic(); return openRegister(null);
    case "reg-edit": haptic(); return openRegister(st.sub ? () => (openSub(st.sub), toast(T("Ma’lumotlar saqlandi ✅"))) : null, true);
    case "reg-edit-co": haptic(); return openRegister(openCheckout, true);
    case "ti-opt":
      st.tradein[el.dataset.k] = el.dataset.v;
      el.parentElement.querySelectorAll(".opt").forEach((b) => b.classList.toggle("on", b === el));
      return haptic();
  }
});
document.addEventListener("input", (e) => {
  const t = e.target;
  if (t.id === "q") {
    st.q = t.value.trim();
    clearTimeout(st._qt);
    st._qt = setTimeout(() => {
      const pos = t.selectionStart;
      render();
      const q = $("#q");
      q.focus();
      q.setSelectionRange(pos, pos);
    }, 250);
  }
  if (t.dataset.range) {
    const sc = t.dataset.range;
    setDown(sc, t.value);
    if (!st._raf) st._raf = requestAnimationFrame(() => { st._raf = 0; patchCalc(sc); });
  }
  if (t.dataset.down) {
    const raw = t.value.replace(/\D/g, "");
    if (t.value !== raw) t.value = raw;
    const sc = t.dataset.down;
    setDown(sc, raw);
    patchCalc(sc);
  }
  if (t.id === "kprice") {
    const raw = t.value.replace(/\D/g, "");
    t.value = raw;
    clearTimeout(st._kt);
    st._kt = setTimeout(() => { st.k.price = Math.min(20000, Number(raw) || 0); setDown("k", st.k.down); refreshCalc("k"); }, 400);
  }
});
document.addEventListener("change", (e) => {
  if (e.target.id === "sort") { st.sort = e.target.value; render(); }
  if (e.target.dataset.down) { setDown(e.target.dataset.down, e.target.value); refreshCalc(e.target.dataset.down); }
  if (e.target.dataset.range) refreshCalc(e.target.dataset.range); // jadvalni yakunda yangilash
});
document.addEventListener("submit", (e) => {
  e.preventDefault();
  if (e.target.id === "co-form") submitCheckout(e.target);
  if (e.target.id === "ti-form") submitTradein(e.target);
  if (e.target.id === "reg-form") submitRegister(e.target);
});
window.addEventListener("popstate", () => {
  if ($("#sheet")) closeSheet();
  if ((st.product || st.sub) && !location.hash) closePage(true);
});
window.addEventListener("scroll", () => $(".top").classList.toggle("scrolled", scrollY > 8), { passive: true });
tg?.BackButton?.onClick(() => {
  if ($("#sheet")) return closeSheet();
  if (st.product || st.sub) return closePage();
});

/* ---------- Start ---------- */
async function boot() {
  try {
    tg?.ready();
    tg?.expand();
    if (!localStorage.getItem("ab_theme") && tg?.colorScheme) document.documentElement.dataset.theme = tg.colorScheme === "dark" ? "dark" : "light";
    tg?.disableVerticalSwipes?.();
    tg?.onEvent?.("themeChanged", () => { if (!localStorage.getItem("ab_theme")) applyTheme(tg.colorScheme === "dark" ? "dark" : "light"); });
  } catch {}
  renderTabs();
  skeleton();
  try {
    st.data = await api("/catalog");
  } catch (e) {
    $("#view").innerHTML = emptyBox("refresh", T("Ulanishda xatolik"), esc(e.message), `<button class="btn primary" onclick="location.reload()">${T("Qayta urinish")}</button>`);
    return;
  }
  document.title = S().shop_name;
  render();
  loadMe();
  const m = /#p=(\d+)/.exec(location.hash) || /^p_(\d+)$/.exec(START_PARAM);
  if (m) { history.replaceState(null, "", location.pathname); openProduct(m[1]); }
  else if (location.hash) history.replaceState(null, "", location.pathname);
}
boot();
