import { AdminPanel } from "./admin/AdminPanel";
import { Component, useEffect, useState, type ReactNode } from "react";
import { AppShell, NAV } from "./app/AppShell";
import { Analytics } from "./app/pages/Analytics";
import { Channels } from "./app/pages/Channels";
import { Dashboard } from "./app/pages/Dashboard";
import { Inventory } from "./app/pages/Inventory";
import { Orders } from "./app/pages/Orders";
import { Products } from "./app/pages/Products";
import { Settings } from "./app/pages/Settings";
import { Studio } from "./app/pages/Studio";
import { Auth } from "./auth/Auth";
import { ToastProvider, go, useHashRoute } from "./components/ui";
import { Landing } from "./landing/Landing";
import { getMe, getState, tgWebAppAuth, type MeUser } from "./lib/api";
import { tgApp } from "./lib/telegram";
import { CloudStoreProvider, StoreProvider } from "./lib/store";
import type { State } from "./lib/types";

function pageFor(page: string, query: URLSearchParams) {
  const pages: Record<string, JSX.Element> = {
    dashboard: <Dashboard />,
    products: <Products query={query} />,
    studio: <Studio query={query} />,
    channels: <Channels />,
    orders: <Orders query={query} />,
    inventory: <Inventory />,
    analytics: <Analytics />,
    settings: <Settings />,
  };
  return pages[page] ?? <Dashboard />;
}

function Loading({ text }: { text: string }) {
  return (
    <div className="center-screen">
      <div style={{ display: "grid", placeItems: "center", gap: 12 }}>
        <div className="spinner" />
        <span>{text}</span>
      </div>
    </div>
  );
}

function CloudGate({ children }: { children: ReactNode }) {
  const [s, setS] = useState<{ user: MeUser; state: State; version: number } | null>(null);
  const [err, setErr] = useState("");
  const load = () => {
    setErr("");
    const tg = tgApp();
    (tg ? tgWebAppAuth(tg.initData).catch(() => null) : Promise.resolve(null))
      .then(() => getMe())
      .then(async (me) => {
        if (!me.user) return go("/login");
        const st = await getState();
        setS({ user: me.user, state: st.state, version: st.version });
      })
      .catch((e) => setErr(e instanceof Error ? e.message : "Yuklab bo‘lmadi"));
  };
  useEffect(load, []);
  if (err)
    return (
      <div className="center-screen">
        <div style={{ textAlign: "center" }}>
          <p>{err}</p>
          <button className="btn btn-primary" style={{ marginTop: 12 }} onClick={load}>Qayta urinish</button>
        </div>
      </div>
    );
  if (!s) return <Loading text="Ish maydoni yuklanmoqda…" />;
  return <CloudStoreProvider user={s.user} initial={s.state} version={s.version}>{children}</CloudStoreProvider>;
}

function Router() {
  const route = useHashRoute();
  const [rawPath, qs] = route.split("?");
  // Inside the Telegram Mini App the marketing page is never shown: "/" opens the workspace.
  const path = tgApp() && (rawPath === "/" || rawPath === "") ? "/app" : rawPath;
  const query = new URLSearchParams(qs ?? "");
  const m = path.match(/^\/(app|demo)\/?([a-z]*)/);

  useEffect(() => {
    const nav = NAV.find((n) => n.path === (m?.[2] || "dashboard"));
    document.title = m ? `${nav?.label ?? "Dashboard"} · Impro AI` : path === "/login" ? "Kirish · Impro AI" : path === "/signup" ? "Ro‘yxatdan o‘tish · Impro AI" : "Impro AI — Bir marta yuklang, barcha savdo kanallarini boshqaring";
    window.scrollTo(0, 0);
  }, [path]); // eslint-disable-line react-hooks/exhaustive-deps

  if (path === "/login") return <Auth kind="login" />;
  if (path === "/signup") return <Auth kind="signup" />;
  if (path === "/admin") return <AdminPanel />;
  if (!m) return <Landing />;
  const page = m[2] || "dashboard";
  const shell = <AppShell page={page}>{pageFor(page, query)}</AppShell>;
  if (m[1] === "demo") return <StoreProvider>{shell}</StoreProvider>;
  return <CloudGate>{shell}</CloudGate>;
}

/** A render error on one screen must not blank the whole app. */
class Boundary extends Component<{ children: ReactNode }, { err: string }> {
  state = { err: "" };
  static getDerivedStateFromError(e: unknown) {
    return { err: e instanceof Error ? e.message : String(e) };
  }
  componentDidMount() {
    window.addEventListener("hashchange", this.reset);
  }
  componentWillUnmount() {
    window.removeEventListener("hashchange", this.reset);
  }
  reset = () => this.state.err && this.setState({ err: "" });
  render() {
    if (!this.state.err) return this.props.children;
    return (
      <div className="center-screen">
        <div style={{ textAlign: "center", maxWidth: 420, padding: 24 }}>
          <h2 style={{ fontSize: 20, fontWeight: 800, color: "var(--ink)" }}>Kutilmagan xatolik</h2>
          <p style={{ margin: "8px 0 16px" }}>Sahifani ko‘rsatib bo‘lmadi. Ma’lumotlaringiz saqlangan.</p>
          <div className="row" style={{ justifyContent: "center" }}>
            <button className="btn btn-primary" onClick={() => window.location.reload()}>Qayta yuklash</button>
            <a className="btn btn-ghost" href="#/" onClick={this.reset}>Bosh sahifa</a>
          </div>
        </div>
      </div>
    );
  }
}

export function App() {
  return (
    <ToastProvider>
      <Boundary>
        <Router />
      </Boundary>
    </ToastProvider>
  );
}
