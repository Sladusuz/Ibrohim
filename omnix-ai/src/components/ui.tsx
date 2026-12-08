import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import type { Channel, ListingStatus, OrderStatus } from "../lib/types";
import { CHANNEL_META } from "../lib/seed";
import { Icon } from "./Icon";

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
export function ChannelDot({ ch, size = 34 }: { ch: Pick<Channel, "id">; size?: number }) {
  const m = CHANNEL_META[ch.id];
  return <span className="ch-dot" style={{ background: m.color, width: size, height: size, fontSize: size < 30 ? 9 : 11 }}>{m.short}</span>;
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
      <span className="logo-mark"><span /></span>
      OMNIX AI
    </span>
  );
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
