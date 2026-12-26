// Ilova keshi: o'zgarmas fayllar (assets/, ?v=) keshdan, qolganlari tarmoqdan - tarmoq yo'q bo'lsa keshdan.
const CACHE = 'hotel-v1';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((n) => n !== CACHE).map((n) => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin || req.headers.has('range')) return;
  const fixed = url.pathname.includes('/assets/') || url.searchParams.has('v');
  e.respondWith((async () => {
    const cache = await caches.open(CACHE), hit = await cache.match(req, { ignoreSearch: req.mode === 'navigate' });
    if (fixed && hit) return hit;
    try {
      const res = await fetch(req);
      // bir xil fayl har safar qayta yozilmaydi
      if (res.status === 200 && !(hit && req.mode !== 'navigate' && hit.headers.get('etag') === res.headers.get('etag') && hit.headers.get('content-length') === res.headers.get('content-length') && res.headers.has('content-length'))) e.waitUntil(cache.put(req, res.clone()).catch(() => {}));
      return res;
    } catch (err) { if (hit) return hit; throw err; }
  })());
});
