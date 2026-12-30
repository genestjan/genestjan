import { expect, test, type BrowserContext, type Page } from '@playwright/test'
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { extname, join, resolve } from 'node:path'
import { build } from 'vite'
import { KEYS, VERSION } from '../../src/storage/db.ts'

// YouTube is blocked on the build machine. Every test here that touches the online player runs against a stand-in
// for YouTube's script, so none of this shows that a real video plays.

const app = resolve(import.meta.dirname, '../..')

// ---------- helpers ----------
/** Past the first launch screens: saves a settings row on the origin that `base` names. */
async function returning(page: Page, base = '') {
  await page.goto(`${base}manifest.webmanifest`)
  await page.evaluate(([version, keys]) => new Promise<void>((done, no) => {
    const q = indexedDB.open('calisthenics', version)
    q.onupgradeneeded = () => { for (const [s, keyPath] of Object.entries(keys)) q.result.createObjectStore(s, { keyPath }) }
    q.onerror = () => no(q.error)
    q.onsuccess = () => {
      const t = q.result.transaction('settings', 'readwrite')
      t.objectStore('settings').put({ id: 'main', onboardedAt: 1, safetyAcceptedAt: 1 })
      t.oncomplete = () => { q.result.close(); done() }
    }
  }), [VERSION, KEYS] as const)
}
/** A running workout on any exercise: start the wall push-up one, then change the saved session. */
async function workoutOn(page: Page, exerciseId: string) {
  await returning(page)
  await page.goto('#/exercise/wall-push-up')
  await page.getByRole('button', { name: /^Start 3 x/ }).click()
  await expect(page.getByText('Set 1 of 3')).toBeVisible()
  const saved = () => page.evaluate(id => new Promise<boolean>(done => {
    const q = indexedDB.open('calisthenics'); q.onsuccess = () => {
      const store = q.result.transaction('live', 'readwrite').objectStore('live'), r = store.getAll()
      r.onsuccess = () => {
        const row = r.result[0]; if (!row) return done(false)
        for (const s of row.session.steps) s.exerciseId = id
        store.put(row).onsuccess = () => done(true)
      }
    }
  }), exerciseId)
  await expect.poll(saved).toBe(true)
  await page.reload()
  await page.getByRole('button', { name: 'Video', exact: true }).click()
}

const FAKE_API = `
  const fake = window.fake ??= { calls: [], players: [], time: 0 }
  window.YT = { Player: function (el, options) {
    const frame = document.createElement('iframe'); frame.src = options.host + '/embed/' + options.videoId; frame.width = '100%'; frame.height = '100%'; el.replaceWith(frame)
    let muted = false
    fake.players.push(options)
    fake.error = code => options.events.onError({ data: code })
    Object.assign(this, {
      getIframe: () => frame, playVideo: () => fake.calls.push('play'), destroy: () => { fake.calls.push('destroy'); frame.remove() },
      getCurrentTime: () => fake.time, seekTo: t => { fake.calls.push('seek ' + t); fake.time = t },
      getAvailablePlaybackRates: () => [0.25, 0.5, 1, 1.5, 2], setPlaybackRate: r => { fake.calls.push('rate ' + r); options.events.onPlaybackRateChange({ data: r }) },
      isMuted: () => muted, mute: () => { muted = true; fake.calls.push('mute') }, unMute: () => { muted = false; fake.calls.push('unmute') },
    })
    setTimeout(() => options.events.onReady({ target: this }), 20)
  } }
  window.onYouTubeIframeAPIReady()
`
async function fakeYouTube(context: BrowserContext) {
  await context.route('https://www.youtube.com/iframe_api', r => r.fulfill({ contentType: 'text/javascript', body: FAKE_API }))
  await context.route('https://www.youtube-nocookie.com/**', r => r.fulfill({ contentType: 'text/html', body: '<!DOCTYPE html><title>stand-in</title>' }))
}
type Fake = { calls: string[]; players: { host: string; videoId: string; playerVars: Record<string, unknown> }[]; time: number; error(code: number): void }
const fake = <T>(page: Page, read: (f: Fake) => T) => page.evaluate(`(${read})(window.fake)`) as Promise<T>
const calls = (page: Page) => fake(page, f => f.calls)

// ---------- our own clips and drawings ----------
test.describe('our own media', () => {
  test('the loop keeps its speed, mirror and A mark while the workout screen redraws', async ({ page }) => {
    await workoutOn(page, 'push-up')
    await page.getByRole('button', { name: '0.5x' }).click()
    await page.getByRole('button', { name: 'Mirror' }).click()
    await page.getByRole('button', { name: 'Set A' }).click()
    await page.getByRole('button', { name: 'Play', exact: true }).click()
    await page.waitForTimeout(600) // the screen redraws ten times a second
    await expect(page.getByRole('button', { name: '0.5x' })).toHaveAttribute('aria-pressed', 'true')
    await expect(page.getByRole('button', { name: 'Mirror' })).toHaveAttribute('aria-pressed', 'true')
    await expect(page.getByRole('button', { name: 'Set B' })).toBeVisible()
    expect(await page.locator('video').evaluate((v: HTMLVideoElement) => [v.paused, v.playbackRate])).toEqual([false, .5])
  })

  test('a drawing shows with its credit, and fits a narrow phone in both themes', async ({ page }) => {
    await workoutOn(page, 'wall-push-up')
    await page.getByRole('button', { name: 'Offline drawing' }).click()
    const img = page.getByRole('img', { name: 'Drawing. Wall push-up: start and end' })
    await expect(img).toBeVisible()
    await expect.poll(() => img.evaluate((i: HTMLImageElement) => i.naturalWidth)).toBeGreaterThan(0)
    await expect(page.getByText('Workout Guide by Bryl Lim')).toBeVisible()
    // The drawing is dark ink, so its tile must stay light in the dark theme too.
    for (const theme of ['dark', 'light']) {
      await page.evaluate(t => { document.documentElement.dataset.theme = t }, theme)
      expect(await img.evaluate(i => getComputedStyle(i.closest('figure')!).backgroundColor)).toBe('rgb(238, 240, 243)')
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
    }
  })

  test('every drawing and clip in the list opens in the browser', async ({ page }) => {
    await returning(page)
    await page.goto('#/exercise/push-up')
    const media = JSON.parse(readFileSync(join(app, 'content/media.json'), 'utf8')) as { type: string; source: string }[]
    const bad = await page.evaluate(async list => {
      const failed: string[] = []
      for (const m of list) {
        const el = m.type === 'drawing' ? new Image() : document.createElement('video')
        await new Promise<void>(done => { el.onload = el.onloadedmetadata = () => done(); el.onerror = () => { failed.push(m.source); done() }; el.src = `/calisthenics/${m.source}` })
      }
      return failed
    }, media.filter(m => m.type !== 'embed-iframe'))
    expect(bad).toEqual([])
  })

  test('an exercise with no offline picture says so when the video cannot be used', async ({ page, context }) => {
    await workoutOn(page, 'split-squat')
    await expect(page.getByRole('button', { name: 'Play video' })).toBeVisible()
    await context.setOffline(true)
    await expect(page.getByRole('alert')).toContainText('You are offline')
    await expect(page.getByRole('alert')).toContainText('The written steps below still work.')
    await expect(page.locator('.media img, .media video')).toHaveCount(0)
  })
})

// ---------- the online player, against the stand-in ----------
test.describe('YouTube player', () => {
  // A service worker would sit between the page and the routes below.
  test.use({ serviceWorkers: 'block' })

  async function open(page: Page) {
    await returning(page)
    await page.goto('#/exercise/push-up')
    await page.getByRole('button', { name: 'Online video' }).click()
  }

  test('nothing goes to YouTube before the tap; then the player obeys our buttons', async ({ page, context }) => {
    await fakeYouTube(context)
    const outside: string[] = []
    page.on('request', r => { if (!r.url().startsWith('http://localhost')) outside.push(r.url()) })
    await open(page)
    await expect(page.getByText('Tapping play contacts YouTube.')).toBeVisible()
    await expect(page.getByRole('link', { name: 'Channel: Calisthenicmovement' })).toHaveAttribute('href', 'https://www.youtube.com/@calimove')
    await expect(page.getByRole('link', { name: 'Watch on YouTube' })).toHaveAttribute('href', 'https://www.youtube.com/watch?v=IODxDxX7oi4')
    await page.waitForTimeout(300)
    expect(outside).toEqual([])

    await page.getByRole('button', { name: 'Play video' }).click()
    await expect(page.getByRole('button', { name: 'Back 5 s' })).toBeVisible()
    expect(await fake(page, f => f.players[0])).toMatchObject({ host: 'https://www.youtube-nocookie.com', videoId: 'IODxDxX7oi4', playerVars: { playsinline: 1 } })
    expect(await calls(page)).toContain('play')

    // At least 200 x 200, 16:9, and nothing of ours on top of it.
    const frame = page.locator('.yt-frame iframe')
    await frame.scrollIntoViewIfNeeded()
    const box = (await frame.boundingBox())!
    expect(box.width).toBeGreaterThanOrEqual(200); expect(box.height).toBeGreaterThanOrEqual(200)
    expect(box.width / box.height).toBeCloseTo(16 / 9, 1)
    expect(await frame.evaluate(f => { const r = f.getBoundingClientRect(); return [[.02, .02], [.5, .5], [.98, .98]].every(([x, y]) => document.elementFromPoint(r.x + r.width * x!, r.y + r.height * y!) === f) })).toBe(true)

    // Only the speeds the player offers.
    await expect(page.getByRole('group', { name: 'Speed' }).getByRole('button')).toHaveText(['0.25x', '0.5x', '1x'])
    await page.getByRole('button', { name: '0.25x' }).click()
    await expect(page.getByRole('button', { name: '0.25x' })).toHaveAttribute('aria-pressed', 'true')

    await fake(page, f => { f.time = 12 }); await page.getByRole('button', { name: 'Back 5 s' }).click()
    await expect.poll(() => calls(page)).toContain('seek 7')
    await fake(page, f => { f.time = 3 }); await page.getByRole('button', { name: 'Set A' }).click()
    await fake(page, f => { f.time = 6 }); await page.getByRole('button', { name: 'Set B' }).click()
    await fake(page, f => { f.time = 6.4 })
    await expect.poll(() => calls(page)).toContain('seek 3')

    await page.getByRole('button', { name: 'Sound off' }).click(); await page.getByRole('button', { name: 'Sound on' }).click()
    expect((await calls(page)).filter(c => c.endsWith('mute'))).toEqual(['mute', 'unmute'])

    for (const target of await page.locator('.media button, .media .player-links a').all()) expect((await target.boundingBox())!.height).toBeGreaterThanOrEqual(48)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
    expect(outside.every(u => u.startsWith('https://www.youtube.com/iframe_api') || u.startsWith('https://www.youtube-nocookie.com/'))).toBe(true)

    // Leaving the video takes the player down.
    await page.getByRole('button', { name: 'Offline clip' }).click()
    await expect.poll(() => calls(page)).toContain('destroy')
    await expect(page.locator('iframe')).toHaveCount(0)
  })

  test('each player error shows the clip, says why, and can be tried again', async ({ page, context }) => {
    await fakeYouTube(context)
    await open(page)
    await page.getByRole('button', { name: 'Play video' }).click()
    const why = { 2: 'address of this video is wrong', 5: 'cannot play in this browser', 100: 'removed or made private', 101: 'does not allow', 150: 'does not allow', 153: 'which app is asking' }
    for (const [code, text] of Object.entries(why)) {
      await expect(page.getByRole('button', { name: 'Back 5 s' })).toBeVisible()
      await page.evaluate(c => (window as unknown as { fake: Fake }).fake.error(c), Number(code))
      await expect(page.getByRole('alert')).toContainText(text)
      await expect(page.locator('.media video')).toBeVisible()
      await expect(page.locator('iframe')).toHaveCount(0)
      await page.getByRole('button', { name: 'Try again' }).click()
    }
    await expect(page.getByRole('button', { name: 'Back 5 s' })).toBeVisible()
  })

  test('if the script cannot load, a second try can work', async ({ page, context }) => {
    await context.route('https://www.youtube.com/iframe_api', r => r.abort())
    await open(page)
    await page.getByRole('button', { name: 'Play video' }).click()
    await expect(page.getByRole('alert')).toContainText('YouTube did not load')
    await expect(page.locator('.media video')).toBeVisible()
    await context.unroute('https://www.youtube.com/iframe_api'); await fakeYouTube(context)
    await page.getByRole('button', { name: 'Try again' }).click()
    await expect(page.getByRole('button', { name: 'Back 5 s' })).toBeVisible()
  })
})

// With the service worker on, so that the saved clip is there when the connection goes.
test.describe('YouTube player without a connection', () => {
  test('losing the connection swaps in our saved clip until it is back', async ({ page, context }) => {
    await fakeYouTube(context)
    await returning(page)
    await page.goto('#/exercise/push-up')
    await page.waitForFunction(() => navigator.serviceWorker.controller !== null)
    await page.reload() // the clip is asked for again, now through the worker, and saved
    await expect.poll(() => page.evaluate(async () => !!(await caches.match('media/push-up.mp4')))).toBe(true)
    await page.getByRole('button', { name: 'Online video' }).click()
    await page.getByRole('button', { name: 'Play video' }).click()
    await expect(page.getByRole('button', { name: 'Back 5 s' })).toBeVisible()
    await context.setOffline(true)
    await expect(page.getByRole('alert')).toContainText('You are offline')
    await page.locator('.media video').evaluate((v: HTMLVideoElement) => v.play())
    await expect.poll(() => page.locator('.media video').evaluate((v: HTMLVideoElement) => v.currentTime)).toBeGreaterThan(.2)
    await page.getByRole('button', { name: 'Try again' }).click()
    await expect(page.getByRole('alert')).toContainText('You are offline')
    await context.setOffline(false)
    await page.getByRole('button', { name: 'Try again' }).click()
    await expect(page.getByRole('button', { name: 'Back 5 s' })).toBeVisible()
  })
})

// ---------- offline ----------
test.describe('service worker', () => {
  // Its own copy of the build on its own server, so a test can change the files or switch the server off.
  const TYPES: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.wasm': 'application/wasm', '.svg': 'image/svg+xml', '.mp4': 'video/mp4', '.jpg': 'image/jpeg', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' }
  let dir: string, server: Server, base: string
  const stop = () => new Promise<void>(done => { if (!server.listening) return done(); server.closeAllConnections(); server.close(() => done()) })
  test.beforeEach(async () => {
    dir = mkdtempSync(join(tmpdir(), 'calis-sw-'))
    cpSync(join(app, 'dist'), dir, { recursive: true })
    server = createServer((req, res) => {
      let path = new URL(req.url!, 'http://x').pathname.replace(/^\/calisthenics\//, '')
      if (!path || path.endsWith('/')) path += 'index.html'
      try {
        const body = readFileSync(join(dir, path))
        res.writeHead(200, { 'Content-Type': TYPES[extname(path)] ?? 'application/octet-stream', 'Cache-Control': 'no-cache' }).end(body)
      } catch { res.writeHead(404).end() }
    })
    await new Promise<void>(done => server.listen(0, done))
    base = `http://localhost:${(server.address() as AddressInfo).port}/calisthenics/`
  })
  test.afterEach(async () => { await stop(); rmSync(dir, { recursive: true, force: true }) })

  const controlled = (page: Page) => page.waitForFunction(() => navigator.serviceWorker.controller !== null)
  const cacheNames = (page: Page) => page.evaluate(() => caches.keys())
  const cachedUrls = (page: Page) => page.evaluate(async () => (await Promise.all((await caches.keys()).map(async k => (await (await caches.open(k)).keys()).map(r => r.url)))).flat())

  test('a clip that is playing when the worker takes over on a first visit keeps playing', async ({ page }) => {
    await returning(page, base)
    await page.goto(`${base}#/exercise/push-up`)
    await page.getByRole('button', { name: 'Play', exact: true }).click()
    await controlled(page)
    await page.waitForTimeout(1500)
    await expect(page.getByRole('alert')).toHaveCount(0)
    const time = () => page.locator('video').evaluate((v: HTMLVideoElement) => v.currentTime)
    const a = await time(); await expect.poll(time).not.toBe(a)
  })

  test('after one visit the app and a saved clip work with no connection, ranges included', async ({ page, context }) => {
    await returning(page, base)
    await page.goto(`${base}#/exercise/push-up`)
    await controlled(page)
    await page.reload() // the clip is asked for again, now through the worker
    await page.getByRole('button', { name: 'Play', exact: true }).click()
    await expect.poll(() => cachedUrls(page)).toContain(`${base}media/push-up.mp4`)
    expect((await cachedUrls(page)).every(u => u.startsWith(base))).toBe(true)

    await context.setOffline(true); await stop()
    await page.reload()
    await expect(page.getByRole('heading', { name: 'Full push-up' })).toBeVisible()
    await page.getByRole('button', { name: 'Play', exact: true }).click()
    const time = () => page.locator('video').evaluate((v: HTMLVideoElement) => v.currentTime)
    await expect.poll(time).toBeGreaterThan(.2)

    const size = readFileSync(join(app, 'public/media/push-up.mp4')).length
    const ask = (range: string) => page.evaluate(async r => {
      const reply = await fetch('media/push-up.mp4', { headers: { Range: r } }), body = new Uint8Array(await reply.arrayBuffer())
      return { status: reply.status, range: reply.headers.get('Content-Range'), length: body.length, start: [...body.slice(0, 8)] }
    }, range)
    const file = readFileSync(join(app, 'public/media/push-up.mp4'))
    expect(await ask('bytes=4-11')).toEqual({ status: 206, range: `bytes 4-11/${size}`, length: 8, start: [...file.subarray(4, 12)] })
    expect(await ask('bytes=100-')).toMatchObject({ status: 206, range: `bytes 100-${size - 1}/${size}`, length: size - 100 })
    expect(await ask('bytes=-10')).toMatchObject({ status: 206, range: `bytes ${size - 10}-${size - 1}/${size}`, length: 10 })
    expect(await ask(`bytes=${size}-`)).toMatchObject({ status: 416, range: `bytes */${size}` })
  })

  test('another app’s cache is left alone, and only our older versions go', async ({ page }) => {
    await page.goto(`${base}manifest.webmanifest`) // on the site, but the app has not started
    await page.evaluate(async () => {
      await (await caches.open('gph-test')).put('/calisthenics/index.html', new Response('theirs'))
      for (const name of ['calis-shell-older', 'calis-shell-previous']) await caches.open(name)
    })
    await returning(page, base)
    await page.goto(`${base}#/exercise/push-up`)
    await controlled(page)
    await expect.poll(() => cacheNames(page)).not.toContain('calis-shell-older')
    const names = await cacheNames(page)
    expect(names).toContain('gph-test'); expect(names).toContain('calis-shell-previous')
    expect(await page.evaluate(async () => (await (await caches.open('gph-test')).match('/calisthenics/index.html'))!.text())).toBe('theirs')
    expect(await page.evaluate(async () => (await (await caches.open('gph-test')).keys()).length)).toBe(1)
  })

  test('a new version waits for the tap, then takes over and drops changed clips', async ({ page }) => {
    await returning(page, base)
    await page.goto(`${base}#/exercise/push-up`)
    await controlled(page)
    await page.reload()
    await expect.poll(() => cachedUrls(page)).toContain(`${base}media/push-up.mp4`)
    await page.evaluate(() => { (window as unknown as { stayed: boolean }).stayed = true })

    const file = join(dir, 'sw.js'), old = readFileSync(file, 'utf8')
    writeFileSync(file, old.replace(/const VERSION = "\w+"/, 'const VERSION = "next"').replace(/("media\/push-up\.mp4":)"\w+"/, '$1"changed"'))
    await page.evaluate(async () => (await navigator.serviceWorker.getRegistration())!.update())
    const update = page.getByRole('button', { name: 'New version ready. Update now' })
    await expect(update).toBeVisible()
    expect(await page.evaluate(() => (window as unknown as { stayed?: boolean }).stayed)).toBe(true)
    expect(await page.evaluate(async () => (await navigator.serviceWorker.getRegistration())!.waiting !== null)).toBe(true)
    expect(await cachedUrls(page)).toContain(`${base}media/push-up.mp4`)

    // Move to a page with no clip first, so the reload does not save it again.
    await page.evaluate(() => { location.hash = '#/exercise/none' })
    await Promise.all([page.waitForEvent('load'), update.click()])
    expect(await page.evaluate(() => (window as unknown as { stayed?: boolean }).stayed)).toBeUndefined()
    await expect.poll(() => cacheNames(page)).toContain('calis-shell-next')
    await expect.poll(() => cachedUrls(page)).not.toContain(`${base}media/push-up.mp4`)
    await expect(update).toHaveCount(0)
  })

  test('saved clips can be counted and cleared', async ({ page }) => {
    await build({ configFile: false, logLevel: 'silent', base: '/calisthenics/', root: app, publicDir: false, build: { outDir: join(dir, 'test-only'), lib: { entry: join(app, 'src/storage/cache.ts'), formats: ['es'], fileName: () => 'cache.js' } } })
    await returning(page, base)
    await page.goto(`${base}#/`)
    await controlled(page)
    const result = await page.evaluate(async url => {
      const store = await import(url), steps: string[] = []
      const saved = await store.saveMedia(['push-up', 'wall-push-up', 'split-squat'], (done: number, total: number) => steps.push(`${done}/${total}`))
      const have = await store.savedMedia(), before = await store.usage()
      await store.clearMedia()
      return { saved, steps, have, before, after: await store.usage(), left: await store.savedMedia(), kept: typeof await store.keepStorage() }
    }, `${base}test-only/cache.js`)
    const bytes = (f: string) => readFileSync(join(app, 'public', f)).length
    expect(result.saved).toEqual({ saved: 3, failed: [] })
    expect(result.steps).toEqual(['1/3', '2/3', '3/3'])
    expect(result.have).toEqual(expect.arrayContaining(['push-up', 'wall-push-up']))
    expect(result.have).not.toContain('split-squat')
    expect(result.before.drawings).toBe(bytes('media/by-sa/wall-push-up.svg'))
    expect(result.before.clips).toBeGreaterThanOrEqual(bytes('media/push-up.mp4') + bytes('media/push-up.jpg'))
    expect(result.before.app).toBeGreaterThan(50_000)
    expect(result.before.estimate.quota).toBeGreaterThan(0)
    expect([result.after.clips, result.after.drawings, result.left]).toEqual([0, 0, []])
    expect(result.kept).toBe('boolean')
  })
})
