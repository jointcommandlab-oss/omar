// Offline support: keeps the menu working on the iPad when the Wi-Fi drops.
// Network first (so a newly published menu shows at once), cache as fallback.
// Only the menu itself is kept: what the server answers about orders, bills and keys is live
// or nothing. A cashier screen must say "connection lost", not show an old board as if it were now.
const CACHE = 'offcafe-v4';
self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(
    caches.open(CACHE).then(async (c) => {
      await c.addAll(['./', './index.html', './manifest.webmanifest', './icon.svg']);
      // The page's own script and styles, as this version of the page names them: a first visit
      // fetched them before this worker was there to keep them, and without them the kept page is empty.
      try {
        const html = await (await c.match('./index.html')).text();
        const parts = [...html.matchAll(/(?:src|href)="(\.?\/?assets\/[^"]+)"/g)].map((m) => m[1]);
        await c.addAll([...new Set(parts)]);
      } catch {
        /* then they are kept as they are next fetched */
      }
    }),
  );
});
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  );
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const sameOrigin = url.origin === self.location.origin;
  const isFont = url.host === 'fonts.googleapis.com' || url.host === 'fonts.gstatic.com';
  if (!sameOrigin && !isFont) return;
  if (sameOrigin && url.pathname.includes('/api/')) return;
  // The page is one file whatever is written after "?" (a table, the way back from paying).
  const page = req.mode === 'navigate';
  e.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok || res.type === 'opaque') {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(page ? './index.html' : req, copy));
        }
        return res;
      })
      .catch(() => (page ? caches.match('./index.html') : caches.match(req))),
  );
});
