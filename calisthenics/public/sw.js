// Offline support for /calisthenics/. Written by hand. The build fills in the version and the two lists below (vite.config.ts).
// All apps on this site share one storage area, so every cache we make starts with "calis-" and we delete only our own.
const VERSION = '__VERSION__'
/** Everything the app needs to start, relative to this file. */
const SHELL = __SHELL__
/** Our clips and drawings with a hash of each, so a changed file is fetched again. */
const MEDIA = __MEDIA__

const SHELL_PREFIX = 'calis-shell-', SHELL_CACHE = SHELL_PREFIX + VERSION, MEDIA_CACHE = 'calis-media'
const SCOPE = new URL('./', self.location.href)
const at = path => new URL(path, SCOPE).href
const INDEX = at('index.html'), SEEN = at('media/.versions'), SHELL_URLS = new Set(SHELL.map(at))
const NAVIGATE_MS = 3000

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    await (await caches.open(SHELL_CACHE)).addAll(SHELL.map(path => new Request(at(path), { cache: 'reload' })))
    // On a first install the list of clips is written at once, so that the app can check what it saves (src/storage/cache.ts).
    const media = await caches.open(MEDIA_CACHE)
    if (!(await media.match(SEEN))) { await remember(media); await keepFight(media) }
  })())
})
// A new version waits until the app asks for it, so a running workout is never changed under the user.
self.addEventListener('message', event => {
  if (event.data === 'calis-skip-waiting') self.skipWaiting()
  // Asked for by an open page, and not during activation: a page cannot load while a worker activates, so nothing slow may happen there.
  if (event.data === 'calis-keep') event.waitUntil(caches.open(MEDIA_CACHE).then(keepFight))
})

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    // Keep the version before this one: a tab that is still open may ask for its files.
    const older = (await caches.keys()).filter(k => k.startsWith(SHELL_PREFIX) && k !== SHELL_CACHE)
    await Promise.all(older.slice(0, -1).map(k => caches.delete(k)))
    const media = await caches.open(MEDIA_CACHE), seen = await media.match(SEEN), before = seen ? await seen.json() : {}
    await Promise.all(Object.keys(before).filter(path => before[path] !== MEDIA[path]).map(path => media.delete(at(path), { ignoreVary: true })))
    await remember(media)
    await self.clients.claim()
  })())
})

/** The player's character and the sounds (about 4 MB together) have to be there without a connection too, and they are first asked for before we are in charge. A failure here never stops the app from installing. */
const keepFight = cache => Promise.all(Object.keys(MEDIA).filter(path => path === 'media/avatar/body.bin' || path === 'media/avatar/hair-tousled.bin' || path.startsWith('media/sound/')).map(async path => {
  try { if (await cache.match(at(path), { ignoreVary: true })) return; const reply = await fetch(at(path), { cache: 'no-cache' }); if (reply.status === 200 && await hashOf(reply.clone()) === MEDIA[path]) await cache.put(at(path), reply) } catch { /* it is fetched when it is first shown */ }
}))
const remember = cache => cache.put(SEEN, new Response(JSON.stringify(MEDIA), { headers: { 'Content-Type': 'application/json' } }))

self.addEventListener('fetch', event => {
  const request = event.request, url = new URL(request.url)
  // Never another site (so never YouTube), and nothing outside this folder.
  if (request.method !== 'GET' || url.origin !== SCOPE.origin || !url.pathname.startsWith(SCOPE.pathname)) return
  const path = url.pathname.slice(SCOPE.pathname.length)
  if (request.mode === 'navigate') event.respondWith(page(request))
  else if (path.startsWith('media/')) event.respondWith(media(request, url.origin + url.pathname, path))
  // Hashed files never change. Others, such as engine.wasm, are taken fresh when there is a connection, to match the page.
  else if (path.startsWith('assets/')) event.respondWith(fromShell(url.href).then(hit => hit ?? fetch(request)))
  else if (SHELL_URLS.has(url.origin + url.pathname)) event.respondWith(fresh(request, url.origin + url.pathname))
})

async function fromShell(href) {
  const own = await (await caches.open(SHELL_CACHE)).match(href, { ignoreVary: true })
  if (own) return own
  for (const key of await caches.keys()) {
    if (!key.startsWith(SHELL_PREFIX)) continue
    const hit = await (await caches.open(key)).match(href, { ignoreVary: true })
    if (hit) return hit
  }
}
function quick(request) {
  const stop = new AbortController(), timer = setTimeout(() => stop.abort(), NAVIGATE_MS)
  return fetch(request, { signal: stop.signal }).finally(() => clearTimeout(timer))
}
async function page(request) {
  try {
    const reply = await quick(request)
    if (reply.ok) return reply
    return (await fromShell(INDEX)) ?? reply
  } catch {
    return (await fromShell(INDEX)) ?? fetch(request)
  }
}
async function fresh(request, href) {
  try {
    const reply = await quick(request)
    if (reply.ok) return reply
    return (await fromShell(href)) ?? reply
  } catch {
    return (await fromShell(href)) ?? Response.error()
  }
}
/** Clips and drawings are saved whole the first time, then answered from the saved copy, in parts when a player asks. */
async function media(request, href, path) {
  const cache = await caches.open(MEDIA_CACHE), range = request.headers.get('range')
  let whole = await cache.match(href, { ignoreVary: true })
  if (!whole) {
    try {
      const reply = await fetch(href, { cache: 'no-cache' })
      if (reply.status !== 200) return reply
      // Only the file this version was built with is kept. A full disk must not stop the clip from playing.
      if (await hashOf(reply.clone()) === MEDIA[path]) await cache.put(href, reply.clone()).catch(() => {})
      whole = reply
    } catch { return Response.error() }
  }
  return range ? part(whole, range) : whole
}
/** The same short sha256 as vite.config.ts writes into MEDIA. */
async function hashOf(reply) {
  const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', await reply.arrayBuffer()))
  return [...bytes].map(b => b.toString(16).padStart(2, '0')).join('').slice(0, 12)
}
async function part(whole, range) {
  const bytes = await whole.arrayBuffer(), size = bytes.byteLength, type = whole.headers.get('Content-Type') ?? 'application/octet-stream'
  const asked = /^bytes=(\d*)-(\d*)$/.exec(range)
  if (!asked || (!asked[1] && !asked[2])) return new Response(bytes, { headers: { 'Content-Type': type, 'Content-Length': String(size) } })
  const start = asked[1] ? Number(asked[1]) : Math.max(0, size - Number(asked[2]))
  const end = asked[1] && asked[2] ? Math.min(Number(asked[2]), size - 1) : size - 1
  if (start >= size || start > end) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${size}` } })
  return new Response(bytes.slice(start, end + 1), { status: 206, headers: { 'Content-Type': type, 'Content-Range': `bytes ${start}-${end}/${size}`, 'Content-Length': String(end - start + 1), 'Accept-Ranges': 'bytes' } })
}
