// APPLE BAGDAD — Telegram Mini App do'koni
import { calcInstallment, planList, downLimits, fromMonthly, usd, som, fmtSom } from "./calc.js";
import { ic, APPLE } from "./icons.js";

const tg = window.Telegram?.WebApp;
const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const haptic = (t = "light") => { try { tg?.HapticFeedback?.impactOccurred(t); } catch {} };
const notifyH = (t = "success") => { try { tg?.HapticFeedback?.notificationOccurred(t); } catch {} };
const initData = () => tg?.initData || "";
const STAR = '<svg viewBox="0 0 24 24"><path d="m12 3.5 2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8L3.5 9.7l5.9-.9L12 3.5Z"/></svg>';

const st = {
  data: null,
  tab: "home",
  tile: "all",
  q: "",
  sort: "new",
  f: { cat: "all", mem: "", cond: "", price: "", bat: false },
  favs: new Set(JSON.parse(localStorage.getItem("ab_favs") || "[]")),
  product: null,
  sub: null, // "tradein" | "favs"
  pay: { type: "installment", term: 12, down: 0 },
  k: { pid: null, price: 1000, term: 12, down: 0 },
  orders: null,
  tradein: { cond: "Ideal", box: "Bor" },
};
const saveFavs = () => localStorage.setItem("ab_favs", JSON.stringify([...st.favs]));
const S = () => st.data?.settings || {};
const products = () => st.data?.products || [];
const byId = (id) => products().find((p) => p.id === Number(id));
const catName = (id) => st.data?.categories.find((c) => c.id === id)?.name || "";
const plans = () => planList(S().plans);

async function api(path, opts = {}) {
  const r = await fetch("/api" + path, { ...opts, headers: { "content-type": "application/json", "x-init-data": initData(), ...(opts.headers || {}) } });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || "Xatolik yuz berdi");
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
const battCls = (b) => (b >= 90 ? "hi" : b >= 80 ? "mid" : "lo");
const isNew = (p) => p.is_new || p.cond === "Yangi";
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
  const tag = isNew(p) ? `<span class="tag-c new">${STAR}Yangi</span>` : p.hit ? `<span class="tag-c new">${STAR}Hit</span>` : p.cond ? `<span class="tag-c">${esc(p.cond)}</span>` : "";
  const meta = [p.mem ? `<span class="m">${ic("chip", "xs")}${esc(p.mem)}</span>` : (catName(p.category_id) ? `<span class="m">${esc(catName(p.category_id))}</span>` : ""),
    b ? `<span class="m bt ${battCls(b)}">${ic("battery", "xs")}${b}%</span>` : ""].join("");
  return `<article class="card" data-act="open" data-id="${p.id}" style="animation-delay:${Math.min(i, 10) * 35}ms">
    <div class="ph">${imgTag(img(p), p.name)}${tag}
      <button class="fav-btn ${st.favs.has(p.id) ? "on" : ""}" data-act="fav" data-id="${p.id}" aria-label="Sevimli">${ic("heart", "s")}</button>
    </div>
    <div class="cb">
      <div class="nm">${esc(p.name)}</div>
      ${meta ? `<div class="meta">${meta}</div>` : ""}
      <div class="pr"><div class="pv">${p.old_price ? `<s class="num">${usd(p.old_price)}</s>` : ""}<b class="num">${usd(p.price)}</b></div><span class="add">${ic("arrow", "xs")}</span></div>
      ${mo ? `<div class="mo">${ic("card", "xs")}<span>oyiga <b class="num">${usd(mo)}</b> dan</span></div>` : ""}
    </div>
  </article>`;
}
const grid = (list) => (list.length ? `<div class="grid">${list.map(card).join("")}</div>` : emptyBox("search", "Hech narsa topilmadi", "Boshqa so‘z bilan qidiring yoki sotuvchiga yozing — kerakli modelni topib beramiz.", `<button class="btn ghost" data-act="seller">${ic("send", "s")}Sotuvchiga yozish</button>`));
const emptyBox = (i, h, p, btn = "") => `<div class="empty"><div class="ic">${ic(i)}</div><h3>${h}</h3><p>${p}</p>${btn}</div>`;

function sorted(list) {
  if (st.sort === "cheap") return [...list].sort((a, b) => a.price - b.price);
  if (st.sort === "exp") return [...list].sort((a, b) => b.price - a.price);
  if (st.sort === "bat") return [...list].sort((a, b) => (batt(b) ?? 101) - (batt(a) ?? 101));
  return list;
}
const matchQ = (p, q) => [p.name, p.mem, p.color, p.cond, catName(p.category_id)].join(" ").toLowerCase().includes(q.toLowerCase());
const sortBox = () => `<label class="sort">${ic("sort", "s")}<span>${{ new: "Avval yangilari", cheap: "Arzonroq", exp: "Qimmatroq", bat: "Batareya" }[st.sort]}</span>${ic("down", "xs")}
  <select id="sort" aria-label="Saralash">${[["new", "Avval yangilari"], ["cheap", "Avval arzonlari"], ["exp", "Avval qimmatlari"], ["bat", "Batareya bo‘yicha"]].map(([k, l]) => `<option value="${k}" ${st.sort === k ? "selected" : ""}>${l}</option>`).join("")}</select></label>`;
const searchBox = (ph = "Telefon qidirish…") => `<label class="search">${ic("search")}<input id="q" type="search" placeholder="${ph}" value="${esc(st.q)}" autocomplete="off" enterkeyhint="search">${st.q ? `<button class="clr" data-act="q-clear" aria-label="Tozalash">${ic("close", "s")}</button>` : ""}</label>`;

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
      <div class="top-tag"><span class="tag">${ic("spark", "xs")}${i === 0 ? "Yangi keldi" : "Vitrinada"}</span></div>
      <div class="bt">
        <h2>${esc(p.name)}</h2>
        <div class="spec">${[p.mem, b ? `${b}% batareya` : "", p.cond].filter(Boolean).map((x) => `<span>${esc(x)}</span>`).join("")}</div>
        <div class="buy"><div><b class="num">${usd(p.price)}</b>${mo ? `<small class="num">yoki oyiga ${usd(mo)} dan</small>` : ""}</div><span class="go">Ko‘rish <i>${ic("arrow", "xs")}</i></span></div>
      </div></div>`);
  }
  // 2) Muddatli to'lov — foizlarsiz, misol bilan
  const ex = fresh[0] || products()[0];
  const exMo = ex ? fromMonthly(ex.price, s.plans, s) : 0;
  slides.push(`<div class="banner pay">
    <div class="l"><span class="tag">${ic("card", "xs")}Muddatli to‘lov</span>
      <h2>Bugun oling —<br>keyin bo‘lib to‘lang</h2>
      <p>Boshlang‘ich to‘lovsiz ham mumkin. Oylik to‘lovni bir daqiqada hisoblang.</p>
      <button class="go" data-act="tab" data-id="calc">Hisoblash <i>${ic("arrow", "xs")}</i></button></div>
    ${ex && exMo ? `<div class="r"><div class="mock">
      <div class="mh"><img src="${esc(img(ex))}" alt=""><div><b>${esc(ex.name)}</b><small>${esc(ex.mem || "")}</small></div></div>
      <small>Oylik to‘lov</small><div class="mv num">${usd(exMo)}</div>
      <div class="mbar"><i></i><i></i><i></i><i></i><i class="o"></i><i class="o"></i></div>
      <div class="mok">${ic("check", "xs")}Tasdiqlandi</div></div></div>` : ""}
  </div>`);
  // 3) Trade-in
  slides.push(`<div class="banner trade">
    <div class="l"><span class="tag">${ic("swap", "xs")}Trade-in</span>
      <h2>Eskisini topshiring, yangisini oling</h2>
      <p>Telefoningizni bepul baholaymiz — qiymati yangi telefon narxidan ayriladi.</p>
      <button class="go" data-act="sub" data-id="tradein">Baholatish <i>${ic("arrow", "xs")}</i></button></div>
    <div class="r"><div class="phones"><div class="pp old">${ic("phone")}</div><div class="swp">${ic("swap", "s")}</div><div class="pp new">${APPLE}</div></div></div>
  </div>`);
  return `<div class="banners"><div class="btrack" id="btrack">${slides.join("")}</div><div class="bdots" id="bdots">${slides.map((_, i) => `<i class="${i ? "" : "on"}"></i>`).join("")}</div></div>`;
}

const trust = () => `<div class="trust-strip">
  <div>${ic("shield", "s")}<span><b>IMEI</b>rasmiy</span></div>
  <div>${ic("check", "s")}<span><b>Kafolat</b>tekshirilgan</span></div>
  <div>${ic("swap", "s")}<span><b>Trade-in</b>bepul baho</span></div>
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
  const t = [b("all", ic("grid"), "Hammasi", null)];
  for (const c of cats) {
    const n = cnt(c.id);
    if (!n) continue;
    const k = c.name.toLowerCase();
    t.push(b(c.id, mark[k] ? mark[k]() : `<span class="wm">${esc(c.name[0])}</span>`, esc(c.name), n, k));
  }
  if (products().some(isNew)) t.push(b("new", ic("star"), "Yangi", null, "newb"));
  return `<div class="sec-h small"><h2>Brendlar</h2></div><div class="bubs">${t.join("")}</div>`;
}

function budgets() {
  const all = products();
  const rows = [["0-300", "$300 gacha", "Hamyonbop"], ["300-600", "$300 – 600", "Eng ko‘p tanlanadi"], ["600-0", "$600 dan", "Flagmanlar"]]
    .map(([k, l, d]) => { const [a, b] = k.split("-").map(Number); return [k, l, d, all.filter((p) => p.price >= a && (!b || p.price < b)).length]; })
    .filter((r) => r[3]);
  if (rows.length < 2) return "";
  return `<div class="sec-h small"><h2>Byudjetingiz bo‘yicha</h2></div>
    <div class="budgets">${rows.map(([k, l, d, n], i) => `<button class="bud b${i}" data-act="budget" data-id="${k}"><small>${d}</small><b class="num">${l}</b><span>${n} ta telefon ${ic("chev", "xs")}</span></button>`).join("")}</div>`;
}

function freshRail() {
  const list = withImg().slice(0, 10);
  if (list.length < 3) return "";
  return `<div class="sec-h small"><h2>Yangi kelganlar</h2><button class="more" data-act="tab" data-id="catalog">Barchasi ${ic("chev", "xs")}</button></div>
    <div class="rail">${list.map((p) => `<button class="rc" data-act="open" data-id="${p.id}"><div class="rph">${imgTag(img(p), p.name)}${isNew(p) ? `<span class="nb">Yangi</span>` : ""}</div><b>${esc(p.name)}</b><span class="num">${usd(p.price)}${p.mem ? ` · ${esc(p.mem)}` : ""}</span></button>`).join("")}</div>`;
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
  const title = st.q ? `“${esc(st.q)}” bo‘yicha` : st.tile === "all" ? "Barcha telefonlar" : st.tile === "new" ? "Yangi telefonlar" : esc(catName(Number(st.tile)));
  const s = S();
  return `${searchBox()}
    ${st.q ? "" : banners() + trust() + tiles() + (st.tile === "all" ? freshRail() + budgets() : "")}
    <div class="sec-h" id="all-h"><div><h2>${title}</h2><div class="sub">${list.length} ta mahsulot</div></div>${sortBox()}</div>
    ${grid(list)}
    <div class="foot2">
      <img src="/brand/logo-navy.png?v=3" alt="${esc(s.shop_name)}">
      <p>${esc(s.tagline || "")}</p>
      ${s.address ? `<div class="fa">${ic("pin", "s")}<span>${esc(s.address)}</span></div>` : ""}
      <div class="fb"><button data-act="call">${ic("phone", "s")}Qo‘ng‘iroq</button><button data-act="channel">${ic("megaphone", "s")}Kanal</button></div>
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
const PRICES = [["0-300", "$300 gacha"], ["300-600", "$300 – 600"], ["600-1000", "$600 – 1000"], ["1000-0", "$1000 dan yuqori"]];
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
    f.price && [PRICES.find((x) => x[0] === f.price)?.[1] || "$" + f.price.split("-")[0] + " dan yuqori", "price"],
    f.cond && [f.cond, "cond"],
    f.bat && ["Batareya 90%+", "bat"],
  ].filter(Boolean);
  return `<div class="page-h"><h1>Katalog</h1></div>
    <div class="srow">${searchBox("Model, xotira yoki rang…")}
      <button class="fbtn ${n ? "on" : ""}" data-act="fopen" aria-label="Filtr">${ic("sliders", "s")}${n ? `<span class="fb">${n}</span>` : ""}</button></div>
    <div class="bchips">${brandChip("all", "Hammasi", all.length)}${st.data.categories.filter((c) => all.some((p) => p.category_id === c.id)).map((c) => brandChip(c.id, esc(c.name), all.filter((p) => p.category_id === c.id).length)).join("")}</div>
    ${tags.length ? `<div class="ftags">${tags.map(([l, k]) => `<button data-act="funset" data-id="${k}">${esc(l)}${ic("close", "xs")}</button>`).join("")}<button class="clr" data-act="freset">Tozalash</button></div>` : ""}
    <div class="sec-h"><div><h2>${list.length} ta topildi</h2><div class="sub">${n || f.cat !== "all" || st.q ? "Filtr qo‘llangan" : "Barcha mahsulotlar"}</div></div>${sortBox()}</div>
    ${grid(list)}`;
}
function filterSheetHTML() {
  const d = st.fd;
  const { mems, conds } = filterOpts();
  const opt = (k, v, l) => `<button class="fopt ${d[k] === v ? "on" : ""}" data-act="fd" data-k="${k}" data-id="${esc(v)}">${l}</button>`;
  const cnt = catalogList(d).length;
  return `<div class="fsh">
    <div class="fsh-h"><h2>Filtr</h2>${filterCount(d) ? `<button class="reset" data-act="fd-reset">Tozalash</button>` : ""}</div>
    ${mems.length ? `<div class="fsec"><h4>${ic("chip", "xs")}Xotira</h4><div class="fopts c4">${mems.map((m) => opt("mem", m, m)).join("")}</div></div>` : ""}
    <div class="fsec"><h4>${ic("card", "xs")}Narx</h4><div class="fopts c2">${PRICES.map(([v, l]) => opt("price", v, l)).join("")}</div></div>
    <div class="fsec"><h4>${ic("star", "xs")}Holati</h4><div class="fopts c3">${conds.map((c) => opt("cond", c, esc(c))).join("")}</div></div>
    <div class="fsec"><div class="frow"><div>${ic("battery", "s")}<span><b>Batareya 90% va yuqori</b><small>Faqat sog‘lom batareyali telefonlar</small></span></div><button class="sw ${d.bat ? "on" : ""}" data-act="fd-bat" aria-label="Batareya 90%+"></button></div></div>
    <div class="fsh-f"><button class="btn primary block" data-act="fapply" ${cnt ? "" : "disabled"}>${cnt ? `${cnt} ta mahsulotni ko‘rsatish` : "Mos mahsulot yo‘q"}</button></div>
  </div>`;
}
const renderFilterSheet = () => { const sh = $("#sheet"); if (sh) sh.innerHTML = `<div class="grab"></div>` + filterSheetHTML(); };

/* ---------- Kalkulyator ---------- */
function calcBlock(price, pay, scope) {
  const pl = plans();
  const lim = downLimits(price, S());
  const plan = pl.find((x) => x.months === pay.term) || pl[pl.length - 1];
  if (!plan) return "";
  const c = calcInstallment(price, pay.down, plan.months, plan.pct);
  const pct = price ? Math.round((c.down / price) * 100) : 0;
  const quick = [0].map((q) => Math.round((price * q) / 100)).filter((v, i, a) => v >= lim.min && v <= lim.max && a.indexOf(v) === i);
  const now = new Date();
  const sched = Array.from({ length: plan.months }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() + i + 1, Math.min(now.getDate(), 28));
    return `<div><span>${i + 1}-oy · ${d.toLocaleDateString("ru-RU")}</span><b class="num">${usd(c.monthly)}</b></div>`;
  }).join("");
  return `<div class="lbl" style="margin-top:4px"><span>Muddatni tanlang</span><span>ustama</span></div>
    <div class="terms">${pl.map((x) => `<button class="term ${x.months === plan.months ? "on" : ""}" data-act="term" data-scope="${scope}" data-id="${x.months}"><b>${x.months} oy</b><span>+${x.pct}%</span><em class="num" data-c="tm" data-m="${x.months}" data-p="${x.pct}">${usd(calcInstallment(price, pay.down, x.months, x.pct).monthly)}</em></button>`).join("")}</div>
    <div class="lbl"><span>Boshlang‘ich to‘lov</span><span class="num">${lim.min > 0 ? "kamida " + usd(lim.min) : "ixtiyoriy"}</span></div>
    <div class="down-in"><label class="money"><span>$</span><input class="num" data-down="${scope}" type="text" inputmode="numeric" value="${c.down}" autocomplete="off"></label><div class="pctbox num" data-c="pct">${pct}%</div></div>
    <input type="range" data-range="${scope}" data-price="${price}" data-plan="${plan.months}:${plan.pct}" min="${lim.min}" max="${lim.max}" step="${price > 3000 ? 10 : 5}" value="${c.down}" style="--v:${lim.max > lim.min ? ((c.down - lim.min) / (lim.max - lim.min)) * 100 : 0}%">
    ${quick.length ? `<div class="quick">${quick.map((v) => `<button class="${v === c.down ? "on" : ""}" data-act="down" data-scope="${scope}" data-id="${v}">${v === 0 ? "Boshlang‘ichsiz" : Math.round((v / price) * 100) + "%"}</button>`).join("")}</div>` : ""}
    <div class="summary">
      <div class="head"><small>Oylik to‘lov</small><div class="mo num"><span data-c="monthly">${usd(c.monthly)}</span> <i>× ${c.months} oy</i></div>${somLine(c.monthly) ? `<div class="mo-som num" data-c="som">${somLine(c.monthly)} / oy</div>` : ""}</div>
      <div class="rows">
        <div class="r"><span>Telefon narxi</span><b class="num">${usd(c.price)}</b></div>
        <div class="r"><span>Boshlang‘ich to‘lov</span><b class="num" data-c="down">${usd(c.down)}</b></div>
        <div class="r"><span>Qolgan summa</span><b class="num" data-c="rest">${usd(c.rest)}</b></div>
        <div class="r"><span>Ustama (+${c.pct}%)</span><b class="num" data-c="markup">${usd(c.markup)}</b></div>
        <div class="r tot"><span>Jami to‘lov</span><b class="num" data-c="total">${usd(c.total)}</b></div>
      </div>
      ${c.rest > 0 ? `<details class="sched"><summary>To‘lov jadvali ${ic("down", "s")}</summary><div class="sched-list">${c.down ? `<div><span>Bugun · boshlang‘ich</span><b class="num">${usd(c.down)}</b></div>` : ""}${sched}</div></details>` : ""}
    </div>
    ${S().docs ? `<p class="fineprint">${esc(S().docs)}</p>` : ""}`;
}
function viewCalc() {
  const k = st.k;
  const p = k.pid ? byId(k.pid) : null;
  const price = p ? p.price : k.price;
  return `<div class="page-h"><h1>Kalkulyator</h1><p>Telefonni tanlang yoki narxni kiriting — oylik to‘lovni darhol ko‘rasiz.</p></div>
    <div class="sec-h" style="margin-top:16px"><h2 style="font-size:17px">1. Telefonni tanlang</h2></div>
    <div class="kpick" id="kpick">
      <button class="kp custom ${!p ? "on" : ""}" data-act="kpick" data-id=""><div class="ic">${ic("edit", "s")}</div>Narxni o‘zim kiritaman</button>
      ${products().map((x) => `<button class="kp ${p?.id === x.id ? "on" : ""}" data-act="kpick" data-id="${x.id}">${x.images[0] ? `<img src="${esc(x.images[0])}" alt="" loading="lazy">` : `<div class="ph0">${ic("image")}</div>`}<b>${esc(x.name)}</b><span class="num">${usd(x.price)}</span></button>`).join("")}
    </div>
    <div class="card2">
      <h3>${ic("calc", "s")}2. To‘lovni hisoblang</h3>
      ${p ? `<div class="mini" style="margin-bottom:6px"><img src="${esc(img(p))}" alt=""><div><div class="t">${esc(p.name)}</div><div class="s num">${esc(p.mem || "")} · ${usd(p.price)}</div></div></div>`
        : `<div class="field" style="margin:0 0 16px"><label>Telefon narxi ($)</label><div class="money"><span>$</span><input class="num" id="kprice" type="text" inputmode="numeric" value="${k.price}"></div></div>`}
      <div id="calc-k">${calcBlock(price, k, "k")}</div>
      ${p ? `<button class="btn primary block" style="margin-top:16px" data-act="k-order">${ic("bag", "s")}Shu telefonga buyurtma berish</button>` : `<button class="btn ghost block" style="margin-top:16px" data-act="seller">${ic("send", "s")}Sotuvchiga yozish</button>`}
    </div>`;
}

/* ---------- Buyurtmalar ---------- */
const STATUS = { new: "Ko‘rib chiqilmoqda", confirmed: "Tasdiqlandi", done: "Topshirildi", cancelled: "Bekor qilindi" };
function viewOrders() {
  const head = `<div class="page-h"><h1>Buyurtmalarim</h1><p>Holati o‘zgarganda Telegram orqali xabar olasiz.</p></div>`;
  if (!tg?.initData) return head + emptyBox("bag", "Telegram orqali oching", "Buyurtmalar tarixi faqat Telegram ichida ko‘rinadi.");
  if (!st.orders) {
    loadOrders();
    return head + `<div class="olist">${'<div class="sk" style="height:140px"></div>'.repeat(3)}</div>`;
  }
  if (!st.orders.length) return head + emptyBox("bag", "Hali buyurtma yo‘q", "Yoqqan telefoningizni tanlang — naqd yoki muddatli to‘lovga.", `<button class="btn primary" data-act="tab" data-id="home">Telefonlarni ko‘rish</button>`);
  const step = { new: 1, confirmed: 2, done: 3, cancelled: 0 };
  return head + `<div class="olist">${st.orders.map((o, i) => {
    const it = o.items?.[0];
    const isTi = o.kind === "tradein";
    return `<div class="ocard" style="animation-delay:${i * 40}ms">
      <div class="top-r"><span>#${o.id} · ${new Date(o.created_at).toLocaleDateString("ru-RU")}</span><span class="pill ${o.status}">${STATUS[o.status] || o.status}</span></div>
      <div class="it">${isTi ? `<div class="ph0">${ic("swap")}</div>` : `<img src="${esc(it?.img || "")}" alt="">`}
        <div><div class="t">${isTi ? "Trade-in: " + esc(o.extra?.model) : esc(it?.name)}</div>
        <div class="s num">${isTi ? (o.extra?.want ? "Olmoqchi: " + esc(o.extra.want) : "Baholash so‘rovi") : o.pay === "installment" ? `${o.term} oy · oyiga ${usd(o.monthly)} · boshl. ${usd(o.down || 0)}` : `Naqd · ${usd(o.total)}`}</div></div>
      </div>
      ${o.status !== "cancelled" ? `<div class="steps">${[1, 2, 3].map((n) => `<i class="${step[o.status] >= n ? "on" : ""}"></i>`).join("")}</div><div class="steps-l"><span>Qabul qilindi</span><span>Tasdiqlandi</span><span>Topshirildi</span></div>` : ""}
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
  if (s.phone) rows.push(`<a class="li" href="tel:${esc(s.phone)}"><div class="ic">${ic("phone", "s")}</div><div class="tx"><small>Telefon</small><b class="num">${esc(s.phone_view || s.phone)}</b></div>${ic("chev", "s")}</a>`);
  if (s.telegram) rows.push(`<button class="li" data-act="seller"><div class="ic">${ic("send", "s")}</div><div class="tx"><small>Sotuvchi bilan yozishish</small><b>@${esc(s.telegram)}</b></div>${ic("chev", "s")}</button>`);
  if (s.channel) rows.push(`<button class="li" data-act="channel"><div class="ic">${ic("megaphone", "s")}</div><div class="tx"><small>Telegram kanal — yangi kelganlar</small><b>@${esc(s.channel)}</b></div>${ic("chev", "s")}</button>`);
  if (s.address) rows.push(`<button class="li" data-act="map"><div class="ic">${ic("pin", "s")}</div><div class="tx"><small>Manzil</small><b>${esc(s.address)}</b></div>${s.map_url ? ic("chev", "s") : ""}</button>`);
  if (s.hours) rows.push(`<div class="li"><div class="ic">${ic("clock", "s")}</div><div class="tx"><small>Ish vaqti</small><b>${esc(s.hours)}</b></div></div>`);
  return `<div class="page-h"><h1>Aloqa</h1></div>
    <div class="contact-hero"><img src="/brand/logo-white.png?v=3" alt="${esc(s.shop_name)}"><p>${esc(s.tagline)}</p>
      <div class="btns"><a href="tel:${esc(s.phone)}">${ic("phone", "s")}Qo‘ng‘iroq</a><button data-act="seller">${ic("send", "s")}Yozish</button></div></div>
    <button class="promo" data-act="sub" data-id="tradein"><div class="ic">${ic("swap")}</div><div><b>Trade-in</b><span>Eski telefoningizni bepul baholaymiz</span></div>${ic("chev", "s")}</button>
    <div class="list">${rows.join("")}</div>
    <div class="list">
      <button class="li" data-act="sub" data-id="favs"><div class="ic">${ic("heart", "s")}</div><div class="tx"><small>Saqlanganlar</small><b>Sevimlilar (${st.favs.size})</b></div>${ic("chev", "s")}</button>
      <div class="li"><div class="ic">${ic("shield", "s")}</div><div class="tx"><small>Kafolat</small><b>IMEI ro‘yxatdan o‘tgan telefonlar</b></div></div>
      <div class="li"><div class="ic">${ic("card", "s")}</div><div class="tx"><small>Muddatli to‘lov</small><b>${plans().map((p) => `${p.months} oy`).join(" · ")}</b></div></div>
    </div>`;
}

/* ---------- Sub-pages: Trade-in, Sevimlilar ---------- */
function viewTradein() {
  const t = st.tradein;
  const user = tg?.initDataUnsafe?.user;
  const opt = (k, v) => `<button type="button" class="opt ${t[k] === v ? "on" : ""}" data-act="ti-opt" data-k="${k}" data-v="${v}">${v}</button>`;
  return `<div class="banner b2" style="margin:4px 14px 0;width:auto;min-height:0"><div class="l"><span class="tag">Trade-in</span><h2>Bepul baholash</h2><p style="margin:0">So‘rov yuboring — sotuvchi tez orada narxini aytadi.</p></div><div class="r" style="width:90px"><div class="big-ic" style="width:78px;height:78px;border-radius:24px">${ic("swap")}</div></div></div>
    <div class="how"><div><i>1</i>Telefoningiz haqida yozing</div><div><i>2</i>Sotuvchi baholab, narx aytadi</div><div><i>3</i>Farqini naqd yoki muddatli to‘laysiz</div></div>
    <form class="form" id="ti-form" autocomplete="on">
      <div class="field"><label>Telefoningiz modeli *</label><input class="inp" name="model" placeholder="Masalan: iPhone 13 Pro" value="${esc(t.model || "")}"></div>
      <div class="row2">
        <div class="field"><label>Xotira</label><input class="inp" name="mem" placeholder="128 GB" value="${esc(t.mem || "")}"></div>
        <div class="field"><label>Batareya %</label><input class="inp num" name="battery" inputmode="numeric" placeholder="85" value="${esc(t.battery || "")}"></div>
      </div>
      <div class="field"><label>Holati</label><div class="opts">${["Ideal", "Yaxshi", "O‘rtacha", "Nosoz"].map((v) => opt("cond", v)).join("")}</div></div>
      <div class="field"><label>Karobka va hujjatlar</label><div class="opts">${["Bor", "Yo‘q"].map((v) => opt("box", v)).join("")}</div></div>
      <div class="field"><label>Qaysi telefonni olmoqchisiz?</label>
        <select class="inp" name="want"><option value="">Hali tanlamadim</option>${products().map((p) => { const v = `${p.name}${p.mem ? " " + p.mem : ""} — ${usd(p.price)}`; return `<option ${t.want === v ? "selected" : ""}>${esc(v)}</option>`; }).join("")}</select></div>
      <div class="row2">
        <div class="field"><label>Ismingiz *</label><input class="inp" name="name" autocomplete="given-name" value="${esc(t.name || user?.first_name || "")}"></div>
        <div class="field"><label>Telefon *</label><input class="inp num" name="phone" type="tel" inputmode="tel" autocomplete="tel" placeholder="+998" value="${esc(t.phone || JSON.parse(localStorage.getItem("ab_me") || "{}").phone || "")}"></div>
      </div>
      ${tg?.requestContact ? `<button type="button" class="link-btn" data-act="contact" data-form="ti-form">${ic("phone", "xs")}Telegram raqamimni yuborish</button>` : ""}
      <button class="btn primary block" style="margin-top:20px" type="submit">${ic("send", "s")}Baholashga yuborish</button>
    </form>`;
}
function viewFavs() {
  const list = products().filter((p) => st.favs.has(p.id));
  return list.length ? `<div style="height:6px"></div>${grid(list)}` : emptyBox("heart", "Hozircha bo‘sh", "Telefon kartochkasidagi yurakcha tugmasini bosing.", `<button class="btn primary" data-act="sub-close">Telefonlarni ko‘rish</button>`);
}
function openSub(name) {
  st.sub = name;
  const title = { tradein: "Trade-in", favs: "Sevimlilar" }[name];
  const body = name === "tradein" ? viewTradein() : viewFavs();
  let page = $("#page");
  if (!page) { page = document.createElement("div"); page.id = "page"; page.className = "page"; document.body.appendChild(page); }
  page.innerHTML = `<div class="ptop"><button class="hbtn" data-act="sub-close" aria-label="Orqaga">${ic("back")}</button><h3>${title}</h3><span style="width:46px"></span></div>${body}`;
  page.scrollTop = 0;
  $("#tabbar").classList.add("away");
  if (!location.hash) history.pushState({ sub: name }, "", "#" + name);
  tg?.BackButton?.show();
  haptic();
}

/* ---------- Product page ---------- */
function openProduct(id, push = true) {
  const p = byId(id);
  if (!p) return toast("Bu mahsulot sotuvdan olingan", true);
  st.product = p;
  st.sub = null;
  const pl = plans();
  st.pay = { type: pl.length ? "installment" : "cash", term: pl.find((x) => x.months === st.pay.term)?.months || pl[pl.length - 1]?.months, down: downLimits(p.price, S()).min };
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
  if (p.mem) rows.push(["Xotira", p.mem]);
  if (p.color) rows.push(["Rangi", p.color]);
  for (const [k, v] of Object.entries(p.specs || {})) if (!(k === "Rangi" && p.color)) rows.push([k, v]);
  return rows;
}
function highlights(p) {
  const h = [];
  const b = batt(p);
  if (p.mem) h.push(["chip", p.mem.replace(/\s?GB/i, "GB"), "Xotira"]);
  if (b) h.push(["battery", b + "%", "Batareya"]);
  if (p.cond) h.push(["spark", p.cond, "Holati"]);
  const reg = p.specs?.["Region / SIM"];
  if (reg) h.push(["globe", reg.split(" ")[0], "Region"]);
  else if (p.specs?.["Kafolat"]) h.push(["shield", p.specs["Kafolat"].split(" ").slice(0, 2).join(" "), "Kafolat"]);
  return h.slice(0, 4);
}
function payArea(p) {
  if (st.pay.type === "cash" || !plans().length) return `<div class="cash-box"><div><small>Naqd to‘lov</small><b class="num">${usd(p.price)}</b>${somLine(p.price) ? `<small class="num">${somLine(p.price)}</small>` : ""}</div>${ic("check")}</div>`;
  return calcBlock(p.price, st.pay, "p");
}
function ctaHTML(p) {
  const plan = plans().find((x) => x.months === st.pay.term);
  if (st.pay.type === "installment" && plan) {
    const c = calcInstallment(p.price, st.pay.down, plan.months, plan.pct);
    return `<div class="sum"><small>${c.months} oy · boshl. ${usd(c.down)}</small><b class="num">${usd(c.monthly)}/oy</b></div><button class="btn primary" data-act="checkout">${ic("bag", "s")}Buyurtma berish</button>`;
  }
  return `<div class="sum"><small>Naqd to‘lov</small><b class="num">${usd(p.price)}</b></div><button class="btn primary" data-act="checkout">${ic("bag", "s")}Buyurtma berish</button>`;
}
function renderProduct() {
  const p = st.product;
  const imgs = p.images?.length ? p.images : [""];
  const hl = highlights(p);
  const html = `
    <div class="ptop"><button class="hbtn" data-act="close" aria-label="Orqaga">${ic("back")}</button>
      <div class="r"><button class="hbtn" data-act="share" aria-label="Ulashish">${ic("share", "s")}</button><button class="hbtn ${st.favs.has(p.id) ? "fav-on" : ""}" data-act="fav" data-id="${p.id}" aria-label="Sevimli" style="${st.favs.has(p.id) ? "color:var(--red)" : ""}">${ic("heart", "s")}</button></div></div>
    <div class="gallery"><div class="gal-track" id="gal">${imgs.map((u) => (u ? `<img src="${esc(u)}" alt="${esc(p.name)}">` : `<div class="ph" style="flex:none;width:100%"><div class="noimg">${ic("image")}</div></div>`)).join("")}</div>
      ${imgs.length > 1 ? `<div class="gal-dots">${imgs.map((_, i) => `<i class="${i ? "" : "on"}"></i>`).join("")}</div>` : ""}
      ${isNew(p) ? `<span class="badge-new" style="left:12px;top:12px">${STAR}YANGI</span>` : ""}</div>
    <div class="pinfo">
      <div class="cat">${catName(p.category_id).toLowerCase() === "iphone" ? APPLE.replace('class="i apple"', 'class="i apple" style="width:14px;height:14px;fill:currentColor;stroke:none"') : ""}${esc(catName(p.category_id))}</div>
      <h1>${esc(p.name)}</h1>
      ${p.color ? `<div class="sub">${esc(p.color)}</div>` : ""}
      <div class="pboxes">
        <div class="bx mem"><small>${p.mem ? "Xotira" : "Turi"}</small><b>${esc(p.mem || catName(p.category_id))}</b></div>
        <div class="bx price"><small>Narxi${p.old_price ? ` <span class="old">${usd(p.old_price)}</span>` : ""}</small><b class="num">${usd(p.price)}</b>${somLine(p.price) ? `<div class="som num">${somLine(p.price)}</div>` : ""}</div>
      </div>
      ${hl.length ? `<div class="hl" style="grid-template-columns:repeat(${hl.length},1fr)">${hl.map(([i, b, s]) => `<div>${ic(i, "s")}<b>${esc(b)}</b><span>${esc(s)}</span></div>`).join("")}</div>` : ""}
      ${p.description ? `<div class="desc">${esc(p.description)}</div>` : ""}
    </div>
    <div class="card2"><h3>${ic("card", "s")}To‘lov usuli</h3>
      ${plans().length ? `<div class="seg"><div class="knob ${st.pay.type === "cash" ? "r" : ""}"></div><button class="${st.pay.type === "installment" ? "on" : ""}" data-act="paytype" data-id="installment">Muddatli to‘lov</button><button class="${st.pay.type === "cash" ? "on" : ""}" data-act="paytype" data-id="cash">Naqd</button></div>` : ""}
      <div id="calc-p" style="margin-top:6px">${payArea(p)}</div>
    </div>
    ${specRows(p).length ? `<div class="card2"><h3>${ic("chip", "s")}Xususiyatlari</h3><div class="specs">${specRows(p).map(([k, v]) => `<div><span>${esc(k)}</span><b>${esc(v)}</b></div>`).join("")}</div></div>` : ""}
    <div class="card2"><div class="trust">
      <div>${ic("shield", "s")}IMEI ro‘yxatdan o‘tgan</div><div>${ic("swap", "s")}Trade-in mavjud</div>
      <div>${ic("check", "s")}Holati tekshirilgan</div><div>${ic("pin", "s")}Do‘konda ko‘rish mumkin</div>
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
  const plan = plans().find((x) => x.months === st.pay.term);
  if (st.pay.type === "installment" && plan) {
    const c = calcInstallment(p.price, st.pay.down, plan.months, plan.pct);
    return `<div class="r"><span>Muddatli to‘lov</span><b>${c.months} oy (+${c.pct}%)</b></div><div class="r"><span>Boshlang‘ich</span><b class="num">${usd(c.down)}</b></div><div class="r"><span>Oylik</span><b class="num">${usd(c.monthly)}</b></div><div class="r"><span>Jami</span><b class="num">${usd(c.total)}</b></div>`;
  }
  return `<div class="r"><span>Naqd to‘lov</span><b class="num">${usd(p.price)}</b></div>`;
}
function openCheckout() {
  const p = st.product;
  const user = tg?.initDataUnsafe?.user;
  const saved = JSON.parse(localStorage.getItem("ab_me") || "{}");
  openSheet(`<h2>Buyurtmani rasmiylashtirish</h2><p class="lead">Ma’lumotlaringizni qoldiring — sotuvchi siz bilan bog‘lanadi.</p>
    <div class="mini"><img src="${esc(img(p))}" alt=""><div><div class="t">${esc(p.name)}</div><div class="s">${esc([p.mem, p.color].filter(Boolean).join(" · "))}</div></div></div>
    <div class="paybox">${payRows(p)}</div>
    <form id="co-form" autocomplete="on">
      <div class="field"><label>Ismingiz</label><input class="inp" name="name" autocomplete="name" value="${esc(saved.name || [user?.first_name, user?.last_name].filter(Boolean).join(" "))}"></div>
      <div class="field"><label>Telefon raqamingiz</label><input class="inp num" name="phone" type="tel" inputmode="tel" autocomplete="tel" placeholder="+998 __ ___ __ __" value="${esc(saved.phone || "")}">
        ${tg?.requestContact ? `<button type="button" class="link-btn" data-act="contact" data-form="co-form">${ic("phone", "xs")}Telegram raqamimni yuborish</button>` : ""}</div>
      <div class="field"><label>Izoh (ixtiyoriy)</label><textarea class="inp" name="note" placeholder="Qulay vaqt, savollar…"></textarea></div>
      <button class="btn primary block" style="margin-top:18px" type="submit">${ic("check", "s")}Buyurtmani tasdiqlash</button>
      <p class="fineprint">Oldindan hech qanday to‘lov talab qilinmaydi.</p>
    </form>`);
}
const phoneOk = (v) => String(v).replace(/\D/g, "").length >= 9;
const successHTML = (title, text, extra = "") => `<div class="success"><div class="ok"><svg class="i" viewBox="0 0 24 24"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg></div><h2>${title}</h2><p>${text}</p>${extra}`;
async function submitCheckout(form) {
  const p = st.product;
  const f = Object.fromEntries(new FormData(form));
  form.querySelectorAll(".inp").forEach((i) => i.classList.remove("bad"));
  if (!f.name.trim()) return form.name.classList.add("bad"), toast("Ismingizni kiriting", true);
  if (!phoneOk(f.phone)) return form.phone.classList.add("bad"), toast("Telefon raqamini to‘liq kiriting", true);
  const btn = form.querySelector("button[type=submit]");
  btn.disabled = true;
  btn.textContent = "Yuborilmoqda…";
  try {
    const r = await api("/orders", { method: "POST", body: JSON.stringify({ product_id: p.id, name: f.name, phone: f.phone, note: f.note, pay: st.pay.type === "installment" ? { type: "installment", term: st.pay.term, down: st.pay.down } : { type: "cash" } }) });
    localStorage.setItem("ab_me", JSON.stringify({ name: f.name, phone: f.phone }));
    st.orders = null;
    notifyH("success");
    $("#sheet").innerHTML = `<div class="grab"></div>` + successHTML(`Buyurtma #${r.id} qabul qilindi!`, `Sotuvchi tez orada ${esc(f.phone)} raqamiga qo‘ng‘iroq qiladi.`,
      `<div class="paybox" style="text-align:left;margin-bottom:18px">${payRows(p)}</div><div class="btns"><button class="btn primary block" data-act="go-orders">Buyurtmalarim</button><button class="btn ghost block" data-act="go-home">Bosh sahifaga</button></div></div>`);
  } catch (e) {
    btn.disabled = false;
    btn.innerHTML = `${ic("check", "s")}Buyurtmani tasdiqlash`;
    toast(e.message, true);
  }
}
async function submitTradein(form) {
  const f = Object.fromEntries(new FormData(form));
  Object.assign(st.tradein, f);
  form.querySelectorAll(".inp").forEach((i) => i.classList.remove("bad"));
  if (!f.model.trim()) return form.model.classList.add("bad"), toast("Telefoningiz modelini yozing", true);
  if (!f.name.trim()) return form.name.classList.add("bad"), toast("Ismingizni kiriting", true);
  if (!phoneOk(f.phone)) return form.phone.classList.add("bad"), toast("Telefon raqamini to‘liq kiriting", true);
  const btn = form.querySelector("button[type=submit]");
  btn.disabled = true;
  try {
    const r = await api("/tradein", { method: "POST", body: JSON.stringify({ ...f, cond: st.tradein.cond, box: st.tradein.box }) });
    st.tradein = { cond: "Ideal", box: "Bor" };
    st.orders = null;
    notifyH("success");
    openSheet(successHTML(`So‘rov #${r.id} yuborildi!`, "Sotuvchi telefoningizni baholab, siz bilan bog‘lanadi.", `<div class="btns"><button class="btn primary block" data-act="go-home">Bosh sahifaga</button></div></div>`));
  } catch (e) {
    btn.disabled = false;
    toast(e.message, true);
  }
}

/* ---------- Render ---------- */
const TABS = [["home", "home", "Asosiy"], ["catalog", "grid", "Katalog"], ["calc", "calc", "Kalkulyator"], ["orders", "bag", "Buyurtmalar"], ["contacts", "send", "Aloqa"]];
function renderTabs() {
  $("#tabbar").innerHTML = TABS.map(([k, i, l]) => `<button class="tab ${st.tab === k ? "on" : ""}" data-act="tab" data-id="${k}">${ic(i)}${l}</button>`).join("");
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
      return toast("Sevimlilarga qo‘shildi ❤️");
    }
    case "tile": st.tile = id; haptic(); return render();
    case "q-clear": st.q = ""; return render();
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
      st.pay = { type: "installment", term: st.k.term, down: st.k.down };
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
    case "call": return void (location.href = `tel:${S().phone}`);
    case "map":
      if (!S().map_url) { navigator.clipboard?.writeText(S().address); return toast("Manzil nusxalandi"); }
      return tg?.openLink ? tg.openLink(S().map_url) : window.open(S().map_url, "_blank");
    case "contact":
      return tg.requestContact((ok, res) => {
        const phone = res?.responseUnsafe?.contact?.phone_number;
        if (ok && phone) {
          const inp = $(`#${el.dataset.form} [name=phone]`);
          if (inp) inp.value = (phone.startsWith("+") ? "" : "+") + phone;
          notifyH("success");
        }
      });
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
    tg?.setHeaderColor?.("#eef2f7");
    tg?.setBackgroundColor?.("#eef2f7");
    tg?.setBottomBarColor?.("#ffffff");
    tg?.disableVerticalSwipes?.();
  } catch {}
  renderTabs();
  skeleton();
  try {
    st.data = await api("/catalog");
  } catch (e) {
    $("#view").innerHTML = emptyBox("refresh", "Ulanishda xatolik", esc(e.message), `<button class="btn primary" onclick="location.reload()">Qayta urinish</button>`);
    return;
  }
  document.title = S().shop_name;
  render();
  const m = /#p=(\d+)/.exec(location.hash);
  if (m) { history.replaceState(null, "", location.pathname); openProduct(m[1]); }
  else if (location.hash) history.replaceState(null, "", location.pathname);
}
boot();
