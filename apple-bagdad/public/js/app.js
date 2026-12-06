// APPLE BAGDAD — Telegram Mini App do'koni
import { calcInstallment, planList, downLimits, fromMonthly, usd, som, fmtSom } from "./calc.js";
import { ic } from "./icons.js";

const tg = window.Telegram?.WebApp;
const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const haptic = (t = "light") => { try { tg?.HapticFeedback?.impactOccurred(t); } catch {} };
const notifyH = (t = "success") => { try { tg?.HapticFeedback?.notificationOccurred(t); } catch {} };
const initData = () => tg?.initData || "";

const st = {
  data: null,
  tab: "shop",
  cat: "all",
  q: "",
  sort: "new",
  favs: new Set(JSON.parse(localStorage.getItem("ab_favs") || "[]")),
  product: null,
  pay: { type: "installment", term: 12, down: 0 },
  orders: null,
  tradein: { cond: "Ideal", box: "Bor" },
};
const saveFavs = () => localStorage.setItem("ab_favs", JSON.stringify([...st.favs]));
const S = () => st.data?.settings || {};
const products = () => st.data?.products || [];
const byId = (id) => products().find((p) => p.id === Number(id));
const catName = (id) => st.data?.categories.find((c) => c.id === id)?.name || "";

/* ---------- API ---------- */
async function api(path, opts = {}) {
  const r = await fetch("/api" + path, {
    ...opts,
    headers: { "content-type": "application/json", "x-init-data": initData(), ...(opts.headers || {}) },
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || "Xatolik yuz berdi");
  return j;
}

/* ---------- Toast ---------- */
let toastT;
function toast(msg, err = false) {
  const el = $("#toast");
  el.textContent = msg;
  el.className = "toast on" + (err ? " err" : "");
  clearTimeout(toastT);
  toastT = setTimeout(() => (el.className = "toast"), 2600);
  if (err) notifyH("error");
}

/* ---------- Helpers ---------- */
const batt = (p) => parseInt(p.specs?.["Batareya"]) || null;
const battCls = (b) => (b >= 90 ? "hi" : b >= 80 ? "mid" : "lo");
const img = (p, i = 0) => p.images?.[i] || "";
const somLine = (n) => (S().usd_rate > 0 ? `≈ ${fmtSom(som(n, S().usd_rate))}` : "");

function imgTag(src, alt, cls = "") {
  if (!src) return `<div class="noimg">${ic("image")}</div>`;
  return `<img class="lz ${cls}" src="${esc(src)}" alt="${esc(alt)}" loading="lazy" decoding="async" onload="this.classList.remove('lz')" onerror="this.style.display='none'">`;
}

function badges(p) {
  const out = [];
  if (p.is_new || p.cond === "Yangi") out.push(`<span class="badge new">Yangi</span>`);
  else if (p.cond && /yangidek/i.test(p.cond)) out.push(`<span class="badge">Yangidek</span>`);
  if (p.hit) out.push(`<span class="badge hot">Hit</span>`);
  return out.length ? `<div class="badges">${out.join("")}</div>` : "";
}

function card(p, i = 0) {
  const b = batt(p);
  const mo = fromMonthly(p.price, S().plans, S());
  return `<article class="card" data-act="open" data-id="${p.id}" style="animation-delay:${Math.min(i, 10) * 35}ms">
    <div class="ph">${imgTag(img(p), p.name)}${badges(p)}
      <button class="fav-btn ${st.favs.has(p.id) ? "on" : ""}" data-act="fav" data-id="${p.id}" aria-label="Sevimli">${ic("heart", "s")}</button>
    </div>
    <div class="ci">
      <div class="n">${esc(p.name)}</div>
      <div class="meta">${p.mem ? `<span>${esc(p.mem)}</span>` : ""}${b ? `<span class="bat ${battCls(b)}">${ic("battery", "xs")}${b}%</span>` : ""}</div>
      <div class="p num">${usd(p.price)}${p.old_price ? `<span class="old">${usd(p.old_price)}</span>` : ""}</div>
      ${mo ? `<div class="mo num">oyiga ${usd(mo)} dan</div>` : ""}
    </div>
  </article>`;
}

/* ---------- Views ---------- */
function filtered() {
  let list = products();
  if (st.cat !== "all") list = list.filter((p) => p.category_id === Number(st.cat));
  if (st.q) {
    const q = st.q.toLowerCase();
    list = list.filter((p) => [p.name, p.mem, p.color, p.cond, catName(p.category_id)].join(" ").toLowerCase().includes(q));
  }
  if (st.sort === "cheap") list = [...list].sort((a, b) => a.price - b.price);
  if (st.sort === "exp") list = [...list].sort((a, b) => b.price - a.price);
  return list;
}

function viewShop() {
  const s = S();
  const plans = planList(s.plans);
  const cats = st.data.categories.filter((c) => products().some((p) => p.category_id === c.id));
  const list = filtered();
  const featured = products().slice(0, 6);
  const showRail = !st.q && st.cat === "all" && st.sort === "new" && featured.length > 2;
  return `
    <section class="hero">
      <div class="eyebrow">${esc(s.shop_name)}</div>
      <h1>${esc(s.tagline || "Ishonch bilan tanlanadigan manzil")}</h1>
      <p>iPhone 11 dan eng so‘nggi modellargacha — tekshirilgan, IMEI ro‘yxatdan o‘tgan telefonlar.</p>
      <div class="perks">
        <span class="perk">${ic("card", "xs")}Muddatli to‘lov</span>
        <span class="perk">${ic("swap", "xs")}Trade-in</span>
        <span class="perk">${ic("shield", "xs")}IMEI kafolat</span>
      </div>
      ${plans.length ? `<div class="plans-strip">${plans.map((p) => `<div><b>${p.months} oy</b><span>+${p.pct}%</span></div>`).join("")}</div>` : ""}
    </section>
    ${showRail ? `<div class="sec-h"><h2>Yangi kelganlar</h2><span>${featured.length} ta</span></div>
      <div class="rail">${featured.map((p) => `<article class="feat" data-act="open" data-id="${p.id}">
        <div class="ph">${imgTag(img(p), p.name)}${badges(p)}</div>
        <div class="info"><div class="n">${esc(p.name)}</div><div class="row"><span class="m">${esc(p.mem || "")}</span><span class="p num">${usd(p.price)}</span></div></div>
      </article>`).join("")}</div>` : ""}
    <div class="sec-h"><h2>Katalog</h2><span>${list.length} ta mahsulot</span></div>
    <div class="filters">
      <label class="search">${ic("search", "s")}<input id="q" type="search" placeholder="Model, xotira yoki rang…" value="${esc(st.q)}" autocomplete="off" enterkeyhint="search"></label>
      <div class="chips">
        <button class="chip ${st.cat === "all" ? "on" : ""}" data-act="cat" data-id="all">Hammasi <span class="c">${products().length}</span></button>
        ${cats.map((c) => `<button class="chip ${String(st.cat) === String(c.id) ? "on" : ""}" data-act="cat" data-id="${c.id}">${esc(c.name)} <span class="c">${products().filter((p) => p.category_id === c.id).length}</span></button>`).join("")}
      </div>
      <div class="sortbar"><span class="lbl">Saralash:</span>
        ${[["new", "Yangi"], ["cheap", "Arzon"], ["exp", "Qimmat"]].map(([k, l]) => `<button class="chip sm ${st.sort === k ? "on" : ""}" data-act="sort" data-id="${k}">${l}</button>`).join("")}
      </div>
    </div>
    ${list.length ? `<div class="grid">${list.map(card).join("")}</div>` : `<div class="empty"><div class="ic">${ic("search")}</div><h3>Hech narsa topilmadi</h3><p>Boshqa so‘z bilan qidirib ko‘ring yoki sotuvchiga yozing — kerakli modelni topib beramiz.</p><button class="btn ghost" data-act="seller">${ic("send", "s")}Sotuvchiga yozish</button></div>`}
  `;
}

function viewFavs() {
  const list = products().filter((p) => st.favs.has(p.id));
  return `<div class="page-h"><h1>Sevimlilar</h1><p>Yoqqan telefonlaringiz shu yerda saqlanadi.</p></div>
    ${list.length ? `<div class="grid" style="margin-top:16px">${list.map(card).join("")}</div>` : `<div class="empty"><div class="ic">${ic("heart")}</div><h3>Hozircha bo‘sh</h3><p>Telefon kartochkasidagi yurakcha tugmasini bosing.</p><button class="btn ghost" data-act="tab" data-id="shop">Katalogga o‘tish</button></div>`}`;
}

const STATUS = { new: "Ko‘rib chiqilmoqda", confirmed: "Tasdiqlandi", done: "Topshirildi", cancelled: "Bekor qilindi" };
function viewOrders() {
  if (!tg?.initData) return `<div class="page-h"><h1>Buyurtmalarim</h1></div><div class="empty"><div class="ic">${ic("bag")}</div><h3>Telegram orqali oching</h3><p>Buyurtmalaringiz tarixi faqat Telegram ichida ko‘rinadi.</p></div>`;
  if (!st.orders) {
    loadOrders();
    return `<div class="page-h"><h1>Buyurtmalarim</h1></div><div class="olist">${'<div class="sk" style="height:132px"></div>'.repeat(3)}</div>`;
  }
  if (!st.orders.length) return `<div class="page-h"><h1>Buyurtmalarim</h1></div><div class="empty"><div class="ic">${ic("bag")}</div><h3>Hali buyurtma yo‘q</h3><p>Yoqqan telefoningizni tanlang — naqd yoki muddatli to‘lovga.</p><button class="btn ghost" data-act="tab" data-id="shop">Katalogni ochish</button></div>`;
  const step = { new: 1, confirmed: 2, done: 3, cancelled: 0 };
  return `<div class="page-h"><h1>Buyurtmalarim</h1><p>Holati o‘zgarganda Telegram orqali xabar olasiz.</p></div>
  <div class="olist">${st.orders.map((o, i) => {
    const it = o.items?.[0];
    const d = new Date(o.created_at).toLocaleDateString("ru-RU");
    const isTi = o.kind === "tradein";
    return `<div class="ocard" style="animation-delay:${i * 40}ms">
      <div class="top-r"><span>#${o.id} · ${d}</span><span class="pill ${o.status}">${STATUS[o.status] || o.status}</span></div>
      <div class="it">${isTi ? `<div class="li" style="padding:0;border:0"><div class="ic">${ic("swap")}</div></div>` : `<img src="${esc(it?.img || "")}" alt="">`}
        <div><div class="t">${isTi ? "Trade-in: " + esc(o.extra?.model) : esc(it?.name)}</div>
        <div class="s num">${isTi ? (o.extra?.want ? "Olmoqchi: " + esc(o.extra.want) : "Baholash so‘rovi") : o.pay === "installment" ? `${o.term} oy · oyiga ${usd(o.monthly)} · boshl. ${usd(o.down || 0)}` : `Naqd · ${usd(o.total)}`}</div></div>
      </div>
      ${o.status !== "cancelled" ? `<div class="steps">${[1, 2, 3].map((n) => `<i class="${step[o.status] >= n ? "on" : ""}"></i>`).join("")}</div>` : ""}
    </div>`;
  }).join("")}</div>`;
}

function viewContacts() {
  const s = S();
  const rows = [];
  if (s.phone) rows.push(`<a class="li" href="tel:${esc(s.phone)}"><div class="ic">${ic("phone", "s")}</div><div class="tx"><small>Telefon</small><b class="num">${esc(s.phone_view || s.phone)}</b></div>${ic("chev", "s")}</a>`);
  if (s.telegram) rows.push(`<button class="li" data-act="seller"><div class="ic">${ic("send", "s")}</div><div class="tx"><small>Sotuvchi bilan yozishish</small><b>@${esc(s.telegram)}</b></div>${ic("chev", "s")}</button>`);
  if (s.channel) rows.push(`<button class="li" data-act="channel"><div class="ic">${ic("megaphone", "s")}</div><div class="tx"><small>Telegram kanal</small><b>@${esc(s.channel)}</b></div>${ic("chev", "s")}</button>`);
  if (s.address) rows.push(`<button class="li" data-act="map"><div class="ic">${ic("pin", "s")}</div><div class="tx"><small>Manzil</small><b>${esc(s.address)}</b></div>${s.map_url ? ic("chev", "s") : ""}</button>`);
  if (s.hours) rows.push(`<div class="li"><div class="ic">${ic("clock", "s")}</div><div class="tx"><small>Ish vaqti</small><b>${esc(s.hours)}</b></div></div>`);
  return `<div class="page-h"><h1>Aloqa</h1></div>
    <div class="contact-hero"><img src="/brand/logo-white.png" alt="${esc(s.shop_name)}"><p>${esc(s.tagline)}</p></div>
    <div class="list">${rows.join("")}</div>
    <div class="list">
      <div class="li"><div class="ic">${ic("shield", "s")}</div><div class="tx"><small>Kafolat</small><b>IMEI ro‘yxatdan o‘tgan telefonlar</b></div></div>
      <div class="li"><div class="ic">${ic("swap", "s")}</div><div class="tx"><small>Trade-in</small><b>Eski telefoningizni yangisiga almashtiring</b></div></div>
      <div class="li"><div class="ic">${ic("card", "s")}</div><div class="tx"><small>Muddatli to‘lov</small><b>${planList(s.plans).map((p) => p.months + " oy").join(" · ")}</b></div></div>
    </div>`;
}

function viewTradein() {
  const t = st.tradein;
  const user = tg?.initDataUnsafe?.user;
  const opt = (k, v) => `<button class="opt ${t[k] === v ? "on" : ""}" data-act="ti-opt" data-k="${k}" data-v="${v}">${v}</button>`;
  return `<div class="page-h"><h1>Trade-in</h1><p>Eski telefoningizni topshiring — qiymati yangi telefon narxidan chegiriladi.</p></div>
    <div class="ti-hero"><div class="ic">${ic("swap")}</div><div><b>Bepul baholash</b><span>So‘rov yuboring, sotuvchi tez orada narxini aytadi.</span></div></div>
    <div class="how"><div><i>1</i>Telefoningiz haqida yozing</div><div><i>2</i>Sotuvchi baholab, narx aytadi</div><div><i>3</i>Farqini naqd yoki muddatli to‘laysiz</div></div>
    <form class="form" id="ti-form" autocomplete="on">
      <div class="field"><label>Telefoningiz modeli *</label><input class="inp" name="model" placeholder="Masalan: iPhone 13 Pro" value="${esc(t.model || "")}" required></div>
      <div class="row2">
        <div class="field"><label>Xotira</label><input class="inp" name="mem" placeholder="128 GB" value="${esc(t.mem || "")}"></div>
        <div class="field"><label>Batareya %</label><input class="inp num" name="battery" inputmode="numeric" placeholder="85" value="${esc(t.battery || "")}"></div>
      </div>
      <div class="field"><label>Holati</label><div class="opts">${["Ideal", "Yaxshi", "O‘rtacha", "Nosoz"].map((v) => opt("cond", v)).join("")}</div></div>
      <div class="field"><label>Karobka va hujjatlar</label><div class="opts">${["Bor", "Yo‘q"].map((v) => opt("box", v)).join("")}</div></div>
      <div class="field"><label>Qaysi telefonni olmoqchisiz?</label>
        <select class="inp" name="want"><option value="">Hali tanlamadim</option>${products().map((p) => `<option ${t.want === `${p.name}${p.mem ? " " + p.mem : ""}` ? "selected" : ""}>${esc(p.name)}${p.mem ? " " + esc(p.mem) : ""}</option>`).join("")}</select></div>
      <div class="row2">
        <div class="field"><label>Ismingiz *</label><input class="inp" name="name" autocomplete="given-name" value="${esc(t.name || user?.first_name || "")}" required></div>
        <div class="field"><label>Telefon *</label><input class="inp num" name="phone" type="tel" inputmode="tel" autocomplete="tel" placeholder="+998" value="${esc(t.phone || "")}" required></div>
      </div>
      ${tg?.requestContact ? `<button type="button" class="link-btn" data-act="contact" data-form="ti-form">${ic("phone", "xs")}Telegram raqamimni yuborish</button>` : ""}
      <button class="btn primary block" style="margin-top:20px" type="submit">${ic("send", "s")}Baholashga yuborish</button>
    </form>`;
}

/* ---------- Product page ---------- */
function openProduct(id, push = true) {
  const p = byId(id);
  if (!p) return toast("Bu mahsulot sotuvdan olingan", true);
  st.product = p;
  const lim = downLimits(p.price, S());
  const plans = planList(S().plans);
  st.pay = { type: plans.length ? "installment" : "cash", term: plans.find((x) => x.months === st.pay.term)?.months || plans[plans.length - 1]?.months, down: lim.min };
  if (push) history.pushState({ p: p.id }, "", "#p=" + p.id);
  renderProduct();
  $("#tabbar").classList.add("away");
  tg?.BackButton?.show();
  haptic();
}

function closeProduct(fromPop = false) {
  const el = $("#page");
  if (!el) return;
  el.classList.add("out");
  $("#cta")?.remove();
  setTimeout(() => el.remove(), 280);
  st.product = null;
  $("#tabbar").classList.remove("away");
  tg?.BackButton?.hide();
  if (!fromPop && location.hash.startsWith("#p=")) history.back();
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
  if (p.mem) h.push(["chip", p.mem, "Xotira"]);
  if (b) h.push(["battery", b + "%", "Batareya"]);
  if (p.cond) h.push(["spark", p.cond, "Holati"]);
  const reg = p.specs?.["Region / SIM"];
  if (reg) h.push(["globe", reg.split(" ")[0], reg.split(" ").slice(1).join(" ") || "Region"]);
  return h.slice(0, 4);
}

function calcHTML(p) {
  const s = S();
  const plans = planList(s.plans);
  const lim = downLimits(p.price, s);
  const pay = st.pay;
  const plan = plans.find((x) => x.months === pay.term) || plans[plans.length - 1];
  if (pay.type === "cash" || !plan) {
    return `<div class="cash-box"><div><small>Naqd to‘lov</small><b class="num">${usd(p.price)}</b>${somLine(p.price) ? `<small class="num">${somLine(p.price)}</small>` : ""}</div>${ic("check")}</div>`;
  }
  const c = calcInstallment(p.price, pay.down, plan.months, plan.pct);
  const pct = p.price ? Math.round((c.down / p.price) * 100) : 0;
  const quick = [0, 20, 30, 50].map((q) => Math.round((p.price * q) / 100)).filter((v, i, a) => v >= lim.min && v <= lim.max && a.indexOf(v) === i);
  const now = new Date();
  const sched = Array.from({ length: plan.months }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() + i + 1, Math.min(now.getDate(), 28));
    return `<div><span>${i + 1}-oy · ${d.toLocaleDateString("ru-RU")}</span><b class="num">${usd(c.monthly)}</b></div>`;
  }).join("");
  return `<div class="calc">
      <div class="lbl"><span>Muddatni tanlang</span><span>ustama foizi</span></div>
      <div class="terms">${plans.map((x) => {
        const cc = calcInstallment(p.price, pay.down, x.months, x.pct);
        return `<button class="term ${x.months === plan.months ? "on" : ""}" data-act="term" data-id="${x.months}"><b>${x.months} oy</b><span>+${x.pct}%</span><em class="num">${usd(cc.monthly)}</em></button>`;
      }).join("")}</div>
      <div class="down">
        <div class="lbl"><span>Boshlang‘ich to‘lov</span><span class="num">${lim.min > 0 ? "kamida " + usd(lim.min) : "ixtiyoriy"}</span></div>
        <div class="down-in"><label class="money"><span>$</span><input id="down" class="num" type="text" inputmode="numeric" value="${c.down}" autocomplete="off"></label><div class="pctbox num">${pct}%</div></div>
        <input id="down-r" type="range" min="${lim.min}" max="${lim.max}" step="5" value="${c.down}" style="--v:${lim.max > lim.min ? ((c.down - lim.min) / (lim.max - lim.min)) * 100 : 0}%">
        ${quick.length ? `<div class="quick">${quick.map((v) => `<button class="${v === c.down ? "on" : ""}" data-act="down" data-id="${v}">${v === 0 ? "0 $" : Math.round((v / p.price) * 100) + "%"}</button>`).join("")}</div>` : ""}
      </div>
    </div>
    <div class="summary">
      <div class="head"><div><small>Oylik to‘lov</small><div class="mo num">${usd(c.monthly)} <i>× ${c.months} oy</i></div>${somLine(c.monthly) ? `<div class="mo-som num">${somLine(c.monthly)} / oy</div>` : ""}</div></div>
      <div class="rows">
        <div class="r"><span>Telefon narxi</span><b class="num">${usd(c.price)}</b></div>
        <div class="r"><span>Boshlang‘ich to‘lov</span><b class="num">${usd(c.down)}</b></div>
        <div class="r"><span>Qolgan summa</span><b class="num">${usd(c.rest)}</b></div>
        <div class="r"><span>Ustama (+${c.pct}%)</span><b class="num">${usd(c.markup)}</b></div>
        <div class="r tot"><span>Jami to‘lov</span><b class="num">${usd(c.total)}</b></div>
      </div>
      ${c.rest > 0 ? `<details class="sched"><summary>To‘lov jadvali ${ic("down", "s")}</summary><div class="sched-list">${c.down ? `<div><span>Bugun · boshlang‘ich</span><b class="num">${usd(c.down)}</b></div>` : ""}${sched}</div></details>` : ""}
    </div>
    ${s.docs ? `<p class="fineprint">${esc(s.docs)}</p>` : ""}`;
}

function ctaHTML(p) {
  const plans = planList(S().plans);
  const plan = plans.find((x) => x.months === st.pay.term);
  if (st.pay.type === "installment" && plan) {
    const c = calcInstallment(p.price, st.pay.down, plan.months, plan.pct);
    return `<div class="sum"><small>${c.months} oy · boshl. ${usd(c.down)}</small><b class="num">${usd(c.monthly)}/oy</b></div><button class="btn primary" data-act="checkout">${ic("bag", "s")}Buyurtma berish</button>`;
  }
  return `<div class="sum"><small>Naqd to‘lov</small><b class="num">${usd(p.price)}</b></div><button class="btn primary" data-act="checkout">${ic("bag", "s")}Buyurtma berish</button>`;
}

function renderProduct() {
  const p = st.product;
  const plans = planList(S().plans);
  const imgs = p.images?.length ? p.images : [""];
  const html = `
    <div class="gallery">
      <div class="gal-top"><button class="glass-btn" data-act="close" aria-label="Orqaga">${ic("back")}</button>
        <div class="r"><button class="glass-btn" data-act="share" aria-label="Ulashish">${ic("share", "s")}</button><button class="glass-btn ${st.favs.has(p.id) ? "on" : ""}" data-act="fav" data-id="${p.id}" aria-label="Sevimli">${ic("heart", "s")}</button></div></div>
      <div class="gal-track" id="gal">${imgs.map((u) => (u ? `<img src="${esc(u)}" alt="${esc(p.name)}">` : `<div class="ph" style="flex:none;width:100%"><div class="noimg">${ic("image")}</div></div>`)).join("")}</div>
      ${imgs.length > 1 ? `<div class="gal-dots">${imgs.map((_, i) => `<i class="${i ? "" : "on"}"></i>`).join("")}</div>` : ""}
    </div>
    <div class="pd">
      <div class="cat">${esc(catName(p.category_id))}</div>
      <h1>${esc(p.name)}</h1>
      <div class="sub">${[p.mem, p.color].filter(Boolean).map(esc).join(" · ")}</div>
      <div class="price-row"><span class="big num">${usd(p.price)}</span>${p.old_price ? `<span class="old num">${usd(p.old_price)}</span>` : ""}</div>
      ${somLine(p.price) ? `<div class="price-row" style="margin-top:2px"><span class="som num">${somLine(p.price)}</span></div>` : ""}
      ${highlights(p).length ? `<div class="hl">${highlights(p).map(([i, b, s]) => `<div>${ic(i, "s")}<b>${esc(b)}</b><span>${esc(s)}</span></div>`).join("")}</div>` : ""}
      ${p.description ? `<div class="desc">${esc(p.description)}</div>` : ""}

      <div class="block"><h3>To‘lov usuli</h3>
        ${plans.length ? `<div class="seg"><div class="knob ${st.pay.type === "cash" ? "r" : ""}"></div><button class="${st.pay.type === "installment" ? "on" : ""}" data-act="paytype" data-id="installment">Muddatli to‘lov</button><button class="${st.pay.type === "cash" ? "on" : ""}" data-act="paytype" data-id="cash">Naqd</button></div>` : ""}
        <div id="calc">${calcHTML(p)}</div>
      </div>

      ${specRows(p).length ? `<div class="block"><h3>Xususiyatlari</h3><div class="specs">${specRows(p).map(([k, v]) => `<div><span>${esc(k)}</span><b>${esc(v)}</b></div>`).join("")}</div></div>` : ""}
      <div class="block"><div class="trust">
        <div>${ic("shield", "s")}IMEI ro‘yxatdan o‘tgan</div>
        <div>${ic("swap", "s")}Trade-in mavjud</div>
        <div>${ic("check", "s")}Holati tekshirilgan</div>
        <div>${ic("pin", "s")}Do‘konda ko‘rish mumkin</div>
      </div></div>
    </div>`;
  let page = $("#page");
  if (!page) {
    page = document.createElement("div");
    page.id = "page";
    page.className = "page";
    document.body.appendChild(page);
  }
  page.innerHTML = html;
  page.scrollTop = 0;
  let cta = $("#cta");
  if (!cta) {
    cta = document.createElement("div");
    cta.id = "cta";
    cta.className = "cta";
    document.body.appendChild(cta);
  }
  cta.innerHTML = ctaHTML(p);
  const gal = $("#gal");
  gal?.addEventListener("scroll", () => {
    const i = Math.round(gal.scrollLeft / gal.clientWidth);
    page.querySelectorAll(".gal-dots i").forEach((d, j) => d.classList.toggle("on", i === j));
  }, { passive: true });
}

function refreshCalc() {
  const p = st.product;
  if (!p) return;
  const calc = $("#calc");
  const focused = document.activeElement?.id;
  calc.innerHTML = calcHTML(p);
  $("#cta").innerHTML = ctaHTML(p);
  if (focused === "down") {
    const el = $("#down");
    el.focus();
    el.setSelectionRange(el.value.length, el.value.length);
  }
}

function setDown(v, clampNow = true) {
  const p = st.product;
  const lim = downLimits(p.price, S());
  v = Math.round(Number(String(v).replace(/\D/g, "")) || 0);
  st.pay.down = clampNow ? Math.max(lim.min, Math.min(lim.max, v)) : v;
}

/* ---------- Checkout ---------- */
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
  if (!st.product) tg?.BackButton?.hide();
}

function payRows(p) {
  const plans = planList(S().plans);
  const plan = plans.find((x) => x.months === st.pay.term);
  if (st.pay.type === "installment" && plan) {
    const c = calcInstallment(p.price, st.pay.down, plan.months, plan.pct);
    return `<div class="r"><span>Muddatli to‘lov</span><b>${c.months} oy (+${c.pct}%)</b></div>
      <div class="r"><span>Boshlang‘ich</span><b class="num">${usd(c.down)}</b></div>
      <div class="r"><span>Oylik</span><b class="num">${usd(c.monthly)}</b></div>
      <div class="r"><span>Jami</span><b class="num">${usd(c.total)}</b></div>`;
  }
  return `<div class="r"><span>Naqd to‘lov</span><b class="num">${usd(p.price)}</b></div>`;
}

function openCheckout() {
  const p = st.product;
  const user = tg?.initDataUnsafe?.user;
  const saved = JSON.parse(localStorage.getItem("ab_me") || "{}");
  openSheet(`
    <h2>Buyurtmani rasmiylashtirish</h2>
    <p class="lead">Ma’lumotlaringizni qoldiring — sotuvchi siz bilan bog‘lanadi.</p>
    <div class="mini"><img src="${esc(img(p))}" alt=""><div><div class="t">${esc(p.name)}</div><div class="s">${esc([p.mem, p.color].filter(Boolean).join(" · "))}</div></div></div>
    <div class="paybox">${payRows(p)}</div>
    <form id="co-form" autocomplete="on">
      <div class="field"><label>Ismingiz</label><input class="inp" name="name" autocomplete="name" value="${esc(saved.name || [user?.first_name, user?.last_name].filter(Boolean).join(" "))}" required></div>
      <div class="field"><label>Telefon raqamingiz</label><input class="inp num" name="phone" type="tel" inputmode="tel" autocomplete="tel" placeholder="+998 __ ___ __ __" value="${esc(saved.phone || "")}" required>
        ${tg?.requestContact ? `<button type="button" class="link-btn" data-act="contact" data-form="co-form">${ic("phone", "xs")}Telegram raqamimni yuborish</button>` : ""}</div>
      <div class="field"><label>Izoh (ixtiyoriy)</label><textarea class="inp" name="note" placeholder="Qulay vaqt, savollar…"></textarea></div>
      <button class="btn primary block" style="margin-top:18px" type="submit">${ic("check", "s")}Buyurtmani tasdiqlash</button>
      <p class="fineprint">Hech qanday oldindan to‘lov talab qilinmaydi.</p>
    </form>`);
}

function phoneOk(v) {
  return String(v).replace(/\D/g, "").length >= 9;
}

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
    const r = await api("/orders", {
      method: "POST",
      body: JSON.stringify({ product_id: p.id, name: f.name, phone: f.phone, note: f.note, pay: st.pay.type === "installment" ? { type: "installment", term: st.pay.term, down: st.pay.down } : { type: "cash" } }),
    });
    localStorage.setItem("ab_me", JSON.stringify({ name: f.name, phone: f.phone }));
    st.orders = null;
    notifyH("success");
    $("#sheet").innerHTML = `<div class="grab"></div><div class="success">
      <div class="ok"><svg class="i" viewBox="0 0 24 24"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg></div>
      <h2>Buyurtma #${r.id} qabul qilindi!</h2>
      <p>Sotuvchi tez orada ${esc(f.phone)} raqamiga qo‘ng‘iroq qiladi.</p>
      <div class="paybox" style="text-align:left;margin-bottom:18px">${payRows(p)}</div>
      <div class="btns"><button class="btn primary block" data-act="go-orders">Buyurtmalarim</button><button class="btn ghost block" data-act="go-shop">Katalogga qaytish</button></div>
    </div>`;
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
    openSheet(`<div class="success"><div class="ok"><svg class="i" viewBox="0 0 24 24"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg></div>
      <h2>So‘rov #${r.id} yuborildi!</h2><p>Sotuvchi telefoningizni baholab, siz bilan bog‘lanadi.</p>
      <div class="btns"><button class="btn primary block" data-act="go-shop">Katalogni ko‘rish</button></div></div>`);
    render();
  } catch (e) {
    btn.disabled = false;
    toast(e.message, true);
  }
}

async function loadOrders() {
  try {
    st.orders = (await api("/orders/mine")).orders;
  } catch {
    st.orders = [];
  }
  if (st.tab === "orders") render();
}

/* ---------- Render ---------- */
const TABS = [
  ["shop", "grid", "Katalog"],
  ["favs", "heart", "Sevimli"],
  ["tradein", "swap", "Trade-in"],
  ["orders", "bag", "Buyurtmalar"],
  ["contacts", "chat", "Aloqa"],
];
function renderTabs() {
  $("#tabbar").innerHTML = TABS.map(([k, i, l]) => `<button class="tab ${st.tab === k ? "on" : ""}" data-act="tab" data-id="${k}">${ic(i)}${l}${k === "favs" && st.favs.size ? `<span class="dot">${st.favs.size}</span>` : ""}</button>`).join("");
}
function render() {
  const v = { shop: viewShop, favs: viewFavs, orders: viewOrders, contacts: viewContacts, tradein: viewTradein }[st.tab];
  $("#view").innerHTML = v();
  renderTabs();
}

function skeleton() {
  $("#view").innerHTML = `<div class="sk" style="height:250px;margin:6px 16px 18px;border-radius:28px"></div>
    <div class="sk" style="height:46px;margin:0 16px 16px;border-radius:15px"></div>
    <div class="grid">${'<div class="sk" style="aspect-ratio:1/1.5"></div>'.repeat(4)}</div>`;
}

/* ---------- Events ---------- */
document.addEventListener("click", (e) => {
  const el = e.target.closest("[data-act]");
  if (!el) return;
  const { act, id } = el.dataset;
  switch (act) {
    case "open": return openProduct(id);
    case "close": return closeProduct();
    case "fav": {
      e.stopPropagation();
      const n = Number(id);
      st.favs.has(n) ? st.favs.delete(n) : st.favs.add(n);
      saveFavs();
      haptic("medium");
      document.querySelectorAll(`[data-act=fav][data-id="${n}"]`).forEach((b) => b.classList.toggle("on", st.favs.has(n)));
      if (st.tab === "favs" && !st.product) render();
      else renderTabs();
      return;
    }
    case "cat": st.cat = id; haptic(); return render();
    case "sort": st.sort = id; haptic(); return render();
    case "tab":
      st.tab = id;
      if (id === "orders") st.orders = null;
      haptic();
      render();
      return window.scrollTo({ top: 0 });
    case "paytype": st.pay.type = id; haptic(); {
      const seg = el.closest(".seg");
      seg.querySelector(".knob").classList.toggle("r", id === "cash");
      seg.querySelectorAll("button").forEach((b) => b.classList.toggle("on", b === el));
    } return refreshCalc();
    case "term": st.pay.term = Number(id); haptic(); return refreshCalc();
    case "down": setDown(id); haptic(); return refreshCalc();
    case "checkout": haptic("medium"); return openCheckout();
    case "sheet-close": return closeSheet();
    case "go-orders": closeSheet(true); closeProduct(); st.tab = "orders"; st.orders = null; return render();
    case "go-shop": closeSheet(true); closeProduct(); st.tab = "shop"; render(); return window.scrollTo({ top: 0 });
    case "share": {
      const p = st.product;
      const bot = st.data?.bot;
      const link = bot ? `https://t.me/${bot}?start=p_${p.id}` : location.href;
      const text = `${p.name}${p.mem ? " " + p.mem : ""} — ${usd(p.price)} | ${S().shop_name}`;
      const url = `https://t.me/share/url?url=${encodeURIComponent(link)}&text=${encodeURIComponent(text)}`;
      return tg?.openTelegramLink ? tg.openTelegramLink(url) : window.open(url, "_blank");
    }
    case "seller": {
      const u = `https://t.me/${S().telegram}`;
      return tg?.openTelegramLink ? tg.openTelegramLink(u) : window.open(u, "_blank");
    }
    case "channel": {
      const u = `https://t.me/${S().channel}`;
      return tg?.openTelegramLink ? tg.openTelegramLink(u) : window.open(u, "_blank");
    }
    case "map": {
      if (!S().map_url) {
        navigator.clipboard?.writeText(S().address);
        return toast("Manzil nusxalandi");
      }
      return tg?.openLink ? tg.openLink(S().map_url) : window.open(S().map_url, "_blank");
    }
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
  if (e.target.id === "q") {
    st.q = e.target.value.trim();
    clearTimeout(st._qt);
    st._qt = setTimeout(() => {
      const pos = e.target.selectionStart;
      render();
      const q = $("#q");
      q.focus();
      q.setSelectionRange(pos, pos);
    }, 220);
  }
  if (e.target.id === "down-r") {
    setDown(e.target.value);
    refreshCalc();
  }
  if (e.target.id === "down") {
    const raw = e.target.value.replace(/\D/g, "");
    e.target.value = raw;
    setDown(raw, false);
    clearTimeout(st._dt);
    st._dt = setTimeout(() => {
      setDown(raw);
      refreshCalc();
    }, 700);
  }
});
document.addEventListener("change", (e) => {
  if (e.target.id === "down") {
    setDown(e.target.value);
    refreshCalc();
  }
});
document.addEventListener("submit", (e) => {
  e.preventDefault();
  if (e.target.id === "co-form") submitCheckout(e.target);
  if (e.target.id === "ti-form") submitTradein(e.target);
});
window.addEventListener("popstate", () => {
  if ($("#sheet")) closeSheet();
  if (st.product && !location.hash.startsWith("#p=")) closeProduct(true);
});
window.addEventListener("scroll", () => $(".top").classList.toggle("scrolled", scrollY > 8), { passive: true });
tg?.BackButton?.onClick(() => {
  if ($("#sheet")) return closeSheet();
  if (st.product) return closeProduct();
});

/* ---------- Start ---------- */
async function boot() {
  try {
    tg?.ready();
    tg?.expand();
    tg?.setHeaderColor?.("#04070d");
    tg?.setBackgroundColor?.("#04070d");
    tg?.setBottomBarColor?.("#04070d");
    tg?.disableVerticalSwipes?.();
  } catch {}
  renderTabs();
  skeleton();
  try {
    st.data = await api("/catalog");
  } catch (e) {
    $("#view").innerHTML = `<div class="empty"><div class="ic">${ic("refresh")}</div><h3>Ulanishda xatolik</h3><p>${esc(e.message)}</p><button class="btn ghost" onclick="location.reload()">Qayta urinish</button></div>`;
    return;
  }
  document.title = S().shop_name;
  render();
  const m = /#p=(\d+)/.exec(location.hash);
  if (m) {
    history.replaceState(null, "", location.pathname);
    openProduct(m[1]);
  }
}
boot();
