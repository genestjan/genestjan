/** The last pass over the picture: glow, focus lines, impact frames and the shift of colour on a hard hit. */
import { Color, HalfFloatType, LinearFilter, Mesh, OrthographicCamera, PlaneGeometry, Scene, ShaderMaterial, UnsignedByteType, Vector2, WebGLRenderTarget, type Camera, type WebGLRenderer } from 'three'

import { calm } from './calm.ts'

const V = 'varying vec2 u; void main(){ u = uv; gl_Position = vec4(position.xy, 0., 1.); }'
export class Lens {
  /** 0 none, 1 black ink on white, 2 white on black (never red: a red flash is the risky kind) */ impact = 0
  /** white lines that point at `at`, 0 to 1. Drawn once each time they appear and then left alone: lines that change all the time flicker */ focus = 0; at = new Vector2(.5, .55); /** colour shift, 0 to 1 */ shift = 0; /** glow */ glow = .6; /** fade: 0 clear, 1 black */ dark = 0; seed = 0; /** a clock that only goes forwards; flashes pass through one gate */ now = 0
  /** where the light comes from, 1 or -1 */ side = 1
  private drawn = false; private full: WebGLRenderTarget; private a: WebGLRenderTarget; private b: WebGLRenderTarget; private cam = new OrthographicCamera(-1, 1, 1, -1, 0, 1); private scene = new Scene(); private quad: Mesh; private bright: ShaderMaterial; private blur: ShaderMaterial; private out: ShaderMaterial
  constructor(w: number, h: number, samples = 4) {
    const s = { minFilter: LinearFilter, magFilter: LinearFilter }, W = w >> 2, H = h >> 2
    this.full = new WebGLRenderTarget(w, h, { ...s, samples, type: HalfFloatType, stencilBuffer: true }); this.a = new WebGLRenderTarget(W, H, { ...s, type: UnsignedByteType, depthBuffer: false }); this.b = this.a.clone()
    this.bright = new ShaderMaterial({ depthTest: false, uniforms: { p: { value: this.full.texture } }, vertexShader: V, fragmentShader: 'uniform sampler2D p; varying vec2 u; void main(){ vec3 c = texture2D(p, u).rgb; float m = max(c.r, max(c.g, c.b)), lo = min(c.r, min(c.g, c.b)); gl_FragColor = vec4(c * smoothstep(.72, 1., m) * (.25 + .75 * smoothstep(.15, .7, m - lo)), 1.); }' })
    this.blur = new ShaderMaterial({ depthTest: false, uniforms: { p: { value: null }, d: { value: new Vector2() } }, vertexShader: V, fragmentShader: 'uniform sampler2D p; uniform vec2 d; varying vec2 u; void main(){ vec3 c = texture2D(p, u).rgb * .20; for (int i = 1; i < 6; i++) { float k = float(i) * 1.6, w = .16 * exp(-k * k * .035); c += (texture2D(p, u + d * k).rgb + texture2D(p, u - d * k).rgb) * w; } gl_FragColor = vec4(c, 1.); }' })
    this.out = new ShaderMaterial({ depthTest: false, uniforms: { p: { value: this.full.texture }, g: { value: this.b.texture }, k: { value: 0 }, mode: { value: 0 }, focus: { value: 0 }, at: { value: this.at }, asp: { value: w / h }, shift: { value: 0 }, dim: { value: 0 }, seed: { value: 0 }, side: { value: 1 }, shaft: { value: 0 }, ground: { value: new Color(1, 1, 1) }, air: { value: new Color(0, 0, 0) } }, vertexShader: V, fragmentShader: `uniform sampler2D p, g; uniform vec3 ground, air; uniform float side, shaft, k, mode, focus, asp, shift, dim, seed; uniform vec2 at; varying vec2 u;
      float h1(float x){ return fract(sin(x * 91.7 + seed * 7.13) * 43758.5453); }
      float lines(vec2 q, float n){ float a = atan(q.y, q.x) / 6.28318 * n, i = floor(a), f = abs(fract(a) - .5), r = length(q), start = .20 + .24 * h1(i), w = .5 * h1(i + 40.) * smoothstep(start, start + .5, r); return step(f, w) * step(.35, h1(i + 9.)); }
      void main(){ vec2 q = (u - at) * vec2(asp, 1.); vec2 o = q * shift * .012; vec3 c = shift > 0. ? vec3(texture2D(p, u + o).r, texture2D(p, u).g, texture2D(p, u - o).b) : texture2D(p, u).rgb; c += texture2D(g, u).rgb * k;
        float l = lines(q, 90.);
        if (mode > .5) { float y = dot(texture2D(p, u).rgb, vec3(.3, .55, .15)); float i = step(.10, y); if (mode > 1.5) { c = mix(vec3(0.), vec3(.28, .80, 1.), i); c = mix(c, vec3(1.), max(l, step(.55, y))); } else c = vec3(i * (1. - l)); }
        else {   // the picture sinks into the ground colour at its foot, and the air is brighter in the corner the light comes from
          c = mix(c, c * ground * 1.6, smoothstep(.40, -.06, u.y) * .62); c = mix(c, c * ground * 1.8, smoothstep(.55, 1.05, length((u - vec2(.5 + .16 * side, .56)) * vec2(1., .92))) * .55);
          if (shaft > 0.) { vec2 b = u - vec2(.5 + .62 * side, 1.10); float a = atan(b.x * -side, -b.y), wide = fwidth(a), two = smoothstep(.36 - wide, .36 + wide, a) * smoothstep(.70 + wide, .70 - wide, a) + .6 * smoothstep(.78 - wide, .78 + wide, a) * smoothstep(.86 + wide, .86 - wide, a); c += air * two * shaft * 1.1 * smoothstep(1.35, .25, length(b)) * (1. - .75 * max(c.r, max(c.g, c.b))); }   // two beams with hard edges, as a painter would mask them
          c += air * smoothstep(1.05, 0., length((u - vec2(.5 + .55 * side, 1.02)) * vec2(1., .85))) * (1. - .7 * max(c.r, max(c.g, c.b))); c = mix(c, vec3(1.), l * focus); }
        gl_FragColor = vec4(c * (1. - dim), 1.);
        #include <colorspace_fragment>
      }` })
    this.quad = new Mesh(new PlaneGeometry(2, 2), this.out); this.quad.frustumCulled = false; this.scene.add(this.quad)
  }
  grade(ground: string, air: string, shaft = 0) { this.out.uniforms['shaft']!.value = shaft; (this.out.uniforms['ground']!.value as Color).set(ground); (this.out.uniforms['air']!.value as Color).set(air) }
  size(w: number, h: number, samples = this.full.samples) { if (samples !== this.full.samples) { this.full.dispose(); this.full.samples = samples } this.full.setSize(w, h); this.a.setSize(w >> 2, h >> 2); this.b.setSize(w >> 2, h >> 2); this.out.uniforms['asp']!.value = w / h }
  render(r: WebGLRenderer, scene: Scene, cam: Camera) {
    const pass = (m: ShaderMaterial, to: WebGLRenderTarget | null) => { this.quad.material = m; r.setRenderTarget(to); r.render(this.scene, this.cam) }, d = this.blur.uniforms['d']!.value as Vector2, U = this.out.uniforms
    r.setRenderTarget(this.full); r.clear(); r.render(scene, cam); pass(this.bright, this.a); for (const s of [1, 2]) { this.blur.uniforms['p']!.value = this.a.texture; d.set(s / this.a.width, 0); pass(this.blur, this.b); this.blur.uniforms['p']!.value = this.b.texture; d.set(0, s / this.a.height); pass(this.blur, this.a) }
    U['g']!.value = this.a.texture; U['side']!.value = this.side; U['k']!.value = this.glow; U['mode']!.value = this.impact && calm.flash(this.now) ? this.impact : 0; const lines = calm.still ? 0 : this.focus; if (lines > 0 && !this.drawn) U['seed']!.value = this.seed; this.drawn = lines > 0; U['focus']!.value = lines; U['shift']!.value = this.shift; U['dim']!.value = this.dark; pass(this.out, null)
  }
  dispose() { for (const t of [this.full, this.a, this.b]) t.dispose(); for (const m of [this.bright, this.blur, this.out]) m.dispose(); this.quad.geometry.dispose() }
}
