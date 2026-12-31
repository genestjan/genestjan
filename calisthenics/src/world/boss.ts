/** The Keepers. Each one has its own body, its own fire, its own way to stand and to break. */
import { BufferGeometry, DodecahedronGeometry, Group, IcosahedronGeometry, Mesh, PlaneGeometry, Vector3, AdditiveBlending, ShaderMaterial, Color, type Material } from 'three'
import { Hero, type Beast } from './hero.ts'
import { LOOK } from './body.ts'
import { dark, light } from './ink.ts'
import type { Pose } from './pose.ts'

const rnd = (i: number, k = 1) => { const x = Math.sin((i + 1) * 12.9898 * k + k * 4.1) * 43758.5453; return x - Math.floor(x) }
/** A broken slab of rock. */
export function rock(seed: number, x: number, y: number, z: number): BufferGeometry {
  const g = (seed % 2 ? new DodecahedronGeometry(1, 0) : new IcosahedronGeometry(1, 0)), p = g.getAttribute('position'), v = new Vector3()
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const k = 1 + .32 * (rnd(Math.round(v.x * 50) + Math.round(v.y * 70) * 3 + Math.round(v.z * 90) * 7, seed + 1) - .5) * 2; p.setXYZ(i, v.x * x * k, v.y * y * k, v.z * z * k) } g.computeVertexNormals(); return g
}
const coat = (g: BufferGeometry, m: Material, at: [number, number, number], turn: [number, number, number] = [0, 0, 0]) => { const o = new Mesh(g, m), n = g.getAttribute('position').count, z = g.getAttribute('position').clone(); for (let i = 0; i < n; i++) z.setXYZ(i, z.getX(i) * 100 + at[0] * 90, z.getY(i) * 100 + at[1] * 70, z.getZ(i) * 100); (z.array as Float32Array).forEach((v, i, a) => { a[i] = v / 100 }); g.setAttribute('draw', z); o.position.set(...at); o.rotation.set(...turn); o.frustumCulled = false; return o }

export class Boss {
  group = new Group(); hero: Hero; private bits: { o: Group; bone: number }[] = []; private halo = new Group(); private size: number; heat: { value: number }[] = []; blink: { value: number }[] = []
  private constructor(h: Hero, size: number) { this.hero = h; this.size = size; this.group.add(h.group); this.group.scale.setScalar(size) }
  /** The Slab: the first Keeper. Stacked stone, arms to the floor, one slit of light for a face, rocks that forgot how to fall. */
  static async slab(base: string) {
    const beast: Beast = { base: '#120e26', fire: '#ff2238', edge: '#7a4dff', seams: 17, mould: (p, a, n) => {
      const s = Math.sign(p.x) || 1, x = Math.abs(p.x); if (x > a.x && p.y > a.y * .4 /* the arms, not the feet */) { const k = 1.34, w = 1.35; p.x = s * (a.x + (x - a.x) * k * .92); p.y = a.y + (p.y - a.y) * k; p.z = a.z + (p.z - a.z) * w }
      const t = Math.max(0, Math.min(1, (p.y - n.y * .55) / (n.y * .4))); p.x *= 1 + .42 * t; p.z *= 1 + .30 * t; if (p.y > n.y) { p.y = n.y - .07 + (p.y - n.y) * .72; p.z += .10 } } }
    const h = await Hero.load(base, { ...LOOK, hair: '', muscle: 1, weight: .55, height: .6, sliders: { neck: 1, shoulders: 1, taper: 1 } }, beast), b = new Boss(h, 2.05), M = dark(beast.base, beast.fire, beast.edge, 21), J = (n: string) => h.body.joints[h.body.id[n]!]!
    const on = (bone: string, ...m: Mesh[]) => { const g = new Group(); g.add(...m); g.matrixAutoUpdate = false; b.bits.push({ o: g, bone: h.body.id[bone]! }); b.group.add(g) }
    for (const s of [1, -1]) { const S = s > 0 ? 'L' : 'R', fore = J(`hand${S}`).clone().sub(J(`fore${S}`))
      on(`clav${S}`, coat(rock(3 + s, .20, .10, .21), M, [s * .20, .09, 0], [0, 0, s * -.35]), coat(rock(8 + s, .15, .07, .17), M, [s * .28, .18, -.03], [.1, .4, s * -.55]), coat(rock(12 + s, .07, .17, .07), M, [s * .20, .27, -.08], [-.5, 0, s * -.35]), coat(rock(17 + s, .05, .13, .05), M, [s * .31, .27, -.04], [-.3, 0, s * -.8]))
      on(`fore${S}`, coat(rock(21 + s, .115, .15, .125), M, [fore.x * .45, fore.y * .45, fore.z * .45], [0, 0, s * .5]), coat(rock(25 + s, .10, .12, .11), M, [fore.x * .85, fore.y * .85, fore.z * .85], [0, .4, s * .5]))
      on(`shin${S}`, coat(rock(31 + s, .11, .17, .12), M, [0, -.18, .02])) }
    const head = J('head'), top = h.body.tip['headTop']!, H = top.y - head.y, mask = coat(rock(40, .125, .185, .105), M, [0, H * .42, .06]), eye = new Mesh(new PlaneGeometry(.30, .34), new ShaderMaterial({ transparent: true, depthTest: true, depthWrite: false, blending: AdditiveBlending, uniforms: { c: { value: new Color('#ff3d6e') }, t: light.time }, vertexShader: 'varying vec2 p; void main(){ p = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'uniform vec3 c; uniform float t; varying vec2 p; void main(){ float w = .011 * (1. - pow(abs(p.y) / .115, 3.)), d = abs(p.x) - max(0., w); float s = step(abs(p.y), .115) * step(d, 0.), g = exp(-max(0., length(vec2(p.x, max(0., abs(p.y) - .10))) - .004) * 42.) * (.75 + .25 * sin(t * 7.)); vec2 q = vec2(abs(p.x) - .052, p.y + .012 + abs(p.x) * -.35); s = max(s, step(abs(q.x), .030) * step(abs(q.y), .0055)); g += exp(-length(q) * 60.) * .7; gl_FragColor = vec4(mix(c * g, vec3(1., .93, .95), s), max(g * .8, s)); }' }))
    eye.position.set(0, H * .42, .215); eye.renderOrder = 4; on('head', mask, coat(rock(44, .05, .12, .05), M, [.09, H * .85, 0], [-.3, 0, -.5]), coat(rock(45, .05, .12, .05), M, [-.09, H * .85, 0], [-.3, 0, .5]), coat(rock(46, .045, .17, .05), M, [0, H * 1.0, .0], [-.25, 0, 0]), eye)
    on('chest', coat(rock(50, .25, .13, .12), M, [0, .04, .13], [.2, 0, 0]), coat(rock(51, .20, .11, .10), M, [0, -.13, .16], [0, .3, 0]), coat(rock(52, .26, .22, .14), M, [0, .05, -.17]))
    on('hips', coat(rock(54, .24, .10, .15), M, [0, -.01, .05]))
    for (let i = 0; i < 13; i++) { const a = i / 13 * Math.PI * 2, r = .56 + .05 * rnd(i, 3), s = .035 + .055 * rnd(i, 5), o = coat(rock(60 + i, s, s * (1 + rnd(i, 7)), s * .8), M, [Math.sin(a) * r, Math.cos(a) * r, 0], [rnd(i, 9) * 3, rnd(i, 11) * 3, -a]); b.halo.add(o) }
    b.group.add(b.halo); b.group.traverse(o => { const u = ((o as Mesh).material as ShaderMaterial | undefined)?.uniforms; if (u?.['heat'] && !b.heat.includes(u['heat'] as { value: number })) { b.heat.push(u['heat'] as { value: number }); b.blink.push(u['blink'] as { value: number }) } }); b.group.traverse(o => { if ((o as Mesh).isMesh && o !== eye) o.renderOrder = -6 }); return b
  }
  pose(p: Pose) {
    this.hero.pose(p); const f = this.hero.frame; for (const { o, bone } of this.bits) { o.matrix.compose(f.pos[bone]!, f.rot[bone]!, new Vector3(1, 1, 1)); o.matrixWorldNeedsUpdate = true }
    const c = f.pos[this.hero.body.id['head']!]!; this.halo.position.set(c.x, c.y + .10, c.z - .34); this.halo.rotation.z = light.time.value * .16; this.halo.children.forEach((o, i) => { o.rotation.x += .004 * (1 + i % 3); o.position.z = Math.sin(light.time.value * 1.3 + i) * .04 })
  }
  /** 0 cold, 1 about to break. `white` flashes it when it is hit. */ burn(x: number, white = 0) { this.heat.forEach(u => { u.value = .25 + x }); this.blink.forEach(u => { u.value = white }) }
  /** Its bones are drawn at its own size. */ get scale() { return this.size }
  dispose() { this.hero.dispose() }
}

