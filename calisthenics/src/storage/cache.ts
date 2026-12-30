/** The files we keep for offline use: how big they are, saving a pack of clips, and clearing them. */
import { offlineClip, MEDIA } from '../content.ts'

/** The service worker (public/sw.js) uses the same names. */
const MEDIA_CACHE = 'calis-media', SHELL_PREFIX = 'calis-shell-'
const href = (path: string) => new URL(`${import.meta.env.BASE_URL}${path}`, location.origin).href
const filesOf = (exerciseId: string) => { const m = offlineClip(exerciseId); return m ? [m.source, ...(m.poster ? [m.poster] : [])] : [] }

export interface Usage {
  /** Bytes in our own caches, by kind. */ app: number; clips: number; drawings: number
  /** What the browser says for the whole site, which other apps here share. Null when it will not say. */ estimate: { usage: number; quota: number } | null
}
export async function usage(): Promise<Usage> {
  const out: Usage = { app: 0, clips: 0, drawings: 0, estimate: null }
  const drawings = new Set(MEDIA.filter(m => m.type === 'drawing').map(m => href(m.source)))
  for (const name of await caches.keys()) {
    if (name !== MEDIA_CACHE && !name.startsWith(SHELL_PREFIX)) continue
    const cache = await caches.open(name)
    for (const request of await cache.keys()) {
      const bytes = (await (await cache.match(request, { ignoreVary: true }))?.blob())?.size ?? 0
      out[name !== MEDIA_CACHE ? 'app' : drawings.has(request.url) ? 'drawings' : 'clips'] += bytes
    }
  }
  const e = await navigator.storage?.estimate?.().catch(() => null)
  if (e) out.estimate = { usage: e.usage ?? 0, quota: e.quota ?? 0 }
  return out
}
export const clearMedia = async (): Promise<void> => { await caches.delete(MEDIA_CACHE) }

/** Saves our own and openly licensed files for these exercises. Never anything from YouTube. */
export async function saveMedia(exerciseIds: string[], onProgress?: (done: number, total: number) => void): Promise<{ saved: number; failed: string[] }> {
  const cache = await caches.open(MEDIA_CACHE), files = [...new Set(exerciseIds.flatMap(filesOf))], failed: string[] = []
  let done = 0
  for (const file of files) {
    try {
      if (!(await cache.match(href(file), { ignoreVary: true }))) await cache.add(href(file))
    } catch { failed.push(file) }
    onProgress?.(++done, files.length)
  }
  return { saved: files.length - failed.length, failed }
}
/** Exercises whose offline files are all saved. */
export async function savedMedia(): Promise<string[]> {
  const cache = await caches.open(MEDIA_CACHE), have = new Set((await cache.keys()).map(r => r.url))
  return MEDIA.filter(m => m.type !== 'embed-iframe' && filesOf(m.exerciseId).every(f => have.has(href(f)))).map(m => m.exerciseId)
}
/** Asks the browser not to clear our data when space runs low. */
export const keepStorage = async (): Promise<boolean> => (await navigator.storage?.persist?.().catch(() => false)) ?? false
