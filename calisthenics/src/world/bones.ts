/**
 * A pose as joints, free of anybody's size: how each part of the back is turned, where the arms point from the chest, how the hand
 * is rolled on its forearm. Blending these moves hands and feet in arcs, and no blend can break a wrist, because a wrist is a small
 * number of degrees and not a direction in the world. Recorded movement (art/moves/bake.py) and typed poses both end up here.
 * World as in pose.ts: metres, Y up, the figure faces +Z, its left is +X. Quaternions are x, y, z, w.
 */
import { Matrix4, Quaternion, Vector3 } from 'three'
import type { Body, Frame } from './body.ts'
import type { V3 } from './pose.ts'

export type Q4 = [number, number, number, number]
/** Knuckle, middle joint and end joint of the first finger to the little one, in degrees; how far they stand apart; how far the thumb lies across. */
export interface Hand { curl: [V3, V3, V3, V3]; spread: number; thumb: number }
export interface Arm {
  /** shoulder blade, against the chest */ clav: Q4
  /** shoulder to elbow, elbow to wrist and the way the elbow points, from the chest */ up: V3; fore: V3; pole: V3
  /** turn of the forearm: 0 is thumb up, 90 is palm down, -90 is palm up */ roll: number; /** wrist towards the palm */ flex: number; /** wrist towards the little finger */ dev: number
  hand: Hand
  /** put the wrist here in the world, by this much: for a fist that has to land */ reach?: [V3, number]
  /** put the wrist here from the point of the chin, as the head is turned, in leg lengths, by this much: a guard that stays at the face however far the chest turns away. Last: how far the elbow stands out from the ribs, .35 unless said */ chin?: [V3, number, number?]
}
/** `to` is the ankle, in leg lengths from the middle of the floor. */
export interface Leg { to: V3; pole: V3; foot: Q4; toe: Q4 }
export interface Bones { /** hips against standing, in leg lengths */ at: V3; /** hips, lower back, waist, chest, neck, head: each in the world */ spine: Q4[]; arms: [Arm, Arm]; legs: [Leg, Leg] }

const same = (c: V3): Hand['curl'] => [c, c, c, c]
/** The hands a fighter uses. */
export const HANDS = {
  /** rolled tight, thumb across: anything that lands */ fist: { curl: [[86, 104, 76], [88, 102, 72], [90, 100, 68], [92, 100, 65]], spread: 0, thumb: 1 },
  /** closed, not clenched: a guard */ guard: { curl: [[86, 104, 76], [88, 102, 72], [90, 100, 68], [92, 100, 65]], spread: 0, thumb: 1 },
  /** held in the air, half open */ easy: { curl: [[18, 28, 14], [26, 36, 20], [34, 44, 25], [42, 52, 30]], spread: 3, thumb: .15 },
  open: { curl: [[2, 8, 4], [4, 10, 6], [6, 12, 8], [10, 16, 10]], spread: 7, thumb: 0 },
  blade: { curl: same([0, 5, 2]), spread: 0, thumb: .2 },
  claw: { curl: [[14, 54, 42], [18, 58, 44], [22, 60, 44], [28, 62, 44]], spread: 9, thumb: 0 },
} satisfies Record<string, Hand>

const D = Math.PI / 180, V = (a: V3) => new Vector3(...a), Q = (a: Q4) => new Quaternion(...a), un = (v: Vector3): V3 => [v.x, v.y, v.z], uq = (q: Quaternion): Q4 => [q.x, q.y, q.z, q.w]
const cl = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x)), lerp = (a: number, b: number, k: number) => a + (b - a) * k
/** `side` made square to `along`. */
const square = (side: Vector3, along: Vector3) => side.clone().addScaledVector(along, -side.dot(along)).normalize()
const basis = (along: Vector3, side: Vector3) => { const a = along.clone().normalize(), b = square(side, a); return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(a, b, a.clone().cross(b))) }
const between = (a0: Vector3, s0: Vector3, a1: Vector3, s1: Vector3) => basis(a1, s1).multiply(basis(a0, s0).invert())
const BACK = new Vector3(0, 0, -1), SPINE = ['hips', 'spine1', 'spine2', 'chest', 'neck', 'head'] as const, SIDES = ['L', 'R'] as const

const slerp = (a: Q4, b: Q4, k: number): Q4 => uq(Q(a).slerp(Q(b), k))
/** Along the arc between two directions, not through the middle of it. */
const swing = (a: V3, b: V3, k: number): V3 => { const p = V(a).normalize(), q = V(b).normalize(); if (p.dot(q) < -.98) q.addScaledVector(new Vector3(0, 1, 0), .3).normalize(); return un(p.clone().applyQuaternion(new Quaternion().slerp(new Quaternion().setFromUnitVectors(p, q), k))) }
const vec = (a: V3, b: V3, k: number): V3 => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)]
export const mixHand = (a: Hand, b: Hand, k: number): Hand => (k <= 0 || a === b ? a : k >= 1 ? b : { curl: a.curl.map((c, i) => vec(c, b.curl[i]!, k)) as Hand['curl'], spread: lerp(a.spread, b.spread, k), thumb: lerp(a.thumb, b.thumb, k) })
/** One number for a hand: 0 open and flat, 1 a fist. */
export const gripped = (g: number): Hand => (g > .5 ? mixHand(HANDS.guard, HANDS.fist, (g - .5) * 2) : mixHand(HANDS.open, HANDS.guard, g * 2))
const mixArm = (a: Arm, b: Arm, k: number): Arm => {
  const reach = a.reach || b.reach ? [vec(a.reach?.[0] ?? b.reach![0], b.reach?.[0] ?? a.reach![0], k), lerp(a.reach?.[1] ?? 0, b.reach?.[1] ?? 0, k)] as [V3, number] : undefined
  const chin = a.chin || b.chin ? [vec(a.chin?.[0] ?? b.chin![0], b.chin?.[0] ?? a.chin![0], k), lerp(a.chin?.[1] ?? 0, b.chin?.[1] ?? 0, k), lerp(a.chin?.[2] ?? .35, b.chin?.[2] ?? .35, k)] as NonNullable<Arm['chin']> : undefined
  return { clav: slerp(a.clav, b.clav, k), up: swing(a.up, b.up, k), fore: swing(a.fore, b.fore, k), pole: swing(a.pole, b.pole, k), roll: lerp(a.roll, b.roll, k), flex: lerp(a.flex, b.flex, k), dev: lerp(a.dev, b.dev, k), hand: mixHand(a.hand, b.hand, k), ...(reach ? { reach } : {}), ...(chin ? { chin } : {}) }
}
export function mixBones(a: Bones, b: Bones, k: number): Bones {
  if (k <= 0) return a; if (k >= 1) return b
  const leg = (x: Leg, y: Leg): Leg => ({ to: vec(x.to, y.to, k), pole: swing(x.pole, y.pole, k), foot: slerp(x.foot, y.foot, k), toe: slerp(x.toe, y.toe, k) })
  return { at: vec(a.at, b.at, k), spine: a.spine.map((q, i) => slerp(q, b.spine[i]!, k)), arms: [mixArm(a.arms[0], b.arms[0], k), mixArm(a.arms[1], b.arms[1], k)], legs: [leg(a.legs[0], b.legs[0]), leg(a.legs[1], b.legs[1])] }
}
/** The same thing done by the other side. */
export function swapBones(b: Bones): Bones {
  const v = (a: V3): V3 => [-a[0], a[1], a[2]], q = (a: Q4): Q4 => [a[0], -a[1], -a[2], a[3]]
  const arm = (a: Arm): Arm => ({ ...a, clav: q(a.clav), up: v(a.up), fore: v(a.fore), pole: v(a.pole), ...(a.reach ? { reach: [v(a.reach[0]), a.reach[1]] as [V3, number] } : {}), ...(a.chin ? { chin: [v(a.chin[0]), a.chin[1], a.chin[2]] as NonNullable<Arm['chin']> } : {}) }), leg = (l: Leg): Leg => ({ to: v(l.to), pole: v(l.pole), foot: q(l.foot), toe: q(l.toe) })
  return { at: v(b.at), spine: b.spine.map(q), arms: [arm(b.arms[1]), arm(b.arms[0])], legs: [leg(b.legs[1]), leg(b.legs[0])] }
}

const legLength = (b: Body) => { const r = (n: string) => b.joints[b.id[n]!]!; return r('thighL').distanceTo(r('shinL')) + r('shinL').distanceTo(r('footL')) }
/** The way the hand lies at rest: along the fingers, and out of the palm. */
const restHand = (b: Body, s: 'L' | 'R', m: number) => { const r = (n: string) => b.joints[b.id[n + s]!]!, fingers = r('f31').clone().sub(r('hand')), across = r('f21').clone().sub(r('f51')); return { fingers, palm: across.clone().cross(fingers).multiplyScalar(-m).normalize(), across } }

/** Two bones and a target: where the middle joint goes. */
function reachFor(from: Vector3, to: Vector3, a: number, b: number, pole: Vector3) {
  const d = to.clone().sub(from), len = cl(d.length(), Math.abs(a - b) + 1e-3, (a + b) * .9992), dir = d.normalize(), x = (a * a - b * b + len * len) / (2 * len), h = Math.sqrt(Math.max(0, a * a - x * x))
  const side = pole.clone().addScaledVector(dir, -pole.dot(dir)); if (side.lengthSq() < 1e-6) side.set(0, 0, 1).addScaledVector(dir, -dir.z); side.normalize()
  return { mid: from.clone().addScaledVector(dir, x).addScaledVector(side, h), end: from.clone().addScaledVector(dir, len), side }
}

/** Works out every bone of one body. */
export function setBones(b: Body, p: Bones, f: Frame) {
  const id = (n: string) => b.id[n]!, rest = (n: string) => b.joints[id(n)]!, L = legLength(b), mid = rest('thighL').clone().add(rest('thighR')).multiplyScalar(.5)
  const put = (n: string, at: Vector3, r: Quaternion) => { f.pos[id(n)]!.copy(at); f.rot[id(n)]!.copy(r) }, on = (n: string, by: string) => rest(n).clone().sub(rest(by)).applyQuaternion(f.rot[id(by)]!).add(f.pos[id(by)]!)
  const h = Q(p.spine[0]!); put('hips', V(p.at).multiplyScalar(L).add(mid).add(rest('hips').clone().sub(mid).applyQuaternion(h)), h)
  for (let i = 1; i < 6; i++) put(SPINE[i]!, on(SPINE[i]!, SPINE[i - 1]!), Q(p.spine[i]!))
  const chest = f.rot[id('chest')]!
  SIDES.forEach((s, i) => {
    const A = p.arms[i]!, m = i ? -1 : 1, r = (n: string) => rest(n + s), u0 = r('fore').clone().sub(r('arm')), w0 = r('hand').clone().sub(r('fore')), la = u0.length(), lb = w0.length()
    put('clav' + s, on('clav' + s, 'chest'), chest.clone().multiply(Q(A.clav))); const sh = on('arm' + s, 'clav' + s)
    let up = V(A.up).applyQuaternion(chest).normalize(), fore = V(A.fore).applyQuaternion(chest).normalize(), side = square(V(A.pole).applyQuaternion(chest), up)
    if (A.chin && A.chin[1] > 0) {   // elbow under the fist, a little out: the way an arm hangs when the hand is held up
      const head = f.rot[id('head')]!, at = b.tip['chin']!.clone().sub(rest('head')).add(V(A.chin[0]).multiplyScalar(L)).applyQuaternion(head).add(f.pos[id('head')]!), now = sh.clone().addScaledVector(up, la).addScaledVector(fore, lb)
      const t = reachFor(sh, now.lerp(at, A.chin[1]), la, lb, side.clone().lerp(new Vector3(m * (A.chin[2] ?? .35), -1, -.1 + ((A.chin[2] ?? .35) - .35) * .5).applyQuaternion(chest).normalize(), A.chin[1]))
      up = t.mid.clone().sub(sh).normalize(); fore = t.end.clone().sub(t.mid).normalize(); side = square(t.side, up)
    }
    if (A.reach && A.reach[1] > 0) {
      const now = sh.clone().addScaledVector(up, la).addScaledVector(fore, lb), t = reachFor(sh, now.lerp(V(A.reach[0]), A.reach[1]), la, lb, side)
      up = t.mid.clone().sub(sh).normalize(); fore = t.end.clone().sub(t.mid).normalize(); side = square(t.side, up)
    }
    // the way the elbow points, carried from the upper arm on to the forearm. (Comparing the two directly turns the forearm half round once an elbow folds past a right angle.)
    const open = up.clone().sub(fore), hinge = open.lengthSq() > .02 && square(open, up).dot(side) > .2 ? square(open, fore) : square(side.clone().applyQuaternion(new Quaternion().setFromUnitVectors(up, fore)), fore)
    put('arm' + s, sh, between(u0, BACK, up, side)); const el = sh.clone().addScaledVector(up, la); const qf = between(w0, BACK, fore, hinge); put('fore' + s, el, qf)
    // the hand: rolled on the forearm, then bent at the wrist. A closed fist hardly bends at all; an open hand on the floor may.
    const shut = cl((A.hand.curl[1][1] - 40) / 45, 0, 1), roll = cl(A.roll, -88, 95) * D, fx = cl(A.flex, lerp(-85, -14, shut), lerp(70, 12, shut)) * D, dv = cl(A.dev, lerp(-22, -8, shut), lerp(32, 12, shut)) * D
    const n = hinge.clone().cross(fore).multiplyScalar(m), palm = n.multiplyScalar(Math.cos(roll)).addScaledVector(hinge, Math.sin(roll)).normalize(), F = fore.clone().multiplyScalar(Math.cos(fx)).addScaledVector(palm, Math.sin(fx)), P = palm.clone().multiplyScalar(Math.cos(fx)).addScaledVector(fore, -Math.sin(fx))
    const little = F.clone().cross(P).multiplyScalar(m); F.multiplyScalar(Math.cos(dv)).addScaledVector(little, Math.sin(dv))
    const R = restHand(b, s, m), qh = between(R.fingers, R.palm, F, P), wrist = el.clone().addScaledVector(fore, lb)
    const rel = qf.clone().invert().multiply(qh), ax = w0.clone().normalize(), tw = new Quaternion(...(ax.clone().multiplyScalar(new Vector3(rel.x, rel.y, rel.z).dot(ax)).toArray() as V3), rel.w).normalize(); if (tw.w < 0) tw.set(-tw.x, -tw.y, -tw.z, -tw.w)
    put('twist' + s, r('twist').clone().sub(r('fore')).applyQuaternion(qf).add(el), qf.clone().multiply(new Quaternion().slerp(tw, .62))); put('hand' + s, wrist, qh)
    fingers(b, f, s, m, A.hand, R)
  })
  SIDES.forEach((s, i) => {
    const G = p.legs[i]!, r = (n: string) => rest(n + s), hip = on('thigh' + s, 'hips'), a = r('thigh').distanceTo(r('shin')), c = r('shin').distanceTo(r('foot')), to = V(G.to).multiplyScalar(L); to.y += r('foot').y
    const t = reachFor(hip, to, a, c, V(G.pole)), u0 = r('shin').clone().sub(r('thigh')), w0 = r('foot').clone().sub(r('shin')), Z = new Vector3(0, 0, 1)
    put('thigh' + s, hip, between(u0, Z, t.mid.clone().sub(hip), t.side)); put('shin' + s, t.mid, between(w0, Z, t.end.clone().sub(t.mid), t.side)); put('foot' + s, t.end, Q(G.foot))
    put('toe' + s, on('toe' + s, 'foot' + s), Q(G.foot).multiply(Q(G.toe)))
  })
}
/** Every finger is folded from flat, side by side with its neighbours, whatever fan the hand was modelled in. The thumb goes round the outside and lies across the first two. */
export function fingers(b: Body, f: Frame, s: 'L' | 'R', m: number, h: Hand, R = restHand(b, s, m)) {
  const id = (n: string) => b.id[n + s]!, r = (n: string) => b.joints[id(n)]!, F = R.fingers.clone().normalize(), palm = R.palm, little = square(R.across.clone().negate(), F), qh = f.rot[id('hand')]!, shut = cl((h.curl[1][1] - 40) / 45, 0, 1)
  const carry = (n: string, by: string) => f.pos[id(n)]!.copy(r(n)).sub(r(by)).applyQuaternion(f.rot[id(by)]!).add(f.pos[id(by)]!)
  const fold = (way: Vector3, a: number) => [way.clone().multiplyScalar(Math.cos(a)).addScaledVector(palm, Math.sin(a)), palm.clone().multiplyScalar(Math.cos(a)).addScaledVector(way, -Math.sin(a))] as const
  for (let k = 2; k <= 5; k++) {
    // a closed hand draws its fingers together, towards the middle one
    const lean = ((k - 3.3) * h.spread - LEAN[k - 2]! * shut) * D, way = F.clone().multiplyScalar(Math.cos(lean)).addScaledVector(little, Math.sin(lean)); let sum = 0, was = 0
    for (let j = 1; j <= 3; j++) {
      const n = `f${k}${j}`, d = j < 3 ? r(`f${k}${j + 1}`).clone().sub(r(n)) : null, flat = d ? Math.atan2(d.dot(palm), d.dot(F)) : was + .2, w0 = square(d ? d.clone().addScaledVector(palm, -d.dot(palm)) : r(`f${k}3`).clone().sub(r(`f${k}2`)), palm), [a0, p0] = fold(w0, flat); was = flat; sum += h.curl[k - 2]![j - 1]! * D
      const [a1, p1] = fold(way, sum); carry(n, j === 1 ? 'hand' : `f${k}${j - 1}`); f.rot[id(n)]!.copy(qh).multiply(between(a0, p0, a1, p1))
    }
  }
  const aim = (a: V3) => F.clone().multiplyScalar(a[0]).addScaledVector(palm, a[1]).addScaledVector(little, a[2]).normalize()
  for (let j = 1; j <= 3; j++) { const n = `f1${j}`, d = (j < 3 ? r(`f1${j + 1}`).clone().sub(r(n)) : r(n).clone().sub(r('f12'))).normalize(); carry(n, j === 1 ? 'hand' : `f1${j - 1}`); f.rot[id(n)]!.copy(qh).multiply(new Quaternion().slerp(new Quaternion().setFromUnitVectors(d, aim(WRAP[j - 1]!)), cl(h.thumb, 0, 1))) }
  // a closed fist is drawn a little larger than it is, from the wrist out
  const k = 1 + FIST * shut, w = f.pos[id('hand')]!; f.big[id('hand')] = k
  for (let i = 1; i <= 5; i++) for (let j = 1; j <= 3; j++) { const n = id(`f${i}${j}`); f.big[n] = k * (i === 1 && j < 3 ? 1 + [.28, .16][j - 1]! * shut : 1); f.pos[n]!.sub(w).multiplyScalar(k).add(w) }
}
const FIST = .13
/** How far each finger leans in to the middle one in a fist, and the way the thumb goes: along the fingers, out of the palm, towards the little finger. */
const LEAN = [-5, 0, 5, 11], WRAP: V3[] = [[.74, .58, -.06], [.76, .52, .28], [-.10, -.02, .99]]
/** Reads the joints back out of a body that was posed another way, so that typed poses and recorded ones can be blended. */
export function readBones(b: Body, f: Frame, grip: [number, number] = [.25, .25]): Bones {
  const id = (n: string) => b.id[n]!, L = legLength(b), rest = (n: string) => b.joints[id(n)]!, mid = rest('thighL').clone().add(rest('thighR')).multiplyScalar(.5), at = f.pos[id('thighL')]!.clone().add(f.pos[id('thighR')]!).multiplyScalar(.5).sub(mid).multiplyScalar(1 / L), inv = f.rot[id('chest')]!.clone().invert()
  const arms = SIDES.map((s, i): Arm => {
    const m = i ? -1 : 1, P = (n: string) => f.pos[id(n + s)]!, up = P('fore').clone().sub(P('arm')).normalize(), fore = P('hand').clone().sub(P('fore')).normalize(), side = square(new Vector3(0, 0, -1).applyQuaternion(f.rot[id('arm' + s)]!), up), bent = up.clone().sub(fore), folded = bent.lengthSq() > .02, hinge = square(folded ? bent : side, fore), pole = folded ? square(bent, up) : side
    const R = restHand(b, s, m), qh = f.rot[id('hand' + s)]!, F = R.fingers.clone().normalize().applyQuaternion(qh), p = R.palm.clone().applyQuaternion(qh), n = hinge.clone().cross(fore).multiplyScalar(m), flat = square(p, fore), little = fore.clone().cross(flat).multiplyScalar(m)
    return { clav: uq(inv.clone().multiply(f.rot[id('clav' + s)]!)), up: un(up.clone().applyQuaternion(inv)), fore: un(fore.clone().applyQuaternion(inv)), pole: un(pole.clone().applyQuaternion(inv)), roll: Math.atan2(flat.dot(hinge), flat.dot(n)) / D, flex: Math.asin(cl(F.dot(flat), -1, 1)) / D, dev: Math.asin(cl(F.dot(little), -1, 1)) / D, hand: gripped(grip[i]!) }
  }) as [Arm, Arm]
  const legs = SIDES.map((s): Leg => { const P = (n: string) => f.pos[id(n + s)]!, foot = f.rot[id('foot' + s)]!, to = P('foot').clone(); to.y -= rest('foot' + s).y; return { to: un(to.multiplyScalar(1 / L)), pole: un(new Vector3(0, 0, 1).applyQuaternion(f.rot[id('thigh' + s)]!)), foot: uq(foot), toe: uq(foot.clone().invert().multiply(f.rot[id('toe' + s)]!)) } }) as [Leg, Leg]
  return { at: un(at), spine: SPINE.map(n => uq(f.rot[id(n)]!)), arms, legs }
}
