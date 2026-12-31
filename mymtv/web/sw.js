// MyMTV offline cache. Other apps share this origin: only touch caches named mymtv-*
// and only requests inside this folder. YouTube, ytimg and LRCLIB are never intercepted.
'use strict';

var CACHE = 'mymtv-v1';
var ASSETS = ['./', 'index.html', 'app.js', 'style.css', 'mymtv.wasm', 'catalog.gz', 'manifest.webmanifest',
  'fonts/atkinson-hyperlegible-400-latin.woff2', 'fonts/atkinson-hyperlegible-700-latin.woff2',
  'fonts/big-shoulders-display-900-latin.woff2'];

self.addEventListener('install', function (e) {
  // The first visit is not controlled yet, so fetch everything now. One by one:
  // a single missing file must not lose the rest (cache.addAll would).
  e.waitUntil(caches.open(CACHE).then(function (cache) {
    return Promise.all(ASSETS.map(function (url) {
      return fetch(url, { cache: 'no-cache' }).then(function (r) {
        if (r.ok) return cache.put(url, r);
      }).catch(function () {});
    }));
  }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k.indexOf('mymtv-') === 0 && k !== CACHE; })
      .map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener('fetch', function (e) {
  var url = new URL(e.request.url);
  var scope = new URL(self.registration.scope);
  if (e.request.method !== 'GET' || url.origin !== scope.origin || url.pathname.indexOf(scope.pathname) !== 0) return;

  var key = url.origin + url.pathname;
  var cache = caches.open(CACHE); // never caches.match(): that searches other apps' caches
  var cached = cache.then(function (c) { return c.match(key); });
  var network = fetch(e.request.url, { cache: 'no-cache' }).then(function (r) {
    if (!r.ok) return r;
    var copy = r.clone();
    return cache.then(function (c) { return c.put(key, copy); }).then(function () { return r; }, function () { return r; });
  });
  e.waitUntil(network.catch(function () {}));

  if (/\/catalog\.gz$/.test(url.pathname)) { // stale-while-revalidate
    e.respondWith(cached.then(function (hit) { return hit || network; }));
    return;
  }
  // Network first; after 3 s, or on failure, the cached copy.
  e.respondWith(new Promise(function (resolve, reject) {
    var timer = setTimeout(function () { cached.then(function (hit) { if (hit) resolve(hit); }); }, 3000);
    network.then(function (r) {
      clearTimeout(timer);
      if (r.ok) resolve(r);
      else cached.then(function (hit) { resolve(hit || r); });
    }, function (error) {
      clearTimeout(timer);
      cached.then(function (hit) { if (hit) resolve(hit); else reject(error); });
    });
  }));
});
