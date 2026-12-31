// MyMTV offline cache. Other apps share this origin: only touch caches named mymtv-*
// and only requests inside this folder. YouTube, ytimg and LRCLIB are never intercepted.
//
// One build is one cache. It is filled completely or not at all, every file of a page comes
// from it, and a new build takes over at the next start, or at once when the viewer taps
// "Update now" (never skipWaiting over an open page by itself).
// VERSION is a fingerprint of the files: tools/stamp-sw.mjs writes it (tools/build.sh runs
// it, and so must whatever publishes the site after it has made catalog.gz).
'use strict';

var VERSION = '29c64d2f0946';
var CACHE = 'mymtv-app-' + VERSION;
var ASSETS = [
  'index.html', 'app.js', 'import.js', 'style.css', 'import.css', 'mymtv.wasm', 'catalog.gz', 'manifest.webmanifest',
  'logo.webp', 'logo-small.webp', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'licences.txt', 'support-qr.png',
  // Every web/fonts/*.woff2 (the tests compare this list with the folder).
  'fonts/atkinson-hyperlegible-400-latin-ext.woff2',
  'fonts/atkinson-hyperlegible-400-latin.woff2',
  'fonts/atkinson-hyperlegible-700-latin-ext.woff2',
  'fonts/atkinson-hyperlegible-700-latin.woff2',
  'fonts/bangers-latin-ext.woff2',
  'fonts/bangers-latin.woff2',
  'fonts/big-shoulders-display-900-latin-ext.woff2',
  'fonts/big-shoulders-display-900-latin.woff2',
  'fonts/pacifico-latin-ext.woff2',
  'fonts/pacifico-latin.woff2',
  'fonts/permanent-marker-latin.woff2',
  'fonts/righteous-latin-ext.woff2',
  'fonts/righteous-latin.woff2',
  'fonts/rubik-400.woff2',
  'fonts/rubik-600.woff2',
  'fonts/rubik-800.woff2',
  'fonts/vt323-latin-ext.woff2',
  'fonts/vt323-latin.woff2',
];

function inScope(path) { return new URL(path, self.registration.scope).href; }

// The whole body is read here, so a cut download fails before anything is stored.
function download(path) {
  return fetch(inScope(path), { cache: 'reload' }).then(function (r) {
    if (!r.ok) throw new Error('mymtv: ' + path + ' answered ' + r.status);
    return r.arrayBuffer().then(function (body) {
      return new Response(body, { headers: { 'Content-Type': r.headers.get('Content-Type') || '' } });
    });
  });
}

self.addEventListener('install', function (e) {
  e.waitUntil(Promise.all(ASSETS.map(download)).then(function (files) {
    return caches.open(CACHE).then(function (cache) {
      return Promise.all(files.map(function (file, i) { return cache.put(inScope(ASSETS[i]), file); }));
    });
  }));
});

self.addEventListener('message', function (e) {
  if (e.data === 'mymtv-update') self.skipWaiting(); // the tap on "Update now"
});

// Runs when no page uses the previous build any more, there was none, or the viewer asked.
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
  var path = url.pathname.slice(scope.pathname.length) || 'index.html';
  // Never caches.match(): that would search other apps' caches.
  e.respondWith(caches.open(CACHE).then(function (cache) { return cache.match(inScope(path)); })
    .then(function (hit) { return hit || fetch(e.request); }));
});
