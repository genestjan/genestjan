/** What a hit looks like: a crescent behind the fist, a star where it lands, rock that flies. */
import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, DoubleSide, Group, Mesh, PlaneGeometry, ShaderMaterial, Vector3, type Camera } from 'three'
import { stone } from './ink.ts'
import { rock } from './boss.ts'

export class Trail {
  mesh: Mesh; private a: Vector3[] = []; private b: Vector3[] = []; private n: number
  constructor(n = 7, colour = '#8fefff') {
    this.n = n; const g = new BufferGeometry(), idx: number[] = []; g.setAttribute('position', new BufferAttribute(new Float32Array(n * 6), 3)); g.setAttribute('k', new BufferAttribute(Float32Array.from({ length: n * 2 }, (_, i) => 1 - (i >> 1) / (n - 1)), 1)); for (let i = 0; i < n - 1; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); g.setIndex(idx)
    this.mesh = new Mesh(g, new ShaderMaterial({ transparent: true, depthWrite: false, side: DoubleSide, blending: AdditiveBlending, uniforms: { c: { value: new Color(colour) } }, vertexShader: 'attribute float k; varying float v; void main(){ v = k; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'uniform vec3 c; varying float v; void main(){ gl_FragColor = vec4(mix(c * (.35 + .65 * v), vec3(1.), step(.93, v) * .6), smoothstep(0., .5, v) * .55); }' })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 6
  }
  /** Two points that ride on the limb: knuckles and wrist, or toe and shin. */
  add(p: Vector3, q: Vector3) { this.a.unshift(p.clone()); this.b.unshift(q.clone()); this.a.length = Math.min(this.a.length, this.n); this.b.length = this.a.length; const P = this.mesh.geometry.getAttribute('position'); for (let i = 0; i < this.n; i++) { const k = Math.min(i, this.a.length - 1), f = i / (this.n - 1), x = this.a[k]!, y = this.b[k]!; P.setXYZ(i * 2, x.x, x.y, x.z); P.setXYZ(i * 2 + 1, y.x + (x.x - y.x) * f, y.y + (x.y - y.y) * f, y.z + (x.z - y.z) * f) } P.needsUpdate = true }
  clear() { this.a = []; this.b = [] }
  /** The whole path at once, newest first. */ path(a: Vector3[], b: Vector3[]) { this.clear(); for (let i = Math.min(a.length, this.n) - 1; i >= 0; i--) this.add(a[i]!, b[i]!); this.mesh.visible = true }
}
/** Where a hit lands, flat to the camera and drawn as ink would be: a small torn flash, two broken rings that open out, short dashes flung off the edge. `k` runs 0 to 1 over about half a second, in six drawings. */
export class Star {
  mesh: Mesh; private u: Record<string, { value: any }>
  constructor(colour = '#7fe9ff') {
    this.u = { k: { value: 1 }, s: { value: 0 }, core: { value: 1 }, c: { value: new Color(colour) } }
    this.mesh = new Mesh(new PlaneGeometry(2, 2), new ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, uniforms: this.u, vertexShader: 'varying vec2 p; void main(){ p = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: `uniform float k, s, core; uniform vec3 c; varying vec2 p;
      float h(float x){ return fract(sin(x * 91.7 + s * 3.7) * 43758.5453); }
      float wob(float a, float n){ float x = a * n, i = floor(x), f = fract(x); f = f * f * (3. - 2. * f); return mix(h(i), h(mod(i + 1., n)), f); }
      float cut(float x){ float w = fwidth(x) * .7 + 1e-4; return smoothstep(-w, w, x); }
      float ring(float r, float a, float at, float w){ float v = wob(a, 7.); return cut(w * smoothstep(.42, .9, v) - abs(r - at - .11 * (wob(a, 5.) - .5))) * step(.43, v); }
      void main(){ float a = atan(p.y, p.x) / 6.28318 + .5, r = length(p), o = 1. - (1. - k) * (1. - k), tooth = abs(fract(a * 13.) - .5) * 2., i = floor(a * 13.);
        float flash = core * step(k, .17) * cut((.10 + .20 * h(i) + .16 * h(i + 7.) * step(.5, h(i + 3.))) * (1. - tooth * .85) * (1. - k * 1.4) - r), hot = core * step(k, .17) * cut((.07 + .13 * h(i)) * (1. - tooth * .8) - r);
        float rings = max(ring(r, a, .22 + .62 * o, .060 * (1. - k)), .8 * ring(r, fract(a + .37), .10 + .44 * o, .042 * (1. - k)));
        float n = 26., j = floor(a * n), x = (fract(a * n) - .5) * r * 6.28318 / n, from = .24 + .30 * h(j + 21.) + .34 * o, len = (.05 + .11 * h(j + 33.)) * (1. - k * .5); float dash = step(.42, h(j + 50.)) * cut(.0085 * (1. - k) * (1. - abs(r - from) / len) - abs(x)) * step(abs(r - from), len);
        float w = max(hot, dash), all = max(max(flash, w), rings * .62 * (1. - k * .4)); if (all < .01) discard; gl_FragColor = vec4(mix(c, vec3(1.), max(w, rings * .75)), all); }` })); this.mesh.renderOrder = 7; this.mesh.visible = false
  }
  /** `core` 0 leaves out the flash in the middle, so that what is behind stays in sight. */
  show(at: Vector3, cam: Camera, size: number, k: number, seed = 0, core = 1) { this.mesh.visible = k >= 0 && k < 1; this.mesh.position.copy(at); this.mesh.quaternion.copy(cam.quaternion); this.mesh.scale.setScalar(size); this.u['k']!.value = Math.floor(Math.max(0, k) * 6) / 6; this.u['s']!.value = seed; this.u['core']!.value = core }
}
/** Dust that rolls away from a place on the ground: round, two flat tones, soft only at the rim. */
export class Dust {
  group = new Group(); private u: { k: { value: number }; s: { value: number }; a: { value: Color }; b: { value: Color } }[] = []
  /** Dust on dry ground, spray in water. */ tint(tone: string, lit: string) { for (const u of this.u) { u.a.value.set(tone); u.b.value.set(lit) } }
  constructor(n = 9, tone = '#3a3350', lit = '#8d84b4') {
    for (let i = 0; i < n; i++) { const u = { k: { value: 1 }, s: { value: i * 7.3 }, a: { value: new Color(tone) }, b: { value: new Color(lit) } }; this.u.push(u)
      const m = new Mesh(new PlaneGeometry(2, 2), new ShaderMaterial({ transparent: true, depthWrite: false, uniforms: u, vertexShader: 'varying vec2 p; void main(){ p = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: `uniform float k, s; uniform vec3 a, b; varying vec2 p; float h(vec2 x){ return fract(sin(dot(x, vec2(12.9, 78.2)) + s) * 43758.5); } float no(vec2 x){ vec2 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1., 0.)), f.x), mix(h(i + vec2(0., 1.)), h(i + 1.), f.x), f.y); }
        void main(){ float lump = no(p * 2.6 + s) * .6 + no(p * 5.5 - s) * .4, r = length(p) + (lump - .5) * .55, v = 1. - smoothstep(.62, .80, r + k * k * .75), top = smoothstep(.02, .10, p.y * .5 + p.x * .2 + (lump - .45) * .9 - .06); if (v < .01) discard; gl_FragColor = vec4(mix(a, b, top * (1. - k * .4)), v * .88 * (1. - k * .5)); }` })); m.renderOrder = 4; this.group.add(m) } this.group.visible = false
  }
  /** `t` in seconds since the ground was struck. */
  show(at: Vector3, cam: Camera, t: number, size = 1, long = 1.3) { this.group.visible = t >= 0 && t < long; const n = this.u.length, k = Math.floor(Math.max(0, t) * 12) / 12 / long, go = 1 - Math.exp(-k * 4.5); this.group.children.forEach((o, i) => { const f = i / n, a = f * Math.PI * 2 + i, d = (.18 + .95 * go * (.55 + .45 * Math.sin(i * 5.1) ** 2)) * size; o.position.set(at.x + Math.cos(a) * d, at.y + (.06 + .30 * go * Math.abs(Math.sin(i * 3.3))) * size, at.z + Math.sin(a) * d); o.quaternion.copy(cam.quaternion); o.scale.setScalar((.13 + .34 * go * (.6 + .4 * Math.sin(i * 9.1))) * size); this.u[i]!.k.value = k }) }
}
/** Stone that breaks off and falls upwards: gravity is awake here. */
export class Chips {
  group = new Group(); private v: Vector3[] = []; private spin: Vector3[] = []; private from = new Vector3()
  constructor(n = 18, base = '#8f8b94', fire = '#49bfff', edge = '#b79cff') { const m = stone(base, fire, edge, 6); for (let i = 0; i < n; i++) { const r = (k: number) => { const x = Math.sin((i + 1) * k) * 43758.5453; return x - Math.floor(x) }, s = .04 + .12 * r(3.3) ** 2, o = new Mesh(rock(80 + i, s, s * (.7 + r(9.1)), s), m), g = o.geometry; g.setAttribute('draw', g.getAttribute('position').clone()); const d = g.getAttribute('draw').array as Float32Array; d.forEach((_, j) => { d[j] = d[j]! * .5 + i }); this.v.push(new Vector3((r(12.9) - .5) * 5, (r(78.2) - .2) * 4.5, (r(37.7) - .35) * -5)); this.spin.push(new Vector3(r(5.5) * 14, r(6.6) * 14, r(7.7) * 14)); this.group.add(o) } this.group.visible = false }
  show(at: Vector3, t: number) { this.group.visible = t >= 0; this.from.copy(at); const k = (1 - Math.exp(-t * 3.2)) / 3.2; this.group.children.forEach((o, i) => { o.position.copy(this.from).addScaledVector(this.v[i]!, k); o.position.y += t * t * .5; o.rotation.set(this.spin[i]!.x * k, this.spin[i]!.y * k, this.spin[i]!.z * k) }) }
}
/** A ring of force that runs along the ground. `k` runs 0 to 1. */
export class Wave {
  mesh: Mesh; private u = { k: { value: 1 }, c: { value: new Color('#7fe9ff') } }
  constructor(size = 6) {
    this.mesh = new Mesh(new PlaneGeometry(size, size), new ShaderMaterial({ transparent: true, depthWrite: false, side: DoubleSide, blending: AdditiveBlending, uniforms: this.u, vertexShader: 'varying vec2 p; void main(){ p = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `uniform float k; uniform vec3 c; varying vec2 p; float h(float x){ return fract(sin(x * 57.3) * 43758.5); }
      void main(){ float r = length(p) / ${(size / 2).toFixed(1)}, a = atan(p.y, p.x), n = h(floor(a * 9.)) * .10, at = sqrt(k) * .95; float line = step(at - .10 * (1. - k) - n * (1. - k), r) * step(r, at), thin = step(abs(r - at * .72), .008); float v = line * (.5 + .5 * step(.4, h(floor(a * 9.) + 3.))) + thin * .5; gl_FragColor = vec4(mix(c, vec3(1.), line * .4) * v * (1. - k), v * (1. - k)); }` })); this.mesh.rotation.x = -Math.PI / 2; this.mesh.position.y = .012; this.mesh.visible = false
  }
  show(k: number) { this.mesh.visible = k >= 0 && k < 1; this.u.k.value = Math.max(0, k) }
}
/** A pane of light to push against, where the move needs a wall. It stands across the way the hero looks. */
export class Shield {
  mesh: Mesh; private u = { press: { value: 0 } }
  constructor() {
    this.mesh = new Mesh(new PlaneGeometry(1.5, 2.1), new ShaderMaterial({ transparent: true, depthWrite: false, side: DoubleSide, uniforms: this.u, vertexShader: 'varying vec2 p; void main(){ p = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `uniform float press; varying vec2 p;
      void main(){ vec2 e = vec2(.75, 1.05) - abs(p); float cut = e.x + e.y - .16; if (cut < 0.) discard; float edge = 1. - step(.022, min(min(e.x, e.y), cut * .7)), grid = step(.965, max(cos(p.x * 25.13), cos(p.y * 25.13))) * .35, hand = min(length(p - vec2(.29, .42)), length(p + vec2(.29, -.42))), ring = step(abs(hand - .16 - .10 * press), .010) * press, glow = step(hand, .15 + .10 * press) * .30;
        float a = max(max(edge, ring), .13 + grid * .5 + glow); gl_FragColor = vec4(mix(vec3(.04, .30, .95), vec3(.45, .88, 1.), max(max(edge, ring), glow)), a); }` })); this.mesh.visible = false
  }
  /** `press`: 0 arms long, 1 nose near it */
  show(z: number, press: number) { this.mesh.visible = true; this.mesh.position.set(0, 1.06, z); this.u.press.value = press }
}
