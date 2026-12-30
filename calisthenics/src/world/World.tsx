/** One 3D scene for the whole app. It moves to whichever screen shows it, so the phone never holds two. */
import type { ComponentChildren } from 'preact'
import { useEffect, useRef } from 'preact/hooks'
import { calm } from '../ui/fx.ts'
import type { Mood } from './scene.ts'

type Stage = ReturnType<typeof import('./scene.ts')['createScene']>
const FRAME = 1000 / 30
let stage: Promise<Stage | null> | null = null, canvas: HTMLCanvasElement, dots = 1.5, slow = 0
function open(): Promise<Stage | null> {
  return stage ??= (async () => {
    try {
      canvas = document.createElement('canvas'); canvas.setAttribute('aria-hidden', 'true')
      canvas.addEventListener('webglcontextlost', () => { canvas.remove(); stage = Promise.resolve(null) })
      return (await import('./scene.ts')).createScene(canvas)
    } catch { return null } // no WebGL: the drawn background stays
  })()
}
let shake: (force: number) => void = () => {}
/** A blow that is felt in the scene, if one is showing. */
export const strike = (force = .7) => { if (!calm()) shake(force) }

export function World({ mood, class: extra = '', children }: { mood: Mood; class?: string; children?: ComponentChildren }) {
  const box = useRef<HTMLDivElement>(null), want = useRef(mood); want.current = mood
  const redraw = useRef(() => {})
  useEffect(() => {
    const host = box.current!; let on = true, id = 0, end = () => {}
    // After the page has drawn: the scene may never hold up a tap.
    const begin = setTimeout(() => void open().then(s => {
      if (!s || !on) return
      const still = calm(), css = () => { const c = getComputedStyle(document.documentElement); s.paint(c.getPropertyValue('--a').trim(), c.getPropertyValue('--e').trim(), c.getPropertyValue('--l').trim()) }
      const fit = () => { const { clientWidth: w, clientHeight: h } = host; if (w && h) { s.size(w, h, Math.min(devicePixelRatio, dots)); if (still) { Object.assign(s.mood, want.current); s.settle(); s.draw(0) } } }
      css(); host.prepend(canvas); Object.assign(s.mood, want.current); s.settle(); fit(); host.classList.add('live')
      let seen = true, last = 0
      const tick = (now: number) => {
        id = 0; if (!on || !seen || document.hidden) return
        id = requestAnimationFrame(tick)
        if (now - last < FRAME - 3) return
        const gap = now - last; last = now; Object.assign(s.mood, want.current); s.draw(Math.min(.05, gap / 1000))
        // A phone that cannot keep up gets fewer dots, and at last a still picture.
        slow = gap > 60 && gap < 1000 ? slow + 1 : Math.max(0, slow - 1)
        if (slow > 24) { slow = 0; if (dots > .6) { dots = dots > 1 ? 1 : .6; fit() } else { on = false; cancelAnimationFrame(id) } }
      }
      const wake = () => { if (!still && !id && on) { last = performance.now(); id = requestAnimationFrame(tick) } }
      const look = new IntersectionObserver(e => { seen = !!e.at(-1)?.isIntersecting; if (seen) wake() }), grow = new ResizeObserver(fit), skin = new MutationObserver(() => { css(); fit() })
      look.observe(host); grow.observe(host); skin.observe(document.documentElement, { attributeFilter: ['data-skin', 'data-theme'] }); document.addEventListener('visibilitychange', wake)
      shake = force => s.hit(force); redraw.current = () => { if (still) fit() }
      end = () => { look.disconnect(); grow.disconnect(); skin.disconnect(); document.removeEventListener('visibilitychange', wake); shake = () => {}; if (canvas.parentElement === host) canvas.remove() }
      wake()
    }), 60)
    return () => { on = false; clearTimeout(begin); cancelAnimationFrame(id); end() }
  }, [])
  useEffect(() => redraw.current(), [mood.depth, mood.power, mood.health])
  return <div class={`world ${extra}`} ref={box}>{children}</div>
}
