import { useEffect } from "react";
import { AppShell, NAV } from "./app/AppShell";
import { Analytics } from "./app/pages/Analytics";
import { Channels } from "./app/pages/Channels";
import { Dashboard } from "./app/pages/Dashboard";
import { Inventory } from "./app/pages/Inventory";
import { Orders } from "./app/pages/Orders";
import { Products } from "./app/pages/Products";
import { Settings } from "./app/pages/Settings";
import { Studio } from "./app/pages/Studio";
import { ToastProvider, useHashRoute } from "./components/ui";
import { Landing } from "./landing/Landing";
import { StoreProvider } from "./lib/store";

function Router() {
  const route = useHashRoute();
  const [path, qs] = route.split("?");
  const query = new URLSearchParams(qs ?? "");
  const m = path.match(/^\/app\/?([a-z]*)/);

  useEffect(() => {
    const page = m?.[1] || "";
    const nav = NAV.find((n) => n.path === page);
    document.title = m ? `${nav?.label ?? "Dashboard"} · OMNIX AI` : "OMNIX AI — Bir marta yuklang, barcha savdo kanallarini boshqaring";
    if (!m && !route.includes("#")) window.scrollTo(0, 0);
    if (m) window.scrollTo(0, 0);
  }, [path]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!m) return <Landing />;
  const page = m[1] || "dashboard";
  const pages: Record<string, JSX.Element> = {
    dashboard: <Dashboard />,
    products: <Products query={query} />,
    studio: <Studio query={query} />,
    channels: <Channels />,
    orders: <Orders />,
    inventory: <Inventory />,
    analytics: <Analytics />,
    settings: <Settings />,
  };
  return (
    <StoreProvider>
      <AppShell page={page}>{pages[page] ?? <Dashboard />}</AppShell>
    </StoreProvider>
  );
}

export function App() {
  return (
    <ToastProvider>
      <Router />
    </ToastProvider>
  );
}
