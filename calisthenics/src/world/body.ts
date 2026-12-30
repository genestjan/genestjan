/**
 * The player's character: one free human mesh (MakeHuman, CC0) bent into any build and face on the phone itself.
 * Shapes are added up once when the look changes, so moving costs nothing extra. Files come from art/avatar/pack.py.
 */
import { BufferAttribute, BufferGeometry, Matrix4, Quaternion, Vector3 } from 'three'

export interface Look {
  /** 0 is the first body frame, 1 the second */ frame: number
  /** -1 to 1 */ muscle: number; weight: number; height: number
  /** how much of three face types, any amounts */ face: [number, number, number]
  /** -1 to 1 each, by the name of a shape pair in the pack */ sliders: Record<string, number>
  skin: string; hair: string; hairColour: string; eyes: string; brows: string; top: string; trousers: string; trim: string
}
export const LOOK: Look = { frame: 1, muscle: 0, weight: 0, height: 0, face: [1, 1, 1], sliders: { 'eyes-size': .9, 'eyes-open': .5, 'nose-wide': -.7, 'nose-long': -.3, 'jaw-wide': -.5, 'mouth-wide': -.4, 'face-full': -.2 }, skin: '#c98f68', hair: 'fringe', hairColour: '#17131a', eyes: '#c9d3ff', brows: 'eyebrow001', top: '#15161c', trousers: '#20222c', trim: '#ff3a2a' }

type Kind = 'uint8' | 'uint16' | 'int8' | 'int16' | 'float32'
const ARRAYS = { uint8: Uint8Array, uint16: Uint16Array, int8: Int8Array, int16: Int16Array, float32: Float32Array }
export interface Pack { head: any; get(name: string): Uint8Array | Uint16Array | Int8Array | Int16Array | Float32Array; has(name: string): boolean; extra(name: string): any }
export async function readPack(url: string): Promise<Pack> {
  const res = await fetch(url); if (!res.ok) throw new Error(`${url}: ${res.status}`)
  const b = await res.arrayBuffer(), n = new Uint32Array(b, 0, 1)[0]!, head = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n)))
  return { head, has: k => k in head.data, extra: k => head.data[k]?.[3], get: k => { const [t, at, len] = head.data[k] as [Kind, number, number]; return new ARRAYS[t](b, 4 + n + at, len) } }
}

/** Where the pieces of the outfit stand off the body, in metres, by bone. The cloth hangs, so it is widest low on the leg. */
const LOOSE: Record<string, (t: number) => number> = {
  hips: () => .014, spine1: () => .014, spine2: () => .012, chest: () => .01,
  thigh: t => .012 + .018 * t, shin: t => .03 * Math.min(1, (1 - t) * 5) + .004,
}

export class Body {
  pack: Pack; src: Float32Array; pts: Float32Array; nrm: Float32Array
  /** rest position of every bone, then of the tips */ joints: Vector3[] = []
  names: string[]; parent: number[]; id: Record<string, number> = {}; tip: Record<string, Vector3> = {}
  parts: Record<string, BufferGeometry> = {}
  constructor(pack: Pack) {
    this.pack = pack; this.src = pack.get('base') as Float32Array; this.pts = new Float32Array(this.src.length); this.nrm = new Float32Array(this.src.length)
    this.names = pack.head.bones.map((b: [string, number]) => b[0]); this.parent = pack.head.bones.map((b: [string, number]) => b[1]); this.names.forEach((n, i) => { this.id[n] = i })
    for (const p of ['body', 'pants', 'top']) this.parts[p] = this.skinned(p)
    for (const p of ['eyes', 'lashes', 'brows/eyebrow001', 'brows/eyebrow010']) this.parts[p] = this.fitted(pack, p)
  }
  private skinned(name: string) {
    const g = new BufferGeometry(), k = this.pack, n = k.get(`${name}.src`).length
    g.setAttribute('position', new BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('normal', new BufferAttribute(new Float32Array(n * 3), 3))
    g.setAttribute('uv', new BufferAttribute(k.get(`${name}.uv`), 2, true)); g.setAttribute('skinIndex', new BufferAttribute(k.get(`${name}.bone`), 4)); g.setAttribute('skinWeight', new BufferAttribute(k.get(`${name}.weight`), 4, true))
    g.setAttribute('zone', new BufferAttribute(k.get(`${name}.zone`), 1)); g.setAttribute('zk', new BufferAttribute(k.get(`${name}.zk`), 1, true)); g.setAttribute('edge', new BufferAttribute(k.get(`${name}.edge`), 1, true)); g.setAttribute('mark', new BufferAttribute(k.get(`${name}.mark`), 1, true)); g.setIndex(new BufferAttribute(k.get(`${name}.tri`), 1)); return g
  }
  /** Hair, brows, lashes and eyes ride on the head. */
  fitted(k: Pack, name: string) {
    const g = new BufferGeometry(), n = k.get(`${name}.ref`).length / 3, head = this.id['head']!, si = new Uint8Array(n * 4), sw = new Uint8Array(n * 4)
    for (let i = 0; i < n; i++) { si[i * 4] = head; sw[i * 4] = 255 }
    g.setAttribute('position', new BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('normal', new BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('uv', new BufferAttribute(k.get(`${name}.uv`), 2, true))
    g.setAttribute('skinIndex', new BufferAttribute(si, 4)); g.setAttribute('skinWeight', new BufferAttribute(sw, 4, true)); g.setAttribute('zone', new BufferAttribute(new Uint8Array(n), 1)); g.setAttribute('zk', new BufferAttribute(new Uint8Array(n), 1, true)); g.setAttribute('edge', new BufferAttribute(new Int8Array(n).fill(127), 1, true)); g.setAttribute('mark', new BufferAttribute(new Uint8Array(n), 1, true)); g.setIndex(new BufferAttribute(k.get(`${name}.tri`), 1))
    g.userData = { pack: k, name }; return g
  }
  /** Adds one shape to the points. */
  private add(name: string, w: number) {
    const k = this.pack; if (!w || !k.has(`s:${name}`)) return
    const d = k.get(`s:${name}`), r = k.get(`r:${name}`), s = w * (k.extra(`s:${name}`).k as number), p = this.pts; let at = 0
    for (let i = 0; i < r.length; i += 2) { const from = r[i]! * 3, n = r[i + 1]! * 3; for (let j = 0; j < n; j++) p[from + j]! += d[at + j]! * s; at += n }
  }
  shape(look: Look) {
    this.pts.set(this.src)
    const face = look.face, sum = face[0] + face[1] + face[2] || 1
    for (const [g, k] of [['m', look.frame], ['f', 1 - look.frame]] as const) {
      const a = Math.min(1, Math.abs(look.muscle)), b = Math.min(1, Math.abs(look.weight)), m = look.muscle > 0 ? 'strong' : 'soft', w = look.weight > 0 ? 'heavy' : 'thin'
      this.add(`${g}-${m}`, k * a * (1 - b)); this.add(`${g}-${w}`, k * (1 - a) * b); this.add(`${g}-${m}${w}`, k * a * b)
      this.add(`${g}-face-a`, k * face[0] / sum); this.add(`${g}-face-b`, k * face[1] / sum); this.add(`${g}-face-c`, k * face[2] / sum)
      this.add(`${g}-${look.height > 0 ? 'tall' : 'short'}`, k * Math.abs(look.height)); this.add(`${g}-ideal`, k * .6)
    }
    for (const [n, v] of Object.entries(look.sliders)) if (n.startsWith('head-')) this.add(n, Math.max(0, v)); else this.add(`${n}${v < 0 ? '-' : '+'}`, Math.abs(v))
    this.joint(); this.smooth(); for (const p of ['body', 'pants', 'top']) this.fill(p); for (const p in this.parts) if (this.parts[p]!.userData['pack']) this.fit(this.parts[p]!)
  }
  private joint() {
    const ids = this.pack.get('joints'), n = this.pack.get('jointn'), all: Vector3[] = []; let at = 0
    for (const c of n) { const v = new Vector3(); for (let i = 0; i < c; i++) { const s = ids[at++]! * 3; v.x += this.pts[s]!; v.y += this.pts[s + 1]!; v.z += this.pts[s + 2]! } all.push(v.multiplyScalar(1 / c)) }
    const tips = this.pack.head.tips as string[], ground = all[this.names.length + tips.indexOf('ground')]!.y
    for (let i = 1; i < this.pts.length; i += 3) this.pts[i]! -= ground
    for (const v of all) v.y -= ground
    this.joints = all.slice(0, this.names.length); tips.forEach((t, i) => { this.tip[t] = all[this.names.length + i]! })
  }
  private smooth() {
    const p = this.pts, n = this.nrm; n.fill(0)
    for (const part of ['body', 'pants', 'top']) {
      const s = this.pack.get(`${part}.src`), t = this.pack.get(`${part}.tri`)
      for (let i = 0; i < t.length; i += 3) {
        const a = s[t[i]!]! * 3, b = s[t[i + 1]!]! * 3, c = s[t[i + 2]!]! * 3
        const ux = p[b]! - p[a]!, uy = p[b + 1]! - p[a + 1]!, uz = p[b + 2]! - p[a + 2]!, vx = p[c]! - p[a]!, vy = p[c + 1]! - p[a + 1]!, vz = p[c + 2]! - p[a + 2]!
        const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx
        for (const k of [a, b, c]) { n[k]! += x; n[k + 1]! += y; n[k + 2]! += z }
      }
    }
    for (let i = 0; i < n.length; i += 3) { const l = Math.hypot(n[i]!, n[i + 1]!, n[i + 2]!) || 1; n[i]! /= l; n[i + 1]! /= l; n[i + 2]! /= l }
  }
  private fill(name: string) {
    const g = this.parts[name]!, s = this.pack.get(`${name}.src`), pos = g.getAttribute('position'), nor = g.getAttribute('normal'), P = pos.array as Float32Array, N = nor.array as Float32Array, si = g.getAttribute('skinIndex').array, cloth = name !== 'body'
    for (let i = 0; i < s.length; i++) {
      const k = s[i]! * 3; let off = 0
      if (cloth) {
        const b = this.names[si[i * 4]!]!, limb = b.replace(/[LR]$/, ''), f = LOOSE[limb] ?? LOOSE['hips']!; let t = 0
        if (limb === 'thigh' || limb === 'shin') { const a = this.joints[this.id[b]!]!, z = this.joints[this.id[`${limb === 'thigh' ? 'shin' : 'foot'}${b.slice(-1)}`]!]!; t = Math.max(0, Math.min(1, (a.y - this.pts[k + 1]!) / (a.y - z.y))) }
        off = f(t)
      }
      for (let j = 0; j < 3; j++) { P[i * 3 + j] = this.pts[k + j]! + this.nrm[k + j]! * off; N[i * 3 + j] = this.nrm[k + j]! }
    }
    pos.needsUpdate = nor.needsUpdate = true; g.computeBoundingSphere()
  }
  /** Puts a fitted part back on the head it now has. */
  fit(g: BufferGeometry) {
    const { pack: k, name } = g.userData as { pack: Pack; name: string }, ref = k.get(`${name}.ref`), bary = k.get(`${name}.bary`), off = k.get(`${name}.off`), sc = k.extra(`${name}.uv`).scale as [number, number, number][]
    const p = this.pts, size = sc.map(([a, b, d], j) => d ? Math.abs(p[a * 3 + j]! - p[b * 3 + j]!) / d * .1 : .1), pos = g.getAttribute('position'), P = pos.array as Float32Array, N = g.getAttribute('normal').array as Float32Array
    const c = this.joints[this.id['head']!]!.clone().lerp(this.tip['headTop']!, .45)
    for (let i = 0; i < ref.length; i += 3) {
      for (let j = 0; j < 3; j++) P[i + j] = p[ref[i]! * 3 + j]! * bary[i]! + p[ref[i + 1]! * 3 + j]! * bary[i + 1]! + p[ref[i + 2]! * 3 + j]! * bary[i + 2]! + off[i + j]! * size[j]!
      const x = P[i]! - c.x, y = P[i + 1]! - c.y, z = P[i + 2]! - c.z, l = Math.hypot(x, y, z) || 1; N[i] = x / l; N[i + 1] = y / l; N[i + 2] = z / l
    }
    pos.needsUpdate = g.getAttribute('normal').needsUpdate = true; g.computeBoundingSphere()
  }
  /** Lengths the poses are written in, so one pose fits every body. */
  get size() {
    const j = (n: string) => this.joints[this.id[n]!]!, d = (a: string, b: string) => j(a).distanceTo(j(b))
    return { arm: d('armL', 'foreL') + d('foreL', 'handL'), upper: d('armL', 'foreL'), fore: d('foreL', 'handL'), leg: d('thighL', 'shinL') + d('shinL', 'footL'), thigh: d('thighL', 'shinL'), shin: d('shinL', 'footL'), torso: j('neck').y - j('hips').y, shoulder: Math.abs(j('armL').x), hip: Math.abs(j('thighL').x), ankle: j('footL').y, height: this.tip['headTop']!.y }
  }
}

/** World place and turn of every bone. Filled by a pose, read by the skin. */
export class Frame {
  pos: Vector3[]; rot: Quaternion[]
  constructor(n: number) { this.pos = Array.from({ length: n }, () => new Vector3()); this.rot = Array.from({ length: n }, () => new Quaternion()) }
  matrix(i: number, rest: Vector3, out: Matrix4) { return out.compose(this.pos[i]!, this.rot[i]!, ONE).multiply(SHIFT.makeTranslation(-rest.x, -rest.y, -rest.z)) }
}
const ONE = new Vector3(1, 1, 1), SHIFT = new Matrix4()
