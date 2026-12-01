import { FILES } from './static-gen.js';

const CSP = "default-src 'self'; script-src 'self' https://telegram.org; style-src 'self' 'unsafe-inline'; img-src 'self' data: https://t.me https://*.telegram.org https://tile.openstreetmap.org https://*.tile.openstreetmap.org; connect-src 'self'; frame-ancestors 'self' https://web.telegram.org https://*.telegram.org https://telegram.org; object-src 'none'; base-uri 'self'; form-action 'self'";
const bin = new Map();
function body(f) {
  if (f.s !== undefined) return f.s;
  let b = bin.get(f);
  if (!b) { const raw = atob(f.b); b = new Uint8Array(raw.length); for (let i = 0; i < raw.length; i++) b[i] = raw.charCodeAt(i); bin.set(f, b); }
  return b;
}
/** Statik fayl bo'lsa Response, aks holda null (so'rov Durable Object'ga ketadi) */
export function serveStatic(request) {
  if (request.method !== 'GET' && request.method !== 'HEAD') return null;
  let p = new URL(request.url).pathname;
  if (p === '/') p = '/index.html';
  const f = FILES[p];
  if (!f) return null;
  const h = { 'content-type': f.t, 'x-content-type-options': 'nosniff', 'referrer-policy': 'strict-origin-when-cross-origin' };
  h['cache-control'] = /^\/(fonts|vendor)\//.test(p) ? 'public, max-age=31536000, immutable' : (p.endsWith('.html') || /^\/panel\.(js|css)$/.test(p)) ? 'no-cache' : 'public, max-age=300';
  if (p.endsWith('.html')) h['content-security-policy'] = CSP;
  return new Response(request.method === 'HEAD' ? null : body(f), { headers: h });
}
