/** Brauzerda ishlaydigan rasm vositalari: o‘lcham moslash (qadoqni kesmasdan) va oddiy fon tozalash. */

export const FORMATS = {
  "1:1": { w: 1080, h: 1080, label: "1:1 — Instagram, marketpleys" },
  "3:4": { w: 1080, h: 1440, label: "3:4 — Uzum Market kartochkasi" },
  "4:5": { w: 1080, h: 1350, label: "4:5 — Instagram post" },
  "9:16": { w: 1080, h: 1920, label: "9:16 — Stories, Reels" },
} as const;

export type FormatKey = keyof typeof FORMATS;

export function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((res, rej) => {
    const img = new Image();
    img.onload = () => res(img);
    img.onerror = rej;
    img.src = src;
  });
}

export function fileToDataUrl(file: File, maxSide = 1200): Promise<string> {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onerror = rej;
    r.onload = async () => {
      try {
        const img = await loadImage(String(r.result));
        const k = Math.min(1, maxSide / Math.max(img.width, img.height));
        const c = document.createElement("canvas");
        c.width = Math.round(img.width * k);
        c.height = Math.round(img.height * k);
        c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
        res(c.toDataURL("image/jpeg", 0.86));
      } catch (e) {
        rej(e);
      }
    };
    r.readAsDataURL(file);
  });
}

/**
 * Burchaklardan boshlab bir xil rangli fonni oq rangga almashtiradi (flood fill).
 * Studiya suratlari uchun mos; mahsulot va qadoq piksellari o‘zgartirilmaydi.
 */
export function cleanBackground(ctx: CanvasRenderingContext2D, w: number, h: number, tolerance = 38) {
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  const seen = new Uint8Array(w * h);
  const corners = [0, w - 1, (h - 1) * w, h * w - 1];
  let r0 = 0, g0 = 0, b0 = 0;
  for (const i of corners) { r0 += d[i * 4]; g0 += d[i * 4 + 1]; b0 += d[i * 4 + 2]; }
  r0 /= 4; g0 /= 4; b0 /= 4;
  const stack = [...corners];
  const tol2 = tolerance * tolerance * 3;
  let changed = 0;
  while (stack.length) {
    const i = stack.pop()!;
    if (seen[i]) continue;
    seen[i] = 1;
    const o = i * 4;
    const dr = d[o] - r0, dg = d[o + 1] - g0, db = d[o + 2] - b0;
    if (dr * dr + dg * dg + db * db > tol2) continue;
    d[o] = d[o + 1] = d[o + 2] = 255;
    d[o + 3] = 255;
    changed++;
    const x = i % w;
    if (x > 0) stack.push(i - 1);
    if (x < w - 1) stack.push(i + 1);
    if (i >= w) stack.push(i - w);
    if (i < w * (h - 1)) stack.push(i + w);
  }
  ctx.putImageData(img, 0, 0);
  return changed / (w * h);
}

export async function renderFormat(src: string, fmt: FormatKey, opts: { clean: boolean; padding: number }) {
  const img = await loadImage(src);
  const { w, h } = FORMATS[fmt];
  // 1) fon tozalash asl o‘lchamda
  const base = document.createElement("canvas");
  base.width = img.width;
  base.height = img.height;
  const bctx = base.getContext("2d")!;
  bctx.drawImage(img, 0, 0);
  let cleaned = 0;
  if (opts.clean) cleaned = cleanBackground(bctx, base.width, base.height);
  // 2) "contain" — mahsulot kesilmaydi, cho‘zilmaydi
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, w, h);
  const pad = Math.round(Math.min(w, h) * opts.padding);
  const k = Math.min((w - pad * 2) / base.width, (h - pad * 2) / base.height);
  const dw = base.width * k, dh = base.height * k;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(base, (w - dw) / 2, (h - dh) / 2, dw, dh);
  return { url: c.toDataURL("image/jpeg", 0.9), cleaned };
}

/** Rasm bo‘lmagan mahsulotlar uchun neytral qadoq maketi (SVG). */
export function placeholderSvg(label: string, hue = 215) {
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='600' height='600' viewBox='0 0 600 600'>
<rect width='600' height='600' fill='#EEF2F7'/>
<rect x='225' y='120' width='150' height='50' rx='10' fill='hsl(${hue},30%,28%)'/>
<rect x='190' y='160' width='220' height='320' rx='36' fill='hsl(${hue},60%,92%)' stroke='hsl(${hue},30%,70%)' stroke-width='4'/>
<rect x='215' y='260' width='170' height='110' rx='12' fill='white'/>
<text x='300' y='308' font-family='Arial' font-size='22' font-weight='700' text-anchor='middle' fill='hsl(${hue},40%,25%)'>${label.slice(0, 12).replace(/[<&]/g, "")}</text>
<text x='300' y='340' font-family='Arial' font-size='16' text-anchor='middle' fill='hsl(${hue},20%,45%)'>namuna</text>
</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}
