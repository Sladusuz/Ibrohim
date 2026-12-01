// Yengil body parser'lar (Express'ning body-parser/iconv-lite'i Cloudflare Workers'da ishlamaydi).
function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    const chunks = []; let n = 0;
    req.on('data', (c) => {
      n += c.length;
      if (n > limit) { reject(Object.assign(new Error('Hajm juda katta'), { status: 413 })); return; }
      chunks.push(Buffer.from(c));
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}
export const json = (limit = 20_000) => (req, _res, next) => {
  if (req.body === undefined) req.body = {};
  if (req.method === 'GET' || req.method === 'HEAD' || !/application\/json/i.test(req.headers['content-type'] || '')) return next();
  readBody(req, limit).then((buf) => {
    try { req.body = buf.length ? JSON.parse(buf.toString('utf8')) : {}; next(); }
    catch { next(Object.assign(new Error('JSON'), { type: 'entity.parse.failed' })); }
  }).catch(next);
};
export const raw = ({ type, limit }) => (req, _res, next) => {
  const ct = String(req.headers['content-type'] || '').split(';')[0].trim().toLowerCase();
  if (!type.includes(ct)) return next();
  readBody(req, limit).then((buf) => { req.body = buf; next(); }).catch(next);
};
