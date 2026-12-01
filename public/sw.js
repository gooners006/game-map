// Minimal service worker: makes the app installable and keeps the app shell + fonts available offline.
// It deliberately does NOT cache cross-origin requests (map tiles, Valhalla routes, Photon search):
// routes and search must always be live, and tiles are already cached by the browser's HTTP cache.
const CACHE = 'game-map-v1';

self.addEventListener('install', () => self.skipWaiting());

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

// Stale-while-revalidate for our own files: answer from cache instantly, refresh it in the background,
// so a new deploy shows up on the visit after next at the latest.
self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
  event.respondWith(
    caches.open(CACHE).then(async (cache) => {
      const cached = await cache.match(request);
      const refresh = fetch(request)
        .then((res) => { if (res.ok) cache.put(request, res.clone()); return res; })
        .catch(() => cached);
      return cached ?? refresh;
    }),
  );
});
