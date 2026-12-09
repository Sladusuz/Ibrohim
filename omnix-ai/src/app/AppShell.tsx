import { useEffect, useState, type ReactNode } from "react";
import { Icon } from "../components/Icon";
import { Logo, go } from "../components/ui";
import { ROLE_LABEL, useStore } from "../lib/store";
import { Onboarding } from "./Onboarding";

export const NAV = [
  { path: "dashboard", label: "Bosh sahifa", sub: "Dashboard", icon: "home" },
  { path: "products", label: "Mahsulotlar", sub: "Products", icon: "box" },
  { path: "assistant", label: "AI yordamchi", sub: "Hamma platformaga", icon: "sparkles" },
  { path: "studio", label: "AI Studio", sub: "AI kontent", icon: "edit" },
  { path: "channels", label: "Kanallar", sub: "Channels", icon: "share" },
  { path: "orders", label: "Buyurtmalar", sub: "Orders", icon: "cart" },
  { path: "inventory", label: "Ombor", sub: "Inventory", icon: "warehouse" },
  { path: "analytics", label: "Tahlil", sub: "Analytics", icon: "chart" },
  { path: "settings", label: "Sozlamalar", sub: "Settings", icon: "settings" },
];

/** Mobile bottom bar: two daily screens, a central quick-action button, products and the full menu. */
const TABS_L = [
  { path: "dashboard", label: "Asosiy", icon: "home" },
  { path: "orders", label: "Buyurtmalar", icon: "cart" },
];
const TABS_R = [{ path: "products", label: "Mahsulotlar", icon: "box" }];
const MORE = [
  { path: "inventory", label: "Ombor", sub: "Qoldiq va narxlar", icon: "warehouse" },
  { path: "channels", label: "Kanallar", sub: "Ulash va joylash", icon: "link" },
  { path: "assistant", label: "AI yordamchi", sub: "Uzum, WB, tarjima, rasm", icon: "sparkles" },
  { path: "studio", label: "AI Studio", sub: "Tavsif va postlar", icon: "edit" },
  { path: "analytics", label: "Tahlil", sub: "Savdo hisobotlari", icon: "chart" },
  { path: "settings", label: "Sozlamalar", sub: "Profil va jamoa", icon: "settings" },
];

export function AppShell({ page, children }: { page: string; children: ReactNode }) {
  const { state, me, base, mode, cloud, can } = useStore();
  const [open, setOpen] = useState(false);
  const [sheet, setSheet] = useState(false);
  const [quick, setQuick] = useState(false);
  const [q, setQ] = useState("");
  const low = state.products.filter((p) => p.stock <= state.settings.lowStock).length;
  const newOrders = state.orders.filter((o) => o.status === "new").length;
  const title = NAV.find((n) => n.path === page)?.label ?? "";
  const onboarding = mode === "cloud" && !state.settings.onboarded && can("settings.manage");

  const [obShow, setObShow] = useState(false);
  useEffect(() => {
    if (onboarding) setObShow(true);
  }, [onboarding]);
  useEffect(() => {
    setSheet(false);
    setQuick(false);
    setOpen(false);
  }, [page]);
  useEffect(() => {
    if (!sheet && !quick) return;
    const k = (e: KeyboardEvent) => e.key === "Escape" && (setSheet(false), setQuick(false));
    window.addEventListener("keydown", k);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", k);
      document.body.style.overflow = prev;
    };
  }, [sheet, quick]);
  const act = (path: string) => {
    setQuick(false);
    go(`${base}/${path}${path.includes("?") ? "&" : "?"}t=${Date.now().toString(36)}`);
  };
  const QUICK = [
    { label: "Mahsulot qo‘shish", sub: "Nom, narx, rasm", icon: "plus", path: "products?new=1", ok: can("products.edit") },
    { label: "Buyurtma qo‘shish", sub: "Qo‘ng‘iroq yoki do‘kondan", icon: "cart", path: "orders?new=1", ok: can("orders.manage") && state.products.length > 0 },
    { label: "Excel / CSV import", sub: "Ko‘p mahsulot birdan", icon: "upload", path: "products?import=1", ok: can("products.edit") },
    { label: "AI yordamchi", sub: "Yozing — hamma platformaga", icon: "sparkles", path: "assistant", ok: can("products.edit") },
    { label: "Kanallarga joylash", sub: "Telegram, Uzum, WB…", icon: "share", path: "channels", ok: true },
    { label: "Qoldiqni yangilash", sub: "Ombor va narxlar", icon: "warehouse", path: "inventory", ok: true },
  ];

  const badge = (path: string) =>
    path === "inventory" && low > 0 ? <span className="cnt">{low}</span> : path === "orders" && newOrders > 0 ? <span className="cnt cnt-blue">{newOrders}</span> : null;

  return (
    <div className="app">
      <aside className={`side ${open ? "open" : ""}`}>
        <a href="#/"><Logo /></a>
        {NAV.map((n) => (
          <a key={n.path} href={`#${base}/${n.path}`} className={`nav-item ${page === n.path ? "on" : ""}`} onClick={() => setOpen(false)} title={n.sub}>
            <Icon name={n.icon} />
            {n.label}
            {badge(n.path)}
          </a>
        ))}
        {mode === "demo" ? (
          <div className="side-foot">
            <b>Demo ish maydoni</b>
            Namuna ma’lumotlar. O‘zgarishlar faqat shu brauzerda saqlanadi.
            <a href="#/signup" style={{ display: "block", marginTop: 8, color: "#34d399", fontWeight: 600 }}>Haqiqiy hisob ochish →</a>
            <a href="#/" style={{ display: "block", marginTop: 4, color: "#6ea1ff", fontWeight: 600 }}>← Bosh sahifa</a>
          </div>
        ) : (
          <div className="side-foot">
            <b>{state.settings.company}</b>
            {cloud?.user.email}
            <button className="btn btn-dark-ghost btn-sm" style={{ marginTop: 10, width: "100%" }} onClick={() => cloud?.logout()}>Chiqish</button>
          </div>
        )}
      </aside>
      <div className="main">
        <div className="topbar">
          <span className="tb-title only-sm">{title}</span>
          <form
            className="search hide-sm"
            style={{ flex: 1, position: "relative" }}
            onSubmit={(e) => {
              e.preventDefault();
              go(`${base}/products?q=${encodeURIComponent(q)}`);
            }}
          >
            <span style={{ position: "absolute", left: 12, top: 11, color: "#94a3b8" }}><Icon name="search" size={18} /></span>
            <input className="input" style={{ paddingLeft: 38 }} placeholder="Mahsulot, SKU yoki shtrix-kod…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Qidiruv" />
          </form>
          <div className="spacer" />
          {mode === "demo" ? (
            <span className="demo-pill">Demo<span className="hide-sm"> · namuna ma’lumotlar</span></span>
          ) : (
            <span className={`save-pill ${cloud?.saving ?? ""}`} title={cloud?.saving === "error" ? "Saqlashda muammo" : "Bulutda saqlangan"}>
              <i />
              <span className="hide-sm">{me.role === "viewer" ? "Faqat ko‘rish" : cloud?.saving === "saving" ? "Saqlanmoqda…" : cloud?.saving === "error" ? "Saqlashda muammo" : "Bulutda saqlangan"}</span>
            </span>
          )}
          <a href={`#${base}/settings`} className="row hide-sm" style={{ gap: 10, flexWrap: "nowrap" }} title="Sozlamalar">
            <span className="avatar">{me.name.slice(0, 1)}</span>
            <span className="small" style={{ lineHeight: 1.2 }}>
              <b style={{ display: "block" }}>{me.name}</b>
              <span className="muted">{ROLE_LABEL[me.role]}</span>
            </span>
          </a>
          <a className="tb-ic only-sm" href={`#${base}/products`} aria-label="Qidiruv"><Icon name="search" size={20} /></a>
          <button className="avatar only-sm" onClick={() => setSheet(true)} aria-label="Profil menyusi">{me.name.slice(0, 1)}</button>
        </div>
        <div className="content">{children}</div>
      </div>

      <nav className="bnav" aria-label="Asosiy menyu">
        {TABS_L.map((t) => (
          <a key={t.path} href={`#${base}/${t.path}`} className={page === t.path && !sheet && !quick ? "on" : ""} aria-current={page === t.path ? "page" : undefined}>
            <span className="bn-ic"><Icon name={t.icon} size={22} />{badge(t.path)}</span>
            <em>{t.label}</em>
          </a>
        ))}
        <button type="button" className={`bn-fab ${quick ? "open" : ""}`} onClick={() => { setSheet(false); setQuick((v) => !v); }} aria-expanded={quick} aria-label="Tezkor amallar">
          <span><Icon name="plus" size={26} /></span>
        </button>
        {TABS_R.map((t) => (
          <a key={t.path} href={`#${base}/${t.path}`} className={page === t.path && !sheet && !quick ? "on" : ""} aria-current={page === t.path ? "page" : undefined}>
            <span className="bn-ic"><Icon name={t.icon} size={22} />{badge(t.path)}</span>
            <em>{t.label}</em>
          </a>
        ))}
        <button type="button" className={sheet || (MORE.some((m) => m.path === page) && !quick) ? "on" : ""} onClick={() => { setQuick(false); setSheet((v) => !v); }} aria-expanded={sheet} aria-label="Menyu">
          <span className="bn-ic"><Icon name="grid" size={22} />{low > 0 && <span className="cnt">{low}</span>}</span>
          <em>Menyu</em>
        </button>
      </nav>

      {quick && (
        <div className="bsheet-bg" onClick={() => setQuick(false)}>
          <div className="bsheet" role="dialog" aria-label="Tezkor amallar" onClick={(e) => e.stopPropagation()}>
            <i className="bs-grab" />
            <div className="bs-title"><b>Tezkor amallar</b><small>Eng ko‘p ishlatiladigan ishlar — bir bosishda</small></div>
            <div className="bs-grid bs-quick">
              {QUICK.filter((x) => x.ok).map((x) => (
                <button key={x.label} type="button" onClick={() => act(x.path)}>
                  <span><Icon name={x.icon} size={20} /></span>
                  <b>{x.label}</b>
                  <small>{x.sub}</small>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {sheet && (
        <div className="bsheet-bg" onClick={() => setSheet(false)}>
          <div className="bsheet" role="dialog" aria-label="Profil" onClick={(e) => e.stopPropagation()}>
            <i className="bs-grab" />
            <div className="bs-prof">
              <span className="avatar avatar-lg">{me.name.slice(0, 1)}</span>
              <div className="grow">
                <b>{me.name}</b>
                <small>{mode === "cloud" ? cloud?.user.email : "Demo foydalanuvchi"}</small>
                <small>{state.settings.company} · {ROLE_LABEL[me.role]}</small>
              </div>
            </div>
            <div className="bs-grid">
              {MORE.map((m) => (
                <a key={m.path} href={`#${base}/${m.path}`} className={page === m.path ? "on" : ""} onClick={() => setSheet(false)}>
                  <span><Icon name={m.icon} size={20} />{badge(m.path)}</span>
                  <b>{m.label}</b>
                  <small>{m.sub}</small>
                </a>
              ))}
            </div>
            {mode === "cloud" ? (
              <button className="bs-out" onClick={() => cloud?.logout()}><Icon name="arrow" size={16} /> Hisobdan chiqish</button>
            ) : (
              <div className="bs-demo">
                <a href="#/signup" className="btn btn-primary">Haqiqiy hisob ochish</a>
                <a href="#/" className="btn btn-ghost">Bosh sahifa</a>
              </div>
            )}
          </div>
        </div>
      )}

      {obShow && <Onboarding onClose={() => setObShow(false)} />}
    </div>
  );
}
