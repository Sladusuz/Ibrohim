/**
 * "Professional render" in the browser: the real product photo is placed on a clean studio
 * background, trimmed, centred, with a soft ground shadow, at each platform's recommended size.
 * The product itself is never redrawn or altered — only the background and framing change.
 */
import { cleanBackground, loadImage } from "./image";

export const PLATFORM_SIZES = {
  uzum: { w: 1080, h: 1440, label: "Uzum Market", note: "3:4 · 1080×1440" },
  wildberries: { w: 900, h: 1200, label: "Wildberries", note: "3:4 · 900×1200" },
  yandex: { w: 1000, h: 1000, label: "Yandex Market", note: "1:1 · 1000×1000" },
  olx: { w: 1200, h: 900, label: "OLX", note: "4:3 · 1200×900" },
  telegram: { w: 1080, h: 1080, label: "Telegram", note: "1:1 · 1080×1080" },
  website: { w: 1200, h: 1200, label: "Veb-sayt", note: "1:1 · 1200×1200" },
} as const;
export type PlatformKey = keyof typeof PLATFORM_SIZES;

export type Backdrop = "white" | "studio" | "warm" | "dark";
export const BACKDROPS: Record<Backdrop, { label: string; from: string; to: string; floor: string }> = {
  white: { label: "Oq (marketpleys)", from: "#ffffff", to: "#ffffff", floor: "rgba(15,23,42,0.16)" },
  studio: { label: "Studiya", from: "#f7f8fb", to: "#e4e8f0", floor: "rgba(15,23,42,0.22)" },
  warm: { label: "Iliq", from: "#fbf6ef", to: "#efe3d3", floor: "rgba(80,50,20,0.2)" },
  dark: { label: "Premium qora", from: "#2a2f3a", to: "#0e1117", floor: "rgba(0,0,0,0.55)" },
};

/** Bounding box of non-white pixels (after background cleaning). */
function contentBox(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const d = ctx.getImageData(0, 0, w, h).data;
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  const step = Math.max(1, Math.floor(Math.min(w, h) / 400));
  for (let y = 0; y < h; y += step)
    for (let x = 0; x < w; x += step) {
      const o = (y * w + x) * 4;
      if (d[o + 3] > 10 && (d[o] < 245 || d[o + 1] < 245 || d[o + 2] < 245)) {
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      }
    }
  if (x1 < 0) return { x: 0, y: 0, w, h };
  const m = step * 2;
  x0 = Math.max(0, x0 - m); y0 = Math.max(0, y0 - m); x1 = Math.min(w - 1, x1 + m); y1 = Math.min(h - 1, y1 + m);
  return { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

/** Make near-white pixels transparent so the product sits on any backdrop. */
function whiteToAlpha(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const m = Math.min(d[i], d[i + 1], d[i + 2]);
    if (m >= 250) d[i + 3] = 0;
    else if (m >= 238) d[i + 3] = Math.round(((250 - m) / 12) * 255);
  }
  ctx.putImageData(img, 0, 0);
}

export async function studioRender(src: string, size: { w: number; h: number }, backdrop: Backdrop = "white", opts: { clean?: boolean; fill?: number } = {}) {
  const img = await loadImage(src);
  const base = document.createElement("canvas");
  base.width = img.naturalWidth || img.width;
  base.height = img.naturalHeight || img.height;
  const b = base.getContext("2d", { willReadFrequently: true })!;
  b.drawImage(img, 0, 0);
  const cleaned = opts.clean !== false ? cleanBackground(b, base.width, base.height) : 0;
  const box = contentBox(b, base.width, base.height);
  const cut = document.createElement("canvas");
  cut.width = box.w;
  cut.height = box.h;
  const c2 = cut.getContext("2d", { willReadFrequently: true })!;
  c2.drawImage(base, box.x, box.y, box.w, box.h, 0, 0, box.w, box.h);
  const isolated = cleaned > 0.08; // background was uniform enough to separate the product
  if (isolated && backdrop !== "white") whiteToAlpha(c2, box.w, box.h);

  const { w, h } = size;
  const out = document.createElement("canvas");
  out.width = w;
  out.height = h;
  const ctx = out.getContext("2d")!;
  const bd = BACKDROPS[backdrop];
  const g = ctx.createRadialGradient(w / 2, h * 0.42, Math.min(w, h) * 0.1, w / 2, h / 2, Math.max(w, h) * 0.75);
  g.addColorStop(0, bd.from);
  g.addColorStop(1, bd.to);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  const fill = opts.fill ?? 0.8;
  const k = Math.min((w * fill) / box.w, (h * fill) / box.h);
  const dw = box.w * k, dh = box.h * k;
  const x = (w - dw) / 2;
  const y = (h - dh) / 2 - h * 0.02;
  if (isolated || backdrop !== "white") {
    // soft ground shadow
    ctx.save();
    ctx.translate(w / 2, y + dh);
    ctx.scale(1, 0.12);
    const sg = ctx.createRadialGradient(0, 0, 0, 0, 0, dw * 0.55);
    sg.addColorStop(0, bd.floor);
    sg.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = sg;
    ctx.beginPath();
    ctx.arc(0, 0, dw * 0.55, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(cut, x, y, dw, dh);
  return { url: out.toDataURL("image/jpeg", 0.92), isolated };
}
