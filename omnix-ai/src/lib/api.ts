import { inTelegram } from "./telegram";
import type { Role, State } from "./types";

export class ApiError extends Error {
  constructor(public status: number, message: string, public data?: unknown) {
    super(message);
  }
}

export async function api<T = unknown>(path: string, opts: { method?: string; body?: unknown } = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, {
      method: opts.method ?? (opts.body !== undefined ? "POST" : "GET"),
      credentials: "same-origin",
      headers: { ...(opts.body !== undefined ? { "content-type": "application/json" } : {}), ...(inTelegram() ? { "x-tg-webapp": "1" } : {}) },
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
    });
  } catch {
    throw new ApiError(0, "Internet aloqasi yo‘q yoki server javob bermadi");
  }
  const isJson = (res.headers.get("content-type") || "").includes("json");
  const data = (isJson ? await res.json().catch(() => ({})) : {}) as { error?: string };
  if (!res.ok) throw new ApiError(res.status, data.error || `Xato: HTTP ${res.status}`, data);
  if (!isJson) throw new ApiError(502, "Server javobi noto‘g‘ri — sahifani yangilang");
  return data as T;
}

export interface MeUser {
  id: string;
  email: string;
  name: string;
  workspaceId: string;
  role: Role;
}

export const getMe = () => api<{ user: MeUser | null; workspace?: { id: string; name: string } }>("/api/me");
/** Mini App: signs in with the linked Telegram account, or links it to the signed-in user. */
export const tgWebAppAuth = (initData: string) => api<{ linked: boolean; loggedIn: boolean; name?: string }>("/api/tg/webapp", { body: { initData } });
export const tgRegister = (initData: string, company: string) => api<{ ok: boolean; created: boolean }>("/api/tg/register", { body: { initData, company } });
export const getState = () => api<{ state: State; version: number }>("/api/state");
export const putState = (state: State, baseVersion: number) => api<{ version: number }>("/api/state", { method: "PUT", body: { state, baseVersion } });

export interface Connection {
  channel: string;
  account: string;
  target: string;
  bot?: string;
  updatedAt: string;
}
export const getConnections = () => api<{ connections: Connection[] }>("/api/channels");

export interface TeamData {
  members: { id: string; name: string; email: string; role: Role }[];
  invites: { email: string; role: Role; created_at: string }[];
}

export async function uploadImage(dataUrl: string): Promise<string> {
  const r = await api<{ url: string }>("/api/images", { body: { dataUrl } });
  return r.url;
}

/** In cloud mode, data URLs are uploaded and replaced with a short served URL. */
export async function persistImage(dataUrl: string, mode: "demo" | "cloud"): Promise<string> {
  if (mode !== "cloud" || !dataUrl.startsWith("data:")) return dataUrl;
  return uploadImage(dataUrl);
}

/* ---- AI assistant ---- */
export interface AiCard {
  name: string; brand: string; category: string; price: number; attributes: Record<string, string>;
  uzum: { title_uz: string; title_ru: string; short_uz: string; short_ru: string; desc_uz: string; desc_ru: string };
  wildberries: { title: string; desc: string };
  yandex: { title: string; desc: string };
  olx: { title: string; desc: string };
  telegram: { post: string };
  website: { seo_title: string; meta: string; desc: string };
  missing: string[];
}
export interface AiResult { card: AiCard; translations: Record<string, { name: string; desc: string }>; model: string }
export const aiAssistant = (text: string, langs: string[], facts?: Record<string, unknown>, shop?: string) =>
  api<AiResult>("/api/ai/assistant", { body: { text, langs, facts, shop } });
export const aiTranslate = (text: string, to: string) => api<{ text: string }>("/api/ai/translate", { body: { text, to } });
