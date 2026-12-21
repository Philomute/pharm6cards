/* 药理学六格卡 PWA service worker：静态资源离线缓存。 */
const CACHE = 'pharm6cards-v2';
const ASSETS = [
  './',
  './index.html',
  './考情.html',
  './styles.css',
  './kaoqing.css',
  './engine.js',
  './modules.js',
  './data.js',
  './data-module02.js',
  './data-module03.js',
  './data-module04.js',
  './data-module05.js',
  './data-module06.js',
  './data-module07.js',
  './data-module08.js',
  './data-module09.js',
  './data-module10.js',
  './data-module11.js',
  './data-module12.js',
  './data-module13.js',
  './data-module14.js',
  './data-module15.js',
  './data-module16.js',
  './data-module17.js',
  './data-module18.js',
  './data-module19.js',
  './app.js',
  './pwa.js',
  './manifest.webmanifest',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png'
];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE).then(function (cache) { return cache.addAll(ASSETS); }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function (event) {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).then(function (response) {
        const copy = response.clone();
        caches.open(CACHE).then(function (cache) { cache.put(request, copy); });
        return response;
      }).catch(function () {
        return caches.match(request).then(function (hit) { return hit || caches.match('./index.html'); });
      })
    );
    return;
  }

  event.respondWith(
    caches.match(request).then(function (hit) {
      if (hit) return hit;
      return fetch(request).then(function (response) {
        if (response && response.status === 200) {
          const copy = response.clone();
          caches.open(CACHE).then(function (cache) { cache.put(request, copy); });
        }
        return response;
      });
    })
  );
});
