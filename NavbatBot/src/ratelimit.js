import rateLimit from 'express-rate-limit';

/** Limiter birinchi so'rovda yaratiladi (Cloudflare Workers global scope'da taymer yaratishga ruxsat bermaydi). */
export const lazyLimit = (opts) => {
  let mw = null;
  return (req, res, next) => { mw ||= rateLimit(opts); return mw(req, res, next); };
};
