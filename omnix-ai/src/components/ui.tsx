import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import type { Channel, ListingStatus, OrderStatus } from "../lib/types";
import { CHANNEL_META } from "../lib/seed";
import { Icon } from "./Icon";
import MARK from "../assets/impro-mark.webp?inline";
import LOGO_FULL from "../assets/impro-logo.webp?inline";

/* ---------- Hash router ---------- */
export function useHashRoute() {
  const get = () => window.location.hash.replace(/^#/, "") || "/";
  const [route, setRoute] = useState(get);
  useEffect(() => {
    const on = () => {
      setRoute(get());
    };
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  return route;
}

export const go = (path: string) => {
  window.location.hash = path;
};

/* ---------- Toasts ---------- */
type Toast = { id: number; text: string; kind: "success" | "warning" | "info" };
const ToastCtx = createContext<(text: string, kind?: Toast["kind"]) => void>(() => {});

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<Toast[]>([]);
  const push = useCallback((text: string, kind: Toast["kind"] = "success") => {
    const id = Date.now() + Math.random();
    setItems((x) => [...x, { id, text, kind }]);
    setTimeout(() => setItems((x) => x.filter((t) => t.id !== id)), 4200);
  }, []);
  useEffect(() => {
    const on = (e: Event) => {
      const d = (e as CustomEvent<{ text: string; kind?: Toast["kind"] }>).detail;
      push(d.text, d.kind);
    };
    window.addEventListener("omnix-toast", on);
    return () => window.removeEventListener("omnix-toast", on);
  }, [push]);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="toasts" role="status" aria-live="polite">
        {items.map((t) => (
          <div key={t.id} className={`toast ${t.kind}`}>
            <Icon name={t.kind === "warning" ? "alert" : t.kind === "info" ? "bell" : "check"} size={18} />
            <span>{t.text}</span>
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}

export const useToast = () => useContext(ToastCtx);

/* ---------- Modal ---------- */
export function Modal({ title, onClose, children, footer, size }: { title: string; onClose: () => void; children: ReactNode; footer?: ReactNode; size?: "sm" }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", k);
      document.body.style.overflow = prev;
    };
  }, [onClose]);
  return (
    <div className="modal-bg" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`modal ${size ?? ""}`} role="dialog" aria-modal="true" aria-label={title}>
        <div className="modal-h">
          <h2>{title}</h2>
          <button className="x-btn" onClick={onClose} aria-label="Yopish">×</button>
        </div>
        <div className="modal-b">{children}</div>
        {footer && <div className="modal-f">{footer}</div>}
      </div>
    </div>
  );
}

/* ---------- Channel visuals ---------- */
/** Channel mark: brand colour + recognisable glyph. Not official logo artwork. */
const MARKS: Record<string, { bg: string; fg?: string; glyph: (n: number) => ReactNode }> = {
  website: { bg: "linear-gradient(135deg,#3478F6,#1d5fd8)", glyph: (n) => <svg width={n * 0.52} height={n * 0.52} viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2"><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18" /></svg> },
  telegram: { bg: "linear-gradient(135deg,#37AEE2,#1E96C8)", glyph: (n) => <svg width={n * 0.56} height={n * 0.56} viewBox="0 0 24 24"><path fill="#fff" d="M21.5 4.2 2.9 11.4c-1.3.5-1.2 1.3-.2 1.6l4.8 1.5 1.8 5.6c.2.7.4.9.9.9.4 0 .6-.2.9-.4l2.3-2.2 4.7 3.5c.9.5 1.5.2 1.7-.8l3.1-14.6c.3-1.3-.5-1.9-1.4-1.5zM8.4 14.2l9.8-6.2c.5-.3.9-.1.5.2l-8.1 7.3-.3 3.4-1.9-4.7z" /></svg> },
  instagram: { bg: "radial-gradient(circle at 30% 107%,#fdf497 0%,#fd5949 45%,#d6249f 60%,#285AEB 90%)", glyph: (n) => <svg width={n * 0.56} height={n * 0.56} viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2"><rect x="3" y="3" width="18" height="18" rx="5" /><circle cx="12" cy="12" r="4" /><circle cx="17.5" cy="6.5" r="1" fill="#fff" stroke="none" /></svg> },
  facebook: { bg: "#1877F2", glyph: (n) => <span style={{ fontFamily: "Arial, sans-serif", fontWeight: 900, fontSize: n * 0.62, lineHeight: 1, transform: "translateY(4%)" }}>f</span> },
  uzum: { bg: "#7000FF", glyph: (n) => <span style={{ fontWeight: 800, fontSize: n * 0.3, letterSpacing: "-0.02em" }}>uzum</span> },
  wildberries: { bg: "linear-gradient(135deg,#CB11AB,#481173)", glyph: (n) => <span style={{ fontWeight: 900, fontSize: n * 0.36 }}>WB</span> },
  yandex: { bg: "#FFCC00", fg: "#000", glyph: (n) => <span style={{ fontWeight: 900, fontSize: n * 0.3 }}>Я.M</span> },
  olx: { bg: "#002F34", fg: "#23E5DB", glyph: (n) => <span style={{ fontWeight: 900, fontSize: n * 0.3 }}>OLX</span> },
};

export function ChannelDot({ ch, size = 34 }: { ch: Pick<Channel, "id">; size?: number }) {
  const m = MARKS[ch.id] ?? { bg: CHANNEL_META[ch.id]?.color ?? "#64748b", glyph: () => CHANNEL_META[ch.id]?.short };
  return (
    <span className="ch-dot" title={ch.id} style={{ background: m.bg, color: m.fg ?? "#fff", width: size, height: size, borderRadius: Math.round(size * 0.28) }}>
      {m.glyph(size)}
    </span>
  );
}

export const MODE_LABEL = {
  api: { text: "API avtomatlashtirish", cls: "b-green" },
  assisted: { text: "Yordamchi joylashtirish", cls: "b-blue" },
  planned: { text: "Rejalashtirilgan · hamkor ruxsati", cls: "b-gray" },
} as const;

export const LISTING_LABEL: Record<ListingStatus, { text: string; cls: string }> = {
  draft: { text: "Qoralama", cls: "b-gray" },
  ready: { text: "Tasdiq kutmoqda", cls: "b-amber" },
  publishing: { text: "Yuborilmoqda…", cls: "b-blue" },
  published: { text: "Joylangan", cls: "b-green" },
  manual: { text: "Qo‘lda joylash uchun tayyor", cls: "b-violet" },
  error: { text: "Xato", cls: "b-red" },
};

export const ORDER_LABEL: Record<OrderStatus, { text: string; cls: string }> = {
  new: { text: "Yangi", cls: "b-blue" },
  confirmed: { text: "Tasdiqlangan", cls: "b-violet" },
  shipped: { text: "Yo‘lda", cls: "b-amber" },
  delivered: { text: "Yetkazildi", cls: "b-green" },
  cancelled: { text: "Bekor qilingan", cls: "b-red" },
};

export function Badge({ cls, children, plain }: { cls: string; children: ReactNode; plain?: boolean }) {
  return <span className={`badge ${cls} ${plain ? "plain" : ""}`}>{children}</span>;
}

export function Logo() {
  return (
    <span className="logo">
      <img className="logo-mark" src={MARK} alt="" width={34} height={34} />
      Impro AI
    </span>
  );
}

/** Full brand lockup (shield + IMPRO wordmark) for larger placements. */
export function LogoFull({ className = "" }: { className?: string }) {
  return <img className={`logo-full ${className}`} src={LOGO_FULL} alt="Impro" />;
}

export function Empty({ text, action }: { text: string; action?: ReactNode }) {
  return (
    <div className="empty">
      <p>{text}</p>
      {action && <div style={{ marginTop: 12 }}>{action}</div>}
    </div>
  );
}

export function Guard({ allowed, children, reason }: { allowed: boolean; children: ReactNode; reason?: string }) {
  if (allowed) return <>{children}</>;
  return (
    <span title={reason ?? "Rolingizda bu amal uchun ruxsat yo‘q"} style={{ display: "inline-flex", opacity: 0.5, pointerEvents: "none" }}>
      {children}
    </span>
  );
}
