import type { ComponentChildren } from 'preact'
import { useEffect, useRef, useState } from 'preact/hooks'
import { NODES } from '../../content.ts'
import { CATEGORIES } from '../../ui/Exercise.tsx'
import { Icon } from '../../ui/kit.tsx'
import { measure } from './Sky.tsx'

interface View { x: number; y: number; k: number }
const MAX = 1.6, EDGE = 80

/** The full constellation: drag to move, wheel or buttons to zoom, Fit to see it all. */
export function PanZoom({ children }: { children: ComponentChildren }) {
  const port = useRef<HTMLDivElement>(null)
  const [view, setView] = useState<View | null>(null)
  const drag = useRef<{ x: number; y: number; moved: boolean; id: number } | null>(null), dragged = useRef(false)
  const size = measure(NODES, CATEGORIES)
  const fitK = () => { const p = port.current!; return Math.min(1, p.clientWidth / size.width, p.clientHeight / size.total) }
  /** Keeps part of the picture on screen, and centres it on an axis where it all fits. */
  const hold = (v: View): View => {
    const p = port.current!, one = (at: number, room: number, long: number) => (long <= room ? (room - long) / 2 : Math.min(EDGE, Math.max(room - long - EDGE, at)))
    return { k: v.k, x: one(v.x, p.clientWidth, size.width * v.k), y: one(v.y, p.clientHeight, size.total * v.k) }
  }
  const zoom = (factor: number, cx?: number, cy?: number) => setView(v => {
    if (!v) return v
    const p = port.current!, x = cx ?? p.clientWidth / 2, y = cy ?? p.clientHeight / 2
    const k = Math.min(MAX, Math.max(fitK(), v.k * factor)), s = k / v.k
    return hold({ k, x: x - (x - v.x) * s, y: y - (y - v.y) * s })
  })
  const fit = () => setView(hold({ x: 0, y: 0, k: fitK() }))
  // It opens large enough to read and tap, at the top left, where every path starts.
  const start = () => setView(hold({ x: 8, y: 8, k: Math.max(fitK(), .85) }))

  useEffect(() => {
    const p = port.current!
    start()
    const wheel = (e: WheelEvent) => { e.preventDefault(); const r = p.getBoundingClientRect(); zoom(Math.exp(-e.deltaY * .0015), e.clientX - r.left, e.clientY - r.top) }
    const resize = () => setView(v => v && hold(v))
    p.addEventListener('wheel', wheel, { passive: false }); addEventListener('resize', resize)
    return () => { p.removeEventListener('wheel', wheel); removeEventListener('resize', resize) }
  }, [])

  const end = () => { drag.current = null }
  return <div class="sky wide">
    <div class="port" ref={port}
      onPointerDown={e => { dragged.current = false; if (e.button === 0) drag.current = { x: e.clientX, y: e.clientY, moved: false, id: e.pointerId } }}
      onPointerMove={e => {
        const d = drag.current; if (!d || d.id !== e.pointerId) return
        const dx = e.clientX - d.x, dy = e.clientY - d.y
        // A small shake is still a tap on a node; only a real move takes over the pointer.
        if (!d.moved) { if (Math.hypot(dx, dy) < 6) return; d.moved = dragged.current = true; port.current!.setPointerCapture(e.pointerId) }
        d.x = e.clientX; d.y = e.clientY
        setView(v => v && hold({ k: v.k, x: v.x + dx, y: v.y + dy }))
      }}
      onPointerUp={end} onPointerCancel={end}
      onClickCapture={e => { if (dragged.current) { e.stopPropagation(); e.preventDefault(); dragged.current = false } }}
      onFocusCapture={e => {
        const el = e.target as HTMLElement; if (!el.matches(':focus-visible')) return
        const p = port.current!.getBoundingClientRect(), r = el.getBoundingClientRect()
        if (r.left >= p.left && r.right <= p.right && r.top >= p.top && r.bottom <= p.bottom) return
        setView(v => v && hold({ k: v.k, x: v.x + (p.left + p.width / 2) - (r.left + r.width / 2), y: v.y + (p.top + p.height / 2) - (r.top + r.height / 2) }))
      }}>
      <div class="move" style={view ? `transform:translate(${view.x}px,${view.y}px) scale(${view.k})` : 'visibility:hidden'}>{children}</div>
    </div>
    <div class="zoom" role="group" aria-label="Zoom">
      <button class="btn" aria-label="Zoom in" onClick={() => zoom(1.25)}><Icon name="plus" /></button>
      <button class="btn" aria-label="Zoom out" onClick={() => zoom(.8)}><Icon name="minus" /></button>
      <button class="btn" onClick={fit}>Fit</button>
    </div>
  </div>
}
