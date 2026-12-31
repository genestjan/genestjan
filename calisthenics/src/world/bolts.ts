/** The Count, seen: thin blue lightning that runs over a body that has said a number. Each one stands still for a moment and fades; it never flickers. */
import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, DoubleSide, type Camera, Mesh, ShaderMaterial, Vector3 } from 'three'
import { calm } from './calm.ts'
import type { Hero } from './hero.ts'

const ENDS: [string, string][] = [['armL', 'foreL'], ['foreR', 'handR'], ['thighL', 'shinL'], ['chest', 'armR'], ['shinR', 'footR'], ['handL', 'foreL'], ['shinL', 'footL'], ['foreR', 'armR'], ['chest', 'hips'], ['thighR', 'shinR']]
const SEG = 7, LIFE = .5
export class Bolts {
  mesh: Mesh; /** 0 to 1 */ power = 0
  private list = Array.from({ length: 5 }, (_, i) => ({ from: -9 + i * .1, a: 'hips', b: 'hips', bend: [] as Vector3[], n: i })); private P: BufferAttribute; private K: BufferAttribute
  constructor(colour = '#49bfff') {
    const g = new BufferGeometry(), idx: number[] = [], n = this.list.length * (SEG + 1) * 2; for (let b = 0; b < this.list.length; b++) for (let i = 0; i < SEG; i++) { const s = (b * (SEG + 1) + i) * 2; idx.push(s, s + 1, s + 2, s + 1, s + 3, s + 2) }
    g.setIndex(idx); g.setAttribute('position', this.P = new BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('k', this.K = new BufferAttribute(new Float32Array(n * 2), 2))
    this.mesh = new Mesh(g, new ShaderMaterial({ transparent: true, depthWrite: false, side: DoubleSide, blending: AdditiveBlending, uniforms: { c: { value: new Color(colour) } }, vertexShader: 'attribute vec2 k; varying vec2 v; void main(){ v = k; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'uniform vec3 c; varying vec2 v; void main(){ float e = abs(v.x), core = step(e, .30); gl_FragColor = vec4(mix(c, vec3(1.), core * .9), v.y * max(core, (1. - e) * .8)); }' })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 6
  }
  step(h: Hero, cam: Camera, now: number) {
    const on = this.power > .05 && h.group.visible && !calm.still; this.mesh.visible = on; if (!on) return
    const p = new Vector3(), q = new Vector3(), d = new Vector3(), v = new Vector3(), side = new Vector3(), M = h.group.matrixWorld, at = (n: string, o: Vector3) => { const i = h.body.id[n]; return i === undefined ? null : o.copy(h.frame.pos[i]!).applyMatrix4(M) }
    this.list.forEach((b, j) => {
      if (now - b.from > LIFE || now < b.from) { b.n += 5; const e = ENDS[Math.floor(Math.abs(Math.sin(b.n * 12.7)) * ENDS.length) % ENDS.length]!; b.a = e[0]; b.b = e[1]; b.from = now + (now - b.from > 2 ? j * .11 : 0) ; b.bend = Array.from({ length: SEG + 1 }, (_, i) => { const r = (k: number) => Math.sin(b.n * k + i * 78.2), z = (i % 2 ? 1 : -1) * (.6 + .4 * r(2.3)); return new Vector3(z + r(3.1) * .5, r(5.7) * .5, r(9.3) * .4 + z * .5).multiplyScalar(.030 + .035 * Math.sin(i / SEG * Math.PI)) }) }
      const age = (now - b.from) / LIFE, a = Math.max(0, age < .12 ? age / .12 : 1 - (age - .12) / .88) * Math.min(1, this.power * 1.4), A = at(b.a, p), B = at(b.b, q)
      for (let i = 0; i <= SEG; i++) {
        const s = (j * (SEG + 1) + i) * 2; if (!A || !B) { this.K.setXY(s, -1, 0); this.K.setXY(s + 1, 1, 0); continue }
        d.lerpVectors(A, B, -.15 + 1.3 * i / SEG).add(b.bend[i]!); v.copy(cam.position).sub(d).normalize(); d.addScaledVector(v, .13); side.copy(B).sub(A).cross(v).normalize().multiplyScalar(.030 * Math.sin((i + .35) / (SEG + .7) * Math.PI) + .004)
        this.P.setXYZ(s, d.x + side.x, d.y + side.y, d.z + side.z); this.P.setXYZ(s + 1, d.x - side.x, d.y - side.y, d.z - side.z); this.K.setXY(s, -1, a); this.K.setXY(s + 1, 1, a)
      }
    }); this.P.needsUpdate = this.K.needsUpdate = true
  }
  dispose() { this.mesh.geometry.dispose(); (this.mesh.material as ShaderMaterial).dispose() }
}
