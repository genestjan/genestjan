/** Reads a scene of the story like a webtoon: one long strip, scrolled with a thumb. Words are real text over the pictures, so they can be read aloud and made larger. */
import type { ComponentChildren } from 'preact'
import { useEffect, useRef } from 'preact/hooks'
import type { Look } from '../contract.ts'
import { music, sfx, type SfxId } from '../device/sound.ts'
import type { Panel, Scene, Word } from '../story.ts'
import { PAINTINGS } from '../world/paintings.ts'
import type { Stage } from '../world/open.ts'
import { calm } from './fx.ts'
import './reader.css'
import './comic.css'

/** A balloon stretched behind its words. Outline first, white after, so that the tail and the balloon become one shape. */
function Balloon({ kind, tail }: { kind: 'say' | 'shout'; tail?: Word['tail'] }) {
  const spikes = Array.from({ length: 30 }, (_, i) => { const a = i * Math.PI / 15, r = i % 2 ? 44 : 53 + 9 * Math.abs(Math.sin(i * 2.4)); return `${50 + r * Math.cos(a) * 1.02} ${50 + r * Math.sin(a) * 1.1}` })
  const body = kind === 'shout' ? `M${spikes.join('L')}Z` : 'M50 0C88 0 100 16 100 50S88 100 50 100 0 84 0 50 12 0 50 0Z'
  const tip = { down: 'M38 90L62 90L48 132Z', up: 'M40 10L62 10L54 -32Z', left: 'M8 38L8 66L-15 70Z', right: 'M92 38L92 66L115 70Z' }[(tail ?? 'down') as 'down' | 'up' | 'left' | 'right'], parts = kind === 'shout' || !tail ? [body] : [tip, body]
  return <svg class="balloon" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">{parts.map(d => <path d={d} fill="#0b0719" stroke="#0b0719" stroke-width="6" stroke-linejoin="round" vector-effect="non-scaling-stroke" />)}{parts.map(d => <path d={d} fill="#fff" />)}</svg>
}
/** Two stars round a few words make them heavy. */
const rich = (t: string) => t.split('**').map((p, i) => (i % 2 ? <strong>{p}</strong> : p))
/** Words on a finished picture. They hold on to an edge of it. */
function Lettering({ w, i }: { w: Word; i: number }) {
  const { t, b, l, r, c } = w.at!, style = Object.entries({ top: t, bottom: b, left: c ?? l, right: r, 'max-width': w.w, color: w.ink, '--i': i, '--tilt': w.tilt && `${w.tilt}deg`, '--size': w.size }).filter(([, v]) => v !== undefined && v !== 0).map(([k, v]) => `${k}:${v}`).join(';')
  return <p class={`l ${w.as === 'sys' ? 'readout' : w.as} ${w.tail ? `tail-${w.tail}` : ''} ${c ? 'mid' : ''}`} style={style} aria-hidden={w.as === 'sfx' ? 'true' : undefined}>{w.who && <b class="spk">{w.who}<span class="vh">: </span></b>}<span>{rich(w.text)}</span></p>
}
/** One finished picture in its frame. */
export function Plate({ p, eager }: { p: Panel; eager?: boolean }) {
  return <figure class={`plate ${p.frame ?? 'full'} ${p.fx ?? ''}`}>
    <div class="cel" style={`aspect-ratio:1/${p.tall}${p.cut ? `;clip-path:polygon(${p.cut})` : ''}`}><img src={`${import.meta.env.BASE_URL}media/${p.art}`} alt={p.alt} loading={eager ? 'eager' : 'lazy'} decoding="async" /></div>
    {p.words.map((w, k) => <Lettering w={w} i={k} />)}</figure>
}
function Words({ w, i }: { w: Word; i: number }) {
  const style = `left:${w.x}%;top:${w.y}%;max-width:${w.w}%;--i:${i};${w.size ? `--size:${w.size};` : ''}${w.tilt ? `--tilt:${w.tilt}deg` : ''}`
  if (w.as === 'sfx') return <p class="w sfx" style={style} aria-hidden="true">{w.text}</p>
  if (w.as === 'name') return <p class="w name" style={`${style};width:${w.w}%`}>{w.text && <b>{w.text}</b>}{w.sub && <span>{w.sub}</span>}</p>
  return <p class={`w ${w.as}`} style={w.as === 'call' ? `${style};width:${w.w}%` : style}>{(w.as === 'say' || w.as === 'shout') && <Balloon kind={w.as} tail={w.tail} />}{w.who && <span class="vh">{w.who}: </span>}<span>{w.text}</span></p>
}
const PAGE = { black: '#05040d', white: '#f3f1ea' }

/** Draws the panels near the reader, and moves the one in the middle of the screen. */
function run(strip: HTMLElement, panels: Panel[], look: Look | null, gifts: string[]): () => void {
  const still = calm(), rows = [...strip.children] as HTMLElement[], boxes = rows.map(r => r.querySelector('figure')!), views = rows.map(r => r.querySelector('canvas'))
  const since = panels.map(() => 0), drawn = panels.map(() => false), seen = panels.map(() => false)
  let stage: Stage | null = null, on = true, id = 0, last = 0, dots = Math.min(devicePixelRatio || 1, 1.75), want = 33, sum = 0, n = 0, frozen = still, font = false
  document.fonts.load("700 40px 'Barlow Condensed'").finally(() => { font = true })
  // the first panels are paintings, so there is time to fetch the characters
  if (panels.some(p => p.shot && !PAINTINGS[p.shot])) void import('../world/open.ts').then(m => m.openStage(look, gifts, 'slab')).then(async s => { if (!s || !on) return; await s.projector.call(); if (on) stage = s }).catch(e => console.warn('The story shows without its characters', e))
  const can = (i: number) => !panels[i]!.shot ? false : PAINTINGS[panels[i]!.shot!] ? font : !!stage?.projector.can(panels[i]!.shot!)
  const paint = (i: number, dt: number) => {
    const c = views[i]; if (!c) return
    const box = boxes[i]!, W = Math.round(box.clientWidth * dots), H = Math.round(box.clientHeight * dots), g = c.getContext('2d')!; if (!W || !H) return
    if (c.width !== W || c.height !== H) { c.width = W; c.height = H }
    const name = panels[i]!.shot!, art = PAINTINGS[name], t = still ? 2 : since[i]!
    if (art) { g.save(); art(g, W, H, t); g.restore() } else stage!.projector.draw(name, g, t, dt, drawn[i] ? 4 : 14)
    if (!drawn[i]) { drawn[i] = true; rows[i]!.classList.add('drawn') }
  }
  const step = (now: number) => {
    if (!on) return
    id = requestAnimationFrame(step); const gap = now - last; if (gap < want - 5) return
    last = now; const dt = Math.min(.1, gap / 1000), h = innerHeight; let best = -1, near = Infinity, next = -1, wait = Infinity
    boxes.forEach((b, i) => {
      const r = b.getBoundingClientRect(), off = Math.abs((r.top + r.bottom) / 2 - h / 2)
      // pictures far away give their memory back
      if (r.bottom < -2 * h || r.top > 3 * h) { if (drawn[i]) { drawn[i] = false; views[i]!.width = views[i]!.height = 0; rows[i]!.classList.remove('drawn') } return }
      if (!seen[i] && r.top < h * .7 && r.bottom > h * .15) { seen[i] = true; rows[i]!.classList.add('in'); const s = panels[i]!.sfx; if (s) sfx(s as SfxId) }
      if (r.top < h && r.bottom > 0 && off < near) { near = off; best = i }
      if (!drawn[i] && can(i) && off < wait) { wait = off; next = i }
    })
    if (next >= 0) { paint(next, dt); return }
    if (best < 0 || frozen || !can(best)) return
    since[best]! += dt; paint(best, dt)
    if (gap > 1500 || PAINTINGS[panels[best]!.shot!]) return
    sum += gap; const mean = sum / ++n
    // far too slow: the pictures stay still at once, rather than make the reader wait
    if (n >= 5 && mean > 180) { frozen = true; return }
    if (n < 20) return
    sum = n = 0; if (mean < 62) return
    if (dots > 1.1) dots = Math.max(1, dots - .5); else if (want < 80) want = 90; else frozen = true
  }
  id = requestAnimationFrame(step); return () => { on = false; cancelAnimationFrame(id) }
}

export function Reader({ scene, look, gifts = [], onSkip, skipTo, children }: { scene: Scene; look: Look | null; gifts?: string[]; /** what the skip button says */ skipTo?: string; /** without it, Skip goes to the end of this strip */ onSkip?(): void; children: ComponentChildren }) {
  const strip = useRef<HTMLOListElement>(null), end = useRef<HTMLDivElement>(null), done = useRef<HTMLElement>(null)
  useEffect(() => run(strip.current!, scene.panels, look, gifts), [scene.id])
  useEffect(() => { music(scene.music, { layers: 1, fade: 2 }); return () => music(null, { fade: 1.5 }) }, [scene.id])
  useEffect(() => { const f = () => { const d = document.documentElement; done.current?.style.setProperty('--read', String(Math.min(1, scrollY / Math.max(1, d.scrollHeight - innerHeight)))) }; addEventListener('scroll', f, { passive: true }); return () => removeEventListener('scroll', f) }, [])
  const skip = () => { if (onSkip) return onSkip(); end.current!.scrollIntoView({ behavior: 'instant', block: 'end' }); end.current!.querySelector('button')?.focus({ preventScroll: true }) }
  return <main class="reader" ref={done}>
    <header><h1>{scene.title}</h1><button class="btn" onClick={skip}>{skipTo ?? 'Skip'}</button></header>
    {scene.head && <div class={`cover ${scene.head.tone}`}><p class="kicker">{scene.head.kicker}</p><h2>{scene.head.title}</h2><p>{scene.head.sub}</p></div>}
    <ol class={`strip ${scene.panels[0]?.art ? 'comic' : ''} ${scene.head ? '' : 'bare'}`} ref={strip}>{scene.panels.map((p, i) => { const before = scene.panels[i - 1]?.page ?? p.page
      if (p.art) return <li class={p.tight ?? ''} style={p.gap ? `padding-top:${p.gap}px` : ''}><Plate p={p} eager={i < 2} /></li>
      return <li class={p.page} style={`padding-top:${p.gap ?? 0}px;background:linear-gradient(${PAGE[before]},${PAGE[p.page]} ${p.gap ?? 0}px)`}>
        <figure style={`aspect-ratio:1/${p.tall}`}><div class={`art ${p.cut ?? ''}`}><canvas role="img" aria-label={p.alt} /></div>{p.words.map((w, k) => <Words w={w} i={k} />)}</figure></li> })}</ol>
    <div class={`strip-end ${scene.panels.at(-1)!.page}`} ref={end}>{children}</div>
  </main>
}
