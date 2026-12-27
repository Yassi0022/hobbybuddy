// Batch3 PWA service worker — prudent by design:
// - NEVER caches API, auth, WebSocket or cross-origin responses.
// - Navigations are network-first and NOT stored (no authed shell on disk);
//   offline shows the static offline page.
// - Only immutable static assets (hashed bundles, icons, favicon) are
//   cache-first. Bump CACHE_NAME to force a fresh install after deploy.
const CACHE_NAME = 'hobbybuddy-v5';
const urlsToCache = ['/favicon.svg', '/offline.html', '/images/icon-192.png', '/images/icon-512.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(urlsToCache)));
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((names) => Promise.all(
      names.filter((name) => name !== CACHE_NAME).map((name) => caches.delete(name)),
    )),
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return; // fonts, maps, weather: network
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/ws-')) return;

  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).catch(() => caches.match('/offline.html')));
    return;
  }

  if (url.pathname.startsWith('/assets/') || url.pathname.startsWith('/images/')
      || url.pathname === '/favicon.svg') {
    event.respondWith(
      caches.match(request).then((cached) => cached || fetch(request).then((response) => {
        if (response && response.status === 200 && response.type === 'basic') {
          const clone = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
        }
        return response;
      })),
    );
  }
  // Everything else (manifest, version, …): network, uncached.
});
