// Telefon rejimi: iOS Safari xotirani oshirgan sahifani yopib qo'yadi, shuning uchun og'ir narsalar kichraytiriladi.
export const PHONE = matchMedia('(pointer: coarse)').matches || new URLSearchParams(location.search).has('lite');
const MAX = new URLSearchParams(location.search).has('lite') ? 256 : 512;

/** shahar sirtlari (asfalt, plitka, devor) o'lchami: yaqindan ko'rinadi, shuning uchun modellarnikidan katta */
export const SURFACE_MAX = MAX === 256 ? 256 : 1024;

// GLB teksturalari ImageBitmap orqali ochiladi: telefonda ular MAX pikselgacha kichraytiriladi
if (PHONE && window.createImageBitmap) {
  const native = window.createImageBitmap.bind(window);
  window.createImageBitmap = async (src, ...rest) => {
    const full = await native(src, ...rest), big = Math.max(full.width, full.height);
    if (rest.length > 1 || big <= MAX) return full; // qirqib olish chaqiruvlariga tegilmaydi
    const w = Math.max(1, Math.round(full.width * MAX / big)), h = Math.max(1, Math.round(full.height * MAX / big));
    let small = await native(src, { ...(rest[0] || {}), resizeWidth: w, resizeHeight: h, resizeQuality: 'high' });
    if (small.width > w) { // o'lcham parametrlarini bilmaydigan brauzer
      const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(full, 0, 0, w, h);
      small.close?.(); small = await native(c, rest[0] || {}); c.width = c.height = 1;
    }
    full.close?.();
    return small;
  };
}

/** TextureLoader rasmlari uchun: telefonda MAX pikselgacha kichraytirilgan nusxa. */
export function shrink(img, max = MAX) {
  const big = Math.max(img.width, img.height);
  if (!PHONE || big <= max) return img;
  const c = document.createElement('canvas'); c.width = Math.round(img.width * max / big); c.height = Math.round(img.height * max / big);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return c;
}
