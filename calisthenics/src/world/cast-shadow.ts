/** The shadow somebody throws on the floor: their own limbs, laid flat, with a hard edge. Without it a drawn figure floats. */
import { Color, Mesh, PlaneGeometry, ShaderMaterial, Vector2, Vector3, Vector4 } from 'three'
import type { Hero } from './hero.ts'
import { light } from './ink.ts'

/** From, to, how thick at each end (metres on a grown body). */
const LIMBS: [string, string, number, number][] = [['footL', 'toeL', .055, .05], ['footR', 'toeR', .055, .05], ['shinL', 'footL', .07, .045], ['shinR', 'footR', .07, .045], ['thighL', 'shinL', .10, .07], ['thighR', 'shinR', .10, .07], ['hips', 'chest', .16, .19], ['neck', 'head', .07, .11], ['armL', 'foreL', .065, .05], ['armR', 'foreR', .065, .05], ['foreL', 'handL', .05, .055], ['foreR', 'handR', .05, .055]]
const N = LIMBS.length

export class CastShadow {
  readonly mesh: Mesh<PlaneGeometry, ShaderMaterial>; private seg = Array.from({ length: N }, () => new Vector4()); private wide = Array.from({ length: N }, () => new Vector2()); private a = new Vector3(); private b = new Vector3()
  constructor() {
    this.mesh = new Mesh(new PlaneGeometry(1, 1), new ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, uniforms: { seg: { value: this.seg }, wide: { value: this.wide }, c: { value: new Color() }, k: { value: .62 } },
      vertexShader: 'varying vec2 p; void main(){ vec4 w = modelMatrix * vec4(position, 1.); p = w.xz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: /* glsl */`uniform vec4 seg[${N}]; uniform vec2 wide[${N}]; uniform vec3 c; uniform float k; varying vec2 p;
      void main(){ float d = 1e3; for (int i = 0; i < ${N}; i++) { vec2 a = p - seg[i].xy, b = seg[i].zw - seg[i].xy; float t = clamp(dot(a, b) / max(dot(b, b), 1e-5), 0., 1.); d = min(d, length(a - b * t) - mix(wide[i].x, wide[i].y, t)); }
        float w = max(fwidth(d), 1e-4), v = clamp(.5 - d / w, 0., 1.); if (v < .01) discard; gl_FragColor = vec4(c, v * k);
        #include <colorspace_fragment>
      }` }))
    this.mesh.rotation.x = -Math.PI / 2; this.mesh.frustumCulled = false; this.mesh.renderOrder = 1
  }
  /** `level`: the height of the floor; null when every foot stands on something else (stairs): then only the lowest foot leaves a patch. */
  cast(h: Hero, level: number | null) {
    const m = h.group.matrixWorld, size = m.getMaxScaleOnAxis(), key = light.key.value, k = .62 / Math.max(.35, key.y), dx = -key.x * k, dz = -key.z * k, at = (n: string, v: Vector3) => v.copy(h.frame.pos[h.body.id[n]!]!).applyMatrix4(m)
    const sole = Math.min(at('footL', this.a).y, at('footR', this.b).y) - .045 * size, y0 = level ?? sole; let x0 = 1e3, x1 = -1e3, z0 = 1e3, z1 = -1e3
    LIMBS.forEach(([from, to, ra, rb], i) => {
      const a = at(from, this.a), b = at(to, this.b), s = this.seg[i]!, up = Math.max(0, a.y - y0), vp = Math.max(0, b.y - y0), near = level !== null || i < 2 && Math.min(a.y, b.y) - y0 < .12 * size
      s.set(a.x + dx * up, a.z + dz * up, b.x + dx * vp, b.z + dz * vp); this.wide[i]!.set(near ? ra * size : -9, near ? rb * size : -9); if (!near) return
      const r = Math.max(ra, rb) * size + .02; x0 = Math.min(x0, s.x - r, s.z - r); x1 = Math.max(x1, s.x + r, s.z + r); z0 = Math.min(z0, s.y - r, s.w - r); z1 = Math.max(z1, s.y + r, s.w + r)
    })
    this.mesh.visible = x1 > x0; if (!this.mesh.visible) return
    this.mesh.position.set((x0 + x1) / 2, y0 + .008, (z0 + z1) / 2); this.mesh.scale.set(x1 - x0, z1 - z0, 1); this.mesh.updateMatrixWorld(); (this.mesh.material.uniforms['c']!.value as Color).copy(light.shade.value).multiplyScalar(.10)
  }
  dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose() }
}
