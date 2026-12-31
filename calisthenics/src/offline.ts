/** Registers the service worker and says when a new version is waiting. The page only reloads when `applyUpdate` is called. */
const BASE = import.meta.env.BASE_URL
const listeners = new Set<() => void>()
let waiting: ServiceWorker | null = null, asked = false

export function registerOffline(): void {
  // The dev server has no built file list, so there is nothing to register there.
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return
  const workers = navigator.serviceWorker
  workers.addEventListener('controllerchange', () => { if (asked) { asked = false; location.reload() } })
  workers.register(`${BASE}sw.js`, { scope: BASE }).then(registration => {
    const look = () => {
      // With no controller this is the first install, not an update.
      if (!registration.waiting || !workers.controller) return
      waiting = registration.waiting; listeners.forEach(f => f())
    }
    const follow = () => { const next = registration.installing; next?.addEventListener('statechange', () => { if (next.state === 'installed') look() }) }
    look(); follow(); registration.addEventListener('updatefound', follow)
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') void registration.update().catch(() => {}) })
  }).catch(e => console.warn('Offline support is not available', e))
  // the character and the sounds are saved while the page is open, never while a new version is being switched on
  void workers.ready.then(r => r.active?.postMessage('calis-keep'))
}
/** Calls `cb` when a new version is ready, at once if it already is. Returns a function that stops listening. */
export function onUpdateReady(cb: () => void): () => void {
  listeners.add(cb)
  if (waiting) cb()
  return () => { listeners.delete(cb) }
}
/** Switches to the waiting version and reloads. Call it only when the user says so. */
export function applyUpdate(): void {
  if (!waiting) return
  asked = true; waiting.postMessage('calis-skip-waiting')
}
