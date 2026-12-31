/** Where the stage is shown. Until it is ready, or on a phone that cannot draw it, `children` stands there instead. */
import type { ComponentChildren } from 'preact'
import { useEffect, useRef, useState } from 'preact/hooks'
import type { Look } from '../contract.ts'
import type { Stage as Open } from '../world/open.ts'

interface Props { look: Look | null; gifts?: string[]; keeper?: string | null; fps?: number; class?: string; /** draws one picture */ frame(s: Open, dt: number): void; onOpen?(s: Open): void; children?: ComponentChildren }
export function Stage({ look, gifts = [], keeper = null, fps, class: name = '', frame, onOpen, children }: Props) {
  const host = useRef<HTMLDivElement>(null), draw = useRef(frame), [open, setOpen] = useState<Open | null>(null), ready = useRef(onOpen); draw.current = frame; ready.current = onOpen
  const key = `${JSON.stringify(look)}${gifts.join()}${keeper}`, first = useRef(key)
  useEffect(() => {
    let on = true, stop = () => {}, watch: ResizeObserver | null = null, canvas: HTMLCanvasElement | null = null
    void import('../world/open.ts').then(async ({ openStage }) => {
      const s = await openStage(look, gifts, keeper), box = host.current; if (!on || !s || !box) return
      const { loop } = await import('../world/loop.ts'); if (!on) return
      canvas = s.theatre.canvas; box.append(canvas)
      const fit = () => { if (box.clientWidth && box.clientHeight) s.theatre.size(box.clientWidth, box.clientHeight) }
      fit(); watch = new ResizeObserver(fit); watch.observe(box)
      ready.current?.(s); setOpen(s); stop = loop(s.theatre, dt => draw.current(s, dt), fps)
    }).catch(e => console.warn('The stage did not open', e))
    return () => { on = false; stop(); watch?.disconnect(); if (canvas?.parentElement === host.current) canvas?.remove() }
  }, [])
  // a new look or a new gift is put on while the stage stays open
  useEffect(() => { if (!open || first.current === key) return; first.current = key; void Promise.all([open.theatre.dress(look, gifts), open.theatre.meet(keeper)]).catch(e => console.warn('That part is not here', e)) }, [key, open])
  return <div class={`world ${open ? 'open' : ''} ${name}`} ref={host}>{!open && children}</div>
}
