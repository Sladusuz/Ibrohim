import { db } from './db.js';
import jpeg from 'jpeg-js';
import { nowSec } from './time.js';

// Kategoriya fotosuratlari Cloudflare Workers AI (FLUX) bilan bir marta yaratiladi va bazada saqlanadi.
const STYLE = 'Photorealistic professional photograph, premium magazine quality, natural cinematic light, shallow depth of field, rich realistic detail, no text, no letters, no watermark, no logos, no people';
export const CAT_PROMPTS = {
  sartarosh: 'Modern luxury barbershop interior, black leather barber chairs, brass and warm wood, warm lighting',
  guzallik: 'Elegant beauty salon interior, manicure station, soft pink and cream tones, orchids',
  spa: 'Serene luxury spa massage room, candles, white towels, stones, warm ambient light',
  klinika: 'Bright modern medical clinic consultation room, clean white interior, stethoscope on a desk',
  stomatolog: 'Modern dental clinic treatment room, dental chair, clean bright interior',
  veterinar: 'Friendly veterinary clinic, a cute golden retriever puppy on an examination table, soft light',
  avto: 'Professional auto repair workshop, sports car on a lift, clean bright garage, tools',
  avtoyuvish: 'Black luxury car covered in white foam at a car wash, water droplets, dramatic light',
  fitnes: 'Modern gym interior with dumbbells and barbells, moody dramatic lighting',
  talim: 'Bright classroom with wooden desks, books and notebooks, warm sunlight through windows',
  yurist: 'Elegant law office desk with scales of justice, gavel and leather books, warm light',
  restoran: 'Elegant restaurant table setting at dusk, candlelight, wine glasses, beautiful bokeh',
  foto: 'Professional photography studio, camera on tripod, softbox lights, seamless backdrop',
  tikuv: 'Tailor atelier with rolls of fabric, vintage sewing machine and mannequin, warm light',
  psixolog: 'Calm therapy office, comfortable armchair, plants, soft daylight, minimal interior',
  xizmat: 'Toolbox with tools on a wooden table, wrench and screwdrivers, warm home workshop light',
  boshqa: 'Minimalist modern workspace desk with laptop and plant, soft natural light',
};
const NAME = (id) => `cat-${id}.jpg`;
export function missingCatImages() {
  const have = new Set(db.prepare("SELECT name FROM files WHERE name LIKE 'cat-%'").all().map((r) => r.name));
  return Object.keys(CAT_PROMPTS).filter((id) => !have.has(NAME(id)));
}
/** JPEG ni 560 px kenglikka kichraytiradi (sof JS: jpeg-js; Workers'da tashqi servis kerak emas) */
export function shrinkJpeg(buf, targetW = 560, quality = 80) {
  const img = jpeg.decode(buf, { useTArray: true, maxMemoryUsageInMB: 256 });
  if (img.width <= targetW) return buf;
  const w = targetW, h = Math.round((img.height * targetW) / img.width), r = img.width / w, out = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    const y0 = Math.floor(y * r), y1 = Math.min(img.height, Math.max(y0 + 1, Math.ceil((y + 1) * r)));
    for (let x = 0; x < w; x++) {
      const x0 = Math.floor(x * r), x1 = Math.min(img.width, Math.max(x0 + 1, Math.ceil((x + 1) * r)));
      let R = 0, G = 0, B = 0, n = 0;
      for (let yy = y0; yy < y1; yy++) for (let xx = x0; xx < x1; xx++) { const k = (yy * img.width + xx) * 4; R += img.data[k]; G += img.data[k + 1]; B += img.data[k + 2]; n++; }
      const o = (y * w + x) * 4; out[o] = R / n; out[o + 1] = G / n; out[o + 2] = B / n; out[o + 3] = 255;
    }
  }
  return jpeg.encode({ data: out, width: w, height: h }, quality).data;
}
let shrinkFails = 0;
async function compress(buf) {
  try { return { data: shrinkJpeg(buf), mime: 'image/jpeg' }; }
  catch (e) { shrinkFails++; console.warn('[catimg] siqish xato:', e && e.message); return { data: buf, mime: 'image/jpeg' }; }
}
/** Yetishmayotgan kategoriya rasmlarini yaratadi; katta (siqilmagan) rasmlarni kichraytiradi */
export async function genCatImages(env, max = 3) {
  const ids = missingCatImages().slice(0, max);
  await Promise.all(ids.map(async (id) => {
    try {
      const r = await env.AI.run('@cf/black-forest-labs/flux-1-schnell', { prompt: `${CAT_PROMPTS[id]}. ${STYLE}`, steps: 6 });
      if (!r || !r.image) return;
      const { data, mime } = await compress(Buffer.from(r.image, 'base64'));
      db.prepare('INSERT OR REPLACE INTO files(name,mime,data,created_at) VALUES(?,?,?,?)').run(NAME(id), mime, data, nowSec());
    } catch (e) { console.warn('[catimg]', id, e && e.message); }
  }));
  // oldin yaratilgan, hali siqilmagan rasmlar (har safar 2 tadan)
  if (shrinkFails < 3) {
    for (const f of db.prepare("SELECT name,data FROM files WHERE name LIKE 'cat-%' AND length(data)>150000 LIMIT 2").all()) {
      const { data } = await compress(new Uint8Array(f.data));
      if (data.length < 150000) db.prepare('UPDATE files SET data=?, mime=? WHERE name=?').run(data, 'image/jpeg', f.name);
    }
  }
  return ids.length;
}
export const needsCatWork = () => missingCatImages().length > 0 || (shrinkFails < 3 && !!db.prepare("SELECT 1 FROM files WHERE name LIKE 'cat-%' AND length(data)>150000 LIMIT 1").get());
