/** Draws story pictures. Only the one being looked at moves, so a phone works on one at a time. */
import type { Object3D } from 'three'
import { meetDado, meetPim } from './cast.ts'
import { type Cast, PANELS, isPainting } from './shots.ts'
import type { Theatre } from './theatre.ts'

export class Projector {
  readonly theatre: Theatre; private base: string; private cast: Cast | null = null; private calling: Promise<void> | null = null; private sets = new Map<string, Object3D>(); private now = ''
  constructor(t: Theatre, base: string) { this.theatre = t; this.base = base }
  /** Everybody who is not the player. Only the story needs them. */
  call(): Promise<void> { return this.calling ??= Promise.all([meetPim(this.base), meetDado(this.base), this.theatre.meet('slab')]).then(([pim, dado]) => { this.cast = { pim, dado }; pim.group.visible = dado.group.visible = false; this.theatre.scene.add(pim.group, dado.group) }).catch(e => { this.calling = null; throw e }) }
  /** True when everybody in this picture is here. */
  can(name: string) { const p = PANELS[name]; return !!p && (isPainting(p) || (!!this.cast || !p.who?.some(w => w === 'pim' || w === 'dado')) && (!!this.theatre.foe || !p.who?.includes('slab'))) }
  /** One frame on the stage itself. `t`: seconds since it came into view. `warm`: moments that pass unseen first, so that cloth hangs as it would. The fire grows by itself after a cut. */
  show(name: string, t: number, dt: number, warm = 14) {
    const p = PANELS[name]; if (!p || isPainting(p)) return
    const T = this.theatre, fresh = this.now !== name, here = (n: 'hero' | 'pim' | 'dado' | 'slab') => !!p.who?.includes(n)
    if (fresh) { this.now = name; T.props.clear(); let s = this.sets.get(name); if (!s && p.set) this.sets.set(name, s = p.set()); if (s) T.props.add(s) }
    const frame = (k: number, d: number, seen = true) => { T.quiet(); T.mood(p.mood ?? 'sky'); if (p.mood === 'stairs') T.level0 = null; T.outside(!!p.sky); this.home(); T.hero.group.visible = here('hero'); if (T.foe) T.foe.group.visible = here('slab'); if (this.cast) { this.cast.pim.group.visible = here('pim'); this.cast.dado.group.visible = here('dado') } const side = p.run(T, k, this.cast!); T.draw(d, side, seen) }
    if (fresh) for (let k = here('hero') || here('slab') ? warm : 1; k > 0; k--) frame(Math.max(0, t - k / 24), 1 / 24, false)
    if (fresh) T.cut()
    frame(t, dt)
  }
  /** One frame of a picture onto its own canvas. */
  draw(name: string, to: CanvasRenderingContext2D, t: number, dt: number, warm?: number) {
    const p = PANELS[name]!, w = to.canvas.width, h = to.canvas.height; if (isPainting(p)) { to.save(); p(to, w, h, t); to.restore(); return }
    const c = this.theatre.canvas; if (c.width !== w || c.height !== h) this.theatre.fit(w, h)
    this.show(name, t, dt, warm); to.drawImage(c, 0, 0, w, h); if (p.over) { to.save(); p.over(to, w, h, t); to.restore() }
  }
  private home() { const g = this.theatre.hero.group; g.position.set(0, 0, 0); g.rotation.set(0, 0, 0); g.updateMatrixWorld() }
  /** Back to an empty stage, for a fight. */
  clear() { const T = this.theatre; this.now = ''; T.props.clear(); if (this.cast) this.cast.pim.group.visible = this.cast.dado.group.visible = false; this.home(); T.quiet() }
}
