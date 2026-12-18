const CACHE_NAME = 'almasar-v115-pbi-pbi-buku-infaq-v2';
const ASSETS_TO_CACHE = [
  './images/qr-infaq-duitnow.jpg',
  './',
  './index.html',
  './css/style.css',
  './js/app.js',
  './data/almasar_data.js',
  './data/almasar_data.json',
  './data/almasar_quotes.js',
  './data/almasar_quiz.js',
  './data/almasar_quotes.json',
  './data/almasar_extras.js',
  './almasar_islamic_icon.jpg',
  './manifest.json',
  './images/hero-bg.jpg',
  './images/hero-bg-dark.jpg',
  './images/infografik-01.svg',
  './images/infografik-02.svg',
  './images/infografik-03.svg',
  './images/infografik-04.svg',
  './images/infografik-05.svg',
  './images/infografik-06.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/favicon.png',
  './js/baqarah-player.js?v=1',
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      console.log('[ServiceWorker] Caching app shell');
      return cache.addAll(ASSETS_TO_CACHE);
    }).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keyList) => {
      return Promise.all(keyList.map((key) => {
        if (key !== CACHE_NAME) {
          console.log('[ServiceWorker] Removing old cache', key);
          return caches.delete(key);
        }
      }));
    }).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  if (e.request.headers.has('range') || /\.mp3(\?|$)/i.test(e.request.url)) return;
  if (e.request.method !== 'GET') return;

  const url = new URL(e.request.url);
  if (url.origin !== self.location.origin) return;

  // Network-First untuk Navigasi HTML, Data Buku, dan Script JS
  const isHtml = e.request.mode === 'navigate' || url.pathname.endsWith('.html') || url.pathname.endsWith('/');
  const isDynamicContent = url.pathname.includes('/data/') || url.pathname.includes('/js/');

  if (isHtml || isDynamicContent) {
    e.respondWith(
      fetch(e.request)
        .then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200) {
            const responseClone = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(e.request, responseClone));
          }
          return networkResponse;
        })
        .catch(() => {
          return caches.match(e.request).then((cachedResponse) => {
            return cachedResponse || (isHtml ? caches.match('./index.html') : null);
          });
        })
    );
    return;
  }

  // Cache-First untuk aset statik (imej, ikon, css)
  e.respondWith(
    caches.match(e.request).then((response) => {
      return response || fetch(e.request).then((networkResponse) => {
        if (networkResponse && networkResponse.status === 200 && e.request.url.startsWith('http')) {
          const responseClone = networkResponse.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(e.request, responseClone));
        }
        return networkResponse;
      });
    })
  );
});
