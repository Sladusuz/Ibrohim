/** Telegram Mini App helpers (the page is opened from @improai_bot's menu button). */
interface TgWebApp {
  initData: string;
  ready: () => void;
  expand: () => void;
  colorScheme?: "light" | "dark";
  setHeaderColor?: (c: string) => void;
  setBackgroundColor?: (c: string) => void;
  openTelegramLink?: (url: string) => void;
  BackButton?: { show: () => void; hide: () => void; onClick: (fn: () => void) => void };
}

export function tgApp(): TgWebApp | null {
  const w = (window as unknown as { Telegram?: { WebApp?: TgWebApp } }).Telegram?.WebApp;
  return w && w.initData ? w : null;
}

export const inTelegram = () => !!tgApp();

/** Called once before the app renders: routes the Mini App launch into the workspace. */
export function initTelegram() {
  const app = tgApp();
  if (!app) return;
  app.ready();
  app.expand();
  try {
    app.setHeaderColor?.("#080F1F");
    app.setBackgroundColor?.("#080F1F");
  } catch {
    /* eski klientlar */
  }
  const qs = new URLSearchParams(window.location.search);
  const page = (qs.get("page") || "").replace(/[^a-z]/g, "");
  // Telegram puts its launch parameters in the hash; replace them with an app route.
  if (!window.location.hash.startsWith("#/")) window.location.replace(`${window.location.pathname}${window.location.search}#${page === "admin" ? "/admin" : `/app${page ? `/${page}` : ""}`}`);
  const back = app.BackButton;
  if (back) {
    const sync = () => (/^#\/(app\/?(dashboard)?|admin)$/.test(window.location.hash) ? back.hide() : back.show());
    back.onClick(() => window.history.back());
    window.addEventListener("hashchange", sync);
    sync();
  }
}

/** Opens a t.me link inside Telegram when running as a Mini App. */
export function openTelegramLink(url: string) {
  const app = tgApp();
  if (app?.openTelegramLink) app.openTelegramLink(url);
  else window.open(url, "_blank", "noopener");
}
