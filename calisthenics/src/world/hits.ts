/** What a hit looks like: a crescent behind the fist, a star where it lands, rock that flies. */
import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, DoubleSide, Group, Mesh, PlaneGeometry, ShaderMaterial, Vector3, type Camera } from 'three'
import { dark } from './ink.ts'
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
}
/** A torn star, drawn flat to the camera. `k` runs 0 to 1 over about a quarter of a second. */
export class Star {
  mesh: Mesh; private u: Record<string, { value: any }>
  constructor(colour = '#7fe9ff') {
    this.u = { k: { value: 1 }, s: { value: 0 }, c: { value: new Color(colour) } }
    this.mesh = new Mesh(new PlaneGeometry(2, 2), new ShaderMaterial({ transparent: true, depthWrite: false, uniforms: this.u, vertexShader: 'varying vec2 p; void main(){ p = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: `uniform float k, s; uniform vec3 c; varying vec2 p; float h(float x){ return fract(sin(x * 91.7 + s * 3.7) * 43758.5453); }
      void main(){ float a = atan(p.y, p.x) / 6.28318 * 22., i = floor(a), f = abs(fract(a) - .5) * 2., r = length(p), len = (.25 + .75 * h(i)) * (.35 + .65 * sqrt(k)), spike = len * (1. - f) , inner = spike * (1. - k * k) ; float body = step(r, spike) * step(spike * k * 1.02 - .02, r), hot = step(r, inner * .72) * step(spike * k, r); float ring = step(abs(r - .30 - .62 * sqrt(k) - .03 * h(floor(a * 1.7))), .022 * (1. - k) * step(.35, h(floor(a * .6) + 3.))); if (body + ring < .5) discard; gl_FragColor = vec4(mix(c, vec3(1.), max(hot, ring)), 1.); }` })); this.mesh.renderOrder = 7; this.mesh.visible = false
  }
  show(at: Vector3, cam: Camera, size: number, k: number, seed = 0) { this.mesh.visible = k >= 0 && k < 1; this.mesh.position.copy(at); this.mesh.quaternion.copy(cam.quaternion); this.mesh.scale.setScalar(size); this.u['k']!.value = Math.max(0, k); this.u['s']!.value = seed }
}
/** Stone that breaks off and falls upwards: gravity is awake here. */
export class Chips {
  group = new Group(); private v: Vector3[] = []; private spin: Vector3[] = []; private from = new Vector3()
  constructor(n = 18, base = '#120e26', fire = '#ff2238', edge = '#7a4dff') { const m = dark(base, fire, edge, 6); for (let i = 0; i < n; i++) { const r = (k: number) => { const x = Math.sin((i + 1) * k) * 43758.5453; return x - Math.floor(x) }, s = .04 + .12 * r(3.3) ** 2, o = new Mesh(rock(80 + i, s, s * (.7 + r(9.1)), s), m), g = o.geometry; g.setAttribute('draw', g.getAttribute('position').clone()); const d = g.getAttribute('draw').array as Float32Array; d.forEach((_, j) => { d[j] = d[j]! * .5 + i }); this.v.push(new Vector3((r(12.9) - .5) * 5, (r(78.2) - .2) * 4.5, (r(37.7) - .35) * -5)); this.spin.push(new Vector3(r(5.5) * 14, r(6.6) * 14, r(7.7) * 14)); this.group.add(o) } this.group.visible = false }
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
