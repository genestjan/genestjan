/** Directs a fight. The player's own pace leads: every rep on screen lands on the Keeper, and the finished set is the big one. */
import type { Tempo } from '../contract.ts'
import { calm } from './calm.ts'
import { move, swap } from './moves.ts'
import { mix, type Pose, type V3 } from './pose.ts'
import { CROSS, DUCK, EASE, GUARD, JAB, KNEEL, LOAD, LOOM, PAST, PRESS, READY, REEL, SWEEP, WIND, act, alive } from './stances.ts'
import { type Theatre, lerp, out } from './theatre.ts'

/** What the workout is doing now. `into`: milliseconds into the set. */
export interface Now { act: 'ready' | 'move' | 'rest' | 'still'; move: string; into: number; tempo: Tempo | null; /** share of its health that is left */ left: number; /** a Keeper stands here */ foe: boolean }
/** Seconds for one rep on screen, for moves with no training tempo. Only for showing: what counts is what the player confirms. */
export const PACE: Record<string, number> = { 'jab-cross': 1.8, 'duck-under': 3 }
export const pace = (id: string, t: Tempo | null) => (t && t.down + t.pause + t.up + t.top) || PACE[id] || 3
/** `fallen` holds the last picture of the fall until something else is played. */
export type Cut = 'meet' | 'blow' | 'fall' | 'fallen'
export type Beat = 'swing' | 'duck' | 'jab' | 'hit' | 'push'

const AT: V3 = [0, -.1, 2.35], STANDING = new Set(['duck-under', 'jab-cross'])
/** 0 at the top of a rep, 1 at the bottom. */
const depth = (s: number, t: Tempo | null) => { const { down, pause, up } = t ?? { down: 1.5, pause: .3, up: 1.2 }, soft = (k: number) => k * k * (3 - 2 * k); return s < down ? soft(s / down) : s < down + pause ? 1 : s < down + pause + up ? 1 - soft((s - down - pause) / up) : 0 }

export class Duel {
  /** Told as things happen on screen, for sound and numbers. */ onBeat: (b: Beat, rep: number) => void = () => {}
  private t: Theatre; private cut: { kind: Cut; from: number; done?: () => void } | null = null; private hitAt = -9; private keys = new Map<string, Pose[]>(); private said = new Set<Beat>(); private seen = ''
  constructor(t: Theatre) { this.t = t }
  /** A short scene in between: the Keeper looks up, the finished set lands, the Keeper goes to its knees. */
  play(kind: Cut): Promise<void> { this.cut?.done?.(); return new Promise(done => { this.cut = { kind, from: this.t.time, done } }) }
  /** Once per rep. */ private say(b: Beat, rep: number) { if (!this.said.has(b)) { this.said.add(b); this.onBeat(b, rep) } }

  frame(now: Now, dt: number) {
    const T = this.t, c = this.cut; T.quiet(); T.place(AT); let side = 1
    const heat = .22 + .55 * (1 - now.left); T.foe?.burn(heat + .05 * Math.sin(T.time * 5))
    if (c) {
      const t = T.time - c.from, long = { meet: 1.9, blow: 1.55, fall: 4.6, fallen: Infinity }[c.kind]
      side = this[c.kind](t, heat); if (t >= long) { this.cut = null; c.done?.() }
    } else if (now.act === 'move') side = this.moving(now)
    else side = this.waiting(now)
    if (T.foe && !now.foe && !c) T.foe.group.visible = false
    T.draw(dt, side)
  }

  /** The character alone, for the maker. `near`: 0 the whole body, 1 the face. */
  portrait(dt: number, near: number, turn: number) {
    const T = this.t, y = T.hero.body.tip['eye']!.y, g = T.hero.group; T.quiet(); if (T.foe) T.foe.group.visible = false; T.hero.pose(alive(EASE, T.time, .7)); g.position.set(0, 0, 0); g.rotation.set(0, turn, 0); g.updateMatrixWorld()
    T.look(lerp([.5, y * .72, 4.3], [.20, y - .01, 1.02], near), lerp([0, y * .535, 0], [0, y - .01, 0], near), 27 + 3 * near, 0); T.hero.feel('calm'); T.hero.face.burn.value = 0; T.fire.power = .3 * (1 - near); T.draw(dt, 1)
  }
  /** The first push-up of the story: nobody has a face yet. `up` counts the seconds since the player got up. */
  first(dt: number, id: string, up: number) {
    const T = this.t, t = T.time, wall = id === 'wall-push-up', keys = (move(id, T.hero.body) ?? move('knee-push-up', T.hero.body)!).keys, k = up >= 0 ? 0 : depth(t % 4, null)
    T.quiet(); if (T.foe) T.foe.group.visible = false; T.hero.group.position.set(0, 0, 0); T.hero.group.rotation.set(0, 0, 0); T.hero.group.updateMatrixWorld(); T.hero.pose(mix(keys[0]!, keys[keys.length - 1]!, k)); T.shadow('#46d7ff'); T.hero.face.burn.value = up >= 0 ? 1 : .3
    // a phone held upright is narrow: look from further away, so that the whole body is in the picture
    const wide = Math.min(80, 40 * Math.max(1, .95 / T.cam.aspect)); if (wall) T.look([3.3, 1.2, -1.0], [0, 1.0, .25], wide, .02); else T.look([2.9, .95, -1.5], [0, .40, -.35], wide, .03)
    T.fire.power = up >= 0 ? 1.1 : .25 + .35 * (1 - k); T.wave.show(up >= 0 && up < .9 ? up / .9 : -1); T.lens.focus = up >= 0 ? Math.max(0, .9 - up) : 0; T.shake(up >= 0 ? .7 - up : 0); T.draw(dt, -1)
  }
  private waiting(n: Now): number {
    const T = this.t, t = T.time, rest = n.act === 'rest', sway = Math.sin(t * .22) * .35
    T.hero.pose(alive(READY, t, rest ? 1.8 : 1)); T.foe?.pose(alive(LOOM, t, 1.5)); T.look([1.7 + sway, 1.10, -3.0], [-.05, 1.36, .9], 46, -.02); T.fire.power = rest ? .28 : .55; if (T.dread) T.dread.power = rest ? .45 : .75; T.hero.face.burn.value = rest ? .2 : .6
    return -1
  }

  private moving(n: Now): number {
    const T = this.t, P = pace(n.move, n.tempo), s = Math.max(0, n.into / 1000), rep = Math.floor(s / P), t = s - rep * P, k = `${n.move} ${rep}`, first = rep === 0 || !this.seen.startsWith(n.move + ' ')
    if (this.seen !== k) { this.seen = k; this.said.clear(); T.claw.clear(); T.trail.clear(); if (!first) this.hitAt = T.time }
    if (n.move === 'duck-under') return this.duck(t, P, rep)
    if (n.move === 'jab-cross') return this.box(t, P, rep)
    if (!STANDING.has(n.move)) return this.push(n, t, rep)
    return 1
  }
  private duck(t: number, P: number, rep: number): number {
    const T = this.t, u = t / P, L = rep % 2 ? -1 : 1, f = (p: Pose) => (L > 0 ? p : swap(p)), go = out((u - .34) / .3), x = L * (.10 - .22 * go)
    const p = T.hero.rig.plain(act([[0, GUARD, 'hold'], [.33, GUARD, 'snap'], [.42, DUCK, 'hold'], [.70, DUCK, 'soft'], [.90, GUARD, 'hold']], u, 0)); T.hero.pose({ ...p, at: [p.at![0] + x, p.at![1], p.at![2]] })
    T.foe?.pose(act([[0, LOOM, 'soft'], [.26, f(WIND), 'in'], [.46, f(SWEEP), 'snap'], [.62, f(PAST), 'soft'], [.98, LOOM]], u, 0)); T.look([1.7, 1.02, -3.0], [0, 1.30, .9], 46, -.04 * L)
    if (T.foe && u > .30 && u < .66) { T.claw.add(T.bone(L > 0 ? 'f33L' : 'f33R', true), T.bone(L > 0 ? 'handL' : 'handR', true)); T.claw.mesh.visible = true } else T.claw.clear()
    if (u > .36) this.say('swing', rep); if (u > .42) this.say('duck', rep); T.lens.focus = u > .40 && u < .56 ? .5 : 0; T.shake(u > .44 ? .55 * (1 - (u - .44) * 5) : 0); T.fire.power = .5
    return -1
  }
  private box(t: number, P: number, rep: number): number {
    const T = this.t, u = t / P; T.hero.pose(act([[0, GUARD, 'hold'], [.08, GUARD, 'snap'], [.16, JAB, 'hold'], [.26, JAB, 'soft'], [.42, LOAD, 'in'], [.56, CROSS, 'hold'], [.74, CROSS, 'soft'], [.96, GUARD, 'hold']], u, 0))
    const hit = u > .56 ? u - .56 : u > .16 ? u - .16 : -1, big = u > .56, flinch = hit >= 0 ? Math.max(0, 1 - hit * (big ? 3 : 6)) * (big ? .55 : .25) : 0; T.foe?.pose(mix(alive(LOOM, T.time, 1), REEL, flinch)); T.look([3.25, 1.15, -.95], [0, 1.36, .98], 45, .03)
    const hand = big ? 'R' : 'L', knuckle = T.bone(`f31${hand}`), wrist = T.bone(`fore${hand}`); if ((u > .10 && u < .26) || (u > .48 && u < .70)) { T.trail.add(knuckle, wrist); T.trail.mesh.visible = true } else T.trail.clear()
    if (hit >= 0) T.star.show(knuckle.setZ(knuckle.z + .14), T.cam, big ? .62 : .36, hit * P / .28, rep * 2 + (big ? 1 : 0)); if (u > .15) this.say('jab', rep); if (u > .55) this.say('hit', rep)
    T.hero.feel(big ? 'shout' : 'grit'); T.shake(big ? .7 * (1 - hit * 4) : 0); T.fire.power = .55 + .4 * (big ? 1 - hit : 0)
    return -1
  }
  private push(n: Now, t: number, rep: number): number {
    const T = this.t, wall = n.move === 'wall-push-up'; let keys = this.keys.get(n.move); if (!keys) this.keys.set(n.move, keys = (move(n.move, T.hero.body) ?? move('knee-push-up', T.hero.body)!).keys)
    const d = depth(t, n.tempo), P = pace(n.move, n.tempo); T.hero.pose(mix(keys[0]!, keys[keys.length - 1]!, d))
    const since = T.time - this.hitAt, jolt = Math.max(0, 1 - since * 2.2); T.place([0, -.1, wall ? 2.9 : 1.95]); T.foe?.pose(mix(mix(PRESS, { ...PRESS, at: [0, .74, .06] }, d), LOOM, jolt * .8)); T.wave.show(since < .7 ? since / .7 : -1)
    if (wall) T.look([3.3, 1.35, -1.35], [0, 1.28, .75], 42, .02); else T.look([3.25, 1.2, -2.6], [0, .90, -.08], 45, .03)
    if (rep > 0 && since < .3) this.say('push', rep); T.hero.feel(d < .9 && t > P * .7 ? 'grit' : 'focus'); T.fire.power = .35 + .6 * jolt + .2 * (1 - d); T.shake(.6 * jolt * jolt); T.lens.focus = since < .16 ? .5 : 0
    return -1
  }

  private meet(t: number): number {
    const T = this.t; T.hero.group.visible = false; T.place([0, -.1, 2.2]); T.foe?.pose(act([[0, { ...LOOM, neck: [38, 0, 0] }, 'soft'], [.42, LOOM, 'snap'], [.8, { ...LOOM, neck: [-14, 0, -6], back: [16, 0, 4] }, 'soft'], [1.9, LOOM]], t)); T.foe?.burn(t < .42 ? .05 : .35 + .1 * Math.sin(T.time * 20))
    T.look(lerp([0, .55, -2.9], [.05, .45, -2.35], out(t / 1.8)), [-.22, 2.45, 2], 44, .07); if (T.dread) T.dread.power = .4 + .6 * out((t - .4) * 3); T.lens.focus = t > .5 && t < 1 ? .7 : 0; T.shake(t > .5 ? .85 - (t - .5) * 1.4 : 0); return -1
  }
  private blow(t: number, heat: number): number {
    const T = this.t; if (T.foe) T.foe.group.visible = t >= .5
    if (t < .5) {
      const hit = t > .20; T.hero.pose(act([[0, LOAD, 'hold'], [.08, LOAD, 'in'], [.20, CROSS, 'hold']], t, 24)); T.look(lerp([-.02, 1.20, 2.15], [.02, 1.22, 1.88], out(t * 2)), [.17, 1.33, .1], 58, .08); T.fire.power = 1.1; T.hero.feel(hit ? 'shout' : 'grit'); T.hero.face.burn.value = 1
      const k = T.bone('f31R'); T.trail.add(k, T.bone('foreR')); T.trail.mesh.visible = t > .1; T.lens.focus = .9; if (hit && t < .25) T.lens.impact = 1; T.star.show(k.clone().setZ(k.z - .22), T.cam, .75, hit ? (t - .20) / .30 : -1, 3); T.shake(hit ? 1 - (t - .2) * 3 : 0); return 1
    }
    const u = t - .5; T.hero.pose(CROSS); T.foe?.pose(act([[0, LOOM, 'snap'], [.26, REEL, 'soft'], [.95, { ...REEL, at: [0, .70, -.30], hips: [-6, 14, 8] }]], u)); T.foe?.burn(heat + .4 * (1 - u), u < .06 && calm.flash(T.lens.now) ? .8 : 0); T.look(lerp([1.15, .9, -2.2], [1.25, .8, -2.75], out(u)), [0, 1.65, 1.5], 48, .08)
    if (T.foe) { const at = T.bone('spine2', true); at.z -= .75; T.star.show(at, T.cam, 1.7, u / .34, 8); T.chips.show(at, u) } T.fire.power = 1; T.lens.focus = u < .3 ? .8 : 0; T.shake(1 - u * 1.6); return -1
  }
  private fallen(t: number): number { return this.fall(t + 4.6) }
  private fall(t: number): number {
    const T = this.t, down = act([[0, REEL, 'soft'], [.9, LOOM, 'in'], [1.7, KNEEL, 'hold']], t, 0), lay: Pose = { ...KNEEL, neck: [38, 0, 0], at: [0, .43, -.10] }
    T.foe?.pose(t < 1.9 ? down : mix(KNEEL, lay, out((t - 1.9) / 1.6))); T.foe?.burn(1.1 * Math.max(0, 1 - t / 3.2)); T.hero.pose(t < 1.6 ? alive(GUARD, T.time) : { blend: [GUARD, EASE, out((t - 1.6) / 1.4)] }); T.look(lerp([2.6, 1.0, -2.0], [3.7, .95, -.35], out((t - .5) / 2.4)), lerp([0, 1.6, 1.3], [0, .98, 1.15], out((t - .7) / 1.2)), 46, 0)
    T.shake(t > 1.68 ? 1 - (t - 1.68) * 1.5 : 0); T.wave.show(t > 1.7 && t < 2.6 ? (t - 1.7) / .9 : -1); if (t > 1.7 && T.foe) { const at = T.bone('hips', true); at.y = .2; T.chips.show(at, t - 1.7) }
    if (T.dread) T.dread.power = Math.max(0, .8 - t * .35); T.fire.power = Math.max(.1, .9 - t * .25); T.hero.face.burn.value = Math.max(0, 1 - t * .4); T.hero.feel(t < 1.6 ? 'grit' : t < 3 ? 'tired' : 'calm'); return -1
  }
}
