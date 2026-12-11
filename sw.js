/* Caches the app shell only: this page, its manifest and its icons. Nothing else.
   Page loads always try the network first, so a new version shows up on the next visit. */
const CACHE = 'tml-shell-v10';
const SHELL = [
  './',
  './index.html',
  './manifest.json',
  './icon-192.png',
  './icon-512.png',
  './icon-512-maskable.png',
  './apple-touch-icon-180.png'
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)));
    await self.clients.claim();
    /* Pull open pages onto the new version right away, so one visit is enough. */
    const list = await self.clients.matchAll({ type: 'window' });
    for (const client of list) {
      try {
        if (client.url.indexOf(self.location.origin) === 0) await client.navigate(client.url);
      } catch (err) {}
    }
  })());
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  const isPage = req.mode === 'navigate' || url.pathname.endsWith('/tml/') || url.pathname.endsWith('/tml/index.html');
  if (isPage) {
    e.respondWith((async () => {
      try {
        const fresh = await fetch(req, { cache: 'no-store' });
        if (fresh && fresh.ok) {
          const copy = fresh.clone();
          caches.open(CACHE).then((c) => c.put(req, copy));
        }
        return fresh;
      } catch (err) {
        const hit = (await caches.match(req)) || (await caches.match('./index.html'));
        return hit || Response.error();
      }
    })());
    return;
  }

  e.respondWith(
    caches.match(req).then((hit) => {
      if (hit) return hit;
      return fetch(req).then((res) => {
        if (res && res.ok && res.type === 'basic') {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy));
        }
        return res;
      }).catch(() => caches.match('./index.html'));
    })
  );
});
