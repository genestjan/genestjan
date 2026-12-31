/**
 * Poses in plain terms: how the hips lie, how the back bends, where hands and feet go. Works out every bone from that,
 * for any body, so one description moves every player's own character.
 * World: metres, Y up, the figure faces +Z, its left is +X. Angles in degrees.
 */
import { Matrix4, Quaternion, Vector3 } from 'three'
import { Frame, type Body } from './body.ts'
import { type Bones, readBones, setBones } from './bones.ts'

export type V3 = [number, number, number]
export interface Limb {
  /** where the wrist or ankle goes, in the world */ to?: V3
  /** or: direction from shoulder to wrist (hip to ankle) in the body's own frame, with how far it is bent */ dir?: V3; bend?: number; /** `to` is counted from the base of the skull, in world directions: a guard that fits any body */ byHead?: number; /** `dir` and `pole` are in the world instead */ world?: number
  /** which way the elbow or knee points; world frame with `to`, body frame with `dir` */ pole?: V3
  /** hand: where the fingers point and where the palm faces, world frame. Left out: straight on from the forearm */ fingers?: V3; palm?: V3
  /** foot: 0 is at a right angle to the shin, 90 is a pointed toe. `flat` keeps the sole on the floor, turned out by `turn` */ foot?: number; flat?: number; turn?: number; toes?: number
  /** hand: 0 open and flat, 1 closed */ grip?: number
  /** shoulder blade: up and forward, metres */ blade?: [number, number]
}
export interface Pose {
  /** lean forward (90 is face down), turn left, tip left */ hips?: V3
  /** bend forward, bend left, turn left; spread over the whole back */ back?: V3; neck?: V3
  at?: V3
  /** how far the straighter knee is bent, for somebody on their feet. It sets the height of the hips on any length of leg, and hands and hips move together */ knee?: number | undefined
  /** part of the way from one pose to another. Each is worked out for this body first, so nothing jumps */ blend?: [Pose, Pose, number]; /** the chest rising and falling, -1 to 1 */ breath?: number
  /** or: put this bone at this place. Several are averaged. */ pin?: Partial<Record<string, V3>>
  arms?: Limb | [Limb, Limb]; legs?: Limb | [Limb, Limb]
  /** or: every joint given. Recorded movement, and any blend of it, comes this way; nothing else is read then */ bones?: Bones
}

const D = Math.PI / 180, X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0), Z = new Vector3(0, 0, 1)
const v = (a: V3) => new Vector3(...a), q3 = (p: V3) => new Quaternion().setFromAxisAngle(Y, p[1] * D).multiply(new Quaternion().setFromAxisAngle(X, p[0] * D)).multiply(new Quaternion().setFromAxisAngle(Z, -p[2] * D))
const basis = (along: Vector3, side: Vector3) => { const a = along.clone().normalize(), b = side.clone().addScaledVector(a, -side.dot(a)).normalize(); return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(a, b, a.clone().cross(b))) }
/** The turn that takes one pair of directions to another. */
const between = (a0: Vector3, s0: Vector3, a1: Vector3, s1: Vector3) => basis(a1, s1).multiply(basis(a0, s0).invert())

/** Mixes two poses. Numbers move, words switch half way. */
export function mix<T>(a: T, b: T, k: number): T {
  if (typeof a === 'number' && typeof b === 'number') return (a + (b - a) * k) as T
  if (Array.isArray(a) && Array.isArray(b)) return a.map((x, i) => mix(x, b[i], k)) as T
  if (a && b && typeof a === 'object' && typeof b === 'object') { const o: Record<string, unknown> = {}; for (const n of new Set([...Object.keys(a), ...Object.keys(b)])) { const x = (a as any)[n], y = (b as any)[n]; o[n] = x === undefined ? y : y === undefined ? x : mix(x, y, k) } return o as T }
  return k < .5 ? a : b
}

export class Rig {
  body: Body; private probe?: Frame
  constructor(body: Body) { this.body = body }
  private known = new WeakMap<Pose, Pose>(); private size = 0
  /** A blend and a breath become one plain pose. */
  plain(p: Pose): Pose {
    if (!p.blend && p.breath === undefined) return p
    const tall = this.body.joints[this.body.id['neck']!]!.y; if (tall !== this.size) { this.size = tall; this.known = new WeakMap() }
    const once = (q: Pose): Pose => { if (q.blend || q.breath !== undefined) return this.plain(q); let o = this.known.get(q); if (!o) { o = this.settle(q); this.known.set(q, o) } return o }
    const { blend, breath: b = 0, ...own } = p, q: Pose = blend ? mix(once(blend[0]), once(blend[1]), blend[2]) : this.settle(own), at = q.at ?? [0, this.body.joints[this.body.id['hips']!]!.y, 0]
    // the ribs lift and the hands ride on them; the feet stay where they are
    const up = (l: Limb): Limb => (l.to && l.to[1] > .35 ? { ...l, to: [l.to[0], l.to[1] + b * .010, l.to[2]] } : l), arms = q.arms && (Array.isArray(q.arms) ? q.arms.map(up) as [Limb, Limb] : up(q.arms))
    return { ...q, at: [at[0], at[1] + b * .006, at[2]], back: [(q.back?.[0] ?? 0) - b * 1.6, q.back?.[1] ?? 0, q.back?.[2] ?? 0], ...(arms ? { arms } : {}) }
  }
  /** Any pose as joints. */
  bones(p: Pose): Bones {
    if (p.bones) return p.bones; const f = new Frame(this.body.names.length), a = Array.isArray(p.arms) ? p.arms : [p.arms, p.arms]; this.solve(p, f)
    return readBones(this.body, f, [a[0]?.grip ?? .25, a[1]?.grip ?? .25])
  }
  /** The same pose with everything that depends on the body worked out, so that two poses can be mixed without a jump. */
  settle(p: Pose): Pose {
    const limbs = Array.isArray(p.arms) ? p.arms : p.arms ? [p.arms, p.arms] : []
    if (p.knee === undefined && !limbs.some(l => l.byHead)) return p
    const f = this.probe ??= new Frame(this.body.names.length); this.solve(p, f); const at = f.pos[this.body.id['hips']!]!, head = f.pos[this.body.id['head']!]!, dy = p.knee === undefined ? 0 : at.y - (p.at?.[1] ?? this.body.joints[this.body.id['hips']!]!.y)
    const { knee: _, ...rest } = p, one = !Array.isArray(p.arms), arms = limbs.map((l, i): Limb => { if (!l.to) return l; const { byHead, ...o } = l, m = one && i ? -1 : 1, to: V3 = [l.to[0] * m, l.to[1], l.to[2]], turn = (a?: V3): V3 | undefined => a && [a[0] * m, a[1], a[2]]; return { ...o, ...(l.pole ? { pole: turn(l.pole)! } : {}), ...(l.fingers ? { fingers: turn(l.fingers)! } : {}), ...(l.palm ? { palm: turn(l.palm)! } : {}), to: byHead ? [head.x + to[0], head.y + to[1], head.z + to[2]] : [to[0], to[1] + dy, to[2]] } })
    return { ...rest, at: [at.x, at.y, at.z], ...(limbs.length && (one ? limbs[0]!.to : true) ? { arms: arms as [Limb, Limb] } : p.arms ? { arms: p.arms } : {}) }
  }
  solve(asked: Pose, f: Frame) {
    const p = this.plain(asked); if (p.bones) { setBones(this.body, p.bones, f); return }
    const b = this.body, J = b.joints, id = (n: string) => b.id[n]!, rest = (n: string) => J[id(n)]!
    const set = (n: string, pos: Vector3, rot: Quaternion) => { f.pos[id(n)]!.copy(pos); f.rot[id(n)]!.copy(rot) }
    /** a bone carried by its parent */ const follow = (n: string, by: string, turn?: Quaternion) => { const r = f.rot[id(by)]!; f.pos[id(n)]!.copy(rest(n)).sub(rest(by)).applyQuaternion(r).add(f.pos[id(by)]!); f.rot[id(n)]!.copy(r); if (turn) f.rot[id(n)]!.multiply(turn) }
    const hips = q3(p.hips ?? [0, 0, 0]), back = p.back ?? [0, 0, 0], neck = p.neck ?? [0, 0, 0], /* back and neck are written bend, tip, turn; the hips are bend, turn, tip */ part = (a: V3, k: number) => q3([a[0] * k, a[2] * k, a[1] * k])
    const trunk = () => { follow('spine1', 'hips', part(back, .3)); follow('spine2', 'spine1', part(back, .4)); follow('chest', 'spine2', part(back, .3)); follow('neck', 'chest', part(neck, .5)); follow('head', 'neck', part(neck, .5)) }
    const arms: Limb[] = Array.isArray(p.arms) ? [...p.arms] : [p.arms ?? {}, p.arms ?? {}], legs = Array.isArray(p.legs) ? p.legs : [p.legs ?? {}, p.legs ?? {}], one = { arms: !Array.isArray(p.arms), legs: !Array.isArray(p.legs) }
    const flip = (a: V3 | undefined, m: number): V3 | undefined => a && [a[0] * m, a[1], a[2]]
    const place = (at: Vector3) => {
      set('hips', at, hips); trunk()
      for (const s of ['L', 'R'] as const) {
        const m = s === 'L' ? 1 : -1, A0 = arms[s === 'L' ? 0 : 1]!, hd = f.pos[id('head')]!, k0 = one.arms ? m : 1, A = A0.byHead && A0.to ? { ...A0, to: [hd.x * k0 + A0.to[0], hd.y + A0.to[1], hd.z + A0.to[2]] as V3 } : A0, L = legs[s === 'L' ? 0 : 1]!, ma = one.arms ? m : 1, ml = one.legs ? m : 1
        this.arm(s, A, ma, m, f, flip); this.leg(s, L, ml, m, f, flip)
      }
    }
    const at = p.at ? v(p.at) : new Vector3(0, rest('hips').y, 0)
    if (p.knee !== undefined) {
      const la = rest('thighL').distanceTo(rest('shinL')), lb = rest('shinL').distanceTo(rest('footL')), len = Math.sqrt(la * la + lb * lb + 2 * la * lb * Math.cos(p.knee * D)), was = at.y; let y = 9
      for (const s of ['L', 'R'] as const) { const i = s === 'L' ? 0 : 1, to = legs[i]!.to; if (!to) continue; const t = v(flip(to, one.legs && i ? -1 : 1)!), h = rest(`thigh${s}`).clone().sub(rest('hips')).applyQuaternion(hips), flat = Math.hypot(at.x + h.x - t.x, at.z + h.z - t.z); y = Math.min(y, t.y - h.y + Math.sqrt(Math.max(.01, len * len - flat * flat))) }
      if (y < 9) { at.y = y; for (const A of [0, 1]) if (arms[A]!.to && !arms[A]!.byHead) arms[A] = { ...arms[A]!, to: [arms[A]!.to![0], arms[A]!.to![1] + y - was, arms[A]!.to![2]] } }
    }
    place(at)
    if (p.pin) for (let n = 0; n < 3; n++) { const d = new Vector3(); let c = 0; for (const [k, to] of Object.entries(p.pin)) { d.add(v(to!).sub(f.pos[id(k)]!)); c++ } at.addScaledVector(d, 1 / c); place(at) }
  }
  /** Two bones and a target: where the middle joint goes. */
  private bend(from: Vector3, to: Vector3, a: number, b: number, pole: Vector3) {
    const d = to.clone().sub(from), len = Math.min(d.length(), (a + b) * .9995), dir = d.normalize(), x = (a * a - b * b + len * len) / (2 * len), h = Math.sqrt(Math.max(0, a * a - x * x))
    const side = pole.clone().addScaledVector(dir, -pole.dot(dir)); if (side.lengthSq() < 1e-6) side.set(0, 0, 1).addScaledVector(dir, -dir.z); side.normalize()
    return { mid: from.clone().addScaledVector(dir, x).addScaledVector(side, h), end: from.clone().addScaledVector(dir, len), side }
  }
  private arm(s: 'L' | 'R', A: Limb, ma: number, m: number, f: Frame, flip: (a: V3 | undefined, m: number) => V3 | undefined) {
    const b = this.body, id = (n: string) => b.id[n + s]!, r = (n: string) => b.joints[id(n)]!, chest = b.id['chest']!, cr = f.rot[chest]!, cp = f.pos[chest]!, rc = b.joints[chest]!
    const world = (p: Vector3) => p.clone().sub(rc).applyQuaternion(cr).add(cp), clav = world(r('clav')), la = r('arm').distanceTo(r('fore')), lb = r('fore').distanceTo(r('hand'))
    // Where the arm points decides how far the shoulder blade lifts.
    let reach: Vector3
    if (A.to) reach = v(flip(A.to, ma)!).sub(world(r('arm'))).normalize(); else reach = v(flip(A.dir ?? [.25, -1, .05], ma)!).normalize(); if (!A.to && !A.world) reach.applyQuaternion(cr)
    const own = reach.clone().applyQuaternion(cr.clone().invert()), up = Math.max(0, own.y + .35) * .062 + (A.blade?.[0] ?? 0), fwd = Math.max(0, own.z) * .02 + (A.blade?.[1] ?? 0), rest = r('arm').clone().sub(r('clav')), moved = rest.clone().add(new Vector3(-m * Math.max(0, own.y) * .03, up, fwd)).setLength(rest.length())
    const cq = cr.clone().multiply(new Quaternion().setFromUnitVectors(rest.clone().normalize(), moved.clone().normalize())), sh = moved.applyQuaternion(cr).add(clav)
    f.pos[id('clav')]!.copy(clav); f.rot[id('clav')]!.copy(cq)
    let pole: Vector3, to: Vector3
    if (A.to) { to = v(flip(A.to, ma)!); pole = v(flip(A.pole ?? [.5, -.3, -1], ma)!) }
    else { const c = (180 - (A.bend ?? 8)) * D, len = Math.sqrt(la * la + lb * lb - 2 * la * lb * Math.cos(c)); to = sh.clone().addScaledVector(reach, len); pole = v(flip(A.pole ?? [.3, -.2, -1], ma)!); if (!A.world) pole.applyQuaternion(cr) }
    const { mid, end, side } = this.bend(sh, to, la, lb, pole), u0 = r('fore').clone().sub(r('arm')), w0 = r('hand').clone().sub(r('fore')), back = new Vector3(0, 0, -1)
    const qa = between(u0, back, mid.clone().sub(sh), side), qf = between(w0, back, end.clone().sub(mid), side)
    f.pos[id('arm')]!.copy(sh); f.rot[id('arm')]!.copy(qa); f.pos[id('fore')]!.copy(mid); f.rot[id('fore')]!.copy(qf)
    // Hand: fingers along the bone to the middle finger, palm across the knuckles.
    const h = r('hand'), fingers = r('f31').clone().sub(h), across = r('f21').clone().sub(r('f51')), palm = across.clone().cross(fingers).multiplyScalar(-m).normalize()
    let qh = qf.clone()
    if (A.fingers || A.palm) { const F = A.fingers ? v(flip(A.fingers, ma)!) : fingers.clone().applyQuaternion(qf), P = A.palm ? v(flip(A.palm, ma)!) : palm.clone().applyQuaternion(qf); qh = between(fingers, palm, F, P) }
    // The forearm turns half of the way the hand turns.
    const rel = qf.clone().invert().multiply(qh), ax = w0.clone().normalize(), tw = new Quaternion(...ax.clone().multiplyScalar(new Vector3(rel.x, rel.y, rel.z).dot(ax)).toArray() as V3, rel.w).normalize(); if (tw.w < 0) tw.set(-tw.x, -tw.y, -tw.z, -tw.w)
    f.pos[id('twist')]!.copy(r('twist')).sub(r('fore')).applyQuaternion(qf).add(mid); f.rot[id('twist')]!.copy(qf).multiply(new Quaternion().slerp(tw, .6)); f.pos[id('hand')]!.copy(end); f.rot[id('hand')]!.copy(qh)
    const g = A.grip ?? .25, hinge = palm.clone().cross(fingers).normalize()
    const little = across.clone().negate().normalize(), F = fingers.clone().normalize(), aim = (a: number, b: number, c: number) => F.clone().multiplyScalar(a).addScaledVector(palm, b).addScaledVector(little, c).normalize()
    // The thumb has its own way round: in under the hand, then across the curled fingers.
    const wrap = [aim(.80, .46, .22), aim(.42, .22, .86), aim(-.10, -.06, 1)]
    for (let k = 1; k <= 5; k++) for (let j = 1; j <= 3; j++) {
      const n = `f${k}${j}`, p = j === 1 ? 'hand' : `f${k}${j - 1}`, pr = f.rot[id(p)]!; f.pos[id(n)]!.copy(r(n)).sub(r(p)).applyQuaternion(pr).add(f.pos[id(p)]!)
      if (k === 1) { const d = (j < 3 ? r(`f1${j + 1}`).clone().sub(r(n)) : r(n).clone().sub(r('f12'))).normalize(); f.rot[id(n)]!.copy(qh).multiply(new Quaternion().slerp(new Quaternion().setFromUnitVectors(d, wrap[j - 1]!), Math.max(0, (g - .2) / .8))); continue }
      const a = g * [80, 98, 62][j - 1]!; f.rot[id(n)]!.copy(pr).multiply(new Quaternion().setFromAxisAngle(hinge, -a * D))
    }
  }
  private leg(s: 'L' | 'R', L: Limb, ml: number, m: number, f: Frame, flip: (a: V3 | undefined, m: number) => V3 | undefined) {
    const b = this.body, id = (n: string) => b.id[n + s]!, r = (n: string) => b.joints[id(n)]!, H = b.id['hips']!, hr = f.rot[H]!, hip = r('thigh').clone().sub(b.joints[H]!).applyQuaternion(hr).add(f.pos[H]!), la = r('thigh').distanceTo(r('shin')), lb = r('shin').distanceTo(r('foot'))
    let to: Vector3, pole: Vector3
    if (L.to) { to = v(flip(L.to, ml)!); pole = v(flip(L.pole ?? [.15, 0, 1], ml)!) }
    else { const c = (180 - (L.bend ?? 2)) * D, len = Math.sqrt(la * la + lb * lb - 2 * la * lb * Math.cos(c)); to = hip.clone().addScaledVector(v(flip(L.dir ?? [.05, -1, 0], ml)!).normalize().applyQuaternion(hr), len); pole = v(flip(L.pole ?? [.05, 0, 1], ml)!).applyQuaternion(hr) }
    const { mid, end, side } = this.bend(hip, to, la, lb, pole), u0 = r('shin').clone().sub(r('thigh')), w0 = r('foot').clone().sub(r('shin'))
    const qt = between(u0, Z, mid.clone().sub(hip), side), qs = between(w0, Z, end.clone().sub(mid), side)
    f.pos[id('thigh')]!.copy(hip); f.rot[id('thigh')]!.copy(qt); f.pos[id('shin')]!.copy(mid); f.rot[id('shin')]!.copy(qs); f.pos[id('foot')]!.copy(end)
    const toe = r('toe').clone().sub(r('foot')), fr = f.rot[id('foot')]!
    if (L.flat !== undefined) { const t = (L.turn ?? 8) * D * m; fr.setFromAxisAngle(Y, t).multiply(new Quaternion().setFromAxisAngle(X, L.flat * D)) }
    else { // measured from the shin: rest is close to a right angle already
      fr.copy(qs).multiply(new Quaternion().setFromAxisAngle(X, (L.foot ?? 0) * D)) }
    f.pos[id('toe')]!.copy(toe.applyQuaternion(fr)).add(end); f.rot[id('toe')]!.copy(fr).multiply(new Quaternion().setFromAxisAngle(X, -(L.toes ?? 0) * D))
  }
}
