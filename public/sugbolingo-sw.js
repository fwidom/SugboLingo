const SHELL_CACHE = 'sugbolingo-shell-v147';
const ASSETS_CACHE = 'sugbolingo-assets-v1';

const PRECACHE_URLS = [
  '/',
  '/fx-engine.js?v=34',
  '/grammar-data.js?v=21',
  '/archipelago-data.js?v=20',
  '/archipelago-map.js?v=50',
  '/games-engine.js?v=36',
  '/sentence-gloss.js?v=24',
  '/wolff-dictionary.js?v=23',
  '/bloom-books.js?v=10',
  '/manifest.webmanifest',
  '/favicon.ico?v=17',
  '/sugbolingo-logo.png?v=17',
  '/pwa-192x192.png?v=17',
  '/pwa-512x512.png',
  '/pwa-maskable-512x512.png',
  '/apple-touch-icon.png?v=17',
];

const BYPASS_HOSTS = [
  'identitytoolkit.googleapis.com',
  'securetoken.googleapis.com',
  'firestore.googleapis.com',
  'firebaseinstallations.googleapis.com',
  'accounts.google.com',
  'apis.google.com',
  'oauth2.googleapis.com',
  's3.amazonaws.com',
];

const CACHEABLE_CDN_HOSTS = [
  'cdn.tailwindcss.com',
  'unpkg.com',
  'fonts.googleapis.com',
  'fonts.gstatic.com',
];

function shouldBypassRequest(url, method) {
  if (method !== 'GET') return true;
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return true;
  if (url.pathname.startsWith('/__/auth/')) return true;
  if (BYPASS_HOSTS.includes(url.hostname)) return true;
  if (url.hostname.endsWith('.googleapis.com') && url.hostname !== 'fonts.googleapis.com') {
    return true;
  }
  if (url.hostname.endsWith('.firebaseapp.com') || url.hostname.endsWith('.firebaseio.com')) {
    return true;
  }
  return false;
}

function isCacheableCdnRequest(url) {
  if (CACHEABLE_CDN_HOSTS.includes(url.hostname)) return true;
  if (url.hostname === 'www.gstatic.com' && url.pathname.startsWith('/firebasejs/')) {
    return true;
  }
  return false;
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(SHELL_CACHE).then((cache) => cache.addAll(PRECACHE_URLS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== SHELL_CACHE && key !== ASSETS_CACHE)
          .map((key) => caches.delete(key))
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  let url;
  try {
    url = new URL(request.url);
  } catch {
    return;
  }

  if (shouldBypassRequest(url, request.method)) {
    return;
  }

  // Network-first for HTML navigation so app updates arrive immediately while still booting offline.
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.ok && response.type === 'basic') {
            const copy = response.clone();
            caches.open(SHELL_CACHE).then((cache) => cache.put('/', copy));
          }
          return response;
        })
        .catch(() => caches.match('/') || caches.match(request))
    );
    return;
  }

  // Same-origin JS scripts: network-first with offline cache fallback so engines never go out of sync with index.html.
  if (url.origin === self.location.origin && url.pathname.endsWith('.js')) {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.ok) {
            const copy = response.clone();
            caches.open(SHELL_CACHE).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(() => caches.match(request))
    );
    return;
  }

  // Same-origin static assets (icons, manifest, dictionary archive): cache-first with safe network fallback.
  if (url.origin === self.location.origin) {
    event.respondWith(
      caches.match(request).then((cached) => {
        if (cached) {
          fetch(request)
            .then((response) => {
              if (response && response.ok) {
                const copy = response.clone();
                caches.open(SHELL_CACHE).then((cache) => cache.put(request, copy));
              }
            })
            .catch(() => {});
          return cached;
        }
        return fetch(request).then((response) => {
          if (response && response.ok) {
            const copy = response.clone();
            caches.open(SHELL_CACHE).then((cache) => cache.put(request, copy));
          }
          return response;
        });
      })
    );
    return;
  }

  // External UI & versioned SDK CDN assets: stale-while-revalidate for offline styling & icons.
  if (isCacheableCdnRequest(url)) {
    event.respondWith(
      caches.match(request).then((cached) => {
        const networkPromise = fetch(request)
          .then((response) => {
            if (response && (response.ok || response.type === 'opaque')) {
              const copy = response.clone();
              caches.open(ASSETS_CACHE).then((cache) => cache.put(request, copy));
            }
            return response;
          })
          .catch(() => cached);
        return cached || networkPromise;
      })
    );
  }
});
