/** Dado's gym on the night of the first fight: under water, the roof gone, violet dusk in the hole. Drawn once, seen from every side. */
import { BufferAttribute, BufferGeometry, Color, DoubleSide, Group, Mesh, PlaneGeometry, ShaderMaterial, Vector2, Vector4 } from 'three'
import { NOISE } from './aura.ts'
import type { Sky } from './backdrop.ts'
import { light } from './ink.ts'
import { box, sunk } from './places.ts'

export const DUSK: Sky = { top: '#33206b', mid: '#7a4fc0', low: '#d9a0e6', glow: '#c9a4ff' }
/** How far up the water comes. Feet stand in it. */ export const LEVEL = .045
const rnd = (i: number) => { const x = Math.sin(i * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x) }
const POS = 'varying vec3 p; void main(){ vec4 w = modelMatrix * vec4(position, 1.); p = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }'
const CUT = 'float cut(float x, float a){ float w = fwidth(x) + .002; return smoothstep(a - w, a + w, x); }'

/** A wall that broke off at the top: `n` steps along, each its own height. */
function ruin(width: number, low: number, high: number, seed: number, m: ShaderMaterial): Mesh {
  const n = 26, P: number[] = [], g = new BufferGeometry(); let last = low
  const top = Array.from({ length: n + 1 }, (_, i) => { last += (low + (high - low) * rnd(seed + Math.floor(i / 4)) - last) * .55 + (rnd(seed + i * 3) - .5) * .42; return last })
  for (let i = 0; i < n; i++) { const a = (i / n - .5) * width, b = ((i + 1) / n - .5) * width, s = top[i]!, t = top[i + 1]!; P.push(a, -.3, 0, b, -.3, 0, b, t, 0, a, -.3, 0, b, t, 0, a, s, 0) }
  g.setAttribute('position', new BufferAttribute(new Float32Array(P), 3)); g.setAttribute('uv', new BufferAttribute(Float32Array.from({ length: P.length / 3 * 2 }, (_, i) => (i % 2 ? P[(i >> 1) * 3 + 1]! - top[Math.min(n, Math.floor((i >> 1) / 6) + ([1, 2, 4].includes((i >> 1) % 6) ? 1 : 0))]! : P[(i >> 1) * 3]!)), 2)); return new Mesh(g, m)
}

export class Hall {
  group = new Group()
  private u = { t: light.time, dim: { value: 0 }, fire: { value: 0 }, /** where the hero and the Keeper stand, for the rings round them */ who: { value: new Vector4(0, 0, 0, 2.3) }, stir: { value: 0 }, at: { value: new Vector2() } }
  constructor() {
    const c = (x: string) => ({ value: new Color(x) })
    const concrete = new ShaderMaterial({ side: DoubleSide, uniforms: { ...this.u, base: c('#57566a'), line: c('#0b0a14'), dusk: c('#a77be6') }, vertexShader: 'varying vec2 u; ' + POS.replace('{ vec4', '{ u = uv; vec4'), fragmentShader: `uniform vec3 base, line, dusk; uniform float t, dim, fire; varying vec3 p; varying vec2 u; ${NOISE}${CUT}
      void main(){ vec2 q = vec2(u.x, p.y); float n = noise(q * 1.7), m = fbm(q * vec2(.7, 2.6) + 4.);
        vec3 c = base * mix(.42, .72, cut(p.y * .22 + n * .5, .66)); c = mix(c, c * .62, cut(m, .55));                                         // dark at the foot, lighter where the dusk comes over
        vec2 b = vec2(q.x / 2.1 + .5 * mod(floor(q.y / 1.25), 2.), q.y / 1.25), f = abs(fract(b) - .5); float e = min((.5 - f.x) * 2.1, (.5 - f.y) * 1.25); c = mix(c, line, (1. - cut(e, .008)) * .75);
        float k = abs(noise(q * 1.15 + 3. * noise(q * 2.7)) - .5); c = mix(c, line, (1. - cut(k, .010)) * step(.70, noise(q * .6 + 8.)) * .9);     // cracks
        c = mix(c, c * .5 + vec3(.02, .05, .08), (1. - cut(p.y + .10 * sin(q.x * 2.3 + t * .5), .26)) * .8);                                 // wet up to here
        c = mix(c, dusk * .85, 1. - cut(-u.y, .045)); c = mix(c, line, step(-u.y, .075) * step(.045, -u.y));                                  // light on the broken edge
        gl_FragColor = vec4(c * (1. - dim * .72), 1.);
        #include <colorspace_fragment>
      }` })
    const water = new Mesh(new PlaneGeometry(26, 26), new ShaderMaterial({ uniforms: { ...this.u, deep: c('#101a2c'), sky: c('#5a4390'), lit: c('#b7a5e8'), blue: c('#4fc4ff') }, vertexShader: POS, fragmentShader: `uniform vec3 deep, sky, lit, blue; uniform vec4 who; uniform float t, dim, fire, stir; varying vec3 p; ${NOISE}${CUT}
      float ring(vec2 q, float s){ float r = length(q), w = noise(q * 2.4 + s) * .10, a = 0.; for (int i = 0; i < 3; i++) { float k = fract(t * .28 + float(i) / 3. + s), at = .22 + k * 1.5; a = max(a, step(abs(r + w - at), .012 * (1. - k) + .003) * step(.30, noise(vec2(atan(q.y, q.x) * 2.2 + s, at * 3.)))); } return a; }
      void main(){ vec3 v = normalize(cameraPosition - p); float far = 1. - v.y, d = length(p.xz - cameraPosition.xz); vec2 q = p.xz;
        float w = fbm(vec2(q.x * .9 + .25 * sin(q.y * 2. + t * .7), q.y * 2.6 - t * .16)), g = far * .62 + w * .55;                          // the sky lies on it in flat, broken strips
        vec3 c = mix(deep, mix(deep, sky, .45), cut(g, .72)); c = mix(c, sky, cut(g, .87) * .9); c = mix(c, lit, cut(w * .7 + far * .35, .80) * .7);
        c = mix(c, c * .45, cut(fbm(q * 1.5 + vec2(t * .05, 9.)), .60) * .8);
        float hero = length(q - who.xy), wall = max(abs(q.x), abs(q.y)); c = mix(c, deep * .5, smoothstep(4.2, 6.6, wall) * .8);
        c = mix(c, blue * .75, cut(fire * (1.25 - hero * .95) + (w - .5) * 1.7, .62) * .55); c = mix(c, vec3(.85, .97, 1.), cut(fire * (.95 - hero * 1.2) + (w - .5) * 2.1, .74) * .75);      // his light on the water
        c = mix(c, mix(lit, vec3(1.), .4), max(ring(q - who.xy, .0), ring((q - who.zw) * .62, .37)) * .8); c = mix(c, vec3(.8, .92, 1.), ring((q - who.xy) * .5, .2) * stir);
        gl_FragColor = vec4(c * (1. - dim * .60) , 1.);
        #include <colorspace_fragment>
      }` })); water.rotation.x = -Math.PI / 2; water.position.y = LEVEL
    const wall = (w: number, low: number, high: number, seed: number, x: number, z: number, turn: number) => { const o = ruin(w, low, high, seed, concrete); o.position.set(x, 0, z); o.rotation.y = turn; return o }
    this.group.add(water, wall(15, 2.1, 4.3, 3, 0, 7.2, 0), wall(15, 1.9, 4.0, 41, 0, -7.2, 0), wall(15, 2.0, 4.6, 17, -6.8, 0, Math.PI / 2), wall(15, 2.2, 4.2, 29, 6.8, 0, Math.PI / 2))
    const steel = '#34334a', post = (x: number, z: number, h: number, i: number) => { const g = new Group(); g.add(box(.52, h, .52, '#4c4a62', [0, h / 2 - .1, 0], [0, i * .2, 0]), box(.40, .5, .40, '#4c4a62', [.05, h + .05, .02], [.18, i, .22])); for (let k = 0; k < 3; k++) g.add(box(.025, .8, .025, '#1b1826', [(k - 1) * .13, h + .42, .08], [.3 * (k - 1), 0, .35 * (k - 1) + .1])); g.position.set(x, 0, z); return g }
    this.group.add(post(-4.6, 4.7, 3.3, 1), post(4.5, 4.9, 4.4, 2), post(-4.7, -4.4, 4.2, 3), post(4.7, -4.6, 2.9, 4), post(-5.4, .4, 2.6, 5), post(5.4, .2, 3.6, 6))
    this.group.add(sunk([-1.7, .08, 3.2], .6, 1.5), sunk([2.1, .06, 1.1], -.5, 1.35), sunk([-2.2, .07, -1.4], 1.2, 1.4), sunk([1.5, .06, -2.9], .2, 1.5), sunk([3.2, .07, 3.0], 1.0, 1.7), sunk([-3.3, .06, .9], -.8, 1.6), box(1.5, .09, .36, steel, [3.5, .40, -1.4], [.12, .5, .10]), box(.08, .5, .3, steel, [3.0, .18, -1.2], [0, .5, 0]))
    for (let i = 0; i < 11; i++) { const a = i * 2.4, r = 3.6 + rnd(i) * 2.2; this.group.add(box(.5 + rnd(i + 20) * .7, .35 + rnd(i + 40) * .5, .5 + rnd(i + 60) * .6, '#514f66', [Math.sin(a) * r, .10, Math.cos(a) * r], [rnd(i + 5) * .9, a, rnd(i + 9) * .9])) }
    this.group.traverse(o => { if ((o as Mesh).isMesh) { o.renderOrder = -9; o.frustumCulled = false } }); this.group.visible = false
  }
  /** `dim`: how dark it goes round the fighters. `stir`: how rough the water is. */
  set(dim: number, fire: number, hero: [number, number], foe: [number, number], stir: number) { this.u.dim.value = dim; this.u.fire.value = fire; this.u.who.value.set(...hero, ...foe); this.u.stir.value = Math.min(1, Math.max(0, stir)) }
}
