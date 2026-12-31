/** Directs a fight. The player's own pace leads: every rep on screen lands on the Keeper, and the finished set is the big one. */
import type { Tempo } from '../contract.ts'
import { calm } from './calm.ts'
import { move, swap } from './moves.ts'
import { Vector3 } from 'three'
import { Frame } from './body.ts'
import { mix, type Pose, type V3 } from './pose.ts'
import { EASE, KNEEL, LOOM, PAST, PRESS, READY, REEL, SWEEP, WIND, act, alive } from './stances.ts'
import { COMBO, combo, drawn, lasts, pose, type Sheet } from './strikes.ts'
import { type Theatre, lerp, out } from './theatre.ts'

/** What the workout is doing now. `into`: milliseconds into the set. */
export interface Now { act: 'ready' | 'move' | 'rest' | 'still'; move: string; into: number; tempo: Tempo | null; /** share of its health that is left */ left: number; /** a Keeper stands here */ foe: boolean }
/** Seconds for one rep on screen, for moves with no training tempo. Only for showing: what counts is what the player confirms. */
export const PACE: Record<string, number> = { 'jab-cross': 1.8, 'duck-under': 3 }
export const pace = (id: string, t: Tempo | null) => (t && t.down + t.pause + t.up + t.top) || PACE[id] || 3
/** `fallen` holds the last picture of the fall until something else is played. */
export type Cut = 'meet' | 'blow' | 'fall' | 'fallen'
export type Beat = 'swing' | 'duck' | 'jab' | 'hit' | 'push' | 'draw' | 'heavy' | 'crack'

const AT: V3 = [0, -.1, 2.35], NEAR: V3 = [0, -.1, 1.66], FAR: V3 = [0, -.1, 1.50], STANDING = new Set(['duck-under', 'jab-cross'])
/** The Keeper as the camera needs it in a close exchange: the arm and leg on the near side drawn back, so that nothing stands in front of the hero. */
const OVER: Pose = { ...swap(LOOM), hips: [16, -26, 0], legs: [{ to: [.34, .09, -.34], pole: [.7, 0, 1], flat: 0, turn: 50 }, { to: [-.34, .09, .16], pole: [-.6, 0, 1], flat: 0, turn: 10 }], arms: [{ to: [.92, 1.30, -.42], pole: [.6, .3, -1], fingers: [.4, .3, -.6], palm: [-.4, -.2, .8], grip: .8 }, { to: [-.80, .74, .46], pole: [-1, .4, -.6], fingers: [.1, -1, .4], palm: [.6, -.2, -.6], grip: .35 }] }
/** The finishing blow, drawn from the recorded cross: wound up, landed, and a hand's width deeper. */
const COIL = pose('heavy', 'coil'), LUNGE = pose('heavy', 'contact'), DEEP = pose('heavy', 'deep')
/** The duck in a fight: he stays under for as long as the arm is over him. */ const UNDER: Sheet = [[.067, 'start'], [.10, 'down'], [.50, 'deep'], [.10, 'deep', .5], [.133, 'up'], [.10, 'home2']]
/** Eye, target, lens. All from the player's open side, so left and right never swap. The first two reps are always from the side: that one shows how the move goes. */
/** Hit, from the same side: the near leg stays back. */ const STRUCK: Pose = { ...REEL, legs: OVER.legs! }
/** His guard: the one every recorded move starts and ends in. */ const HOME = pose('jab', 'guard')
const VIEWS: [V3, V3, number][] = [[[-3.5, .85, .62], [0, 1.22, .70], 50], [[-1.55, 1.22, 1.30], [.02, 1.36, .34], 42], [[-1.75, .80, -2.05], [0, 1.42, .95], 48]]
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
    const T = this.t, c = this.cut; T.quiet(); T.place(AT); if (now.foe || c) T.flooded(); let side = 1
    const heat = .05 + .55 * (1 - now.left); T.foe?.burn(heat + .05 * Math.sin(T.time * 5))
    if (c) {
      const t = T.time - c.from, long = { meet: 1.9, blow: 2.5, fall: 4.6, fallen: Infinity }[c.kind]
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
    T.quiet(); if (T.foe) T.foe.group.visible = false; T.hero.group.position.set(0, 0, 0); T.hero.group.rotation.set(0, 0, 0); T.hero.group.updateMatrixWorld(); T.hero.pose(mix(keys[0]!, keys[keys.length - 1]!, k)); T.shadow('#46d7ff'); if (wall) T.shield.show(this.pane(id), k); T.hero.face.burn.value = up >= 0 ? 1 : .3
    // a phone held upright is narrow: look from further away, so that the whole body is in the picture
    const wide = Math.min(80, 40 * Math.max(1, .95 / T.cam.aspect)); if (wall) T.look([3.3, 1.2, -1.0], [0, 1.0, .25], wide, .02); else T.look([2.9, .95, -1.5], [0, .40, -.35 - .22 * (wide > 41 ? 1 : 0)], wide, .03)
    T.fire.power = up >= 0 ? 1.1 : .25 + .35 * (1 - k); T.wave.show(up >= 0 && up < .9 ? up / .9 : -1); T.lens.focus = up >= 0 ? Math.max(0, .9 - up) : 0; T.shake(up >= 0 ? .7 - up : 0); T.draw(dt, -1)
  }
  /** Where the wall of this move stands. */ private pane(id: string) { const p = move(id, this.t.hero.body)?.props?.find(p => p.kind === 'wall'); return p && 'z' in p ? p.z! : .7 }
  private waiting(n: Now): number {
    const T = this.t, t = T.time, rest = n.act === 'rest', s = n.into / 1000, spent = rest && s < 12
    // seen from the front, with the Keeper waiting behind: this is the picture that stays up longest, so it is the one with the face in it
    T.hero.pose(alive(READY, t, spent ? 2.4 : rest ? 1.5 : 1)); T.place([-.95, -.1, -2.5], 0); T.foe?.pose(alive(LOOM, t, 1.5)); T.hero.feel(spent ? 'tired' : rest ? 'calm' : 'focus')
    const near = rest && !calm.still && Math.floor(s / 8) % 2 === 1, drift = Math.sin(t * .22) * .10
    if (near) T.look([.42 + drift * .4, 1.30, 1.55], [-.10, 1.44, 0], 30, .02); else T.look([.50 + drift, .92, 3.1], [-.26, 1.30, 0], 34, .02)
    T.fire.power = rest ? .28 : .55; if (T.dread) T.dread.power = rest ? .2 : .4; T.hero.face.burn.value = rest ? .1 : .6
    return 1
  }

  private moving(n: Now): number {
    const T = this.t, P = pace(n.move, n.tempo), s = Math.max(0, n.into / 1000), rep = Math.floor(s / P), t = s - rep * P, k = `${n.move} ${rep}`, first = rep === 0 || !this.seen.startsWith(n.move + ' ')
    if (this.seen !== k) { this.seen = k; this.said.clear(); T.claw.clear(); T.trail.clear(); if (!first) this.hitAt = T.time }
    if (n.move === 'duck-under') return this.duck(t, P, rep)
    if (n.move === 'jab-cross') return this.box(t, P, rep)
    if (!STANDING.has(n.move)) return this.push(n, t, rep)
    return 1
  }
  /** Under a swing, as the recorded fighter does it: down on one side of the arm, up on the other. The Keeper's clock is counted from the moment its arm is overhead, so a slower rep waits longer and swings just as fast. */
  private duck(t: number, P: number, rep: number): number {
    const T = this.t, L = rep % 2 ? -1 : 1, id = L > 0 ? 'duck_back' : 'duck', f = (p: Pose) => (L > 0 ? p : swap(p)), over = P * .46, s = t - over, d = drawn(id, s + .30, UNDER)
    T.hero.pose(s < -.30 || s > lasts(UNDER) ? alive(pose(id, 'guard'), T.time, .6) : d.pose)
    T.foe?.pose(act([[-9, LOOM, 'hold'], [-.95, LOOM, 'out'], [-.25, f(WIND), 'in'], [.0, f(SWEEP), 'hold'], [.08, f(SWEEP), 'snap'], [.42, f(PAST), 'soft'], [1.05, LOOM]], s)); const front = rep % 4 > 1; T.place([0, -.1, 2.02]); if (front) T.look([-4.3, .70, .30], [0, 1.22, .66], 50, .03); else T.look([1.7, 1.02, -3.0], [0, 1.30, .9], 46, -.04 * L)
    T.hero.feel(s < -.12 ? 'focus' : s < .5 ? 'grit' : s < .95 ? 'smirk' : 'focus', undefined, 2)
    if (T.foe && s > -.25 && s < .30) { T.claw.add(T.bone(L > 0 ? 'f33L' : 'f33R', true), T.bone(L > 0 ? 'handL' : 'handR', true)); T.claw.mesh.visible = true } else T.claw.clear()
    if (T.foe) T.dust.show(T.bone('footL', true).setY(.06), T.cam, s - .02, 1.5, .9)
    if (s > -.18) this.say('swing', rep); if (s > 0) this.say('duck', rep); T.lens.focus = s > -.05 && s < .2 ? .5 : 0; T.shake(s > 0 ? .55 * (1 - s * 2) : 0); T.fire.power = .5
    return front ? 1 : -1
  }
  /** Where the fist went between two poses: worked out once, so the streak is a clean arc and not a row of steps. */
  private sweep(a: Pose, b: Pose, hand: 'L' | 'R') {
    const T = this.t, B = T.hero.body, f = this.probe ??= new Frame(B.names.length), P: Vector3[] = [], Q: Vector3[] = []
    for (let i = 6; i >= 0; i--) { T.hero.rig.solve({ blend: [a, b, i / 6] }, f); P.push(f.pos[B.id[`f31${hand}`]!]!.clone().applyMatrix4(T.hero.group.matrixWorld)); Q.push(f.pos[B.id[`fore${hand}`]!]!.clone().applyMatrix4(T.hero.group.matrixWorld)) } T.trail.path(P, Q)
  }
  private probe?: Frame
  /** Jab and cross, as the recorded fighter does them (strikes.ts). Each lands, both bodies stop dead for a tenth of a second, then it sinks in. */
  private box(t: number, P: number, rep: number): number {
    const T = this.t, c = combo(COMBO, t * Math.max(1, 1.8 / P), P), tt = t * Math.max(1, 1.8 / P), jab = c.hits.jab!, cross = c.hits.cross!, big = tt >= cross, s = big ? tt - cross : tt >= jab ? tt - jab : -1, id = big ? 'cross' : 'jab', out_ = c.name === 'go' || c.name === 'near'
    T.hero.pose(c.pose); // the Keeper takes the blow after the freeze, not before: it holds, goes back, and comes forward again
    const s1 = s - .1, flinch = s < 0 ? 0 : s1 < 0 ? .06 : (big ? .42 : .16) * (s1 < .12 ? .15 + .85 * out(s1 / .12) : Math.max(0, 1 - (s1 - .12) / (big ? .55 : .25))); T.place(NEAR); T.foe?.pose(mix(OVER, STRUCK, flinch))
    const [eye, at, fov] = VIEWS[rep < 2 ? 0 : Math.floor(rep / 2) % VIEWS.length]!, push = s > .1 || s < 0 ? 0 : 1; T.look(lerp(eye, at, .05 * push * (big ? 1 : .4)), at, fov, .03); T.night(.75, c.id === 'cross' && out_ || big && s < .04 ? .7 : 0)
    const hand = big ? 'R' : 'L', knuckle = T.bone(`f31${hand}`); if (s >= 0 && s < .13) this.sweep(pose(id, 'launch'), pose(id, 'contact'), hand)
    if (s >= 0) T.star.show(knuckle.setZ(knuckle.z + .05), T.cam, big ? .8 : .42, s / (big ? .5 : .3), rep * 2 + (big ? 1 : 0)); if (big && s < .05) T.foe?.burn(.6, calm.flash(T.lens.now) ? .5 : 0); if (tt >= jab) this.say('jab', rep); if (big) this.say('hit', rep)
    T.hero.feel(c.id === 'cross' && c.name !== 'load' && !c.name.startsWith('home') ? 'grit' : 'focus', undefined, 2); T.shake(big ? .6 - s * 2.4 : s >= 0 ? .3 - s * 2 : 0); T.fire.power = .16 + .5 * (big ? Math.max(0, 1 - s * 2) : 0); if (T.dread) T.dread.power = .3
    return 1
  }
  private push(n: Now, t: number, rep: number): number {
    const T = this.t, wall = n.move === 'wall-push-up'; let keys = this.keys.get(n.move); if (!keys) this.keys.set(n.move, keys = (move(n.move, T.hero.body) ?? move('knee-push-up', T.hero.body)!).keys)
    const d = depth(t, n.tempo), P = pace(n.move, n.tempo); T.hero.pose(mix(keys[0]!, keys[keys.length - 1]!, d))
    const since = T.time - this.hitAt, jolt = Math.max(0, 1 - since * 2.2); T.place([0, -.1, wall ? 2.9 : 1.95]); T.foe?.pose(mix(mix(PRESS, { ...PRESS, at: [0, .74, .06] }, d), LOOM, jolt * .8)); T.wave.show(since < .7 ? since / .7 : -1)
    if (wall) T.shield.show(this.pane(n.move), d)
    if (wall) T.look([3.3, 1.35, -1.35], [0, 1.28, .75], 42, .02); else T.look([3.25, 1.2, -2.6], [0, .90, -.08], 45, .03)
    if (rep > 0 && since < .3) this.say('push', rep); T.hero.feel(d < .9 && t > P * .7 ? 'grit' : 'focus', undefined, 2); T.fire.power = .35 + .6 * jolt + .2 * (1 - d); T.shake(.6 * jolt * jolt); T.lens.focus = since < .16 ? .5 : 0
    return -1
  }

  private meet(t: number): number {
    const T = this.t; T.hero.group.visible = false; T.place([0, -.1, 2.2]); T.foe?.pose(act([[0, { ...LOOM, neck: [38, 0, 0] }, 'soft'], [.42, LOOM, 'snap'], [.8, { ...LOOM, neck: [-14, 0, -6], back: [16, 0, 4] }, 'soft'], [1.9, LOOM]], t)); T.foe?.burn(.05)
    T.look(lerp([0, .55, -2.9], [.05, .45, -2.35], out(t / 1.8)), [-.22, 2.45, 2], 44, .07); if (T.dread) T.dread.power = .15 + .45 * out((t - .4) * 3); T.lens.focus = t > .5 && t < 1 ? .7 : 0; T.shake(t > .5 ? .85 - (t - .5) * 1.4 : 0); return -1
  }
  /** The finished set lands. Four shots: the wind-up, the fist coming at you, the hit and its long hold, the Keeper thrown back. */
  private blow(t: number, heat: number): number {
    const T = this.t, a = .55, b = .72, c = 1.62; T.place(FAR); T.hero.feel(t < a ? 'grit' : 'shout', undefined, 2); T.hero.face.burn.value = 1; T.fire.power = t < a ? .2 + .5 * out(t / a) : t < b + .3 ? 1 : .45; if (T.dread) T.dread.power = .3
    if (t < a) { if (T.foe) T.foe.group.visible = false; T.hero.pose(act([[0, HOME, 'out'], [.34, COIL, 'hold']], t)); T.look(lerp([-1.35, .92, 2.15], [-1.18, .90, 1.92], t / a), [-.16, 1.13, -.10], 40, -.08); T.night(.85); this.say('draw', 0); return 1 }
    if (t < b) { if (T.foe) T.foe.group.visible = false; const k = (t - a) / (b - a); T.hero.pose(k < .25 ? { blend: [COIL, pose('heavy', 'go'), .5] } : k < .5 ? pose('heavy', 'go') : LUNGE); T.look([-.22, 1.16, 1.72], [.02, 1.30, .1], 62, .10); T.night(.6, 1); return 1 }
    if (t < c) {
      const s = t - b, sink = out((s - .25) / .7); T.hero.pose(sink > 0 ? { blend: [LUNGE, DEEP, sink] } : LUNGE); T.foe?.pose(mix(OVER, STRUCK, .30 + .12 * sink)); T.foe?.burn(heat + .7 * (1 - sink), 0)
      const near = s < .25 ? 0 : .10 * sink; T.look(lerp([-3.05, .80, .35], [0, 1.2, .75], near), [0, 1.24, .78], 46, .06); T.night(s < .12 ? .5 : .8, s < .08 ? .9 : 0); if (s < .09) { T.lens.impact = 2; T.fire.power = 0 }
      const k = T.bone('f31R'); k.z += .04; T.star.show(k, T.cam, 1.35, s / .62, 8); if (s < .17) this.sweep(pose('heavy', 'go'), LUNGE, 'R'); T.chips.show(k, s < .25 ? s * .5 : .125 + (s - .25) * .45); T.dust.show(T.bone('footR').setY(.05), T.cam, s, .9, 1.6); T.shake(s < .25 ? .9 - s * 1.5 : .2 * (1 - sink)); T.lens.focus = s > .09 && s < .34 ? .45 : 0; this.say('heavy', 0); return 1
    }
    const s = t - c, z = 1.5 * out(s / .6), hero = T.hero; hero.pose(DEEP); T.place([FAR[0], FAR[1], FAR[2] + z]); T.foe?.pose(act([[0, mix(OVER, STRUCK, .42), 'snap'], [.16, REEL, 'soft'], [.88, { ...REEL, at: [0, .66, -.30], hips: [-10, 14, 8] }]], s)); T.foe?.burn(heat + .5 * (1 - s))
    T.look(lerp([-2.75, .66, -1.35], [-2.95, .62, -1.55], out(s)), [-.12, 1.42, 1.30], 56, .07); T.night(.65, s < .1 ? .8 : 0); if (T.foe) { const at = T.bone('spine2', true); at.z -= .6; T.chips.show(at, .15 + s); T.dust.show(T.bone('hips', true).setY(.1), T.cam, s, 1.7, 1.6) } T.wave.show(s < .7 ? s / .7 : -1); T.shake(.9 - s * 1.5); hero.feel(s < .35 ? 'shout' : 'grit'); this.say('crack', 0); return 1
  }
  private fallen(t: number): number { return this.fall(t + 4.6) }
  private fall(t: number): number {
    const T = this.t, down = act([[0, REEL, 'soft'], [.9, LOOM, 'in'], [1.7, KNEEL, 'hold']], t, 0), /* it looks up at the one who beat it: that is when it stops being a monster */ knelt: Pose = { ...KNEEL, hips: [26, 0, 0], back: [22, 0, 0], neck: [18, 0, 0] }, lay: Pose = { ...knelt, hips: [20, 0, 0], back: [14, 0, 0], neck: [-24, 0, 0], at: [0, .45, -.10] }
    T.foe?.pose(t < 1.9 ? down : t < 2.7 ? mix(KNEEL, knelt, out((t - 1.9) / .8)) : mix(knelt, lay, out((t - 2.7) / 1.5))); T.foe?.burn(1.1 * Math.max(0, 1 - t / 3.2)); T.hero.pose(t < 1.6 ? alive(HOME, T.time) : { blend: [HOME, EASE, out((t - 1.6) / 1.4)] }); T.look(lerp([2.6, 1.0, -2.0], [2.1, 1.0, -2.0], out((t - .5) / 2.4)), lerp([0, 1.6, 1.3], [0, .75, 1.0], out((t - .7) / 1.2)), 48 * Math.min(1.38, Math.max(1, .95 / T.cam.aspect)) /* a phone held upright still shows both of them */, 0)
    T.shake(t > 1.68 ? 1 - (t - 1.68) * 1.5 : 0); T.wave.show(t > 1.7 && t < 2.6 ? (t - 1.7) / .9 : -1); if (t > 1.7 && T.foe) { const at = T.bone('hips', true); at.y = .2; T.chips.show(at, t - 1.7) }
    if (T.dread) T.dread.power = Math.max(0, .8 - t * .35); T.fire.power = Math.max(.1, .9 - t * .25); T.hero.face.burn.value = Math.max(0, 1 - t * .4); T.hero.feel(t < 1.6 ? 'grit' : t < 3 ? 'tired' : 'calm', undefined, 2); return -1
  }
}
