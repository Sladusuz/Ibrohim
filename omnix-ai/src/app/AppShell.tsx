import { useState, type ReactNode } from "react";
import { Icon } from "../components/Icon";
import { Logo, go } from "../components/ui";
import { ROLE_LABEL, useStore } from "../lib/store";

export const NAV = [
  { path: "dashboard", label: "Bosh sahifa", sub: "Dashboard", icon: "home" },
  { path: "products", label: "Mahsulotlar", sub: "Products", icon: "box" },
  { path: "studio", label: "AI Studio", sub: "AI kontent", icon: "sparkles" },
  { path: "channels", label: "Kanallar", sub: "Channels", icon: "share" },
  { path: "orders", label: "Buyurtmalar", sub: "Orders", icon: "cart" },
  { path: "inventory", label: "Ombor", sub: "Inventory", icon: "warehouse" },
  { path: "analytics", label: "Tahlil", sub: "Analytics", icon: "chart" },
  { path: "settings", label: "Sozlamalar", sub: "Settings", icon: "settings" },
];

export function AppShell({ page, children }: { page: string; children: ReactNode }) {
  const { state, me, base, mode, cloud } = useStore();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const low = state.products.filter((p) => p.stock <= state.settings.lowStock).length;
  const newOrders = state.orders.filter((o) => o.status === "new").length;

  return (
    <div className="app">
      <aside className={`side ${open ? "open" : ""}`}>
        <a href="#/"><Logo /></a>
        {NAV.map((n) => (
          <a key={n.path} href={`#${base}/${n.path}`} className={`nav-item ${page === n.path ? "on" : ""}`} onClick={() => setOpen(false)} title={n.sub}>
            <Icon name={n.icon} />
            {n.label}
            {n.path === "inventory" && low > 0 && <span className="cnt">{low}</span>}
            {n.path === "orders" && newOrders > 0 && <span className="cnt" style={{ background: "rgba(52,120,246,0.25)", color: "#bfdbfe" }}>{newOrders}</span>}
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
          <button className="btn btn-ghost btn-sm only-sm" onClick={() => setOpen(true)} aria-label="Menyu"><Icon name="menu" /></button>
          <form
            className="search"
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
            <span className="demo-pill">Demo · namuna ma’lumotlar</span>
          ) : (
            <span className="demo-pill" style={cloud?.saving === "error" ? { background: "var(--amber-bg)", color: "var(--amber)" } : cloud?.saving === "saving" ? { background: "#dbeafe", color: "var(--blue-d)" } : undefined}>
              {me.role === "viewer" ? "Faqat ko‘rish" : cloud?.saving === "saving" ? "Saqlanmoqda…" : cloud?.saving === "error" ? "Saqlashda muammo" : "Bulutda saqlangan"}
            </span>
          )}
          <a href={`#${base}/settings`} className="row hide-xs" style={{ gap: 10, flexWrap: "nowrap" }} title="Sozlamalar">
            <span className="avatar">{me.name.slice(0, 1)}</span>
            <span className="small" style={{ lineHeight: 1.2 }}>
              <b style={{ display: "block" }}>{me.name}</b>
              <span className="muted">{ROLE_LABEL[me.role]}</span>
            </span>
          </a>
        </div>
        <div className="content">{children}</div>
      </div>
    </div>
  );
}
