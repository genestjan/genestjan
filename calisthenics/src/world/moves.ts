/**
 * How every exercise is done, as two or more poses for the player's own character. No recorded footage: each move is
 * written from the exercise's own steps in content/exercises and checked against them by eye, pose by pose.
 */
import type { Body } from './body.ts'
import type { Limb, Pose, V3 } from './pose.ts'

export type Prop = { kind: 'bar'; y: number; z?: number } | { kind: 'rings'; y: number; z?: number; x: number } | { kind: 'box'; y: number; z: number; w?: number; d?: number } | { kind: 'rails'; y: number; x: number; len?: number } | { kind: 'wall'; z: number } | { kind: 'pole'; x: number; z: number } | { kind: 'band'; from: 'hands' | 'bar' } | { kind: 'weight' } | { kind: 'post'; x: number; z: number }
export interface Move {
  /** poses from the start of a rep to its hardest point; a hold has one */ keys: Pose[]
  /** where the camera stands, degrees round from the front */ yaw: number
  props?: Prop[]
}
const FLOOR: V3 = [0, -1, 0], AHEAD: V3 = [0, 0, 1], W = .045

/** Named lengths of this body. */
const measure = (b: Body) => { const j = (n: string) => b.joints[b.id[n]!]!, s = b.size; return { ...s, up: j('armL').y - j('hips').y, sy: j('armL').y, hy: j('hips').y, ball: j('toeL').z - j('hips').z, ty: j('toeL').y, hipDrop: j('hips').y - j('thighL').y, /* in front of the hips: the shoulder when it reaches forward, the hip joint; and the ball of the foot in front of the ankle */ sz: j('armL').z - j('hips').z + .02, hz: j('thighL').z - j('hips').z, toe: j('toeL').z - j('footL').z } }
type M = ReturnType<typeof measure>

/** A straight body on hands and toes, or on hands and knees. `h`: shoulder above the hands, never more than the arm can reach. `hand`, `foot`: height of what they stand on. */
function plank(m: M, h: number, o: { x?: number; hand?: number; foot?: number; pole?: V3; lean?: number; arms?: Limb | [Limb, Limb]; legs?: Limb; back?: V3; neck?: V3; fingers?: V3; knees?: boolean; spread?: number } = {}): Pose {
  const x = o.x ?? m.shoulder * 1.2, hand = W + (o.hand ?? 0), base = o.knees ? .05 : m.ty + (o.foot ?? 0), full = Math.sqrt(Math.max(.01, (m.arm * .996) ** 2 - (x - m.shoulder) ** 2 - (o.lean ?? 0) ** 2))
  // from what stands on the floor (ball of the foot, or knee) to the shoulder, on somebody upright: up, and forward
  const up = m.up + m.hipDrop + (o.knees ? m.thigh : m.leg + m.ankle - m.ty), fwd = m.sz - m.hz - (o.knees ? 0 : m.toe), R = Math.hypot(up, fwd)
  const lean = (r: number) => Math.acos(Math.max(-1, Math.min(1, (r + hand - base) / R))) - Math.atan2(fwd, up), th = lean(Math.min(h, full)), top = lean(full), z = (o.lean ?? 0) - up * Math.sin(top) - fwd * Math.cos(top)
  // on the knees: thighs in line with the back, shins along the floor with the feet just clear of it
  const fold = Math.PI / 2 - th + .14, shins: Limb = { dir: [.02, -m.thigh - m.shin * Math.cos(fold), -m.shin * Math.sin(fold)], bend: fold * 180 / Math.PI, foot: 52 }
  return { hips: [th * 180 / Math.PI, 0, 0], back: o.back ?? [0, 0, 0], neck: o.neck ?? [-14, 0, 0], pin: o.knees ? { shinL: [m.hip, base, z], shinR: [-m.hip, base, z] } : { toeL: [m.hip * (o.spread ?? .8), base, z], toeR: [-m.hip * (o.spread ?? .8), base, z] },
    legs: o.legs ?? (o.knees ? shins : { dir: [.02, -1, 0], bend: 1, foot: 0, toes: 62 }), arms: o.arms ?? { to: [x, hand, 0], pole: o.pole ?? [.75, .15, -1], fingers: o.fingers ?? [.12, 0, 1], palm: FLOOR, grip: 0 } }
}
/** Hanging from hands at height `y`; `r` is how far the shoulders are below them, as a share of the arm. */
const GRIP = .085
function hang(m: M, y: number, r: number, o: { x?: number; under?: boolean; z?: number; hips?: V3; back?: V3; neck?: V3; legs?: Limb | [Limb, Limb]; pole?: V3; blade?: [number, number]; grip?: V3; palm?: V3 } = {}): Pose {
  const x = o.x ?? m.shoulder * 1.25, z = o.z ?? 0
  return { hips: o.hips ?? [0, 0, 0], back: o.back ?? [0, 0, 0], neck: o.neck ?? [0, 0, 0], pin: { armL: [m.shoulder, y - GRIP - m.arm * r, z], armR: [-m.shoulder, y - GRIP - m.arm * r, z] },
    arms: { to: [x, y - GRIP, -.02], pole: o.pole ?? [.75, -.6, .35], fingers: o.grip ?? [0, 1, .1], palm: o.palm ?? (o.under ? [0, 0, -1] : [0, 0, 1]), grip: 1, blade: o.blade }, legs: o.legs ?? { dir: [.03, -1, -.04], bend: 6, foot: 48 } }
}
/** Standing with the hips `d` lower than straight. `back` leans the trunk. */
function stand(m: M, d: number, o: { w?: number; z?: number; lean?: number; turn?: number; arms?: Limb | [Limb, Limb]; back?: V3; neck?: V3; heel?: number; knee?: V3 } = {}): Pose {
  const w = o.w ?? m.hip * 1.15; return { hips: [o.lean ?? 0, 0, 0], back: o.back ?? [0, 0, 0], neck: o.neck ?? [0, 0, 0], at: [0, m.hy - .012 - d, o.z ?? 0], legs: { to: [w, m.ankle + (o.heel ?? 0) * .0022, 0], pole: o.knee ?? [.25, 0, 1], flat: o.heel ? o.heel : 0, turn: o.turn ?? 10, toes: o.heel ?? 0 }, arms: o.arms ?? REST }
}
const TUCK: Limb = { dir: [.03, -.18, 1], bend: 122, pole: [.05, 1, .15], foot: 42 }
const REST: Limb = { dir: [.2, -1, .06], bend: 16, grip: .35 }, FWD: Limb = { dir: [.03, 0, 1], world: 1, bend: 4, pole: [.6, -1, 0], palm: FLOOR, grip: .1 }, HIPS: Limb = { dir: [.28, -.95, .22], bend: 92, pole: [1, .1, -.45], grip: .6 }
/** On the floor, face up. `lift`: hips above the floor. */
const LIE = .115
/** The same pose the other way round. */
export const swap = (p: Pose): Pose => { const f = (a?: V3): V3 | undefined => a && [-a[0], a[1], a[2]], s = (l: Limb): Limb => ({ ...l, to: f(l.to), dir: f(l.dir), pole: f(l.pole), fingers: f(l.fingers), palm: f(l.palm) }), t = (l: Pose['arms']) => Array.isArray(l) ? [s(l[1]), s(l[0])] as [Limb, Limb] : l; const n = (a?: V3): V3 | undefined => a && [a[0], -a[1], -a[2]]
  const pin = p.pin && Object.fromEntries(Object.entries(p.pin).map(([k, a]) => [k.replace(/[LR]$/, c => c === 'L' ? 'R' : 'L'), f(a)!])); return JSON.parse(JSON.stringify({ ...p, hips: n(p.hips), back: n(p.back), neck: n(p.neck), at: f(p.at), pin, arms: t(p.arms), legs: t(p.legs) })) }
export const mirrored = (m: Move): Move => ({ ...m, yaw: m.yaw, keys: m.keys.map(swap) })

const BAR = 2.32, LOW = 1.0, DIP = 1.12, PAR = .3, BENCH = .45, RING = 2.4

type Make = (m: M) => Move
const ALL: Record<string, Make> = {
  // ---------- push ----------
  'wall-push-up': m => { // feet flat, the body one line from ankle to shoulder: from straight arms to the nose near the wall
    const x = m.shoulder * 1.15, y = m.sy - .09, ankle = -.1 - m.toe, up = m.up + m.hipDrop + m.leg, fwd = m.sz - m.hz, at = (deg: number) => ankle + up * Math.sin(deg * Math.PI / 180) + fwd * Math.cos(deg * Math.PI / 180), z = at(11) + Math.sqrt((m.arm * .995) ** 2 - (x - m.shoulder) ** 2 - .07 ** 2)
    const key = (deg: number): Pose => ({ hips: [deg, 0, 0], neck: [-6, 0, 0], pin: { toeL: [m.hip, m.ty, -.1], toeR: [-m.hip, m.ty, -.1] }, legs: { dir: [.02, -1, 0], bend: 1, foot: -deg }, arms: { to: [x, y, z], pole: [.7, -.9, -.2], fingers: [0, 1, 0], palm: AHEAD, grip: 0 } })
    return { keys: [key(11), key(24)], yaw: 74, props: [{ kind: 'wall', z: z + .05 }] } },
  'incline-push-up': m => ({ keys: [plank(m, m.arm * 1.05, { hand: BENCH }), plank(m, m.arm * .42, { hand: BENCH })], yaw: 68, props: [{ kind: 'box', y: BENCH, z: .1, w: 1.1, d: .42 }] }),
  'knee-push-up': m => ({ keys: [plank(m, m.arm, { knees: true }), plank(m, m.arm * .42, { knees: true })], yaw: 68 }),
  'push-up': m => ({ keys: [plank(m, m.arm), plank(m, m.arm * .42)], yaw: 64 }),
  'diamond-push-up': m => ({ keys: [plank(m, m.arm * 1.01, { x: .07, pole: [.6, .1, -1], fingers: [-.75, 0, 1] }), plank(m, m.arm * .33, { x: .07, pole: [.6, .1, -1], fingers: [-.75, 0, 1] })], yaw: 50 }),
  'decline-push-up': m => ({ keys: [plank(m, m.arm, { foot: BENCH }), plank(m, m.arm * .42, { foot: BENCH })], yaw: 64, props: [{ kind: 'box', y: BENCH, z: -(m.hy + m.up - .05), w: .9, d: .45 }] }),
  'pike-push-up': m => { const at = (k: number): Pose => ({ hips: [128 + k * 14, 0, 0], back: [-6, 0, 0], neck: [k * 10 + 8, 0, 0], pin: { armL: [m.shoulder, W + m.arm * (.98 - k * .6), .04 + k * .12], armR: [-m.shoulder, W + m.arm * (.98 - k * .6), .04 + k * .12] }, arms: { to: [m.shoulder * 1.15, W, .1], pole: [.7, .2, -1], fingers: AHEAD, palm: FLOOR, grip: 0 }, legs: { to: [m.hip, m.ankle + .1, -(m.leg * .80)], pole: [.05, 0, 1], flat: 48, turn: 0, toes: 48 } }); return { keys: [at(0), at(1)], yaw: 72 } },
  dip: m => { const at = (r: number, l: number): Pose => ({ hips: [l, 0, 0], neck: [-l * .4, 0, 0], pin: { armL: [m.shoulder, DIP + .06 + m.arm * r, 0], armR: [-m.shoulder, DIP + .06 + m.arm * r, 0] }, arms: { to: [m.shoulder * 1.2, DIP + .075, .0], pole: [.35, .1, -1], fingers: [-.1, -.35, 1], palm: [-.25, -1, -.1], grip: 1 }, legs: { dir: [.03, -1, .02], bend: 62, foot: 40 } }); return { keys: [at(.98, 4), at(.42, 24)], yaw: 62, props: [{ kind: 'rails', y: DIP, x: m.shoulder * 1.2, len: 1 }] } },
  'archer-push-up': m => { const x = m.shoulder * 2.5, arms = (): [Limb, Limb] => [{ to: [x, W, 0], pole: [.4, .3, -1], fingers: [.5, 0, 1], palm: FLOOR, grip: 0 }, { to: [-x, W, 0], pole: [-.4, .3, -1], fingers: [-.9, 0, .5], palm: FLOOR, grip: 0 }], p = plank(m, m.arm * .72, { spread: 2.2, arms: arms() }), q = plank(m, m.arm * .3, { spread: 2.2, arms: arms() }); const side = (n: Pose, d: number): Pose => ({ ...n, pin: Object.fromEntries(Object.entries(n.pin!).map(([k, a]) => [k, [a![0], a![1], a![2]]])) as Pose['pin'], hips: [n.hips![0], d, 0] }); return { keys: [p, side(q, 13)], yaw: 14 } },
  'pseudo-planche-push-up': m => ({ keys: [plank(m, m.arm * 1.0, { lean: .16, fingers: [.55, 0, -1], pole: [.35, .1, -1] }), plank(m, m.arm * .33, { lean: .2, fingers: [.55, 0, -1], pole: [.35, .1, -1] })], yaw: 74 }),
  'one-arm-push-up': m => { const arms = (): [Limb, Limb] => [{ to: [m.shoulder * .75, W, 0], pole: [.6, .2, -1], fingers: AHEAD, palm: FLOOR, grip: 0 }, { dir: [-.35, -.8, -.5], bend: 88, pole: [-1, 0, -.2], grip: .5 }]; return { keys: [plank(m, m.arm * 1.05, { spread: 3.2, arms: arms() }), { ...plank(m, m.arm * .34, { spread: 3.2, arms: arms() }) }], yaw: 38 } },
  'wall-handstand-push-up': m => ({ keys: [stood(m, .98), stood(m, .4)], yaw: 118, props: [{ kind: 'wall', z: -.17 }] }),
  // ---------- pull ----------
  'dead-hang': m => ({ keys: [hang(m, BAR, 1.03)], yaw: 24, props: [{ kind: 'bar', y: BAR }] }),
  'scapular-pull': m => ({ keys: [hang(m, BAR, 1.08, { blade: [.035, 0] }), hang(m, BAR, .97, { blade: [-.055, -.01], back: [-7, 0, 0] })], yaw: 160, props: [{ kind: 'bar', y: BAR }] }),
  'inverted-row': m => { const L = m.up + m.hy - .02, at = (r: number): Pose => { const y = LOW - .02 - m.arm * r, a = Math.asin(Math.min(.95, (y - .06) / L)); return { hips: [-90 + a * 180 / Math.PI, 0, 0], neck: [6, 0, 0], pin: { armL: [m.shoulder, y, 0], armR: [-m.shoulder, y, 0] }, arms: { to: [m.shoulder * 1.2, LOW - GRIP, .1], pole: [.6, -1, .5], fingers: [0, 1, .2], palm: [0, -.2, 1], grip: 1 }, legs: { dir: [.03, -1, 0], bend: 2, foot: 18 } } }; return { keys: [at(.97), at(.3)], yaw: 72, props: [{ kind: 'bar', y: LOW, z: .1 }] } },
  'band-assisted-pull-up': m => ({ keys: [hang(m, BAR, 1.0, { legs: [{ dir: [.03, -1, .25], bend: 38, foot: 10 }, { dir: [-.03, -1, 0], bend: 12, foot: 40 }] }), hang(m, BAR, .2, { z: -.1, back: [-9, 0, 0], legs: [{ dir: [.03, -1, .4], bend: 64, foot: 10 }, { dir: [-.03, -1, 0], bend: 18, foot: 40 }] })], yaw: 32, props: [{ kind: 'bar', y: BAR }, { kind: 'band', from: 'bar' }] }),
  'negative-pull-up': m => ({ keys: [hang(m, BAR, .16, { z: -.1, back: [-9, 0, 0] }), hang(m, BAR, 1.02)], yaw: 28, props: [{ kind: 'bar', y: BAR }, { kind: 'box', y: .5, z: -.42, w: .6, d: .4 }] }),
  'chin-up': m => ({ keys: [hang(m, BAR, 1.02, { under: true, x: m.shoulder * .95 }), hang(m, BAR, .14, { under: true, x: m.shoulder * .95, z: -.12, back: [-9, 0, 0], pole: [.25, -1, .4] })], yaw: 30, props: [{ kind: 'bar', y: BAR }] }),
  'pull-up': m => ({ keys: [hang(m, BAR, 1.02), hang(m, BAR, .16, { z: -.1, back: [-10, 0, 0] })], yaw: 154, props: [{ kind: 'bar', y: BAR }] }),
  'archer-pull-up': m => { const x = m.shoulder * 2.3; const arms = (): [Limb, Limb] => [{ to: [x, BAR - GRIP, -.02], pole: [.6, -.9, .3], fingers: [0, 1, .1], palm: AHEAD, grip: 1 }, { to: [-x, BAR - GRIP, -.02], pole: [-.6, -.5, -.6], fingers: [-.4, 1, .1], palm: AHEAD, grip: .7 }], at = (r: number, d: number): Pose => ({ ...hang(m, BAR, r), pin: { armL: [d + m.shoulder, BAR - GRIP - m.arm * r, -.08], armR: [d - m.shoulder, BAR - GRIP - m.arm * r, -.08] }, arms: arms() }); return { keys: [at(.84, 0), at(.2, m.shoulder * .85)], yaw: 168, props: [{ kind: 'bar', y: BAR }] } },
  'muscle-up': m => ({ keys: [hang(m, BAR, 1.02), hang(m, BAR, .22, { z: -.26, hips: [-14, 0, 0], legs: { dir: [.03, -1, .25], bend: 4, foot: 48 } }),
    { hips: [26, 0, 0], neck: [-14, 0, 0], pin: { armL: [m.shoulder, BAR + m.arm * .34, -.02], armR: [-m.shoulder, BAR + m.arm * .34, -.02] }, arms: { to: [m.shoulder * 1.25, BAR + .06, -.03], pole: [.35, .5, -1], fingers: [0, -.55, 1], palm: [0, -1, -.4], grip: 1 }, legs: { dir: [.03, -1, .12], bend: 6, foot: 48 } },
    { hips: [8, 0, 0], neck: [-4, 0, 0], pin: { armL: [m.shoulder, BAR + .05 + m.arm * .98, -.06], armR: [-m.shoulder, BAR + .05 + m.arm * .98, -.06] }, arms: { to: [m.shoulder * 1.25, BAR + .06, -.03], pole: [.35, .1, -1], fingers: [0, -.4, 1], palm: [0, -1, -.3], grip: 1 }, legs: { dir: [.03, -1, .02], bend: 3, foot: 48 } }], yaw: 58, props: [{ kind: 'bar', y: BAR }] }),
  // ---------- legs ----------
  squat: m => ({ keys: [stand(m, 0, { w: m.hip * 1.7, turn: 16 }), stand(m, m.leg * .56, { w: m.hip * 1.7, turn: 16, lean: 38, z: -.2, arms: FWD, neck: [-24, 0, 0], knee: [.5, 0, 1] })], yaw: 56 }),
  'glute-bridge': m => ({ keys: [bridge(m, 0), bridge(m, 1)], yaw: 78 }),
  'calf-raise': m => ({ keys: [stand(m, 0, { turn: 4, arms: HIPS }), { ...stand(m, -.012, { turn: 4, arms: HIPS }), at: [0, m.hy + .085, .055], legs: { to: [m.hip * 1.15, m.ankle + .1, .055], pole: [.1, 0, 1], flat: 40, turn: 4, toes: 40 } }], yaw: 78 }),
  lunge: m => ({ keys: [stand(m, 0, { arms: HIPS }), split(m, .0, .43)], yaw: 74 }),
  'split-squat': m => ({ keys: [split(m, .05, .12), split(m, .05, .42)], yaw: 74 }),
  'step-up': m => { const F: Limb = { to: [m.hip, m.ankle + BENCH, .3], pole: [.05, 0, 1], flat: 0, turn: 3 }; return { keys: [{ hips: [12, 0, 0], at: [0, m.hy - .02, -.06], arms: REST, legs: [F, { to: [-m.hip, m.ankle, -.08], pole: [0, 0, 1], flat: 0, turn: 3 }] }, { hips: [2, 0, 0], at: [0, m.hy + BENCH - .015, .27], arms: { dir: [.12, -1, .35], bend: 60, grip: .8 }, legs: [F, { dir: [0, -.6, 1], bend: 92, foot: 0 }] }], yaw: 74, props: [{ kind: 'box', y: BENCH, z: .33, w: .9, d: .5 }] } },
  'single-leg-glute-bridge': m => ({ keys: [bridge(m, 0, true), bridge(m, 1, true)], yaw: 78 }),
  'bulgarian-split-squat': m => { const at = (d: number): Pose => ({ hips: [10 + d * 22, 0, 0], neck: [-6, 0, 0], at: [0, m.hy - .03 - d * m.leg, -.08 - d * .12], arms: HIPS, legs: [{ to: [m.hip, m.ankle, .16], pole: [.08, 0, 1], flat: 0, turn: 3 }, { to: [-m.hip, BENCH + .1, -.72], pole: [0, -.4, 1], foot: 58 }] }); return { keys: [at(.04), at(.44)], yaw: 74, props: [{ kind: 'box', y: BENCH, z: -.86, w: .9, d: .42 }] } },
  'assisted-pistol-squat': m => ({ keys: [pistol(m, .02, true), pistol(m, .68, true)], yaw: 62, props: [{ kind: 'post', x: .3, z: .5 }] }),
  'pistol-squat': m => ({ keys: [pistol(m, .02), pistol(m, .7)], yaw: 62 }),
  'nordic-curl': m => { const at = (a: number, arms: Limb): Pose => { const t = a * Math.PI / 180; return { hips: [a, 0, 0], neck: [-10, 0, 0], at: [0, .055 + Math.cos(t) * (m.thigh + m.hipDrop), Math.sin(t) * (m.thigh + m.hipDrop)], legs: { to: [m.hip, .065, -m.shin * .995], pole: [0, -1, .6], foot: 40 }, arms } }; return { keys: [at(2, { dir: [.2, -.2, .7], bend: 118, pole: [.7, -1, -.2], palm: AHEAD, grip: 0 }), at(56, { dir: [.2, -.1, .8], bend: 96, pole: [.8, -1, -.2], palm: [0, -.7, .7], fingers: [0, .5, 1], grip: 0 })], yaw: 76, props: [{ kind: 'box', y: .2, z: -.5, w: .7, d: .12 }] } },
  // ---------- core ----------
  'dead-bug': () => { const at = (k: number): Pose => ({ hips: [-90, 0, 0], neck: [6, 0, 0], at: [0, LIE, 0], arms: [{ dir: [.02, 0, 1], bend: 4, grip: 0 }, { dir: [-.02, .97 * k, 1 - k * .88], bend: 4, grip: 0 }], legs: [{ dir: [0, -.35 - k * .6, .95 - k * .82], bend: 92 - k * 86, foot: 5, pole: [0, 1, 1] }, { dir: [0, -.35, .95], bend: 92, foot: 5, pole: [0, 1, 1] }] }); return { keys: [at(0), at(1)], yaw: 76 } },
  plank: m => { const p = plank(m, m.upper + .01, { arms: { to: [m.shoulder * .8, .045, m.fore * .92], pole: [.2, -1, -.4], fingers: [-.35, 0, 1], palm: [-1, 0, -.35], grip: 1 } }); return { keys: [p], yaw: 70 } },
  'side-plank': m => { return { keys: [{ hips: [0, 90, 72], pin: { armL: [0, m.upper + .05, 0] }, arms: [{ to: [m.fore * .96, .05, .0], pole: [-.4, -1, 0], fingers: [1, 0, .1], palm: [0, 0, -1], grip: 1 }, { dir: [-1, -.1, 0], bend: 3, pole: [0, 0, -1], grip: 0 }], legs: { dir: [.0, -1, 0], bend: 1, foot: 0 } }], yaw: 20 } },
  'hollow-hold': () => ({ keys: [{ hips: [-90, 0, 0], back: [26, 0, 0], neck: [14, 0, 0], at: [0, LIE, 0], arms: { dir: [.1, 1, .02], bend: 3, pole: [1, 0, -.4], grip: 0 }, legs: { dir: [.01, -1, .24], bend: 2, foot: 42 } }], yaw: 78 }),
  'hanging-knee-raise': m => ({ keys: [hang(m, BAR, 1.02), hang(m, BAR, 1.0, { back: [16, 0, 0], hips: [-22, 0, 0], legs: { dir: [.03, -.5, .85], bend: 96, pole: [0, 1, 1], foot: 20 } })], yaw: 58, props: [{ kind: 'bar', y: BAR }] }),
  'tuck-l-sit': m => ({ keys: [lsit(m, { ...TUCK, dir: [.03, -.3, 1], bend: 112 })], yaw: 58, props: [{ kind: 'rails', y: PAR, x: m.shoulder * 1.1, len: .5 }] }),
  'hanging-leg-raise': m => ({ keys: [hang(m, BAR, 1.02), hang(m, BAR, 1.0, { back: [10, 0, 0], hips: [-14, 0, 0], legs: { dir: [.03, -.1, 1], bend: 3, foot: 48 } })], yaw: 62, props: [{ kind: 'bar', y: BAR }] }),
  'toes-to-bar': m => ({ keys: [hang(m, BAR, 1.02), hang(m, BAR, .97, { z: -.12, back: [26, 0, 0], hips: [-68, 0, 0], neck: [10, 0, 0], legs: { dir: [.03, .78, .72], bend: 5, foot: 46 } })], yaw: 66, props: [{ kind: 'bar', y: BAR }] }),
  'l-sit': m => ({ keys: [lsit(m, { dir: [.02, .04, 1], bend: 2, foot: 48 })], yaw: 58, props: [{ kind: 'rails', y: PAR, x: m.shoulder * 1.1, len: .5 }] }),
  'dragon-flag': () => { const y = BENCH + .1, at = (a: number): Pose => ({ hips: [-90 - a, 0, 0], back: [0, 0, 0], neck: [a * .42 + 4, 0, 0], pin: { chest: [0, y + .06, 0] }, arms: { to: [.13, y - .02, -.42], pole: [.6, 1, .2], fingers: [0, -1, .1], palm: [-.4, 0, 1], grip: 1 }, legs: { dir: [.01, -1, 0], bend: 1, foot: 48 } }); return { keys: [at(62), at(12)], yaw: 74, props: [{ kind: 'box', y: BENCH, z: .1, w: .32, d: 1.1 }] } },
  // ---------- skill ----------
  'frog-stand': m => ({ keys: [{ hips: [98, 0, 0], back: [22, 0, 0], neck: [-44, 0, 0], pin: { armL: [m.shoulder, W + m.arm * .72, .16], armR: [-m.shoulder, W + m.arm * .72, .16] }, arms: { to: [m.shoulder * 1.12, W, 0], pole: [.9, 0, -.9], fingers: [.2, 0, 1], palm: FLOOR, grip: 0 }, legs: { dir: [.3, -.45, .8], bend: 126, pole: [.75, .8, .3], foot: 40 } }], yaw: 48 }),
  'wall-handstand': m => ({ keys: [stood(m, .985)], yaw: 118, props: [{ kind: 'wall', z: -.17 }] }),
  'tuck-front-lever': m => ({ keys: [lever(m, TUCK, 20)], yaw: 74, props: [{ kind: 'bar', y: BAR }] }),
  'advanced-tuck-front-lever': m => ({ keys: [lever(m, { dir: [.03, -.72, .72], bend: 92, pole: [0, .4, 1], foot: 40 }, 2)], yaw: 74, props: [{ kind: 'bar', y: BAR }] }),
  'skin-the-cat': m => { const legs: Limb = { ...TUCK, dir: [.03, .1, 1], bend: 108 }, at = (a: number, z: number, y: number, l: Limb, p: V3): Pose => ({ hips: [a, 0, 0], back: [16, 0, 0], neck: [10, 0, 0], pin: { armL: [m.shoulder, y, z], armR: [-m.shoulder, y, z] }, arms: { to: [m.shoulder * 1.05, RING - .09, 0], pole: p, fingers: [0, 1, 0], palm: [-1, 0, 0], grip: 1 }, legs: l }); return { keys: [at(0, 0, RING - .09 - m.arm, { dir: [.03, -1, 0], bend: 4, foot: 48 }, [.8, -.4, -.3]), at(-100, -.1, RING - .09 - m.arm * .97, legs, [.9, .2, 0]), at(-190, 0, RING - .09 - m.arm * .98, legs, [.9, 0, 0]), at(-262, .16, RING - .09 - m.arm * .96, { ...TUCK, dir: [.03, -.5, 1], bend: 96 }, [.9, 0, 0])], yaw: 70, props: [{ kind: 'rings', y: RING, x: m.shoulder * 1.05 }] } },
  'tuck-back-lever': m => ({ keys: [backLever(m, TUCK)], yaw: 74, props: [{ kind: 'rings', y: RING, x: m.shoulder * 1.1 }] }),
  'back-lever': m => ({ keys: [backLever(m, { dir: [.02, -1, 0], bend: 1, foot: 48 })], yaw: 74, props: [{ kind: 'rings', y: RING, x: m.shoulder * 1.1 }] }),
  'tuck-planche': m => ({ keys: [{ hips: [82, 0, 0], back: [24, 0, 0], neck: [-34, 0, 0], pin: { armL: [m.shoulder, PAR + .06 + m.arm * .93, .2], armR: [-m.shoulder, PAR + .06 + m.arm * .93, .2] }, arms: { to: [m.shoulder * 1.05, PAR + .075, 0], pole: [.4, .2, -1], fingers: [0, -.4, 1], palm: [-.1, -1, -.3], grip: 1, blade: [0, .05] }, legs: { ...TUCK, bend: 130 } }], yaw: 70, props: [{ kind: 'rails', y: PAR, x: m.shoulder * 1.05, len: .5 }] }),
  'tuck-human-flag': m => ({ keys: [flag(m, { ...TUCK, dir: [0, -.35, 1], bend: 108 })], yaw: 0, props: [{ kind: 'pole', x: 0, z: 0 }] }),
  'human-flag': m => ({ keys: [flag(m, { dir: [0, -1, 0], bend: 1, foot: 48 })], yaw: 0, props: [{ kind: 'pole', x: 0, z: 0 }] }),
  // ---------- mobility ----------
  'wrist-prep': m => ({ keys: [kneel(m, -.04), kneel(m, .13)], yaw: 66 }),
  'wrist-extensor-lowering': m => { const at = (k: number): Pose => ({ hips: [-2, 0, 0], at: [0, BENCH + .1, 0], back: [10, 0, 0], arms: [{ to: [m.shoulder * .8, BENCH + .2, .36], pole: [.8, -.6, -.6], fingers: [0, .55 - k * 1.3, 1], palm: [0, -1, .55 - k * 1.3], grip: 1 }, { to: [-m.shoulder * .5, BENCH + .17, .3], pole: [-1, -.4, -.5], grip: .3 }], legs: { to: [m.hip * 1.3, m.ankle, .44], pole: [.1, 1, 1], flat: 0, turn: 6 } }); return { keys: [at(0), at(1)], yaw: 48, props: [{ kind: 'box', y: BENCH, z: -.05, w: .8, d: .45 }, { kind: 'weight' }] } },
  'band-pull-apart': m => ({ keys: [stand(m, 0, { arms: { to: [m.shoulder * .8, m.sy, m.arm * .98], pole: [1, -.3, 0], fingers: AHEAD, palm: FLOOR, grip: 1 } }), stand(m, 0, { back: [-5, 0, 0], arms: { to: [m.shoulder + m.arm * .97, m.sy, .06], pole: [0, -.3, -1], fingers: [1, 0, .1], palm: FLOOR, grip: 1, blade: [0, -.03] } })], yaw: 28, props: [{ kind: 'band', from: 'hands' }] }),
  'cat-cow': m => ({ keys: [four(m, -1), four(m, 1)], yaw: 74 }),
  'deep-squat-hold': m => ({ keys: [stand(m, m.leg * .72, { w: m.hip * 2, turn: 20, lean: 30, z: -.16, knee: [.75, 0, 1], neck: [-18, 0, 0], arms: { dir: [.1, -.35, 1], bend: 112, pole: [1, -.5, 0], palm: [-1, 0, 0], fingers: [-.2, 1, .3], grip: 0 } })], yaw: 42 }),
  'ankle-dorsiflexion': m => { const at = (k: number): Pose => ({ hips: [6, 0, 0], at: [0, .055 + m.thigh * .985 + m.hipDrop, -.02 + k * .1], arms: { to: [m.shoulder * .9, 1.02, .58], pole: [1, -.8, 0], fingers: [0, 1, .1], palm: AHEAD, grip: 0 }, legs: [{ to: [m.hip, m.ankle, .38], pole: [.05, 0, 1], flat: 0, turn: 0 }, { to: [-m.hip, .06, -.42 + k * .0], pole: [0, -1, .9], foot: 48 }] }); return { keys: [at(0), at(1)], yaw: 74, props: [{ kind: 'wall', z: .64 }] } },
  'scapular-push-up': m => ({ keys: [{ ...plank(m, m.arm * .99), arms: { to: [m.shoulder * 1.12, W, 0], pole: [.7, 0, -1], fingers: [.1, 0, 1], palm: FLOOR, grip: 0, blade: [0, -.05] } }, { ...plank(m, m.arm * 1.1), back: [9, 0, 0], arms: { to: [m.shoulder * 1.12, W, 0], pole: [.7, 0, -1], fingers: [.1, 0, 1], palm: FLOOR, grip: 0, blade: [0, .07] } }], yaw: 74 }),
  'shoulder-dislocate': m => { const at = (d: V3): Pose => stand(m, 0, { arms: { dir: d, bend: 3, pole: [.3, -.2, -1], grip: 1 } }); return { keys: [at([.7, -.75, .55]), at([.95, .3, .8]), at([.95, .95, -.05]), at([1, .2, -.75]), at([.75, -.8, -.5])], yaw: 40, props: [{ kind: 'band', from: 'hands' }] } },
}
function stood(m: M, r: number): Pose { return { hips: [180, 0, 0], neck: [-22 + (1 - r) * 10, 0, 0], back: [-3, 0, 0], pin: { armL: [m.shoulder, W + m.arm * r, .02], armR: [-m.shoulder, W + m.arm * r, .02] }, arms: { to: [m.shoulder * 1.2, W, .1], pole: [.75, .1, 1], fingers: [.1, 0, -1], palm: FLOOR, grip: 0, blade: [.03 * r, 0] }, legs: { dir: [.02, -1, .03], bend: 2, foot: 48 } } }
function bridge(m: M, k: number, single = false): Pose { const tilt = -90 - k * 24, y = LIE + k * m.thigh * .52, foot: Limb = { to: [m.hip * 1.2, m.ankle, m.thigh * .62 + .24], pole: [.05, 1, .2], flat: 0, turn: 4 }, up: Limb = { dir: [0, -1, .05 + (1 - k) * .75], bend: 3 + (1 - k) * 20, foot: 6 }; return { hips: [tilt, 0, 0], back: [k * 4, 0, 0], neck: [k * 26 + 4, 0, 0], at: [0, y, 0], legs: single ? [{ ...foot }, { ...up }] : foot, arms: { to: [m.shoulder * 1.55, .05, -m.up + m.arm * .86], pole: [1, 0, -.2], fingers: [.1, 0, 1], palm: FLOOR, grip: 0 } } }
function split(m: M, z: number, d: number): Pose { return { hips: [5, 0, 0], at: [0, m.hy - .03 - d * m.leg, z + .02], arms: HIPS, legs: [{ to: [m.hip, m.ankle, .42], pole: [.05, 0, 1], flat: 0, turn: 2 }, { to: [-m.hip, m.ankle + .085, -.44], pole: [0, -.3, 1], flat: 52, turn: 0, toes: 52 }] } }
function pistol(m: M, d: number, held = false): Pose { const k = d / .7; return { hips: [6 + k * 36, 0, 0], back: [k * 14, 0, 0], neck: [-k * 26, 0, 0], at: [.02, m.hy - .012 - d * m.leg, -k * .2], legs: [{ to: [m.hip * .7, m.ankle, 0], pole: [.1, 0, 1], flat: 0, turn: 5 }, { to: [-m.hip, m.ankle + .1 + k * .1, .3 + k * .45], pole: [0, 1, .4], foot: 0 }], arms: held ? [{ to: [.28, 1.0 - k * .2, .47], pole: [1, -.8, 0], fingers: [-.2, .4, 1], palm: [-1, 0, 0], grip: 1 }, { ...FWD, dir: [-.03, -.05, 1] }] : FWD } }
function lsit(m: M, legs: Limb): Pose { return { hips: [-4, 0, 0], neck: [-2, 0, 0], pin: { armL: [m.shoulder, PAR + .07 + m.arm * .998, -.02], armR: [-m.shoulder, PAR + .07 + m.arm * .998, -.02] }, arms: { to: [m.shoulder * 1.1, PAR + .075, 0], pole: [.3, .1, -1], fingers: [0, -.35, 1], palm: [-.2, -1, -.2], grip: 1, blade: [-.045, 0] }, legs } }
function lever(m: M, legs: Limb, bend: number): Pose { const y = BAR - m.arm * .86; return { hips: [-90, 0, 0], back: [bend, 0, 0], neck: [8, 0, 0], pin: { armL: [m.shoulder, y, -.36], armR: [-m.shoulder, y, -.36] }, arms: { to: [m.shoulder * 1.2, BAR - .06, -.03], pole: [.9, 0, -.3], fingers: [0, .75, .65], palm: [0, -.6, .8], grip: 1 }, legs } }
function backLever(m: M, legs: Limb): Pose { const y = RING - m.arm * .9; return { hips: [90, 0, 0], neck: [-22, 0, 0], pin: { armL: [m.shoulder, y, .2], armR: [-m.shoulder, y, .2] }, arms: { to: [m.shoulder * 1.1, RING - .09, 0], pole: [.9, 0, .2], fingers: [0, 1, -.25], palm: [-1, 0, 0], grip: 1 }, legs } }
function flag(m: M, legs: Limb): Pose { const y = 1.3, x = m.arm * .7; return { hips: [0, 0, -86], neck: [0, 0, 6], pin: { armL: [x, y + m.shoulder * .9, 0], armR: [x, y - m.shoulder * .9, 0] }, arms: [{ to: [.085, y + m.arm * .8, .015], pole: [.6, .8, -.6], fingers: [-1, .1, .1], palm: [0, 0, -1], grip: 1 }, { to: [.085, y - m.arm * .84, .015], pole: [.6, -.5, -.6], fingers: [-1, .1, .1], palm: [0, 0, -1], grip: 1 }], legs } }
function four(m: M, k: number): Pose { const y = .055 + m.thigh + m.hipDrop; return { hips: [90 + k * -14, 0, 0], back: [k * 40, 0, 0], neck: [k * 30, 0, 0], at: [0, y - .01, 0], legs: { to: [m.hip, .06, -m.shin * .985], pole: [0, -1, .3], foot: 48 }, arms: { to: [m.shoulder * 1.05, W, m.up * .96], pole: [.6, .1, -1], fingers: AHEAD, palm: FLOOR, grip: 0 } } }
function kneel(m: M, z: number): Pose { return { hips: [86, 0, 0], neck: [-14, 0, 0], at: [0, .055 + m.thigh * .98 + m.hipDrop, z], legs: { to: [m.hip, .06, -m.shin * .96], pole: [0, -1, .3], foot: 48 }, arms: { to: [m.shoulder * 1.05, W, m.up * .92], pole: [.6, .1, -1], fingers: AHEAD, palm: FLOOR, grip: 0 } } }

export const MOVES = Object.keys(ALL)
export const move = (id: string, b: Body): Move | null => ALL[id]?.(measure(b)) ?? null
