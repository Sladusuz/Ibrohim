import { db } from './db.js';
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
export async function genCatImages(ai, max = 3) {
  const ids = missingCatImages().slice(0, max);
  await Promise.all(ids.map(async (id) => {
    try {
      const r = await ai.run('@cf/black-forest-labs/flux-1-schnell', { prompt: `${CAT_PROMPTS[id]}. ${STYLE}`, steps: 6 });
      if (!r || !r.image) return;
      db.prepare('INSERT OR REPLACE INTO files(name,mime,data,created_at) VALUES(?,?,?,?)').run(NAME(id), 'image/jpeg', Buffer.from(r.image, 'base64'), nowSec());
    } catch (e) { console.warn('[catimg]', id, e && e.message); }
  }));
  return ids.length;
}
