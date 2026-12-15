/* Vardenk Service Worker: Network-first for app shell, cache-first for vendor/icons, pass-through for external APIs */
'use strict';

const CACHE_NAME = 'butcepro-shell-v8.0.0';

const SHELL_ASSETS = [
  './index.html',
  './privacy.html',
  './manifest.json',
  './icon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './assets/hero-vault-3d.webp',
  './assets/afford-compass-3d.webp',
  './assets/esnaf-kasa-3d.webp',
  './assets/portfolio-gems-3d.webp',
  './assets/sync-orbit-3d.webp',
  './mobile-safe-area.css',
  './native-runtime.js',
  './vendor/fonts.css',
  './vendor/fonts/inter-latin.woff2',
  './vendor/fonts/inter-latin-ext.woff2',
  './vendor/fonts/plus-jakarta-sans-latin.woff2',
  './vendor/fonts/plus-jakarta-sans-latin-ext.woff2',
  './vendor/app-tailwind.css',
  './vendor/chart.umd.min.js',
  './vendor/qrcode.js',
  './vendor/jsQR.js'
];

const BASE_HREF = (typeof self !== 'undefined' && self.location && self.location.href)
  ? self.location.href
  : 'https://localhost/';

const APP_SHELL_PATHS = new Set([
  new URL('./', BASE_HREF).pathname,
  new URL('./index.html', BASE_HREF).pathname,
  new URL('./privacy.html', BASE_HREF).pathname,
  new URL('./native-runtime.js', BASE_HREF).pathname,
  new URL('./mobile-safe-area.css', BASE_HREF).pathname,
  new URL('./manifest.json', BASE_HREF).pathname
]);

const EXTERNAL_API_HOSTS = [
  'api.github.com',
  'gist.githubusercontent.com',
  'raw.githubusercontent.com',
  'data-api.binance.vision',
  'api.frankfurter.dev',
  'api.coingecko.com',
  'api.gold-api.com',
  'open.er-api.com',
  'cdn.jsdelivr.net',
  'api.microlink.io',
  'tr.wikipedia.org',
  'en.wikipedia.org',
  'commons.wikimedia.org',
  'tr.openfoodfacts.org',
  'www.google.com'
];

function isExternalApiRequest(url) {
  if (url.origin !== self.location.origin) return true;
  return EXTERNAL_API_HOSTS.indexOf(url.hostname) !== -1;
}

function isAppShellRequest(req, url) {
  if (req.mode === 'navigate') return true;
  return APP_SHELL_PATHS.has(url.pathname);
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      await cache.addAll(SHELL_ASSETS);
      try {
        await cache.add('./');
      } catch (_) {
        // Optional root alias
      }
    }).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (!req || req.method !== 'GET') return;

  let url;
  try {
    url = new URL(req.url);
  } catch (_) {
    return;
  }

  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;
  if (url.pathname.indexOf('/_capacitor_') === 0) return;
  if (
    url.pathname.indexOf('/api/') === 0 ||
    url.pathname.indexOf('/download/') === 0 ||
    url.pathname === '/install-phone'
  ) {
    return;
  }

  // Pass through external API requests (GitHub Gist, live market rates, etc.) directly to browser
  if (isExternalApiRequest(url)) {
    return;
  }

  // Network-first with cache fallback for app shell & navigation requests
  if (isAppShellRequest(req, url)) {
    event.respondWith(
      fetch(req)
        .then((networkRes) => {
          if (networkRes && networkRes.ok && networkRes.type === 'basic') {
            const copy = networkRes.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy)).catch(() => {});
          }
          return networkRes;
        })
        .catch(() =>
          caches.match(req, { ignoreSearch: true }).then((cached) => {
            if (cached) return cached;
            if (req.mode === 'navigate') {
              return caches.match('./index.html').then((indexRes) => indexRes || new Response('', { status: 503, statusText: 'Offline' }));
            }
            return new Response('', { status: 503, statusText: 'Offline' });
          })
        )
    );
    return;
  }

  // Cache-first for immutable ./vendor/*, ./icons/* and static assets
  event.respondWith(
    caches.match(req, { ignoreSearch: true }).then((cached) => {
      if (cached) return cached;
      return fetch(req)
        .then((networkRes) => {
          if (networkRes && networkRes.ok && networkRes.type === 'basic') {
            const copy = networkRes.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy)).catch(() => {});
          }
          return networkRes;
        })
        .catch(() => new Response('', { status: 503, statusText: 'Offline' }));
    })
  );
});
