/** Painted skies behind the fighters: flat shapes of colour, torn clouds, a ring of light, falling ash. */
import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, Mesh, PlaneGeometry, Points, ShaderMaterial } from 'three'
import { NOISE } from './aura.ts'
import { light } from './ink.ts'

export interface Sky { top: string; mid: string; low: string; glow: string }
export const NIGHT: Sky = { top: '#050414', mid: '#170d45', low: '#040309', glow: '#4b25c9' }
export const backdrop = (s: Sky = NIGHT, aspect = { value: .5 }) => {
  const c = (x: string) => ({ value: new Color(x) })
  const m = new Mesh(new PlaneGeometry(2, 2), new ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { /** the painted ring in the sky */ halo: { value: 1 }, t: light.time, asp: aspect, top: c(s.top), mid: c(s.mid), low: c(s.low), glow: c(s.glow), /** 0 calm, 1 the whole sky smeared sideways by speed */ rush: { value: 0 }, /** 0 open, 1 dark, so that only the fighters are lit */ dim: { value: 0 }, at: { value: [.5, .56] } },
    vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = vec4(position.xy, 1., 1.); }',
    fragmentShader: `uniform vec3 top, mid, low, glow; uniform float t, asp, rush, dim, halo; uniform vec2 at; varying vec2 u; ${NOISE}
    float cut(float x, float a){ float w = fwidth(x) + .004; return smoothstep(a - w, a + w, x); }
    void main(){ vec2 p = (u - at) * vec2(asp, 1.); float d = length(p), y = u.y; vec3 c = mix(mid, top, smoothstep(.45, 1., y)); c = mix(low, c, smoothstep(.02, .42, y));
      float q = fbm(vec2(p.x * 2.2 + t * .015, p.y * 5.) + 3.), r = fbm(vec2(p.x * 3.4 - t * .02, p.y * 9.) + 9.);          // brush strokes, in three flat tones
      c = mix(c, c * 1.45 + glow * .05, cut(q, .52)); c = mix(c, c * .62, cut(r, .58)); c = mix(c, glow * .45 + c * .5, cut(q * .6 + r * .5 - d * .55, .40) * .55);
      c += glow * .38 * exp(-d * d * 9.); float ring = abs(d - .40 - .012 * (noise(vec2(atan(p.y, p.x) * 6., t * .4)) - .5)); c = mix(c, mix(glow, vec3(1.), .35), (1. - cut(ring, .004)) * .55 * halo * (1. - dim)); c = mix(c, glow, (1. - cut(abs(ring - .018), .0016)) * .4 * halo * (1. - dim));
      c = mix(c, vec3(dot(c, vec3(.3, .5, .2))) * vec3(.75, .78, 1.1), dim * .55) * (1. - dim * (.50 + .30 * smoothstep(.1, .7, d)));
      if (rush > 0.) { float a = fbm(vec2(u.x * .7 + 4., u.y * 38.)), b = fbm(vec2(u.x * 1.3 + 9., u.y * 90.)); vec3 s = mix(low, mid * 1.5, cut(a, .50)); s = mix(s, glow * .8, cut(a * .6 + b * .5, .60)); s = mix(s, vec3(.75, .85, 1.), cut(b, .72) * .8); c = mix(c, s, rush); }
      gl_FragColor = vec4(c, 1.);
      #include <colorspace_fragment>
    }` })); m.frustumCulled = false; m.renderOrder = -10; return m
}
/** Shards of light that rise through the scene. */
export const shards = (n = 70, colour = '#9fe8ff', box = [3.2, 3.4, 2.4] as const) => {
  const g = new BufferGeometry(), p = new Float32Array(n * 3), s = new Float32Array(n); for (let i = 0; i < n; i++) { const f = (k: number) => { const x = Math.sin((i + 1) * k) * 43758.5453; return x - Math.floor(x) }; p[i * 3] = (f(12.9) - .5) * box[0]; p[i * 3 + 1] = f(78.2) * box[1]; p[i * 3 + 2] = (f(37.7) - .5) * box[2]; s[i] = f(5.1) }
  g.setAttribute('position', new BufferAttribute(p, 3)); g.setAttribute('seed', new BufferAttribute(s, 1))
  const m = new Points(g, new ShaderMaterial({ transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms: { t: light.time, c: { value: new Color(colour) }, res: { value: 900 } },
    vertexShader: `attribute float seed; uniform float t, res; varying float s; void main(){ s = seed; vec3 p = position; p.y = mod(p.y + t * (.15 + seed * .5), ${box[1].toFixed(1)}); p.x += sin(t * (.6 + seed) + seed * 40.) * .08; vec4 m = modelViewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * m; gl_PointSize = res * (.010 + .030 * seed * seed) / -m.z * 1.6; }`,
    fragmentShader: 'uniform vec3 c; uniform float t; varying float s; void main(){ vec2 p = gl_PointCoord - .5; float a = s * 6.28 + t * (s - .5) * 4.; p = mat2(cos(a), -sin(a), sin(a), cos(a)) * p; float d = abs(p.x) * 3.2 + abs(p.y) * 1.1; if (d > .5) discard; gl_FragColor = vec4(mix(c, vec3(1.), step(d, .22)), .35 + .65 * s); }' })); m.frustumCulled = false; m.renderOrder = 5; return m
}
