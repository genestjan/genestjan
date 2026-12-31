/**
 * The player's character: one free human mesh (MakeHuman, CC0) bent into any build and face on the phone itself.
 * Shapes are added up once when the look changes, so moving costs nothing extra. Files come from art/avatar/pack.py.
 */
import type { Look } from '../contract.ts'
import { BufferAttribute, BufferGeometry, Matrix4, Quaternion, Vector3 } from 'three'

export type { Look }
export { LOOK } from '../look.ts'

const ease = (t: number) => { const x = Math.max(0, Math.min(1, t)); return x * x * (3 - 2 * x) }
type Kind = 'uint8' | 'uint16' | 'int8' | 'int16' | 'float32'
const ARRAYS = { uint8: Uint8Array, uint16: Uint16Array, int8: Int8Array, int16: Int16Array, float32: Float32Array }
export interface Pack { head: any; get(name: string): Uint8Array | Uint16Array | Int8Array | Int16Array | Float32Array; has(name: string): boolean; extra(name: string): any }
const packs = new Map<string, Promise<Pack>>()
/** The hero and the Keepers are bent from the same file, so it is fetched once. */
export const readPack = (url: string): Promise<Pack> => { const p = packs.get(url) ?? fetchPack(url); packs.set(url, p); p.catch(() => packs.delete(url)); return p }
async function fetchPack(url: string): Promise<Pack> {
  const res = await fetch(url); if (!res.ok) throw new Error(`${url}: ${res.status}`)
  return openPack(await res.arrayBuffer())
}
export function openPack(b: ArrayBuffer): Pack {
  const n = new Uint32Array(b, 0, 1)[0]!, head = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n)))
  return { head, has: k => k in head.data, extra: k => head.data[k]?.[3], get: k => { const [t, at, len] = head.data[k] as [Kind, number, number]; return new ARRAYS[t](b, 4 + n + at, len) } }
}

/** Where the pieces of the outfit stand off the body, in metres, by bone. The cloth hangs, so it is widest low on the leg. */
const LOOSE: Record<string, (t: number) => number> = {
  hips: () => .014, spine1: () => .014, spine2: () => .012, chest: () => .01,
  thigh: t => .012 + .018 * t, shin: t => .03 * Math.min(1, (1 - t) * 5) + .004,
}

const JAW = [[.2, 1.06], [.33, 1.02], [.5, .93], [.62, .80], [.72, .66], [.82, .49], [.90, .35], [.96, .25], [1.02, .19], [1.35, .19]]

export class Body {
  pack: Pack; src: Float32Array; pts: Float32Array; nrm: Float32Array; soft: Float32Array
  /** rest position of every bone, then of the tips */ joints: Vector3[] = []
  names: string[]; parent: number[]; id: Record<string, number> = {}; tip: Record<string, Vector3> = {}
  parts: Record<string, BufferGeometry> = {}
  /** for creatures: moves any point before the bones are measured; gets shoulder and neck height */ mould?: (p: Vector3, shoulder: Vector3, neck: Vector3) => void
  constructor(pack: Pack) {
    this.pack = pack; this.src = pack.get('base') as Float32Array; const all = this.src.length + pack.get('extra.n').length * 3; this.pts = new Float32Array(all); this.nrm = new Float32Array(all); this.soft = new Float32Array(all)
    this.names = pack.head.bones.map((b: [string, number]) => b[0]); this.parent = pack.head.bones.map((b: [string, number]) => b[1]); this.names.forEach((n, i) => { this.id[n] = i })
    for (const p of ['body', 'pants', 'top']) this.parts[p] = this.skinned(p)
    const h = this.headShare(), s = pack.get('body.src'); this.parts['body']!.setAttribute('onhead', new BufferAttribute(Float32Array.from(s, i => h[i]!), 1))
  }
  private skinned(name: string) {
    const g = new BufferGeometry(), k = this.pack, n = k.get(`${name}.src`).length
    g.setAttribute('position', new BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('normal', new BufferAttribute(new Float32Array(n * 3), 3))
    g.setAttribute('uv', new BufferAttribute(k.get(`${name}.uv`), 2, true)); g.setAttribute('skinIndex', new BufferAttribute(k.get(`${name}.bone`), 4)); g.setAttribute('skinWeight', new BufferAttribute(k.get(`${name}.weight`), 4, true))
    g.setAttribute('zone', new BufferAttribute(k.get(`${name}.zone`), 1)); g.setAttribute('zk', new BufferAttribute(k.get(`${name}.zk`), 1, true)); g.setAttribute('edge', new BufferAttribute(k.get(`${name}.edge`), 1, true)); g.setAttribute('mark', new BufferAttribute(k.get(`${name}.mark`), 1, true)); g.setAttribute('draw', new BufferAttribute(new Float32Array(n * 3), 3)); g.setIndex(new BufferAttribute(k.get(`${name}.tri`), 1)); return g
  }
  /** Hair rides on the head. */
  fitted(k: Pack, name: string) {
    const g = new BufferGeometry(), n = k.get(`${name}.ref`).length / 3, head = this.id['head']!, si = new Uint8Array(n * 4), sw = new Uint8Array(n * 4)
    for (let i = 0; i < n; i++) { si[i * 4] = head; sw[i * 4] = 255 }
    g.setAttribute('position', new BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('normal', new BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('uv', new BufferAttribute(k.get(`${name}.uv`), 2, true))
    g.setAttribute('skinIndex', new BufferAttribute(si, 4)); g.setAttribute('skinWeight', new BufferAttribute(sw, 4, true)); g.setAttribute('zone', new BufferAttribute(new Uint8Array(n), 1)); g.setAttribute('zk', new BufferAttribute(new Uint8Array(n), 1, true)); g.setAttribute('edge', new BufferAttribute(new Int8Array(n).fill(127), 1, true)); g.setAttribute('mark', new BufferAttribute(new Uint8Array(n), 1, true)); g.setAttribute('draw', new BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('solid', new BufferAttribute(new Float32Array(n * 3), 3)); g.setIndex(new BufferAttribute(k.get(`${name}.tri`), 1))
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
    if (this.mould) { this.joint(); const v = new Vector3(), a = this.joints[this.id['armL']!]!.clone(), k = this.joints[this.id['neck']!]!.clone(); for (let i = 0; i < this.src.length; i += 3) { v.fromArray(this.pts, i); this.mould(v, a, k); v.toArray(this.pts, i) } } else this.bigHead(1.09)
    this.joint(); this.patch(); this.smooth(); for (const p of ['body', 'pants', 'top']) this.fill(p); for (const p in this.parts) if (this.parts[p]!.userData['pack']) this.fit(this.parts[p]!)
  }
  /** Drawings have larger heads than people. Grows everything above the neck about the top of the spine. */
  private bigHead(k: number) {
    const ids = this.pack.get('joints'), n = this.pack.get('jointn'), h = this.id['head']!, c = new Vector3(); let at = 0
    for (let i = 0; i < h; i++) at += n[i]!
    for (let i = 0; i < n[h]!; i++) { const s = ids[at + i]! * 3; c.x += this.pts[s]!; c.y += this.pts[s + 1]!; c.z += this.pts[s + 2]! } c.multiplyScalar(1 / n[h]!)
    for (let i = 0; i < this.src.length; i += 3) { const y = this.pts[i + 1]! - c.y, x = this.pts[i]!, z = this.pts[i + 2]! - c.z, t = ease((y + z * .8 + .035) / .06) * (Math.abs(x) < .14 ? 1 : 0); if (t > 0) { const f = 1 + (k - 1) * t; this.pts[i] = x * f; this.pts[i + 1] = c.y + y * f; this.pts[i + 2] = c.z + z * f } }
    let ey = 0; const tips = this.pack.head.tips as string[], j = this.names.length + tips.indexOf('eye'); at = 0; for (let i = 0; i < j; i++) at += n[i]!
    for (let i = 0; i < n[j]!; i++) ey += this.pts[ids[at + i]! * 3 + 1]! / n[j]!
    for (let i = 0; i < this.src.length; i += 3) {
      const x = this.pts[i]!, d = ey - this.pts[i + 1]!, z = this.pts[i + 2]!; if (d < 0 || d > .2 || z < -.02 || Math.abs(x) > .12) continue
      const front = ease((z + .02) / .09), hold = d < .13 ? 1 : 1 - ease((d - .13) / .07); this.pts[i] = x * (1 - .12 * ease(d / .125) * front * hold); this.pts[i + 1] = ey - d * (1 - .13 * front * hold)
    }
    this.jaw(ey, ids, n)
  }
  /** Cheek to chin as drawings have it: almost straight sides that run into a small chin (measured, docs/research/FACE_STUDY.md). Half widths, as a share of the face at the ear lobe. */
  private jaw(ey: number, ids: ArrayLike<number>, n: ArrayLike<number>) {
    const p = this.pts, tips = this.pack.head.tips as string[], j = this.names.length + tips.indexOf('chin'); let at = 0, cy = 0; for (let i = 0; i < j; i++) at += n[i]!
    for (let i = 0; i < n[j]!; i++) cy += p[ids[at + i]! * 3 + 1]! / n[j]!
    const E = ey - cy, H = this.onHead ??= this.headShare(); let own = 0
    for (let i = 0; i < this.src.length / 3; i++) { const d = (ey - p[i * 3 + 1]!) / E; if (d > .28 && d < .38 && H[i]! > .9 && p[i * 3 + 2]! > .05) own = Math.max(own, Math.abs(p[i * 3]!)) }
    for (let i = 0; i < this.src.length / 3; i++) {
      const d = (ey - p[i * 3 + 1]!) / E, x = p[i * 3]!; if (d < .2 || d > 1.35 || !H[i]) continue
      let k = 0; while (k < JAW.length - 2 && JAW[k + 1]![0]! < d) k++; const [d0, w0] = JAW[k]!, [d1, w1] = JAW[k + 1]!, w = own * (w0! + (w1! - w0!) * Math.max(0, Math.min(1, (d - d0!) / (d1! - d0!)))), r = Math.abs(x) / w
      if (r > .6) p[i * 3] = x + (Math.sign(x) * w * (.6 + .4 * Math.tanh((r - .6) / .4)) - x) * ease(H[i]!) * ease((d - .2) / .2)
    }
  }
  private onHead?: Float32Array
  /** How far each point follows the head bone, 0 to 1. */
  private headShare() {
    const k = this.pack, s = k.get('body.src'), b = k.get('body.bone'), w = k.get('body.weight'), h = this.id['head']!, o = new Float32Array(this.pts.length / 3)
    for (let i = 0; i < s.length; i++) { let t = 0; for (let j = 0; j < 4; j++) if (b[i * 4 + j] === h) t += w[i * 4 + j]! / 255; o[s[i]!] = t } return o
  }
  /** The smooth patches over the eye sockets hang from the rim round them. */
  private patch() {
    const n = this.pack.get('extra.n'), ids = this.pack.get('extra.i'), w = this.pack.get('extra.w'), p = this.pts; let at = 0, out = this.src.length
    for (const c of n) { let x = 0, y = 0, z = 0; for (let i = 0; i < c; i++, at++) { const k = ids[at]! * 3, f = w[at]!; x += p[k]! * f; y += p[k + 1]! * f; z += p[k + 2]! * f } p[out++] = x; p[out++] = y; p[out++] = z }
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
    // Light falls on a simpler shape than the real one, so shadows come out in a few big, clean pieces.
    let a = n.slice(), b = new Float32Array(n.length)
    for (let turn = 0; turn < 5; turn++) {
      b.set(a); for (const part of ['body', 'pants', 'top']) { const s = this.pack.get(`${part}.src`), t = this.pack.get(`${part}.tri`); for (let i = 0; i < t.length; i += 3) { const q = [s[t[i]!]! * 3, s[t[i + 1]!]! * 3, s[t[i + 2]!]! * 3] as const; for (let j = 0; j < 3; j++) { const sum = a[q[0] + j]! + a[q[1] + j]! + a[q[2] + j]!; for (const k of q) b[k + j]! += sum } } }
      for (let i = 0; i < b.length; i += 3) { const l = Math.hypot(b[i]!, b[i + 1]!, b[i + 2]!) || 1; b[i]! /= l; b[i + 1]! /= l; b[i + 2]! /= l } ;[a, b] = [b, a]
    }
    this.soft.set(a)
  }
  private fill(name: string) {
    const hipY = this.joints[this.id['hips']!]!.y, chestY = this.joints[this.id['chest']!]!.y
    const g = this.parts[name]!, s = this.pack.get(`${name}.src`), pos = g.getAttribute('position'), nor = g.getAttribute('normal'), P = pos.array as Float32Array, N = nor.array as Float32Array, si = g.getAttribute('skinIndex').array, cloth = name !== 'body', D = g.getAttribute('draw').array as Float32Array, ey = this.tip['eye']!.y, neck = this.joints[this.id['neck']!]!, chin = this.tip['chin']!.y - ey, low = this.joints[this.id['armL']!]!.y * .8 + neck.y * .2 - ey, head = this.id['head']!
    for (let i = 0; i < s.length; i++) {
      const k = s[i]! * 3; let off = 0
      if (cloth) {
        const b = this.names[si[i * 4]!]!, limb = b.replace(/[LR]$/, ''), f = LOOSE[limb] ?? LOOSE['hips']!; let t = 0
        if (limb === 'thigh' || limb === 'shin') { const a = this.joints[this.id[b]!]!, z = this.joints[this.id[`${limb === 'thigh' ? 'shin' : 'foot'}${b.slice(-1)}`]!]!; t = Math.max(0, Math.min(1, (a.y - this.pts[k + 1]!) / (a.y - z.y))) }
        off = f(t)
        // the shirt hangs from the chest instead of clinging to the waist, so the trunk is one straight wedge
        if (limb === 'hips' || limb.startsWith('spine') || limb === 'chest' || limb === 'thigh') { const y = (this.pts[k + 1]! - hipY) / (chestY - hipY), x = Math.abs(this.nrm[k]!); off += .024 * ease((y + .9) / 1.2) * ease((1.3 - y) / .8) * (.35 + .65 * x) }
      }
      D[i * 3] = this.pts[k]!; D[i * 3 + 1] = this.pts[k + 1]! - ey; D[i * 3 + 2] = this.pts[k + 2]!
      for (let j = 0; j < 3; j++) { P[i * 3 + j] = this.pts[k + j]! + this.nrm[k + j]! * off; N[i * 3 + j] = this.soft[k + j]! }
      // Cloth is lit like a drawing too: a leg as one smooth pipe and the trunk as one smooth barrel, so a shadow has one clean edge and no spots.
      if (cloth) {
        const b = this.names[si[i * 4]!]!, limb = b.replace(/[LR]$/, ''), x = this.pts[k]!, y = this.pts[k + 1]!, z = this.pts[k + 2]!, leg = limb === 'thigh' || limb === 'shin' || limb === 'foot', q = [0, 0, 0]; let w = 0
        if (leg) { const e = b.slice(-1), hip = this.joints[this.id['thigh' + e]!]!, kn = this.joints[this.id['shin' + e]!]!, an = this.joints[this.id['foot' + e]!]!, up = y > kn.y, A = up ? hip : kn, B = up ? kn : an, t = Math.max(0, Math.min(1.1, (A.y - y) / (A.y - B.y))); q[0] = x - A.x - (B.x - A.x) * t; q[2] = z - A.z - (B.z - A.z) * t; w = up ? ease(t / .35) : 1 }
        else if (limb === 'hips' || limb.startsWith('spine') || limb === 'chest') { const c = this.joints[this.id['spine2']!]!; q[0] = x / .030; q[2] = (z - c.z - .02) / .014; w = .75 * ease((chestY + .16 - y) / .16) }
        if (w > 0) { const l = Math.hypot(q[0]!, q[2]!) || 1; let m = 0; for (let j = 0; j < 3; j++) { N[i * 3 + j] = N[i * 3 + j]! * (1 - w) + q[j]! / l * w; m += N[i * 3 + j]! ** 2 } m = Math.sqrt(m) || 1; for (let j = 0; j < 3; j++) N[i * 3 + j]! /= m }
      }
      // The face is lit like a drawing: one smooth egg, so nose and cheeks throw no stray shadows.
      if (!cloth && si[i * 4] === head) { const x = D[i * 3]!, y = D[i * 3 + 1]!, z = D[i * 3 + 2]!, k = ease((z - .035) / .035) * ease((y - chin + .004) / .02), l = Math.hypot(x * 1.15, y * .25, z + .02) || 1; for (const [j, e] of [[0, x * 1.15 / l], [1, y * .25 / l], [2, (z + .02) / l]] as const) N[i * 3 + j] = N[i * 3 + j]! * (1 - k) + e * k }
      if (!cloth) { const x = D[i * 3]!, y = D[i * 3 + 1]!, z = D[i * 3 + 2]! - neck.z + .02, k = ease((y - low + .01) / .03) * ease((chin + .012 - y) / .02) * (Math.abs(x) < .1 ? 1 : 0), l = Math.hypot(x, z) || 1; if (k > 0) { N[i * 3] = N[i * 3]! * (1 - k) + x / l * k; N[i * 3 + 1] = N[i * 3 + 1]! * (1 - k); N[i * 3 + 2] = N[i * 3 + 2]! * (1 - k) + z / l * k } }
    }
    pos.needsUpdate = nor.needsUpdate = g.getAttribute('draw').needsUpdate = true; g.computeBoundingSphere()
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
    // Ink follows the real shape of a lock; light treats the whole head of hair as one ball.
    const ball = N.slice(); g.computeVertexNormals(); (g.getAttribute('solid').array as Float32Array).set(g.getAttribute('normal').array); (g.getAttribute('normal').array as Float32Array).set(ball)
    pos.needsUpdate = g.getAttribute('normal').needsUpdate = g.getAttribute('solid').needsUpdate = true; g.computeBoundingSphere()
  }
  /** Lengths the poses are written in, so one pose fits every body. */
  get size() {
    const j = (n: string) => this.joints[this.id[n]!]!, d = (a: string, b: string) => j(a).distanceTo(j(b))
    return { arm: d('armL', 'foreL') + d('foreL', 'handL'), upper: d('armL', 'foreL'), fore: d('foreL', 'handL'), leg: d('thighL', 'shinL') + d('shinL', 'footL'), thigh: d('thighL', 'shinL'), shin: d('shinL', 'footL'), torso: j('neck').y - j('hips').y, shoulder: Math.abs(j('armL').x), hip: Math.abs(j('thighL').x), ankle: j('footL').y, height: this.tip['headTop']!.y }
  }
}

/** World place and turn of every bone. Filled by a pose, read by the skin. */
export class Frame {
  pos: Vector3[]; rot: Quaternion[]; /** how much larger than life a bone is drawn: closed fists */ big: Float32Array
  constructor(n: number) { this.pos = Array.from({ length: n }, () => new Vector3()); this.rot = Array.from({ length: n }, () => new Quaternion()); this.big = new Float32Array(n).fill(1) }
  matrix(i: number, rest: Vector3, out: Matrix4) { return out.compose(this.pos[i]!, this.rot[i]!, ONE.setScalar(this.big[i]!)).multiply(SHIFT.makeTranslation(-rest.x, -rest.y, -rest.z)) }
}
const ONE = new Vector3(1, 1, 1), SHIFT = new Matrix4()
