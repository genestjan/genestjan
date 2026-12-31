/** The Keepers. Each one has its own body, its own fire, its own way to stand and to break. */
import { BoxGeometry, BufferGeometry, DodecahedronGeometry, Group, IcosahedronGeometry, Mesh, PlaneGeometry, Vector3, AdditiveBlending, ShaderMaterial, Color, type Material } from 'three'
import { Hero, type Beast } from './hero.ts'
import { LOOK } from './body.ts'
import { dressed } from './gear.ts'
import { inkLine, light, stone } from './ink.ts'
import type { Pose } from './pose.ts'

const rnd = (i: number, k = 1) => { const x = Math.sin((i + 1) * 12.9898 * k + k * 4.1) * 43758.5453; return x - Math.floor(x) }
/** A broken slab of rock. */
export function rock(seed: number, x: number, y: number, z: number): BufferGeometry {
  const g = (seed % 2 ? new DodecahedronGeometry(1, 0) : new IcosahedronGeometry(1, 0)), p = g.getAttribute('position'), v = new Vector3()
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const k = 1 + .32 * (rnd(Math.round(v.x * 50) + Math.round(v.y * 70) * 3 + Math.round(v.z * 90) * 7, seed + 1) - .5) * 2; p.setXYZ(i, v.x * x * k, v.y * y * k, v.z * z * k) } g.computeVertexNormals(); return g
}
/** A quarried block: a box with its corners knocked off. */
export function block(seed: number, x: number, y: number, z: number): BufferGeometry {
  const g = new BoxGeometry(2, 2, 2, 2, 2, 2).toNonIndexed(), p = g.getAttribute('position'), v = new Vector3()
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const n = Math.abs(v.x) + Math.abs(v.y) + Math.abs(v.z), r = rnd(Math.round(v.x * 3 + 9) + Math.round(v.y * 3 + 9) * 17 + Math.round(v.z * 3 + 9) * 31, seed + 1), k = (n > 2.5 ? .80 : n > 1.5 ? .97 : 1.06) + .14 * (r - .5); p.setXYZ(i, v.x * x * k, v.y * y * k, v.z * z * k) } g.computeVertexNormals(); return g
}
const INK = inkLine()
const coat = (g: BufferGeometry, m: Material, at: [number, number, number], turn: [number, number, number] = [0, 0, 0]) => { const o = new Mesh(g, m), n = g.getAttribute('position').count, z = g.getAttribute('position').clone(); for (let i = 0; i < n; i++) z.setXYZ(i, z.getX(i) * 100 + at[0] * 90, z.getY(i) * 100 + at[1] * 70, z.getZ(i) * 100); (z.array as Float32Array).forEach((v, i, a) => { a[i] = v / 100 }); dressed(g); g.setAttribute('draw', z); const line = new Mesh(g, INK); line.frustumCulled = false; o.add(line); o.position.set(...at); o.rotation.set(...turn); o.frustumCulled = false; return o }

export class Boss {
  group = new Group(); hero: Hero; private bits: { o: Group; bone: number }[] = []; private size: number; heat: { value: number }[] = []; blink: { value: number }[] = []
  private constructor(h: Hero, size: number) { this.hero = h; this.size = size; this.group.add(h.group); this.group.scale.setScalar(size) }
  /** The Slab: the first Keeper. A docker made of the wall he held up: grey blocks, arms to the floor, one red slit for a face. */
  static async slab(base: string) {
    const beast: Beast = { base: '#98949c', fire: '#49bfff', edge: '#b79cff', seams: 21, mould: (p, a, n) => {
      const s = Math.sign(p.x) || 1, x = Math.abs(p.x); if (x > a.x && p.y > a.y * .4 /* the arms, not the feet */) { const k = 1.34, w = 1.45; p.x = s * (a.x + (x - a.x) * k * .92); p.y = a.y + (p.y - a.y) * k; p.z = a.z + (p.z - a.z) * w }
      const t = Math.max(0, Math.min(1, (p.y - n.y * .55) / (n.y * .4))); p.x *= 1.06 + .42 * t; p.z *= 1.06 + .32 * t; if (p.y > n.y) { p.y = n.y - .07 + (p.y - n.y) * .72; p.z += .10 } } }
    const h = await Hero.load(base, { ...LOOK, hair: '', muscle: 1, weight: .55, height: .6, sliders: { neck: 1, shoulders: 1, taper: 1 } }, beast), b = new Boss(h, 2.05), M = stone(beast.base, beast.fire, beast.edge, 15), J = (n: string) => h.body.joints[h.body.id[n]!]!
    const on = (bone: string, ...m: Mesh[]) => { const g = new Group(); g.add(...m); g.matrixAutoUpdate = false; b.bits.push({ o: g, bone: h.body.id[bone]! }); b.group.add(g) }
    for (const s of [1, -1]) { const S = s > 0 ? 'L' : 'R', fore = J(`hand${S}`).clone().sub(J(`fore${S}`)), up = J(`fore${S}`).clone().sub(J(`arm${S}`)), shin = J(`foot${S}`).clone().sub(J(`shin${S}`)), thigh = J(`shin${S}`).clone().sub(J(`thigh${S}`))
      on(`clav${S}`, coat(block(3 + s, .19, .10, .20), M, [s * .17, .10, -.02], [.05, 0, s * -.22]), coat(block(8 + s, .11, .06, .13), M, [s * .13, .20, -.05], [0, .2, s * -.12]))
      on(`arm${S}`, coat(block(12 + s, .135, .13, .15), M, [up.x * .10, up.y * .10 + .03, up.z * .1], [0, 0, s * -.30]), coat(block(15 + s, .105, .10, .115), M, [up.x * .62, up.y * .62, up.z * .62], [0, .2, s * .35]))
      on(`fore${S}`, coat(block(21 + s, .115, .13, .125), M, [fore.x * .42, fore.y * .42, fore.z * .42], [0, 0, s * .5]), coat(block(25 + s, .10, .075, .11), M, [fore.x * .86, fore.y * .86, fore.z * .86], [0, .3, s * .5]))
      on(`thigh${S}`, coat(block(28 + s, .115, .12, .125), M, [thigh.x * .55, thigh.y * .55, thigh.z * .55 + .01]))
      on(`shin${S}`, coat(block(31 + s, .085, .06, .09), M, [0, .01, .055]), coat(block(34 + s, .11, .13, .115), M, [shin.x * .5, shin.y * .5, shin.z * .5 + .01])) }
    const head = J('head'), top = h.body.tip['headTop']!, H = top.y - head.y
    const eye = new Mesh(new PlaneGeometry(.52, .26), new ShaderMaterial({ transparent: true, depthTest: true, depthWrite: false, blending: AdditiveBlending, uniforms: { c: { value: new Color('#ff1c2e') }, t: light.time }, vertexShader: 'varying vec2 p; void main(){ p = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'uniform vec3 c; uniform float t; varying vec2 p; void main(){ float k = p.x / .118, w = .0125 * (1. - k * k), core = step(abs(p.y), w) * step(abs(k), 1.), hot = step(abs(p.y), w * .45) * step(abs(k), .8), g = exp(-length(vec2(max(0., abs(p.x) - .07) * 1.1, p.y * 1.7)) * 30.) * (.70 + .10 * sin(t * 2.4)), ray = exp(-abs(p.y) * 420.) * exp(-abs(p.x) * 9.) * .8; vec3 r = mix(c * (g + ray), c * 1.15, core); r = mix(r, vec3(1., .86, .80), hot); gl_FragColor = vec4(r, max(max(g, ray) * .9, core)); }' }))
    // a helmet of three stones: brow, jaw, and the dark gap between them that the light looks out of
    eye.position.set(0, H * .43, .232); eye.renderOrder = 4; on('head', coat(block(40, .135, .085, .150), M, [0, H * .84, .045], [.10, 0, 0]), coat(block(41, .118, .062, .135), M, [0, H * .05, .070], [-.06, 0, 0]), coat(block(43, .108, .10, .105), new ShaderMaterial({ vertexShader: 'void main(){ gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'void main(){ gl_FragColor = vec4(.012, .006, .016, 1.); }' }), [0, H * .45, .060]), coat(block(44, .035, .085, .10), M, [.120, H * .42, .035], [0, .12, 0]), coat(block(45, .035, .085, .10), M, [-.120, H * .42, .035], [0, -.12, 0]), eye)
    on('chest', coat(block(50, .145, .115, .085), M, [.125, .03, .155], [.12, .16, .05]), coat(block(51, .145, .115, .085), M, [-.125, .03, .155], [.12, -.16, -.05]), coat(rock(52, .27, .22, .14), M, [0, .05, -.17]))
    on('spine2', coat(block(56, .085, .060, .06), M, [.080, -.02, .165], [0, .1, 0]), coat(block(57, .085, .060, .06), M, [-.080, -.02, .165], [0, -.1, 0]))
    on('spine1', coat(block(58, .080, .055, .06), M, [.076, .0, .150]), coat(block(59, .080, .055, .06), M, [-.076, .0, .150]))
    on('hips', coat(block(54, .20, .085, .155), M, [0, -.01, .02]))
    b.group.traverse(o => { const u = ((o as Mesh).material as ShaderMaterial | undefined)?.uniforms; if (u?.['heat'] && !b.heat.includes(u['heat'] as { value: number })) { b.heat.push(u['heat'] as { value: number }); b.blink.push(u['blink'] as { value: number }) } }); b.group.traverse(o => { if ((o as Mesh).isMesh && o !== eye) o.renderOrder = -6 }); return b
  }
  pose(p: Pose) {
    this.hero.pose(p); const f = this.hero.frame; for (const { o, bone } of this.bits) { o.matrix.compose(f.pos[bone]!, f.rot[bone]!, new Vector3(1, 1, 1)); o.matrixWorldNeedsUpdate = true }
  }
  /** 0 cold, 1 about to break. `white` flashes it when it is hit. */ burn(x: number, white = 0) { this.heat.forEach(u => { u.value = x }); this.blink.forEach(u => { u.value = white }) }
  /** Its bones are drawn at its own size. */ get scale() { return this.size }
  dispose() { this.hero.dispose() }
}

