/** Draws while the page can be seen, and finds the quality this phone can keep up with. */
import type { Theatre } from './theatre.ts'

let level = 1, top = 2
/** Calls `draw` up to `fps` times a second. A phone that cannot keep up gets a plainer picture, then fewer of them, down to one a second. */
export function loop(T: Theatre, draw: (dt: number) => void, fps = 30): () => void {
  let id = 0, last = 0, sum = 0, n = 0, want = 1000 / fps, stopped = false; T.quality(level)
  const step = (now: number) => {
    if (stopped) return
    id = requestAnimationFrame(step); const gap = now - last; if (gap < want - 5) return
    last = now; draw(Math.min(Math.max(.1, want * .0015), gap / 1000))
    // a long gap is a hidden page or a loading file, not a slow phone
    if (gap > 3000 || want >= 1000) return
    sum += gap; const mean = sum / ++n
    if (n >= 5 && mean > want * 5) { sum = n = 0; if (level > 0) { top = level = 0; T.quality(0) } else want = 1000; return }
    if (n < 24) return
    sum = n = 0
    if (mean > want * 1.8) {
      if (level > 0) { top = level - 1; T.quality(--level) } else want = want < 80 ? 90 : 1000
    } else if (mean < want * 1.12 && level < top && fps >= 30) T.quality(++level)
  }
  id = requestAnimationFrame(step); return () => { stopped = true; cancelAnimationFrame(id) }
}
