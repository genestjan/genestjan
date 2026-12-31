/** Where the story happens. Flat shapes, one hard shadow and an ink line, like everything else that is drawn here. */
import { BoxGeometry, type BufferGeometry, CanvasTexture, Color, CylinderGeometry, DoubleSide, Group, Mesh, PlaneGeometry, ShaderMaterial, SphereGeometry, SRGBColorSpace, TorusGeometry, Vector2 } from 'three'
import { NOISE } from './aura.ts'
import { dressed } from './gear.ts'
import { inkLine, light, paint } from './ink.ts'
import type { V3 } from './pose.ts'

/** Any solid thing: painted, with a line round it. */
export function thing(g: BufferGeometry, colour: string, at: V3 = [0, 0, 0], turn: V3 = [0, 0, 0], round = false): Group {
  const flat = g; if (round) flat.computeVertexNormals(); dressed(flat); const o = new Group(); o.add(new Mesh(flat, paint('cloth', colour)), new Mesh(flat, inkLine())); o.position.set(...at); o.rotation.set(...turn); o.traverse(m => { m.frustumCulled = false }); return o
}
export const box = (w: number, h: number, d: number, colour: string, at: V3, turn?: V3) => thing(new BoxGeometry(w, h, d), colour, at, turn)

/** A floor or a wall: tiles, cracks, a pool of light, and darkness further out. */
export function surface(w: number, h: number, o: { base: string; line: string; lit?: string; tile?: [number, number]; pool?: [number, number, number]; cracks?: number; brick?: boolean; crackAt?: [number, number]; glow?: string }) {
  const c = (x: string) => ({ value: new Color(x) })
  return new Mesh(new PlaneGeometry(w, h), new ShaderMaterial({ side: DoubleSide, uniforms: { t: light.time, base: c(o.base), line: c(o.line), lit: c(o.lit ?? '#8a7bff'), glow: c(o.glow ?? '#46d7ff'), tile: { value: new Vector2(...(o.tile ?? [.6, .6])) }, pool: { value: [...(o.pool ?? [0, 0, 1.6])] }, cracks: { value: o.cracks ?? 0 }, brick: { value: o.brick ? .5 : 0 }, from: { value: new Vector2(...(o.crackAt ?? [0, 0])) } },
    vertexShader: 'varying vec2 p; void main(){ p = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform vec3 base, line, lit, glow, pool; uniform vec2 tile, from; uniform float t, cracks, brick; varying vec2 p; ${NOISE}
    float cut(float d){ return clamp(.5 - d / max(fwidth(d), 1e-5), 0., 1.); }
    void main(){ vec2 q = p / tile; q.x += brick * mod(floor(q.y), 2.); vec2 i = floor(q), f = fract(q); float r = length((p - pool.xy) / pool.z), n = noise(p * 3.1), k = hash(i + 3.);
      vec3 c = base * (.80 + .30 * k); c = mix(c, c * .55, step(.55, noise(p * 1.3 + 9.) * .7 + r * .25)); float light = 1. - smoothstep(.55, 1.25, r + (n - .5) * .22); c = mix(c * .42, c, light); c = mix(c, c * 1.35 + lit * .10, step(r + (n - .5) * .16, .62));
      vec2 e = min(f, 1. - f) * tile; c = mix(c, line, cut(min(e.x, e.y) - .0055) * .9);
      if (cracks > 0.) { vec2 v = p - from; float a = atan(v.y, v.x), d = length(v), s = 0.; for (int j = 0; j < 9; j++) { float b = float(j) * .698 + .35 * sin(float(j) * 7.3), w = b + .16 * (noise(vec2(d * 9., float(j) * 5.)) - .5) * 3. * min(1., d * 4.); float g = abs(sin((a - w) * .5)) * 2. * d; s = max(s, cut(g - .017 * (1. - d / (cracks * (.6 + .5 * hash(vec2(float(j), 2.)))))) * step(d, cracks)); } c = mix(c, mix(vec3(.01, .0, .03), glow, smoothstep(.75, .1, d / cracks) * (.8 + .2 * sin(t * 4.))), s); }
      gl_FragColor = vec4(c, 1.);
      #include <colorspace_fragment>
    }` }))
}
/** A picture painted on a canvas, hung somewhere. */
export function hung(w: number, h: number, draw: (g: CanvasRenderingContext2D, w: number, h: number) => void, dots = 256) {
  const c = document.createElement('canvas'); c.width = Math.round(w * dots); c.height = Math.round(h * dots); draw(c.getContext('2d')!, c.width, c.height); const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace
  return new Mesh(new PlaneGeometry(w, h), new ShaderMaterial({ transparent: true, uniforms: { p: { value: t } }, vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'uniform sampler2D p; varying vec2 u; void main(){ gl_FragColor = texture2D(p, u);\n#include <colorspace_fragment>\n}' }))
}
export const at = <T extends Mesh | Group>(o: T, p: V3, turn: V3 = [0, 0, 0]): T => { o.position.set(...p); o.rotation.set(...turn); return o }

/** Dado's chair. He looks after it himself and it shows. */
export function chair(): Group {
  const g = new Group(), steel = '#3b3f58', seat = '#7a2f2f'
  for (const s of [1, -1]) {
    g.add(thing(new TorusGeometry(.29, .020, 8, 28), '#1c1c26', [s * .30, .31, -.06], [0, Math.PI / 2, 0]), thing(new TorusGeometry(.245, .008, 6, 24), '#c9b27a', [s * .335, .31, -.06], [0, Math.PI / 2, 0]), thing(new CylinderGeometry(.035, .035, .05, 10), steel, [s * .30, .31, -.06], [0, 0, Math.PI / 2]))
    for (let i = 0; i < 6; i++) g.add(box(.008, .56, .012, steel, [s * .30, .31, -.06], [i * Math.PI / 6, 0, 0]))
    g.add(thing(new TorusGeometry(.055, .018, 8, 14), '#1c1c26', [s * .20, .075, .36], [0, Math.PI / 2, 0]), box(.03, .30, .03, steel, [s * .21, .30, .30], [.25, 0, 0]), box(.035, .03, .36, steel, [s * .27, .68, .04]), box(.03, .24, .03, steel, [s * .25, .57, .18]), box(.03, .52, .03, steel, [s * .22, .72, -.22], [-.12, 0, 0]), box(.13, .02, .16, steel, [s * .11, .12, .50], [-.2, 0, 0]))
  }
  g.add(box(.44, .06, .42, seat, [0, .44, .02]), box(.42, .40, .05, seat, [0, .74, -.21], [-.12, 0, 0])); return g
}
/** A dumbbell that went through the floor seven years ago and has not moved since. */
export function sunk(at_: V3, turn = 0, size = 1): Group {
  const g = new Group(); for (const s of [1, -1]) g.add(thing(new CylinderGeometry(.13, .13, .12, 6), '#2c3047', [s * .17, 0, 0], [0, 0, Math.PI / 2])); g.add(thing(new CylinderGeometry(.022, .022, .30, 8), '#9aa0b8', [0, 0, 0], [0, 0, Math.PI / 2])); g.position.set(...at_); g.rotation.set(.12, turn, .22); g.scale.setScalar(size); return g
}
export const stairs = (n: number, w: number, colour: string, up = .17, deep = .28): Group => { const g = new Group(); for (let i = 0; i < n; i++) g.add(box(w, up, deep, colour, [0, up * (i + .5), deep * i])); return g }
/** A kettle, because one of the first things people learned was not to pick up the kettle. */
export function kettle(): Group {
  const g = new Group(); g.add(thing(new SphereGeometry(.17, 18, 12, 0, Math.PI * 2, 0, Math.PI * .62), '#b3383e'), thing(new CylinderGeometry(.075, .085, .03, 14), '#8a2a30', [0, .165, 0]), thing(new SphereGeometry(.022, 8, 6), '#1c1c26', [0, .20, 0]), thing(new CylinderGeometry(.016, .032, .17, 8), '#b3383e', [.19, .055, 0], [0, 0, -.85]), thing(new TorusGeometry(.12, .013, 7, 18, Math.PI), '#1c1c26', [0, .15, 0])); return g
}
