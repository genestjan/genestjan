/** What stands round the character in a demonstration: floor, props, and a camera that always fits the whole move. */
import { AdditiveBlending, Box3, BoxGeometry, BufferAttribute, type BufferGeometry, CylinderGeometry, DoubleSide, Group, type Material, Mesh, PerspectiveCamera, PlaneGeometry, ShaderMaterial, SphereGeometry, TorusGeometry, TubeGeometry, CatmullRomCurve3, Vector3 } from 'three'
import type { Hero } from './hero.ts'
import { inkLine, light, paint } from './ink.ts'
import type { Move, Prop } from './moves.ts'

const plain = (g: BufferGeometry) => { const n = g.getAttribute('position').count, one = (k: string, v: number) => g.setAttribute(k, new BufferAttribute(new Float32Array(n).fill(v), 1)); one('edge', 1); one('mark', 0); one('zone', 0); one('zk', 0); g.setAttribute('draw', new BufferAttribute(new Float32Array(n * 3), 3)); return g }
const solid = (g: BufferGeometry, colour: string) => { const o = new Group(); plain(g); o.add(new Mesh(g, paint('cloth', colour)), new Mesh(g, inkLine())); return o }
const tube = (a: Vector3, b: Vector3, r: number, colour: string) => { const d = b.clone().sub(a), g = new CylinderGeometry(r, r, d.length(), 12), o = solid(g, colour); o.position.copy(a).addScaledVector(d, .5); o.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), d.normalize()); return o }
const STEEL = '#9aa3b8', WOOD = '#8a5b3c', BLOCK = '#3a3d4c'

/** A ring of marks on the floor that turns slowly. */
export const disc = (r = 1.5) => { const m = new Mesh(new PlaneGeometry(r * 2, r * 2), new ShaderMaterial({ transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide, uniforms: { time: light.time, c: light.rim, k: { value: 1 } },
  vertexShader: 'varying vec2 p; void main(){ p = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
  fragmentShader: /* glsl */`uniform float time, k; uniform vec3 c; varying vec2 p;
  float ring(float d, float r, float w){ return smoothstep(w, w * .4, abs(d - r)); }
  void main(){ float d = length(p) / ${r.toFixed(2)}, a = atan(p.y, p.x); float v = ring(d, .92, .008) + ring(d, .84, .004) * .7 + ring(d, .5, .004) * .4;
  float t = a + time * .12; v += step(.5, fract(t * 11.459)) * ring(d, .88, .025) * .55; v += smoothstep(.94, 1., cos((a - time * .2) * 3.)) * step(.5, d) * step(d, .84) * .35; v += (1. - smoothstep(0., .95, d)) * .16; gl_FragColor = vec4(c * v * k, v * k); }` })); m.rotation.x = -Math.PI / 2; m.position.y = .002; return m }

export function props(list: Prop[], hero: Hero) {
  const g = new Group(), hands = () => (['handL', 'handR'] as const).map(n => hero.frame.pos[hero.body.id[n]!]!.clone())
  const updates: (() => void)[] = []
  for (const p of list) {
    if (p.kind === 'bar') { const y = p.y, z = p.z ?? 0; g.add(tube(new Vector3(-1.05, y, z), new Vector3(1.05, y, z), .017, STEEL), tube(new Vector3(-1.05, 0, z), new Vector3(-1.05, y + .03, z), .026, BLOCK), tube(new Vector3(1.05, 0, z), new Vector3(1.05, y + .03, z), .026, BLOCK)) }
    if (p.kind === 'box') { const b = solid(new BoxGeometry(p.w ?? 1, p.y, p.d ?? .4), WOOD); b.position.set(0, p.y / 2, p.z); g.add(b) }
    if (p.kind === 'rails') for (const s of [-1, 1]) { const l = (p.len ?? .5) / 2; g.add(tube(new Vector3(s * p.x, p.y, -l), new Vector3(s * p.x, p.y, l), .019, STEEL), tube(new Vector3(s * p.x, 0, -l * .8), new Vector3(s * p.x, p.y, -l * .8), .014, BLOCK), tube(new Vector3(s * p.x, 0, l * .8), new Vector3(s * p.x, p.y, l * .8), .014, BLOCK)) }
    if (p.kind === 'wall') { const m = new Mesh(new PlaneGeometry(2.2, 2.5), new ShaderMaterial({ transparent: true, side: DoubleSide, depthWrite: false, uniforms: { c: light.rim }, vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'uniform vec3 c; varying vec2 u; void main(){ vec2 e = min(u, 1. - u) * vec2(2.2, 2.5); float l = step(min(e.x, e.y), .012); vec2 q = fract(u * vec2(4., 6.) + vec2(step(.5, fract(u.y * 3.)) * .5, 0.)); float b = step(q.x, .03) + step(q.y, .04); gl_FragColor = vec4(mix(vec3(.16, .16, .22), c, l), max(l, .42 + b * .16)); }' })); m.position.set(0, 1.25, p.z); g.add(m) }
    if (p.kind === 'pole') g.add(tube(new Vector3(p.x, 0, p.z), new Vector3(p.x, 2.7, p.z), .024, STEEL))
    if (p.kind === 'post') g.add(tube(new Vector3(p.x, 0, p.z), new Vector3(p.x, 1.35, p.z), .024, STEEL))
    if (p.kind === 'rings') for (const s of [-1, 1]) { const t = solid(new TorusGeometry(.09, .014, 10, 28), WOOD); t.rotation.y = Math.PI / 2; t.position.set(s * p.x, p.y - .09, 0); g.add(t, tube(new Vector3(s * p.x, p.y, 0), new Vector3(s * p.x, p.y + 1, 0), .007, BLOCK)) }
    if (p.kind === 'weight') { const w = new Group(); w.add(tube(new Vector3(-.07, 0, 0), new Vector3(.07, 0, 0), .014, STEEL)); for (const s of [-1, 1]) { const e = solid(new SphereGeometry(.034, 14, 10), BLOCK); e.position.x = s * .085; w.add(e) } g.add(w); updates.push(() => { const i = hero.body.id['handL']!, k = hero.body.joints[hero.body.id['f31L']!]!.clone().sub(hero.body.joints[i]!).multiplyScalar(.95).applyQuaternion(hero.frame.rot[i]!); w.position.copy(hero.frame.pos[i]!).add(k) }) }
    if (p.kind === 'band') { const m = new Mesh(new TubeGeometry(new CatmullRomCurve3([new Vector3(), new Vector3(0, .1, 0), new Vector3(0, .2, 0)]), 16, .007, 6), paint('cloth', '#ff3a2a')); g.add(m); updates.push(() => { const [a, b] = hands(), foot = hero.frame.pos[hero.body.id['footL']!]!; const c = p.from === 'hands' ? [a!, a!.clone().lerp(b!, .5), b!] : [new Vector3(foot.x * .4, 2.32, 0), new Vector3(foot.x, (2.32 + foot.y) / 2, foot.z * .6), foot.clone().add(new Vector3(0, -.08, .04))]; m.geometry.dispose(); const n = new TubeGeometry(new CatmullRomCurve3(c), 16, .007, 6); plain(n); m.geometry = n }) }
  }
  return { group: g, update: () => updates.forEach(f => f()), dispose: () => g.traverse(o => { const m = o as Mesh; if (m.isMesh) { m.geometry.dispose(); (m.material as Material).dispose() } }) }
}

/** Stands back just far enough to see every pose of the move, whatever the shape of the screen. */
export function frame(cam: PerspectiveCamera, hero: Hero, m: Move, room = 1.12) {
  const box: Vector3[] = []
  for (const k of m.keys) { hero.pose(k); for (const n of ['head', 'handL', 'handR', 'footL', 'footR', 'toeL', 'toeR', 'shinL', 'shinR', 'foreL', 'foreR', 'hips']) box.push(hero.frame.pos[hero.body.id[n]!]!.clone()); const h = hero.body.id['head']!; box.push(hero.body.tip['headTop']!.clone().sub(hero.body.joints[h]!).multiplyScalar(1.25).applyQuaternion(hero.frame.rot[h]!).add(hero.frame.pos[h]!)) }
  const b = new Box3().setFromPoints(box), at = b.getCenter(new Vector3()), a = m.yaw * Math.PI / 180, dir = new Vector3(Math.sin(a), .16, Math.cos(a)).normalize(), t = Math.tan(cam.fov * Math.PI / 360)
  cam.position.copy(at).addScaledVector(dir, 4); cam.lookAt(at); cam.updateMatrixWorld()
  let d = 0; const r = new Vector3().setFromMatrixColumn(cam.matrixWorld, 0), u = new Vector3().setFromMatrixColumn(cam.matrixWorld, 1)
  for (const p of box) { const q = p.clone().sub(at), z = q.dot(dir); d = Math.max(d, z + Math.abs(q.dot(r)) / (t * cam.aspect), z + Math.abs(q.dot(u)) / t) }
  cam.position.copy(at).addScaledVector(dir, d * room + .12); cam.lookAt(at); cam.updateMatrixWorld(); return at
}
