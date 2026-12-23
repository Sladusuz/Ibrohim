// APPLE BAGDAD — admin panel
import { calcInstallment, planList, usd } from "./calc.js";
import { parsePost } from "./parse.js";
import { ic } from "./icons.js";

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

const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const haptic = (t = "light") => { try { tg?.HapticFeedback?.impactOccurred(t); } catch {} };
const notifyH = (t = "success") => { try { tg?.HapticFeedback?.notificationOccurred(t); } catch {} };

const st = {
  token: localStorage.getItem("ab_admin") || "",
  tab: "orders",
  ofilter: "new",
  orders: null,
  counts: {},
  data: null,
  me: null,
  pq: "",
  pfilter: "on",
  period: "month",
  off: 0,
  metric: "revenue",
  stats: null,
  selBar: null,
  form: null,
};

async function api(path, opts = {}) {
  const r = await fetch("/api" + path, {
    ...opts,
    headers: { "content-type": "application/json", authorization: "Bearer " + st.token, "x-init-data": tg?.initData || "", ...(opts.headers || {}) },
  });
  const j = await r.json().catch(() => ({}));
  if (r.status === 401 && path !== "/admin/login") {
    logout();
    throw new Error("Sessiya tugadi, qayta kiring");
  }
  if (!r.ok) throw new Error(j.error || "Xatolik");
  return j;
}

let toastT;
function toast(msg, err = false) {
  const el = $("#toast");
  el.textContent = msg;
  el.className = "toast on" + (err ? " err" : "");
  clearTimeout(toastT);
  toastT = setTimeout(() => (el.className = "toast"), 2600);
  err ? notifyH("error") : haptic();
}
const confirmBox = (msg) => new Promise((res) => (tg?.showConfirm ? tg.showConfirm(msg, res) : res(confirm(msg))));
const ago = (t) => {
  const m = Math.round((Date.now() - t) / 6e4);
  if (m < 1) return "hozirgina";
  if (m < 60) return `${m} daq oldin`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} soat oldin`;
  return new Date(t).toLocaleDateString("ru-RU") + " " + new Date(t).toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" });
};
const S = () => st.data?.settings || {};

/* ---------------- Login ---------------- */
function logout() {
  st.token = "";
  localStorage.removeItem("ab_admin");
  renderLogin();
}
function renderLogin() {
  $("#tabbar").classList.add("hidden");
  $(".fab")?.remove();
  const inTg = !!tg?.initData;
  $("#view").innerHTML = `<div class="login">
    <img src="/brand/logo-white.png?v=4" alt="">
    <h1>Admin panel</h1>
    ${inTg
      ? `<p>Parolni kiriting</p>
         <form id="login-f"><input class="inp" type="password" name="password" placeholder="Parol" autocomplete="current-password" autofocus>
         <button class="btn primary block" style="margin-top:12px" type="submit">Kirish</button></form>`
      : `<p>Admin panel faqat Telegram ichida ochiladi.<br>Botga <b>/admin parol</b> yuboring.</p>`}
  </div>`;
}
async function doLogin(form) {
  const btn = form.querySelector("button");
  btn.disabled = true;
  try {
    const r = await api("/admin/login", { method: "POST", body: JSON.stringify({ password: form.password.value }) });
    st.token = r.token;
    localStorage.setItem("ab_admin", r.token);
    notifyH("success");
    start();
  } catch (e) {
    btn.disabled = false;
    toast(e.message, true);
  }
}

/* ---------------- Orders ---------------- */
const OST = { new: ["Yangi", "new"], confirmed: ["Tasdiqlangan", "confirmed"], done: ["Topshirilgan", "done"], cancelled: ["Bekor", "cancelled"] };
async function loadOrders(silent = false) {
  try {
    const r = await api("/admin/orders" + (st.ofilter === "all" ? "" : "?status=" + st.ofilter));
    const prevNew = st.counts.new || 0;
    st.orders = r.orders;
    st.counts = r.counts;
    if (silent && (st.counts.new || 0) > prevNew) {
      notifyH("success");
      toast("🛒 Yangi buyurtma keldi!");
    }
  } catch (e) {
    if (!silent) toast(e.message, true);
  }
  if (st.tab === "orders") render();
  renderTabs();
}

function orderCard(o, i) {
  const it = o.items?.[0] || {};
  const x = o.extra || {};
  const isTi = o.kind === "tradein";
  let body;
  if (isTi) {
    body = `<div class="prod"><div class="ph0">${ic("swap")}</div><div><div class="t">Trade-in: ${esc(x.model)}</div><div class="s">${[x.mem, x.battery ? "🔋 " + x.battery + "%" : "", x.cond, x.box ? "Karobka: " + x.box : ""].filter(Boolean).map(esc).join(" · ")}</div></div></div>
      ${x.want ? `<div class="kv"><span>Olmoqchi</span><b class="hl2">${esc(x.want)}</b></div>` : ""}`;
  } else {
    const pay = o.pay === "installment"
      ? (() => {
          const c = calcInstallment(it.price, o.down || 0, o.term, x.pct ?? 0);
          return `<div class="kv num"><span>To‘lov</span><b class="hl2">Muddatli · ${o.term} oy (+${x.pct ?? "?"}%)</b>
            <span>Boshlang‘ich</span><b>${usd(o.down || 0)}</b><span>Qolgan + ustama</span><b>${usd(c.rest)} + ${usd(c.markup)}</b>
            <span>Oylik</span><b class="hl2">${usd(o.monthly)} × ${o.term}</b><span>Jami</span><b>${usd(o.total)}</b></div>`;
        })()
      : `<div class="kv num"><span>To‘lov</span><b>Naqd</b><span>Summa</span><b class="hl2">${usd(o.total)}</b></div>`;
    body = `<div class="prod">${it.img ? `<img src="${esc(it.img)}" alt="">` : `<div class="ph0">${ic("image")}</div>`}<div><div class="t">${esc(it.name)}</div><div class="s num">${[it.mem, usd(it.price)].filter(Boolean).map(esc).join(" · ")}</div></div></div>${pay}`;
  }
  const phone = String(o.phone || "").replace(/[^\d+]/g, "");
  const acts = o.status === "new"
    ? `<button class="btn xs green" data-act="ost" data-id="${o.id}" data-st="confirmed">${ic("check", "xs")}Tasdiqlash</button><button class="btn xs red" data-act="ost" data-id="${o.id}" data-st="cancelled">Bekor</button>`
    : o.status === "confirmed"
      ? `<button class="btn xs blue" data-act="ost" data-id="${o.id}" data-st="done">${ic("box", "xs")}Topshirildi</button><button class="btn xs red" data-act="ost" data-id="${o.id}" data-st="cancelled">Bekor</button>`
      : `<button class="btn xs ghost" data-act="ost" data-id="${o.id}" data-st="new">Qayta ochish</button>`;
  return `<div class="ord ${o.status === "new" ? "is-new" : ""}" style="animation-delay:${Math.min(i, 8) * 30}ms">
    <div class="oh"><span><b>#${o.id}</b>${isTi ? "Trade-in · " : ""}${ago(o.created_at)}</span><span class="pill ${o.status}">${OST[o.status]?.[0] || o.status}</span></div>
    <div class="ob">${body}
      <div class="cust"><div class="av">${esc((o.name || "?").trim()[0]?.toUpperCase() || "?")}</div>
        <div><div class="nm">${esc(o.name)}</div><div class="pn num">${esc(o.phone)}</div></div>
        <div class="act"><a href="tel:${esc(phone)}" aria-label="Qo‘ng‘iroq">${ic("phone", "s")}</a>${o.tg_user ? `<button data-act="tgu" data-id="${esc(o.tg_user)}" aria-label="Telegram">${ic("send", "s")}</button>` : `<button data-act="copy" data-id="${esc(o.phone)}" aria-label="Nusxa">${ic("copy", "s")}</button>`}</div>
      </div>
      ${o.note ? `<div class="note">💬 ${esc(o.note)}</div>` : ""}
    </div>
    <div class="of">${acts}<button class="btn xs ghost more" data-act="odel" data-id="${o.id}" aria-label="O‘chirish">${ic("trash", "xs")}</button></div>
  </div>`;
}

function viewOrders() {
  const c = st.counts;
  const total = Object.values(c).reduce((a, b) => a + b, 0);
  const chips = [["new", "Yangi", c.new], ["confirmed", "Tasdiqlangan", c.confirmed], ["done", "Topshirilgan", c.done], ["cancelled", "Bekor", c.cancelled], ["all", "Hammasi", total]];
  return `<div class="adm-h"><div><h1>Buyurtmalar</h1><div class="sub">Yangi buyurtmalar avtomatik yangilanadi</div></div><button class="icon-btn" data-act="reload-orders">${ic("refresh", "s")}</button></div>
    <div class="chips">${chips.map(([k, l, n]) => `<button class="chip ${st.ofilter === k ? "on" : ""}" data-act="ofilter" data-id="${k}">${l}${n ? ` <span class="c">${n}</span>` : ""}</button>`).join("")}</div>
    ${!st.orders ? `<div class="olist">${'<div class="sk" style="height:220px"></div>'.repeat(2)}</div>`
      : st.orders.length ? `<div class="olist">${st.orders.map(orderCard).join("")}</div>`
      : `<div class="empty"><div class="ic">${ic("bag")}</div><h3>${st.ofilter === "new" ? "Yangi buyurtma yo‘q" : "Bo‘sh"}</h3><p>Buyurtma kelganda shu yerda va Telegramda ko‘rasiz.</p></div>`}`;
}

/* ---------------- Mijozlar ---------------- */
async function loadCustomers() {
  try { st.cust = await api("/admin/customers"); } catch (e) { st.cust = { customers: [], total: 0, week: 0, buyers: 0 }; toast(e.message, true); }
  if (st.tab === "customers") render();
}
function viewCustomers() {
  const head = `<div class="adm-h"><div><h1>Mijozlar</h1><div class="sub">Ro‘yxatdan o‘tgan foydalanuvchilar</div></div><button class="icon-btn" data-act="reload-cust">${ic("refresh", "s")}</button></div>`;
  if (!st.cust) return head + `<div class="olist">${'<div class="sk" style="height:84px"></div>'.repeat(4)}</div>`;
  const c = st.cust;
  const q = (st.cq || "").toLowerCase().trim();
  const list = q ? c.customers.filter((x) => `${x.name} ${x.phone} ${x.username || ""}`.toLowerCase().includes(q)) : c.customers;
  const d = (t) => new Date(t).toLocaleDateString("ru-RU", { day: "2-digit", month: "2-digit", year: "2-digit" });
  return head + `<div class="cstats"><div><b>${c.total}</b><span>Jami</span></div><div><b>${c.week}</b><span>Shu hafta</span></div><div><b>${c.buyers}</b><span>Buyurtma bergan</span></div></div>
    <div class="toolbar"><label class="search">${ic("search", "s")}<input id="cq" type="search" placeholder="Ism, telefon yoki @username…" value="${esc(st.cq || "")}"></label></div>
    ${list.length ? `<div class="clist">${list.map((x) => `<div class="ccard">
      <div class="cav">${esc((x.name || "?")[0].toUpperCase())}</div>
      <div class="cm"><b>${esc(x.name)}${x.verified ? ` <i class="vb" title="Telegram raqami tasdiqlangan">${ic("check", "xs")}</i>` : ""}</b>
        <a class="num" href="tel:${esc(x.phone)}">${esc(x.phone_view)}</a>
        <small>${x.username ? `<a href="https://t.me/${esc(x.username)}">@${esc(x.username)}</a> · ` : `<a href="tg://user?id=${x.tg_id}">Telegram</a> · `}${d(x.created_at)} · ${x.lang === "ru" ? "RU" : "UZ"}</small></div>
      <div class="co">${x.orders ? `<b>${x.orders}</b><span>buyurtma</span>${x.spent ? `<em>${usd(x.spent)}</em>` : ""}` : `<span>buyurtma yo‘q</span>`}</div>
    </div>`).join("")}</div>`
    : `<div class="empty"><div class="ic">${ic("user")}</div><h3>${q ? "Topilmadi" : "Hali mijoz yo‘q"}</h3><p>Mijozlar do‘konda ro‘yxatdan o‘tganda shu yerda ko‘rinadi.</p></div>`}`;
}

/* ---------------- Products ---------------- */
const catName = (id) => st.data.categories.find((c) => c.id === id)?.name || "—";
function viewProducts() {
  const all = st.data.products;
  let list = all;
  if (st.pfilter === "on") list = list.filter((p) => p.active);
  if (st.pfilter === "off") list = list.filter((p) => !p.active);
  if (st.pq) {
    const q = st.pq.toLowerCase();
    list = list.filter((p) => (p.name + " " + (p.mem || "")).toLowerCase().includes(q));
  }
  const ls = (() => { try { return JSON.parse(S().last_sync || "null"); } catch { return null; } })();
  const syncOn = S().sync_enabled !== "0";
  return `<div class="adm-h"><div><h1>Mahsulotlar</h1><div class="sub">${all.filter((p) => p.active).length} ta sotuvda · ${all.filter((p) => !p.active).length} ta sotilgan</div></div></div>
    <div class="sync-card"><div class="ic">${ic("megaphone", "s")}</div>
      <div class="tx"><b>Kanal: @${esc(S().channel)}</b>${syncOn ? `Avto-sinxronlash yoqilgan${ls ? ` · oxirgi: ${ago(ls.at)}` : ""}` : "Avto-sinxronlash o‘chirilgan"}</div>
      <button class="btn xs blue" data-act="import" id="imp-btn">${ic("refresh", "xs")}Yangilash</button></div>
    <div class="toolbar"><label class="search">${ic("search", "s")}<input id="pq" type="search" placeholder="Qidirish…" value="${esc(st.pq)}"></label></div>
    <div class="chips">${[["on", "Sotuvda"], ["off", "Sotilgan"], ["all", "Hammasi"]].map(([k, l]) => `<button class="chip sm ${st.pfilter === k ? "on" : ""}" data-act="pfilter" data-id="${k}">${l}</button>`).join("")}</div>
    <div class="plist">${list.length ? list.map((p, i) => `<div class="prow ${p.active ? "" : "off"}" style="animation-delay:${Math.min(i, 12) * 20}ms">
        ${p.images[0] ? `<img src="${esc(p.images[0])}" alt="" data-act="pedit" data-id="${p.id}">` : `<div class="ph0" data-act="pedit" data-id="${p.id}">${ic("image")}</div>`}
        <div class="tx" data-act="pedit" data-id="${p.id}"><b>${esc(p.name)}</b><span>${esc([catName(p.category_id), p.mem, p.specs?.["Batareya"]].filter(Boolean).join(" · "))}</span><span class="pr num">${usd(p.price)}</span></div>
        <div class="sw-col"><button class="switch ${p.active ? "on" : ""}" data-act="ptoggle" data-id="${p.id}" aria-label="Sotuvda"></button>${p.active ? "Sotuvda" : "Sotildi"}</div>
      </div>`).join("") : `<div class="empty"><div class="ic">${ic("box")}</div><h3>Mahsulot yo‘q</h3><p>“+” tugmasi bilan qo‘shing yoki kanaldan yangilang.</p></div>`}</div>`;
}

const SPEC_FIELDS = [
  ["battery", "Batareya", "%"],
  ["cycle", "Zaryad sikli", ""],
  ["region", "Region / SIM", ""],
  ["box", "Komplekt", ""],
  ["imei", "IMEI", ""],
  ["warranty", "Kafolat", ""],
];
function productToForm(p) {
  const sp = { ...(p?.specs || {}) };
  const f = {
    id: p?.id || null,
    name: p?.name || "",
    category_id: p?.category_id || st.data.categories[0]?.id || "",
    price: p?.price || "",
    old_price: p?.old_price || "",
    mem: p?.mem || "",
    color: p?.color || sp["Rangi"] || "",
    cond: p?.cond || sp["Holati"] || "",
    description: p?.description || "",
    images: [...(p?.images || [])],
    is_new: p ? !!p.is_new : false,
    hit: p ? !!p.hit : false,
    active: p ? !!p.active : true,
    tradein: p ? sp["Trade-in"] === "Mavjud" : true,
    extra: {},
  };
  for (const [k, label, unit] of SPEC_FIELDS) {
    f[k] = String(sp[label] || "").replace(unit, "");
    delete sp[label];
  }
  delete sp["Rangi"]; delete sp["Holati"]; delete sp["Trade-in"];
  f.extra = sp;
  return f;
}
function formToProduct(f) {
  const specs = { ...f.extra };
  for (const [k, label, unit] of SPEC_FIELDS) if (String(f[k]).trim()) specs[label] = String(f[k]).trim() + unit;
  if (f.cond) specs["Holati"] = f.cond;
  if (f.color) specs["Rangi"] = f.color;
  if (f.tradein) specs["Trade-in"] = "Mavjud";
  return {
    name: f.name, category_id: Number(f.category_id) || null, price: Number(f.price), old_price: Number(f.old_price) || null,
    mem: f.mem, color: f.color, cond: f.cond, description: f.description, images: f.images, specs,
    is_new: f.is_new, hit: f.hit, active: f.active,
  };
}

function openProductForm(p) {
  st.form = productToForm(p);
  renderForm();
}
function renderForm() {
  const f = st.form;
  const inp = (k, label, attrs = "") => `<div class="field"><label>${label}</label><input class="inp" name="${k}" value="${esc(f[k])}" ${attrs}></div>`;
  const tog = (k, label) => `<div class="tog"><span>${label}</span><button type="button" class="switch ${f[k] ? "on" : ""}" data-act="ftog" data-id="${k}"></button></div>`;
  const html = `
    <h2>${f.id ? "Mahsulotni tahrirlash" : "Yangi mahsulot"}</h2>
    <p class="lead">Kanal postini qo‘ysangiz, maydonlar avtomatik to‘ladi.</p>
    ${f.id ? "" : `<div class="paste"><p>📋 Telegram post matnini shu yerga qo‘ying:</p><textarea class="inp" id="paste" placeholder="#iPhone 16 Pro&#10;📂 128 GB&#10;⚡️ 88&#10;💰 narxi 795"></textarea><button type="button" class="btn xs blue" style="margin-top:8px" data-act="parse">${ic("spark", "xs")}Avtomatik to‘ldirish</button></div>`}
    <div class="sec-t">Rasmlar</div>
    <div class="imgs">${f.images.map((u, i) => `<div class="it ${i ? "" : "first"}" data-act="imain" data-id="${i}"><img src="${esc(u)}" alt="">${i ? "" : `<span class="main">Asosiy</span>`}<button type="button" class="x" data-act="idel" data-id="${i}">${ic("close")}</button></div>`).join("")}
      ${f.images.length < 10 ? `<label class="add" id="add-lbl">${ic("plus")}<input type="file" id="files" accept="image/*" multiple hidden></label>` : ""}</div>
    <p class="hint" style="font-size:12px;color:var(--text-3);margin:6px 2px 0">Rasm ustiga bossangiz — asosiy rasm bo‘ladi.</p>
    <form id="pform">
      <div class="sec-t">Asosiy</div>
      ${inp("name", "Nomi *", 'placeholder="iPhone 16 Pro" required')}
      <div class="row2">
        <div class="field"><label>Narxi ($) *</label><input class="inp num" name="price" inputmode="numeric" value="${esc(f.price)}" required></div>
        <div class="field"><label>Eski narx ($)</label><input class="inp num" name="old_price" inputmode="numeric" value="${esc(f.old_price || "")}" placeholder="chegirma uchun"></div>
      </div>
      <div class="row2">
        <div class="field"><label>Kategoriya</label><select class="inp" name="category_id">${st.data.categories.map((c) => `<option value="${c.id}" ${Number(f.category_id) === c.id ? "selected" : ""}>${esc(c.name)}</option>`).join("")}</select></div>
        ${inp("mem", "Xotira", 'placeholder="256 GB"')}
      </div>
      <div class="row2">${inp("cond", "Holati", 'placeholder="Ideal" list="conds"')}${inp("color", "Rangi", 'placeholder="Black Titanium"')}</div>
      <datalist id="conds"><option>Yangi</option><option>Ideal</option><option>Yangidek</option><option>Yaxshi</option><option>O‘rtacha</option></datalist>
      <div class="sec-t">Xususiyatlar</div>
      <div class="row2">${inp("battery", "Batareya %", 'inputmode="numeric" placeholder="88"')}${inp("cycle", "Zaryad sikli", 'inputmode="numeric" placeholder="815"')}</div>
      <div class="row2">${inp("region", "Region / SIM", 'placeholder="J/A Sim+E-Sim"')}${inp("box", "Komplekt", 'placeholder="Karobka hujjatlari bor"')}</div>
      <div class="row2">${inp("imei", "IMEI", 'placeholder="IMEI ro‘yxatdan o‘tgan"')}${inp("warranty", "Kafolat", 'placeholder="1 yil"')}</div>
      <div class="field"><label>Izoh (mijozga ko‘rinadi)</label><textarea class="inp" name="description" placeholder="Masalan: aybi rasmda ko‘rsatilgan">${esc(f.description)}</textarea></div>
      <div class="toggles">${tog("active", "Sotuvda")}${tog("is_new", "“Yangi” belgisi")}${tog("hit", "“Hit” belgisi")}${tog("tradein", "Trade-in mavjud")}</div>
      <div class="sheet-foot">${f.id ? `<button type="button" class="btn red" data-act="pdel">${ic("trash", "s")}</button>` : ""}<button class="btn primary" type="submit">${ic("check", "s")}Saqlash</button></div>
    </form>`;
  const sh = $("#sheet");
  if (sh) {
    const y = sh.scrollTop;
    sh.innerHTML = `<div class="grab"></div>` + html;
    sh.scrollTop = y;
  } else openSheet(html);
}
function syncFormFields() {
  const form = $("#pform");
  if (!form) return;
  for (const [k, v] of new FormData(form)) st.form[k] = v;
}
async function uploadFiles(files) {
  const lbl = $("#add-lbl");
  lbl?.classList.add("spin");
  for (const file of [...files].slice(0, 10 - st.form.images.length)) {
    try {
      const blob = await resize(file);
      const r = await fetch("/api/admin/upload", { method: "POST", headers: { "content-type": blob.type, authorization: "Bearer " + st.token }, body: blob });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error);
      st.form.images.push(j.url);
    } catch (e) {
      toast(e.message || "Rasm yuklanmadi", true);
    }
  }
  syncFormFields();
  renderForm();
}
function resize(file, max = 1400) {
  return new Promise((res, rej) => {
    const im = new Image();
    im.onload = () => {
      const k = Math.min(1, max / Math.max(im.width, im.height));
      const c = document.createElement("canvas");
      c.width = Math.round(im.width * k);
      c.height = Math.round(im.height * k);
      c.getContext("2d").drawImage(im, 0, 0, c.width, c.height);
      c.toBlob((b) => (b && b.type === "image/webp" ? res(b) : c.toBlob((j) => (j ? res(j) : rej(new Error("Rasm o‘qilmadi"))), "image/jpeg", 0.86)), "image/webp", 0.86);
      URL.revokeObjectURL(im.src);
    };
    im.onerror = () => rej(new Error("Rasm o‘qilmadi"));
    im.src = URL.createObjectURL(file);
  });
}
async function saveProduct(form) {
  syncFormFields();
  const body = formToProduct(st.form);
  if (!body.name.trim()) return toast("Nomini kiriting", true);
  if (!(body.price > 0)) return toast("Narxni kiriting", true);
  const btn = form.querySelector("button[type=submit]");
  btn.disabled = true;
  try {
    if (st.form.id) await api(`/admin/products/${st.form.id}`, { method: "PUT", body: JSON.stringify(body) });
    else await api("/admin/products", { method: "POST", body: JSON.stringify(body) });
    notifyH("success");
    toast("Saqlandi");
    closeSheet();
    await loadData();
    render();
  } catch (e) {
    btn.disabled = false;
    toast(e.message, true);
  }
}

/* ---------------- Analitika ---------------- */
const PERIODS = [["day", "Kun"], ["week", "Hafta"], ["month", "Oy"], ["year", "Yil"]];
const PREV_TXT = { day: "kechagiga", week: "o‘tgan haftaga", month: "o‘tgan oyga", year: "o‘tgan yilga" };
const PART_TXT = { day: "kechaning shu vaqtiga", week: "o‘tgan haftaning shu vaqtiga", month: "o‘tgan oyning shu vaqtiga", year: "o‘tgan yilning shu vaqtiga" };
const BUCKET_TXT = { day: "Soatlar bo‘yicha", week: "Kunlar bo‘yicha", month: "Kunlar bo‘yicha", year: "Oylar bo‘yicha" };
async function loadStats() {
  try {
    st.stats = await api(`/admin/analytics?period=${st.period}&off=${st.off}`);
  } catch (e) {
    toast(e.message, true);
  }
  if (st.tab === "stats") render();
}
function delta(a, b, period) {
  if (!b) return a ? `<span class="dl up">▲ yangi</span>` : `<span class="dl">—</span>`;
  const d = Math.round(((a - b) / b) * 100);
  return `<span class="dl ${d > 0 ? "up" : d < 0 ? "dn" : ""}" title="${PREV_TXT[period]} nisbatan">${d > 0 ? "▲" : d < 0 ? "▼" : "•"} ${Math.abs(d)}%</span>`;
}
const pctOf = (a, b) => (b ? Math.round((a / b) * 100) : 0);
const short$ = (v) => (v >= 1e6 ? (v / 1e6).toFixed(1) + "M$" : v >= 1e4 ? Math.round(v / 1e3) + "k$" : usd(v));
const fmtAt = (t, period) => {
  const d = new Date(t);
  const hm = d.toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" });
  return period === "day" ? hm : d.toLocaleDateString("ru-RU", { day: "2-digit", month: "2-digit" }) + " · " + hm;
};
const SRC_TXT = { bot: ["Bot orqali", "bag"], kanal: ["Kanalda “sotildi”", "megaphone"], admin: ["Admin belgiladi", "user"] };

async function loadTraffic() {
  if (st._trLoading) return;
  st._trLoading = true;
  try { st.traffic = await api("/admin/traffic"); } catch (e) { st.traffic = { err: e.message }; }
  st._trLoading = false;
  if (st.tab === "stats") render();
}
function trafficPanel() {
  const t = st.traffic;
  if (!t) { loadTraffic(); return `<div class="panel"><div class="sk" style="height:210px;border-radius:18px"></div></div>`; }
  if (t.err) return "";
  const A = t.app, B = t.bot, mx = Math.max(...t.series.map((x) => x.users), 1);
  const wd = ["Ya", "Du", "Se", "Ch", "Pa", "Ju", "Sh"];
  const bars = t.series.map((x, i) => {
    const d = new Date(x.day + "T00:00:00Z");
    return `<div class="tb ${i === t.series.length - 1 ? "now" : ""}" title="${x.day}: ${x.users} kishi"><span class="tv num">${x.users || ""}</span><i style="height:${Math.max(3, (x.users / mx) * 100)}%"></i><span class="tl">${wd[d.getUTCDay()]}</span></div>`;
  }).join("");
  const tile = (l, v, sub) => `<div class="kp"><small>${l}</small><b class="num">${v}</b>${sub ? `<span class="dl">${sub}</span>` : ""}</div>`;
  return `<div class="panel">
    <div class="ph-h"><div><h3>Mini-app: nechta odam kirdi</h3><small>Har bir odam kuniga bir marta sanaladi (adminlarsiz)</small></div></div>
    <div class="kgrid">${tile("Bugun", A.today, `${A.opensToday} ta ochilish`)}${tile("Kecha", A.yesterday)}${tile("Oxirgi 7 kun", A.week, `${A.new7} tasi yangi`)}${tile("Oxirgi 30 kun", A.month, `${A.new30} tasi yangi`)}</div>
    <div class="tchart">${bars}</div>
    <div class="ph-h" style="margin-top:18px"><div><h3>Botga yozganlar</h3><small>Botga shaxsiy xabar yoki /start yuborgan odamlar</small></div></div>
    <div class="kgrid">${tile("Jami", B.total)}${tile("Bugun faol", B.activeToday, `${B.newToday} tasi yangi`)}${tile("7 kunda faol", B.active7)}${tile("7 kunda yangi", B.new7, `30 kunda ${B.new30}`)}</div>
    <p style="margin:12px 2px 0;font-size:12px;opacity:.6">${t.since ? "Hisob " + new Date(t.since + 5 * 3600e3).toLocaleDateString("ru-RU") + " dan boshlangan." : "Hisob hozir boshlandi — ma’lumot to‘planib boradi."}</p>
  </div>`;
}
function viewStats() {
  const a = st.stats;
  const head = `<div class="adm-h"><div><h1>Analitika</h1><div class="sub">Sotuvlar: bot buyurtmalari, kanal va qo‘lda belgilanganlar</div></div>
      <button class="ibtn" data-act="a-refresh" aria-label="Yangilash">${ic("refresh", "s")}</button></div>
    <div class="seg4">${PERIODS.map(([k, l]) => `<button class="${st.period === k ? "on" : ""}" data-act="aper" data-id="${k}">${l}</button>`).join("")}</div>
    <div class="pnav"><button data-act="aoff" data-id="1" aria-label="Oldingi">${ic("back", "s")}</button>
      <div class="pl"><b>${a ? esc(a.label) : "…"}</b><small>${st.off === 0 ? { day: "Bugun", week: "Shu hafta", month: "Shu oy", year: "Shu yil" }[st.period] : "Tarix"}</small></div>
      <button data-act="aoff" data-id="-1" ${st.off === 0 ? "disabled" : ""} aria-label="Keyingi">${ic("chev", "s")}</button></div>`;
  if (!a) {
    loadStats();
    return head + `<div class="an"><div class="sk" style="height:150px;border-radius:24px"></div><div class="kgrid">${'<div class="sk" style="height:96px;border-radius:18px"></div>'.repeat(4)}</div></div>`;
  }
  const k = a.kpi, pv = a.prev, P = a.period;
  const metric = st.metric;
  const vals = a.series.map((x) => x[metric]);
  const max = Math.max(...vals, 1);
  const sel = st.selBar != null ? a.series[st.selBar] : null;
  const nice = (v) => (metric === "revenue" ? short$(v) : v + " ta");
  const ticks = [1, 0.5].map((f) => max * f);
  const totalQty = k.sold || 1;
  const mx = Math.max(...a.models.map((m) => m.qty), 1);
  const brandMax = Math.max(...a.brands.map((b) => b.qty), 1);
  const inst = a.pay.installment, cash = a.pay.cash;
  const labelEvery = a.series.length > 14 ? Math.ceil(a.series.length / 8) : 1;

  const hero = `<div class="ahero">
      <div class="hl"><small>Sotuvdan tushum</small><b class="num">${usd(k.revenue)}</b>${delta(k.revenue, pv.revenue, P)}<span class="vs">${a.partial ? PART_TXT[P] : PREV_TXT[P]} nisbatan</span></div>
      <div class="hr">
        <div><small>Sotildi</small><b class="num">${k.sold} <i>ta</i></b>${delta(k.sold, pv.sold, P)}</div>
        <div><small>Ustama foydasi</small><b class="num">${usd(k.markup)}</b><span class="dl">muddatlidan</span></div>
      </div></div>`;

  const kpis = `<div class="kgrid">
      <div class="kp"><div class="ki">${ic("chart", "s")}</div><small>O‘rtacha narx</small><b class="num">${usd(k.avg)}</b>${delta(k.avg, pv.avg, P)}</div>
      <div class="kp"><div class="ki">${ic("bag", "s")}</div><small>Yangi buyurtmalar</small><b class="num">${k.orders}</b>${delta(k.orders, pv.orders, P)}</div>
      <div class="kp"><div class="ki">${ic("check", "s")}</div><small>Konversiya</small><b class="num">${pctOf(k.done, k.orders)}%</b><span class="dl">${k.done} bajarildi · ${k.cancelled} bekor</span></div>
      <div class="kp"><div class="ki">${ic("user", "s")}</div><small>Mijozlar</small><b class="num">${k.customers}</b><span class="dl">${k.tradein} trade-in so‘rov</span></div>
    </div>`;

  const chart = `<div class="panel">
      <div class="ph-h"><div><h3>${metric === "revenue" ? "Tushum" : "Sotilgan soni"}</h3><small>${BUCKET_TXT[P]}</small></div>
        <div class="mini-seg"><button class="${metric === "revenue" ? "on" : ""}" data-act="ametric" data-id="revenue">$</button><button class="${metric === "sold" ? "on" : ""}" data-act="ametric" data-id="sold">ta</button></div></div>
      <div class="cap2 num">${sel ? `<b>${esc(sel.label)}${P === "day" ? ":00" : ""}</b> · ${usd(sel.revenue)} · ${sel.sold} ta sotildi` : "Ustunni bosib batafsil ko‘ring"}</div>
      <div class="plot">
        <div class="grid-l">${ticks.map((t) => `<div style="bottom:${(t / max) * 100}%"><span class="num">${nice(Math.round(t))}</span></div>`).join("")}</div>
        <div class="bars2 ${a.series.length > 20 ? "dense" : ""}" role="img" aria-label="Diagramma">${a.series.map((x, i) => `<div class="b ${x[metric] ? "" : "zero"} ${x.future ? "fut" : ""} ${st.selBar === i ? "sel" : ""}" data-act="bar" data-id="${i}"><i style="height:${x[metric] ? Math.max(3, (x[metric] / max) * 100) : 0}%"></i></div>`).join("")}</div>
      </div>
      <div class="xlab num">${a.series.map((x, i) => `<span>${i % labelEvery === 0 ? esc(x.label) : ""}</span>`).join("")}</div>
    </div>`;

  const models = `<div class="panel">
      <div class="ph-h"><div><h3>Qaysi telefon qancha sotildi</h3><small>${a.models.length} ta model · jami ${k.sold} ta</small></div></div>
      ${a.models.length ? `<div class="mtable">${a.models.map((m, i) => `<div class="mr">
          <div class="rk ${i < 3 ? "t" + (i + 1) : ""}">${i + 1}</div>
          <div class="mm"><div class="mn">${esc(m.name)}</div>
            <div class="mb"><i style="width:${(m.qty / mx) * 100}%"></i></div>
            <div class="ms">${Object.entries(m.mems).map(([g, n]) => `<span>${esc(g)}${n > 1 ? ` ×${n}` : ""}</span>`).join("")}<span class="sh">${pctOf(m.qty, totalQty)}% ulush</span></div></div>
          <div class="mq"><b class="num">${m.qty} ta</b><span class="num">${usd(m.revenue)}</span>${m.prev ? `<em class="${m.qty >= m.prev ? "up" : "dn"}">${m.qty >= m.prev ? "▲" : "▼"} ${PREV_TXT[P].replace(/ga$/, "")}: ${m.prev}</em>` : ""}</div>
        </div>`).join("")}</div>` : emptyA("Bu davrda sotuv yo‘q", "Buyurtmani “Bajarildi” qilsangiz, kanalda post “SOTILDI” bo‘lsa yoki mahsulotni “Sotildi” deb belgilasangiz — shu yerda chiqadi.")}
    </div>`;

  const donut = (() => {
    const tot = inst + cash;
    const pc = tot ? inst / tot : 0, C = 2 * Math.PI * 42;
    return `<div class="donut"><svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="42" class="tr"/><circle cx="50" cy="50" r="42" class="v" stroke-dasharray="${C * pc} ${C}" transform="rotate(-90 50 50)"/></svg><div class="dc"><b class="num">${Math.round(pc * 100)}%</b><small>muddatli</small></div></div>`;
  })();
  const pay = `<div class="panel">
      <div class="ph-h"><div><h3>To‘lov turi</h3><small>Sotilganlar bo‘yicha</small></div></div>
      <div class="pay-w">${donut}
        <div class="lg"><div><i class="c1"></i>Muddatli<b class="num">${inst} ta</b></div><div><i class="c2"></i>Naqd<b class="num">${cash} ta</b></div>
        ${Object.entries(a.pay.terms).sort((x, y) => x[0] - y[0]).map(([t, n]) => `<div class="sub2">${t} oy<b class="num">${n} ta</b></div>`).join("")}</div></div>
    </div>`;

  const brands = `<div class="panel">
      <div class="ph-h"><div><h3>Brendlar</h3><small>Soni va tushumi</small></div></div>
      ${a.brands.length ? a.brands.map((b) => `<div class="hb"><div class="hbt"><span>${esc(b.name)}</span><b class="num">${b.qty} ta · ${usd(b.revenue)}</b></div><div class="hbb"><i style="width:${(b.qty / brandMax) * 100}%"></i></div></div>`).join("") : `<div class="muted">Ma’lumot yo‘q</div>`}
      ${a.memory.length ? `<div class="ph-h" style="margin-top:16px"><div><h3>Xotira hajmi</h3></div></div><div class="memchips">${a.memory.map((m) => `<div><b class="num">${m.qty}</b><span>${esc(m.name)}</span></div>`).join("")}</div>` : ""}
    </div>`;

  const src = `<div class="panel">
      <div class="ph-h"><div><h3>Sotuv manbasi</h3></div></div>
      <div class="srcs">${[["bot", a.source.bot], ["kanal", a.source.channel], ["admin", a.source.admin]].map(([key, n]) => `<div><div class="si">${ic(SRC_TXT[key][1], "s")}</div><b class="num">${n}</b><small>${SRC_TXT[key][0]}</small></div>`).join("")}</div>
      <div class="stock"><div>${ic("box", "s")}<span>Hozir sotuvda</span></div><b class="num">${a.stock.count} ta · ${usd(a.stock.value)}</b></div>
    </div>`;

  const recent = `<div class="panel">
      <div class="ph-h"><div><h3>Sotuvlar ro‘yxati</h3><small>${a.recent.length ? "Xato bo‘lsa — o‘chirib tashlang" : ""}</small></div></div>
      ${a.recent.length ? `<div class="rl">${a.recent.map((r) => `<div class="rr"><div class="si">${ic(SRC_TXT[r.src]?.[1] || "bag", "s")}</div>
          <div class="rt"><b>${esc(r.name)}${r.mem ? ` <span>${esc(r.mem)}</span>` : ""}</b><small>${fmtAt(r.at, P)} · ${r.pay === "installment" ? `muddatli ${r.term || ""} oy` : "naqd"} · ${SRC_TXT[r.src]?.[0] || ""}${r.order_id ? ` #${r.order_id}` : ""}</small></div>
          <b class="num rp">${usd(r.price)}</b><button class="rx" data-act="sale-del" data-id="${r.id}" aria-label="O‘chirish">${ic("close", "xs")}</button></div>`).join("")}</div>` : `<div class="muted">Bu davrda sotuv yo‘q</div>`}
    </div>`;

  return head + `<div class="an">${trafficPanel()}${hero}${kpis}${chart}${models}<div class="two">${pay}${src}</div>${brands}${recent}</div>`;
}
const emptyA = (h, p) => `<div class="empty sm"><div class="ic">${ic("chart")}</div><h3>${h}</h3><p>${p}</p></div>`;

/* ---------------- Settings ---------------- */
function viewSettings() {
  const s = S();
  const plans = planList(s.plans);
  const ex = plans.length ? calcInstallment(1000, 0, plans[plans.length - 1].months, plans[plans.length - 1].pct) : null;
  const inp = (k, label, ph = "") => `<div class="field"><label>${label}</label><input class="inp" name="${k}" value="${esc(s[k] ?? "")}" placeholder="${esc(ph)}"></div>`;
  return `<div class="adm-h"><div><h1>Sozlamalar</h1></div></div>
  <form id="sform">
    <div class="set"><h3>${ic("card", "s")}Muddatli to‘lov</h3>
      <p class="hint">Qolgan summaga ustama qo‘shilib, oylarga teng bo‘linadi.</p>
      <div id="plans">${plans.map((p) => `<div class="plan-row"><div class="field" style="margin:0"><label>Muddat (oy)</label><input class="inp num" data-plan="m" inputmode="numeric" value="${p.months}"></div><div class="field" style="margin:0"><label>Ustama (%)</label><input class="inp num" data-plan="p" inputmode="decimal" value="${p.pct}"></div><button type="button" class="del" data-act="plan-del">${ic("trash", "s")}</button></div>`).join("")}</div>
      <button type="button" class="link-btn" data-act="plan-add">${ic("plus", "xs")}Muddat qo‘shish</button>
      <div class="row2"><div class="field"><label>Min. boshlang‘ich (%)</label><input class="inp num" name="min_down_pct" inputmode="numeric" value="${s.min_down_pct}"></div><div class="field"><label>Maks. boshlang‘ich (%)</label><input class="inp num" name="max_down_pct" inputmode="numeric" value="${s.max_down_pct}"></div></div>
      ${ex ? `<div class="preview-calc num">Misol: $1 000 telefon, boshlang‘ichsiz, ${ex.months} oy → oyiga <b>${usd(ex.monthly)}</b>, jami <b>${usd(ex.total)}</b></div>` : ""}
    </div>
    <div class="set"><h3>${ic("user", "s")}Do‘kon ma’lumotlari</h3>
      ${inp("shop_name", "Do‘kon nomi")}${inp("tagline", "Shior")}
      <div class="row2">${inp("phone", "Telefon (raqam)", "+998990232003")}${inp("phone_view", "Telefon (ko‘rinishi)", "+998 99 023 20 03")}</div>
      <div class="row2">${inp("telegram", "Sotuvchi Telegram", "username")}${inp("channel", "Kanal", "apple_bagdad")}</div>
      ${inp("address", "Manzil")}${inp("map_url", "Xarita havolasi", "https://yandex.uz/maps/…")}
      <div class="row2">${inp("hours", "Ish vaqti", "Har kuni 09:00–21:00")}<div class="field"><label>Dollar kursi (so‘m)</label><input class="inp num" name="usd_rate" inputmode="numeric" value="${s.usd_rate || ""}" placeholder="bo‘sh = ko‘rsatilmaydi"></div></div>
      ${inp("docs", "Muddatli to‘lov sharti (izoh)", "Masalan: pasport bilan rasmiylashtiriladi")}
    </div>
    <div class="set"><h3>${ic("megaphone", "s")}Kanal bilan sinxronlash</h3>
      <div class="tog" style="margin-top:10px"><span>Avtomatik yangilash (har 10 daqiqa)</span><button type="button" class="switch ${s.sync_enabled !== "0" ? "on" : ""}" data-act="sync-tog"></button></div>
      <p class="hint">Kanalda narx yoki ma’lumot o‘zgarsa — botda ham o‘zgaradi. Postga “SOTILDI” deb yozilsa yoki post o‘chirilsa — mahsulot do‘kondan olinadi. Botni kanalga admin qilib qo‘shsangiz, o‘zgarishlar darhol (bir necha soniyada) keladi.</p>
    </div>
    <div style="padding:14px 16px 0"><button class="btn primary block" type="submit">${ic("check", "s")}Sozlamalarni saqlash</button></div>
  </form>
  <div class="set"><h3>${ic("grid", "s")}Kategoriyalar</h3>
    <div class="list mini-list" style="margin:8px 0 0;background:none;border:0">${st.data.categories.map((c) => `<div class="li"><div class="tx"><b>${esc(c.name)}</b><small>${st.data.products.filter((p) => p.category_id === c.id).length} ta mahsulot</small></div><button data-act="cat-ren" data-id="${c.id}">${ic("edit", "s")}</button><button data-act="cat-del" data-id="${c.id}">${ic("trash", "s")}</button></div>`).join("")}</div>
    <button class="link-btn" data-act="cat-add">${ic("plus", "xs")}Kategoriya qo‘shish</button>
  </div>
  <div class="set"><h3>${ic("shield", "s")}Adminlar</h3>
    <div class="list mini-list" style="margin:8px 0 0;background:none;border:0">${(st.me?.admins || []).map((a) => `<div class="li"><div class="ic">${ic("user", "s")}</div><div class="tx"><b>${esc(a.name || a.tg_id)}</b><small>${a.tg_id === st.me.me ? "Siz" : "ID " + a.tg_id}</small></div><button data-act="adm-del" data-id="${a.tg_id}">${ic("trash", "s")}</button></div>`).join("")}</div>
    <p class="hint">Yangi admin botga <b>/admin parol</b> yuborib qo‘shiladi.</p>
  </div>
  <div class="set"><h3>${ic("send", "s")}Bot</h3>
    <p class="hint">Haftalik hisobot har yakshanba 20:00 da keladi.</p>
    <div style="display:grid;gap:8px;margin-top:12px">
      <button class="btn ghost block sm" data-act="report">${ic("chart", "s")}Hisobotni hozir yuborish</button>
      <button class="btn ghost block sm" data-act="setup">${ic("refresh", "s")}Bot nomi, menyu va webhookni yangilash</button>
      <button class="btn red block sm" data-act="logout">${ic("logout", "s")}Chiqish</button>
    </div>
  </div><div style="height:20px"></div>`;
}
async function saveSettings(form) {
  const b = Object.fromEntries(new FormData(form));
  const plans = {};
  form.querySelectorAll(".plan-row").forEach((r) => {
    const m = Number(r.querySelector("[data-plan=m]").value), p = Number(String(r.querySelector("[data-plan=p]").value).replace(",", "."));
    if (m > 0 && p >= 0) plans[m] = p;
  });
  if (!Object.keys(plans).length) return toast("Kamida bitta muddat kerak", true);
  b.plans = plans;
  try {
    await api("/admin/settings", { method: "PUT", body: JSON.stringify(b) });
    notifyH("success");
    toast("Saqlandi");
    await loadData();
    render();
  } catch (e) {
    toast(e.message, true);
  }
}

async function saveCategory(form) {
  const id = form.dataset.id;
  const name = form.name.value.trim();
  if (!name) return toast("Nomini kiriting", true);
  try {
    await api(id ? `/admin/categories/${id}` : "/admin/categories", { method: id ? "PUT" : "POST", body: JSON.stringify({ name }) });
    closeSheet();
    await loadData();
    render();
  } catch (er) {
    toast(er.message, true);
  }
}

/* ---------------- Sheets ---------------- */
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
  tg?.BackButton?.hide();
  if (!sh) return;
  if (instant) return sh.remove(), bd?.remove();
  sh.classList.add("out");
  bd?.classList.add("out");
  setTimeout(() => (sh.remove(), bd?.remove()), 260);
}
tg?.BackButton?.onClick(() => closeSheet());

/* ---------------- Render ---------------- */
const TABS = [["orders", "bag", "Buyurtmalar"], ["customers", "user", "Mijozlar"], ["products", "box", "Mahsulotlar"], ["stats", "chart", "Analitika"], ["settings", "gear", "Sozlamalar"]];
function renderTabs() {
  const tb = $("#tabbar");
  tb.classList.remove("hidden");
  tb.innerHTML = TABS.map(([k, i, l]) => `<button class="tab ${st.tab === k ? "on" : ""}" data-act="tab" data-id="${k}">${ic(i)}${l}${k === "orders" && st.counts.new ? `<span class="dot">${st.counts.new}</span>` : ""}</button>`).join("");
}
function render() {
  if (!st.data) return;
  const v = { orders: viewOrders, customers: viewCustomers, products: viewProducts, stats: viewStats, settings: viewSettings }[st.tab];
  $("#view").innerHTML = v();
  renderTabs();
  let fab = $(".fab");
  if (st.tab === "products") {
    if (!fab) {
      fab = document.createElement("button");
      fab.className = "fab";
      fab.dataset.act = "padd";
      fab.innerHTML = ic("plus");
      fab.setAttribute("aria-label", "Mahsulot qo‘shish");
      document.body.appendChild(fab);
    }
  } else fab?.remove();
}
async function loadData() {
  st.data = await api("/admin/data");
  st.counts.new = st.data.new_orders;
}

/* ---------------- Events ---------------- */
document.addEventListener("click", async (e) => {
  const el = e.target.closest("[data-act]");
  if (!el) return;
  const { act, id } = el.dataset;
  switch (act) {
    case "tab":
      st.tab = id;
      haptic();
      if (id === "orders") loadOrders();
      if (id === "stats") { st.stats = null; st.traffic = null; }
      if (id === "customers") { st.cust = null; loadCustomers(); }
      render();
      return window.scrollTo({ top: 0 });
    case "ofilter": st.ofilter = id; st.orders = null; render(); return loadOrders();
    case "reload-orders": haptic(); return loadOrders();
    case "reload-cust": haptic(); return loadCustomers();
    case "ost": {
      el.disabled = true;
      try {
        await api(`/admin/orders/${id}`, { method: "PUT", body: JSON.stringify({ status: el.dataset.st }) });
        notifyH("success");
        await loadOrders();
      } catch (err) {
        el.disabled = false;
        toast(err.message, true);
      }
      return;
    }
    case "odel":
      if (!(await confirmBox(`#${id} buyurtmani o‘chirasizmi?`))) return;
      await api(`/admin/orders/${id}`, { method: "DELETE" }).catch((er) => toast(er.message, true));
      return loadOrders();
    case "tgu": return tg?.openTelegramLink ? tg.openTelegramLink("https://t.me/" + id) : window.open("https://t.me/" + id);
    case "copy": navigator.clipboard?.writeText(id); return toast("Nusxalandi");
    case "pfilter": st.pfilter = id; return render();
    case "ptoggle": {
      const p = st.data.products.find((x) => x.id === Number(id));
      p.active = !p.active;
      haptic("medium");
      render();
      st.stats = null;
      if (!p.active) toast("Sotildi deb belgilandi — analitikaga qo‘shildi");
      api(`/admin/products/${id}`, { method: "PATCH", body: JSON.stringify({ active: p.active, sold: !p.active }) }).catch((er) => {
        p.active = !p.active;
        render();
        toast(er.message, true);
      });
      return;
    }
    case "pedit": return openProductForm(st.data.products.find((x) => x.id === Number(id)));
    case "padd": haptic(); return openProductForm(null);
    case "import": {
      el.classList.add("spin");
      el.disabled = true;
      try {
        const r = await api("/admin/import", { method: "POST", body: JSON.stringify({ pages: 2 }) });
        notifyH("success");
        toast(`Kanal: +${r.added} yangi, ${r.updated} yangilandi, ${r.sold + r.removed} sotildi`);
        await loadData();
        render();
      } catch (er) {
        toast(er.message, true);
        el.classList.remove("spin");
        el.disabled = false;
      }
      return;
    }
    case "parse": {
      const d = parsePost($("#paste").value);
      if (!d || !d.name) return toast("Matndan ma’lumot topilmadi", true);
      syncFormFields();
      const cat = st.data.categories.find((c) => c.name === d.category);
      Object.assign(st.form, {
        name: d.name, price: d.price || st.form.price, mem: d.mem, color: d.color, cond: d.cond, is_new: !!d.is_new, description: d.description,
        battery: (d.specs["Batareya"] || "").replace("%", ""), cycle: d.specs["Zaryad sikli"] || "", region: d.specs["Region / SIM"] || "",
        box: d.specs["Komplekt"] || "", imei: d.specs["IMEI"] || "", warranty: d.specs["Kafolat"] || "", tradein: d.specs["Trade-in"] === "Mavjud",
      });
      if (cat) st.form.category_id = cat.id;
      notifyH("success");
      return renderForm();
    }
    case "ftog": syncFormFields(); st.form[id] = !st.form[id]; haptic(); return renderForm();
    case "idel": e.stopPropagation(); syncFormFields(); st.form.images.splice(Number(id), 1); return renderForm();
    case "imain": {
      syncFormFields();
      const [u] = st.form.images.splice(Number(id), 1);
      st.form.images.unshift(u);
      haptic();
      return renderForm();
    }
    case "pdel":
      if (!(await confirmBox("Mahsulotni butunlay o‘chirasizmi? (Sotilgan bo‘lsa, “Sotuvda” tugmasini o‘chirish kifoya)"))) return;
      await api(`/admin/products/${st.form.id}`, { method: "DELETE" });
      closeSheet();
      await loadData();
      return render();
    case "sheet-close": return closeSheet();
    case "aper": st.period = id; st.off = 0; st.stats = null; st.selBar = null; haptic(); return render();
    case "aoff": st.off = Math.max(0, st.off + Number(id)); st.stats = null; st.selBar = null; haptic(); return render();
    case "ametric": st.metric = id; haptic(); return render();
    case "a-refresh": st.stats = null; st.traffic = null; return render();
    case "sale-del":
      if (!(await confirmBox("Bu sotuvni analitikadan o‘chirasizmi?"))) return;
      await api(`/admin/sales/${id}`, { method: "DELETE" });
      st.stats = null;
      return render();
    case "bar": st.selBar = Number(id); haptic(); return render();
    case "plan-add": {
      const box = $("#plans");
      box.insertAdjacentHTML("beforeend", `<div class="plan-row"><div class="field" style="margin:0"><label>Muddat (oy)</label><input class="inp num" data-plan="m" inputmode="numeric" value=""></div><div class="field" style="margin:0"><label>Ustama (%)</label><input class="inp num" data-plan="p" inputmode="decimal" value=""></div><button type="button" class="del" data-act="plan-del">${ic("trash", "s")}</button></div>`);
      return box.lastElementChild.querySelector("input").focus();
    }
    case "plan-del": return el.closest(".plan-row").remove();
    case "sync-tog": {
      const on = !el.classList.contains("on");
      el.classList.toggle("on", on);
      await api("/admin/settings", { method: "PUT", body: JSON.stringify({ sync_enabled: on }) }).catch((er) => toast(er.message, true));
      S().sync_enabled = on ? "1" : "0";
      return toast(on ? "Avto-sinxronlash yoqildi" : "Avto-sinxronlash o‘chirildi");
    }
    case "cat-add": case "cat-ren": {
      const c = st.data.categories.find((x) => x.id === Number(id));
      return openSheet(`<h2>${c ? "Kategoriyani tahrirlash" : "Yangi kategoriya"}</h2>
        <form id="cform" data-id="${c?.id || ""}"><div class="field"><label>Nomi</label><input class="inp" name="name" value="${esc(c?.name || "")}" placeholder="Masalan: AirPods" required></div>
        <button class="btn primary block" style="margin-top:16px" type="submit">${ic("check", "s")}Saqlash</button></form>`);
    }
    case "cat-del":
      if (!(await confirmBox("Kategoriyani o‘chirasizmi?"))) return;
      try {
        await api(`/admin/categories/${id}`, { method: "DELETE" });
        await loadData();
        render();
      } catch (er) { toast(er.message, true); }
      return;
    case "adm-del":
      if (!(await confirmBox(Number(id) === st.me.me ? "O‘zingizni adminlikdan chiqarasizmi?" : "Bu adminni o‘chirasizmi? U darhol kirish huquqini yo‘qotadi."))) return;
      await api(`/admin/admins/${id}`, { method: "DELETE" }).catch((er) => toast(er.message, true));
      if (Number(id) === st.me.me) return logout();
      st.me = await api("/admin/me");
      return render();
    case "report": {
      const r = await api("/admin/report", { method: "POST" }).catch((er) => toast(er.message, true));
      if (r) toast(`Hisobot ${r.sent} ta adminga yuborildi`);
      return;
    }
    case "setup": {
      const r = await api("/admin/setup-bot", { method: "POST" }).catch((er) => toast(er.message, true));
      if (r) toast(r.webhook?.ok ? "Bot yangilandi ✅" : "Xatolik: " + (r.webhook?.description || ""), !r.webhook?.ok);
      return;
    }
    case "logout": return logout();
  }
});
document.addEventListener("submit", (e) => {
  e.preventDefault();
  if (e.target.id === "login-f") doLogin(e.target);
  if (e.target.id === "pform") saveProduct(e.target);
  if (e.target.id === "sform") saveSettings(e.target);
  if (e.target.id === "cform") saveCategory(e.target);
});
document.addEventListener("change", (e) => {
  if (e.target.id === "files" && e.target.files.length) uploadFiles(e.target.files);
});
document.addEventListener("input", (e) => {
  if (e.target.id === "cq") {
    st.cq = e.target.value;
    clearTimeout(st._t);
    st._t = setTimeout(() => {
      const pos = e.target.selectionStart;
      render();
      const q = $("#cq");
      q.focus();
      q.setSelectionRange(pos, pos);
    }, 200);
  }
  if (e.target.id === "pq") {
    st.pq = e.target.value;
    clearTimeout(st._t);
    st._t = setTimeout(() => {
      const pos = e.target.selectionStart;
      render();
      const q = $("#pq");
      q.focus();
      q.setSelectionRange(pos, pos);
    }, 200);
  }
});
window.addEventListener("scroll", () => $(".top")?.classList.toggle("scrolled", scrollY > 8), { passive: true });

/* ---------------- Start ---------------- */
async function start() {
  $("#view").innerHTML = `<div class="olist">${'<div class="sk" style="height:200px"></div>'.repeat(2)}</div>`;
  try {
    [st.me] = await Promise.all([api("/admin/me"), loadData()]);
  } catch (e) {
    if (st.token) toast(e.message, true);
    return;
  }
  render();
  loadOrders();
  clearInterval(st._poll);
  st._poll = setInterval(() => {
    if (document.visibilityState === "visible" && st.token) loadOrders(true);
  }, 30000);
}

try {
  tg?.ready();
  tg?.expand();
  tg?.setHeaderColor?.("#04070d");
  tg?.setBackgroundColor?.("#04070d");
  tg?.disableVerticalSwipes?.();
} catch {}
st.token ? start() : renderLogin();
