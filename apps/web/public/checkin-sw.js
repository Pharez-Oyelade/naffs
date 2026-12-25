/* NaFFS Offline-First Check-In PWA Service Worker */
const CACHE_NAME = 'naffs-checkin-shell-v1';
const PRECACHE_URLS = [
  '/admin/check-in',
  '/manifest.webmanifest',
  '/icon-192.svg',
  '/naffs-logo.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_URLS).catch(() => {}))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith('naffs-checkin-') && k !== CACHE_NAME)
            .map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Never cache API calls or authentication endpoints in Cache Storage
  if (url.pathname.startsWith('/api/')) return;

  // Navigation requests to /admin/check-in: network-first with cached shell fallback for airplane mode
  if (request.mode === 'navigate' && url.pathname.startsWith('/admin/check-in')) {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put('/admin/check-in', copy));
          }
          return response;
        })
        .catch(() => caches.match('/admin/check-in')),
    );
    return;
  }

  // Static Next.js chunks & PWA icons: stale-while-revalidate so the scanner boots offline
  if (
    url.pathname.startsWith('/_next/static/') ||
    PRECACHE_URLS.includes(url.pathname)
  ) {
    event.respondWith(
      caches.match(request).then((cached) => {
        const networkPromise = fetch(request)
          .then((response) => {
            if (response && response.ok) {
              const copy = response.clone();
              caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
            }
            return response;
          })
          .catch(() => cached);

        return cached || networkPromise;
      }),
    );
  }
});
