// 離線快取（Service Worker）：網路優先，連不上網時改用快取，所以更新後一重新整理就會拿到新版。
// 新增或改名檔案時，記得同步更新下面的 ASSETS 清單；想強制清掉舊快取就把 CACHE 的版本號加一。
const CACHE = 'puzzle-hub-v19';
const ASSETS = [
  './',
  'index.html',
  'style.css',
  'manifest.webmanifest',
  'js/store.js',
  'js/common.js',
  'js/sudoku.js',
  'js/kakuro.js',
  'js/slitherlink.js',
  'js/blokus-engine.js',
  'js/blokus-online.js',
  'js/blokus.js',
  'js/three.min.js',
  'js/cubes.js',
  'js/calc.js',
  'js/pond-core.js',
  'js/pond-worker.js',
  'js/pond.js',
  'js/jump.js',
  'js/rooms-core.js',
  'js/rooms-worker.js',
  'js/rooms.js',
  'js/octa-core.js',
  'js/octa.js',
  'js/math.js',
  'js/math-more.js',
  'js/math-rates.js',
  'js/math-logic.js',
  'js/lateral.js',
  'js/app.js',
  'icons/icon.svg',
  'icons/icon-180.png',
  'icons/icon-192.png',
  'icons/icon-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;

  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response.ok) {
          const copy = response.clone();
          caches.open(CACHE).then((cache) => cache.put(request, copy));
        }
        return response;
      })
      .catch(() => caches.match(request).then((hit) => hit || caches.match('index.html')))
  );
});
