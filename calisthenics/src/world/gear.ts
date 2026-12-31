/** What a fighter wears over the training clothes. Every piece is loot, and every piece shows. */
import { BufferAttribute, BufferGeometry, ConeGeometry, CylinderGeometry, Group, type Material, Matrix4, Mesh, Vector3 } from 'three'
import type { Hero } from './hero.ts'
import { inkLine, light, paint } from './ink.ts'

export const dressed = (g: BufferGeometry) => { const n = g.getAttribute('position').count; for (const [k, v] of [['edge', 1], ['mark', 0], ['zone', 0], ['zk', 0]] as const) g.setAttribute(k, new BufferAttribute(new Float32Array(n).fill(v), 1)); g.setAttribute('draw', new BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('solid', new BufferAttribute(new Float32Array(n * 3), 3)); return g }

/** A long scarf: a chain of points that follow the neck, pulled by wind, drawn as a folded ribbon. */
export class Scarf {
  group = new Group(); wind = new Vector3(-1.1, .25, -.9); private pts: Vector3[][] = []; private last: Vector3[][] = []; private meshes: Mesh[] = []; private hero: Hero; private loop: Mesh; private n = 22
  constructor(hero: Hero, colour = '#d7263d', trim = '#ff7a4a') {
    this.hero = hero; const strips = 2, across = 4
    for (let s = 0; s < strips; s++) {
      this.pts.push(Array.from({ length: this.n }, (_, i) => new Vector3(-.03 * i, 1.5, -.05 * i))); this.last.push(this.pts[s]!.map(p => p.clone()))
      const g = new BufferGeometry(), v = this.n * (across + 1), idx: number[] = []; g.setAttribute('position', new BufferAttribute(new Float32Array(v * 3), 3)); g.setAttribute('normal', new BufferAttribute(new Float32Array(v * 3), 3)); g.setAttribute('uv', new BufferAttribute(new Float32Array(v * 2), 2)); dressed(g)
      for (let i = 0; i < this.n - 1; i++) for (let k = 0; k < across; k++) { const a = i * (across + 1) + k; idx.push(a, a + 1, a + across + 2, a, a + across + 2, a + across + 1) } g.setIndex(idx)
      const D = g.getAttribute('draw').array as Float32Array; for (let i = 0; i < this.n; i++) for (let k = 0; k <= across; k++) { D[(i * (across + 1) + k) * 3 + 1] = i * .05 }
      const e = g.getAttribute('mark').array as Float32Array; for (let i = this.n - 3; i < this.n; i++) for (let k = 0; k <= across; k++) e[i * (across + 1) + k] = 1
      const m = new Mesh(g, paint('cloth', colour, trim)), o = new Mesh(g, inkLine()); m.frustumCulled = o.frustumCulled = false; this.meshes.push(m); this.group.add(m, o)
    }
    const ring = new BufferGeometry(), R = 28, C = 9, v = (R + 1) * (C + 1), idx: number[] = []; ring.setAttribute('position', new BufferAttribute(new Float32Array(v * 3), 3)); for (let i = 0; i < R; i++) for (let k = 0; k < C; k++) { const a = i * (C + 1) + k; idx.push(a, a + C + 1, a + 1, a + 1, a + C + 1, a + C + 2) } ring.setIndex(idx)
    const P = ring.getAttribute('position').array as Float32Array; const b = hero.body, neck = b.joints[b.id['neck']!]!, chin = b.tip['chin']!
    for (let i = 0; i <= R; i++) for (let k = 0; k <= C; k++) { const a = i / R * Math.PI * 2, c = k / C * Math.PI * 2, fold = 1 + .16 * Math.sin(a * 5 + Math.sin(a * 2)) * Math.cos(c), r = .086 + .030 * Math.cos(c) * fold, q = (i * (C + 1) + k) * 3; P[q] = Math.sin(a) * r * 1.02; P[q + 1] = .040 * Math.sin(c) * fold + Math.cos(a) * -.022 + (chin.y - neck.y) * .28; P[q + 2] = Math.cos(a) * r * 1.12 + .008 }
    ring.computeVertexNormals(); dressed(ring); this.loop = new Mesh(ring, paint('cloth', colour, trim)); const o = new Mesh(ring, inkLine()); for (const m of [this.loop, o]) { m.frustumCulled = false; m.matrixAutoUpdate = false } this.group.add(this.loop, o)
  }
  private M = new Matrix4()
  step(dt: number) {
    const h = this.hero, i = h.body.id['neck']!, p = h.frame.pos[i]!, q = h.frame.rot[i]!; this.M.compose(p, q, new Vector3(1, 1, 1)); this.group.children.slice(-2).forEach(m => { m.matrix.copy(this.M); m.matrixWorldNeedsUpdate = true })
    const t = light.time.value, len = .056; dt = Math.min(dt, 1 / 30)
    this.pts.forEach((chain, s) => {
      const root = new Vector3(s ? .055 : -.03, .02, -.098).applyQuaternion(q).add(p), old = this.last[s]!
      for (let k = 0; k < chain.length; k++) { const c = chain[k]!, o = old[k]!, vx = (c.x - o.x) * .94, vy = (c.y - o.y) * .94, vz = (c.z - o.z) * .94, g = Math.sin(t * 3.1 + s * 1.7 - k * .42) * .9 + Math.sin(t * 5.3 - k * .75 + s) * .5; o.copy(c); c.x += vx + (this.wind.x * (3 + s) + g * .8) * dt * dt * 3; c.y += vy + (this.wind.y * 5 - 1.6 + g * 1.9) * dt * dt * 3; c.z += vz + (this.wind.z * 3 - g * .7) * dt * dt * 3 }
      for (let it = 0; it < 14; it++) { chain[0]!.copy(root); for (let k = 1; k < chain.length; k++) { const a = chain[k - 1]!, b = chain[k]!, d = b.clone().sub(a), l = d.length() || 1e-4, f = (l - len) / l; if (k > 1) a.addScaledVector(d, f * .5); b.addScaledVector(d, -f * (k > 1 ? .5 : 1)) } }
      const m = this.meshes[s]!, P = m.geometry.getAttribute('position').array as Float32Array, up = new Vector3(0, 1, 0), out = new Vector3(), dir = new Vector3()
      chain.forEach((c, k) => { dir.copy(chain[Math.min(k + 1, chain.length - 1)]!).sub(chain[Math.max(k - 1, 0)]!).normalize(); out.copy(up).addScaledVector(dir, -up.dot(dir)).normalize(); const w = .045 + .045 * Math.min(1, k / 7), tw = Math.sin(t * 1.7 + k * .35 + s * 2) * .5, side = new Vector3().crossVectors(dir, out); for (let a = 0; a <= 4; a++) { const x = (a / 2 - 1) * w, z = Math.sin(a * 1.9 + k * .5 + t * 2) * .010; const j = (k * 5 + a) * 3; P[j] = c.x + (out.x * Math.cos(tw) + side.x * Math.sin(tw)) * x + side.x * z; P[j + 1] = c.y + (out.y * Math.cos(tw) + side.y * Math.sin(tw)) * x + side.y * z - (k === chain.length - 1 ? 0 : 0); P[j + 2] = c.z + (out.z * Math.cos(tw) + side.z * Math.sin(tw)) * x + side.z * z } })
      m.geometry.getAttribute('position').needsUpdate = true; m.geometry.computeVertexNormals()
    })
  }
  dispose() { this.group.traverse(o => { const m = o as Mesh; if (m.isMesh) { m.geometry.dispose(); (m.material as Material).dispose() } }) }
}

/** Plates that ride on one bone. Points are measured from the bone's joint, along the limb. */
export class Plate {
  group = new Group(); private hero: Hero; private bone: number; private M = new Matrix4()
  constructor(hero: Hero, bone: string, parts: { geo: BufferGeometry; colour: string; trim?: string }[]) {
    this.hero = hero; this.bone = hero.body.id[bone]!; for (const p of parts) { dressed(p.geo); this.group.add(new Mesh(p.geo, paint('cloth', p.colour, p.trim)), new Mesh(p.geo, inkLine())) } this.group.matrixAutoUpdate = false; this.group.traverse(o => { o.frustumCulled = false })
  }
  step() { this.M.compose(this.hero.frame.pos[this.bone]!, this.hero.frame.rot[this.bone]!, new Vector3(1, 1, 1)); this.group.matrix.copy(this.M); this.group.matrixWorldNeedsUpdate = true }
}
const box = (w: number, h: number, d: number, at: [number, number, number], turn: [number, number, number] = [0, 0, 0], top = 1) => { const g = new CylinderGeometry(.7071 * top, .7071, 1, 4, 1); g.rotateY(Math.PI / 4); g.scale(w, h, d); g.rotateX(turn[0]); g.rotateY(turn[1]); g.rotateZ(turn[2]); g.translate(...at); return g.toNonIndexed() }
const flat = (g: BufferGeometry) => { g.computeVertexNormals(); return g }
/** Belt with a buckle and two hanging plates. */
export function belt(hero: Hero, colour = '#3a2f4f', trim = '#46d7ff') {
  const b = hero.body, h = b.joints[b.id['hips']!]!, at = h.y + .06; let x = 0, f = 0, k = 0
  for (const P of [b.parts['pants']!.getAttribute('position'), b.parts['top']!.getAttribute('position')]) for (let i = 0; i < P.count; i++) if (Math.abs(P.getY(i) - at) < .025) { x = Math.max(x, Math.abs(P.getX(i))); f = Math.max(f, P.getZ(i)); k = Math.min(k, P.getZ(i)) }
  const ring = (y: number, w: number, grow: number) => { const g = new CylinderGeometry(1, 1.015, w, 26, 1, true); g.scale(x + grow, 1, (f - k) / 2 + grow); g.translate(0, y, (f + k) / 2 - h.z); return g }
  return new Plate(hero, 'hips', [{ geo: ring(.075, .046, .010), colour }, { geo: ring(.040, .016, .014), colour: trim }, { geo: flat(box(.062, .052, .02, [0, .072, f - h.z + .014], [0, 0, 0], .8)), colour: trim }, { geo: flat(box(.075, .15, .016, [x + .004, -.03, (f + k) / 2 - h.z], [0, Math.PI / 2, .16], .78)), colour }, { geo: flat(box(.075, .15, .016, [-x - .004, -.03, (f + k) / 2 - h.z], [0, Math.PI / 2, -.16], .78)), colour }])
}
/** One heavy shoulder: three plates that overlap like scales. */
export function shoulder(hero: Hero, side: 'L' | 'R' = 'L', colour = '#343a5c', trim = '#46d7ff') {
  const m = side === 'L' ? 1 : -1, cap = (r: number, h: number, at: [number, number, number], tilt: number) => { const g = new CylinderGeometry(r * .42, r, h, 6, 1, false).toNonIndexed(); g.rotateY(Math.PI / 6); g.scale(1, 1, 1.12); g.rotateZ(-m * tilt); g.translate(m * at[0], at[1], at[2]); return flat(g) }
  return new Plate(hero, `clav${side}`, [{ geo: cap(.098, .055, [.168, .030, -.012], .72), colour }, { geo: cap(.090, .050, [.205, -.008, -.012], .98), colour }, { geo: cap(.078, .050, [.226, -.052, -.012], 1.18), colour }, { geo: flat(box(.018, .105, .05, [m * .150, .098, -.02], [0, 0, -m * .35], .25)), colour: trim }])
}
/** Shin guards with a raised knee. */
export function greaves(hero: Hero, colour = '#343a5c', trim = '#46d7ff') {
  const b = hero.body
  return (['L', 'R'] as const).map(s => { const a = b.joints[b.id[`shin${s}`]!]!, L = a.distanceTo(b.joints[b.id[`foot${s}`]!]!), plate = (y: number, w: number, h: number, z: number, top: number, t = .02) => flat(box(w, h, .034, [0, -L * y, z], [t, 0, 0], top)); return new Plate(hero, `shin${s}`, [{ geo: plate(.02, .088, .085, .066, .55, -.12), colour: trim }, { geo: plate(.30, .092, .19, .052, 1.02), colour }, { geo: plate(.62, .074, .16, .040, 1.12), colour }]) })
}
/** Layered bracers with a fin, one for each arm. */
export function bracers(hero: Hero, colour = '#2b2f4a', trim = '#46d7ff') {
  const b = hero.body
  return (['L', 'R'] as const).map(s => {
    const a = b.joints[b.id[`fore${s}`]!]!, z = b.joints[b.id[`hand${s}`]!]!, d = z.clone().sub(a), L = d.length(), rot = new Matrix4().lookAt(new Vector3(), d.clone().normalize().negate(), new Vector3(s === 'L' ? 1 : -1, .3, 0)), along = (g: BufferGeometry) => { g.applyMatrix4(rot); return g }
    const ring = (at: number, r0: number, r1: number, h: number) => { const g = new CylinderGeometry(r1, r0, h, 9, 1, true); g.rotateX(-Math.PI / 2); g.rotateY(Math.PI); g.translate(0, 0, at); return along(g) }
    const fin = (at: number, h: number) => { const g = new ConeGeometry(.022, h, 4); g.scale(1, 1, .5); g.rotateX(-2.2); g.translate(0, .052, at); return along(g) }
    return new Plate(hero, `fore${s}`, [{ geo: ring(L * .34, .056, .049, L * .34), colour }, { geo: ring(L * .62, .050, .043, L * .30), colour }, { geo: ring(L * .84, .046, .044, L * .16), colour: trim }, { geo: fin(L * .22, .13), colour: trim }, { geo: fin(L * .45, .10), colour }])
  })
}
