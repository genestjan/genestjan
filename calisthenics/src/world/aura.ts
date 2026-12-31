/** The flames round a fighter. Their outline is fed back on itself, drifts upwards, and is cut into hard bands like painted fire. */
import { Color, CustomBlending, HalfFloatType, LinearFilter, Mesh, MeshBasicMaterial, type Object3D, OrthographicCamera, type PerspectiveCamera, PlaneGeometry, Scene, ShaderMaterial, Vector2, WebGLRenderTarget, type WebGLRenderer } from 'three'

export const NOISE = /* glsl */`
float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + 1.), f.x), f.y); }
float fbm(vec2 p){ float s = 0., a = .5; for (int i = 0; i < 4; i++) { s += a * noise(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p; a *= .5; } return s; }`
const FLAT = 'varying vec2 u; void main(){ u = uv; gl_Position = vec4(position.xy, 1., 1.); }'
export interface Fire { core: string; mid: string; deep: string; edge: string }
export const BLUE: Fire = { core: '#eaffff', mid: '#3fd6ff', deep: '#1e4dff', edge: '#2a1177' }

export class Aura {
  /** put this in the scene: it draws behind everything */ sheet: Mesh
  /** 0 to 1 */ power = 1
  private scene = new Scene(); private cam = new OrthographicCamera(-1, 1, 1, -1, 0, 1); private quad: Mesh; private a: WebGLRenderTarget; private b: WebGLRenderTarget; private mask: WebGLRenderTarget; private white = new MeshBasicMaterial({ color: '#fff' })
  private feed: ShaderMaterial; private show: ShaderMaterial; private who: Object3D; private left = 0
  constructor(who: Object3D, w: number, h: number, fire = BLUE, scale = 3) {
    this.who = who; const W = Math.round(w / scale), H = Math.round(h / scale), o = { minFilter: LinearFilter, magFilter: LinearFilter, type: HalfFloatType, depthBuffer: false }
    this.a = new WebGLRenderTarget(W, H, o); this.b = new WebGLRenderTarget(W, H, o); this.mask = new WebGLRenderTarget(W, H, { ...o, depthBuffer: true })
    this.feed = new ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { last: { value: null }, mask: { value: this.mask.texture }, t: { value: 0 }, k: { value: 1 }, asp: { value: w / h } }, vertexShader: FLAT, fragmentShader: `uniform sampler2D last, mask; uniform float t, k, asp; varying vec2 u; ${NOISE}
      void main(){ vec2 p = u * vec2(asp, 1.); float n = fbm(p * 5. - vec2(0., t * 1.3)), m = fbm(p * 11. + vec2(t * .4, -t * 2.2)); vec2 d = vec2((n - .47) * .030 / asp, -(.006 + .013 * n) * (.5 + k)); float v = texture2D(last, u + d).r * (.80 + .055 * k + .05 * n) - .004 - .020 * m; gl_FragColor = vec4(max(v, texture2D(mask, u).r * (.55 + .45 * k)), 0., 0., 1.); }` })
    const c = (x: string) => ({ value: new Color(x) })
    this.show = new ShaderMaterial({ /* not `transparent`: that would draw it after the fighters */ blending: CustomBlending, depthTest: false, depthWrite: false, uniforms: { v: { value: null }, t: { value: 0 }, k: { value: 1 }, asp: { value: w / h }, px: { value: new Vector2(1 / W, 1 / H) }, core: c(fire.core), mid: c(fire.mid), deep: c(fire.deep), edge: c(fire.edge) }, vertexShader: FLAT, fragmentShader: `uniform sampler2D v; uniform vec3 core, mid, deep, edge; uniform float t, k, asp; uniform vec2 px; varying vec2 u; ${NOISE}
      float cut(float x, float a){ float w = fwidth(x) * .8 + .002; return smoothstep(a - w, a + w, x); }
      void main(){ vec2 p = u * vec2(asp, 1.); float f = texture2D(v, u).r * .4 + .15 * (texture2D(v, u + px * vec2(1.5, 0.)).r + texture2D(v, u - px * vec2(1.5, 0.)).r + texture2D(v, u + px * vec2(0., 1.5)).r + texture2D(v, u - px * vec2(0., 1.5)).r);
        float n = fbm(p * vec2(13., 7.) - vec2(0., t * 2.6)), x = f - (n - .42) * .62 * (1. - f * .6), soft = 0.; for (int i = 1; i < 5; i++) soft += texture2D(v, u - vec2(0., float(i) * .012)).r; soft *= .25;
        vec3 c = edge; float a = cut(x, .16) * .78; c = mix(c, deep, cut(x, .30)); a = max(a, cut(x, .30) * .9); c = mix(c, mid, cut(x, .50)); c = mix(c, core, cut(x, .88)); a = max(a, cut(x, .50));
        float ink = cut(fbm(p * vec2(9., 4.) - vec2(t * .3, t * 1.5)) * smoothstep(.02, .30, f) * smoothstep(.62, .30, f), .47); c = mix(c, vec3(.02, .01, .08), ink); a = max(a, ink * .9);   // black smoke torn into the fire
        vec3 glow = deep * soft * .55; gl_FragColor = vec4(mix(glow, c, a), clamp(a + soft * .45, 0., 1.) * k);
        #include <colorspace_fragment>
      }` })
    const g = new PlaneGeometry(2, 2); this.quad = new Mesh(g, this.feed); this.quad.frustumCulled = false; this.scene.add(this.quad); this.sheet = new Mesh(g, this.show); this.sheet.frustumCulled = false; this.sheet.renderOrder = -5
  }
  /** Fire is drawn 24 times a second, like the rest of the film. */
  step(r: WebGLRenderer, scene: Scene, cam: PerspectiveCamera, dt: number, time: number) {
    this.left += dt; if (this.left < 1 / 24) return; this.left %= 1 / 24
    const keep = scene.children.map(c => c.visible), bg = scene.background, clear = r.autoClear, was = r.getRenderTarget()
    scene.children.forEach(c => { c.visible = c === this.who }); scene.background = null; scene.overrideMaterial = this.white; r.autoClear = true; r.setScissorTest(false); r.setClearColor(0, 1)
    r.setRenderTarget(this.mask); r.render(scene, cam); scene.overrideMaterial = null; scene.background = bg; scene.children.forEach((c, i) => { c.visible = keep[i]! })
    this.feed.uniforms['t']!.value = this.show.uniforms['t']!.value = time; this.feed.uniforms['k']!.value = this.power; this.show.uniforms['k']!.value = Math.min(1, this.power * 1.5)
    if (this.fresh) { r.setRenderTarget(this.a); r.clear() }
    for (let i = this.fresh ? 12 : 1; i > 0; i--) { this.feed.uniforms['last']!.value = this.a.texture; r.setRenderTarget(this.b); r.render(this.scene, this.cam); [this.a, this.b] = [this.b, this.a] }
    this.fresh = false; this.show.uniforms['v']!.value = this.a.texture; r.setRenderTarget(was); r.autoClear = clear
  }
  private fresh = true
  /** The camera has cut to another place: the fire of the last picture must not hang in this one. */
  cut() { this.fresh = true; this.left = 1 / 24 }
  /** Coarser flames for a slower phone. */
  size(w: number, h: number, scale = 3) { for (const t of [this.a, this.b, this.mask]) t.setSize(Math.round(w / scale), Math.round(h / scale)); (this.show.uniforms['px']!.value as Vector2).set(scale / w, scale / h); this.feed.uniforms['asp']!.value = this.show.uniforms['asp']!.value = w / h }
  dispose() { for (const t of [this.a, this.b, this.mask]) t.dispose(); this.feed.dispose(); this.show.dispose(); this.white.dispose(); this.quad.geometry.dispose() }
}
