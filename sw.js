// Service worker: simpan aset besar (model, tekstur, enjin) dalam laptop supaya buka laju
// dan boleh dipasang sebagai app desktop. Kod (html/js/css) sentiasa cuba versi terbaru dulu.
const CACHE = 'kotaliar-v3';
self.addEventListener('install', (e) => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.includes('/api/')) return;
  const heavy = /\/(assets|vendor|icons)\//.test(url.pathname);
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    if (heavy) { // cache dulu
      const hit = await cache.match(e.request); if (hit) return hit;
      const res = await fetch(e.request); if (res.ok) cache.put(e.request, res.clone()); return res;
    }
    try { // rangkaian dulu (sentiasa semak semula, elak JS lama dari cache HTTP), cache sebagai sandaran
      const res = await fetch(e.request.url, { cache: 'no-cache' }); if (res.ok) cache.put(e.request, res.clone()); return res;
    } catch { return (await cache.match(e.request)) || Response.error(); }
  })());
});
