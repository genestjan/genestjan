/** The drawn look: one hard shadow, a bright rim on one side, ink outlines, a face made of lines, and muscles that light up. */
import { BackSide, Color, CustomBlending, DoubleSide, EqualStencilFunc, FrontSide, IncrementStencilOp, type Matrix4, ReplaceStencilOp, ShaderMaterial, SrcColorFactor, Vector2, Vector3, Vector4, ZeroFactor } from 'three'

/** Shared by every character on screen, so one change of light changes all of them. */
export const light = {
  key: { value: new Vector3(.62, .55, .72).normalize() }, rimDir: { value: new Vector3(-.85, .25, -.35).normalize() },
  sun: { value: new Color('#fff6f2') }, shade: { value: new Color('#6a58c4') }, rim: { value: new Color('#5fe0ff') }, rimK: { value: 1.2 }, time: { value: 0 },
  /** strength per muscle, in the order of the pack */ glow: { value: new Float32Array(24) }, glowCol: { value: new Color('#ff5a2a') }, ink: { value: .0026 }, inkCol: { value: new Color('#0b0818') },
  /** neck height and depth, shoulder height and width: where the vest is cut */ collar: { value: new Vector4(-20, 0, -24, 16) },
}
/** The light stands where the camera wants it, as a painter would place it: never a face lost in shadow. `side` 1 is light from the right. */
export const lightFrom = (cam: { matrixWorld: Matrix4 }, side = 1, high = .55, depth = .72) => { light.key.value.set(.62 * side, high, depth).transformDirection(cam.matrixWorld); light.rimDir.value.set(-.85 * side, .3, -.35).transformDirection(cam.matrixWorld) }
/** What the face is doing. Lengths are centimetres on the head. */
export const face = () => ({
  iris: { value: new Color('#58d8ff') }, eyeAt: { value: new Vector2(2.93, 0) }, size: { value: 1 }, sharp: { value: 1 }, brow: { value: 1 },
  /** 0 shut, 1 open */ open: { value: 1 }, /** eyes burning, 0 to 1 */ burn: { value: 0 }, look: { value: new Vector2(0, 0) }, /** -1 worried, 1 angry */ mood: { value: .55 }, /** mouth: 0 shut, 1 shouting */ shout: { value: 0 },
  lip: { value: -3.24 }, chin: { value: new Vector2(-11.27, 14.6) }, nose: { value: -4.11 },
})
const HEAD = /* glsl */`
#include <common>
#include <skinning_pars_vertex>
attribute float zone, zk, edge, mark; attribute vec3 draw; uniform float glow[24];
varying vec3 vN, vV, vP, vD; varying vec2 vUv2; varying float vGlow, vEdge, vMark;`
const VERT = /* glsl */`${HEAD}
void main(){
  vUv2 = uv; vEdge = edge; vMark = mark; vD = draw.xyz * 100.; int z = int(zone + .5); float g = 0.; for (int i = 0; i < 24; i++) if (i == z) g = glow[i]; vGlow = g * zk;
  #include <beginnormal_vertex>
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  #include <begin_vertex>
  #include <skinning_vertex>
  vec4 w = modelMatrix * vec4(transformed, 1.); vP = w.xyz; vN = normalize(mat3(modelMatrix) * objectNormal); vV = normalize(cameraPosition - w.xyz);
  gl_Position = projectionMatrix * viewMatrix * w;
}`
const LIGHT = /* glsl */`
uniform vec3 key, rimDir, sun, shade, rim, glowCol, base, accent, inkCol; uniform float rimK, time; uniform vec4 collar;
varying vec3 vN, vV, vP, vD; varying vec2 vUv2; varying float vGlow, vEdge, vMark;
float cut(float d){ return clamp(.5 - d / max(fwidth(d), 1e-5), 0., 1.); }                         // a crisp edge at any size
float band(float x, float at){ float w = max(fwidth(x), .004); return smoothstep(at - w, at + w, x); }
float stroke(vec2 p, vec2 a, vec2 b, float ra, float rb){ vec2 d = b - a; float t = clamp(dot(p - a, d) / dot(d, d), 0., 1.); return cut(length(p - a - d * t) - mix(ra, rb, t)); }
vec3 dusk(vec3 c){ return mix(c * shade * 1.15, shade * .34, .28); }
vec3 finish(vec3 col, vec3 n, float k){
  float v = max(0., dot(n, vV)), side = dot(n, rimDir); col = mix(col, rim * rimK, band((1. - v) * smoothstep(-.1, .45, side), .62) * k);
  if (vGlow > .001) { float p = .74 + .26 * sin(time * 5.), l = .84 + .16 * sin(vP.y * 420. + time * 6.); col = mix(col, glowCol * (1.1 + .5 * (1. - v)), clamp(vGlow * p * l, 0., .92)); }
  return col;
}
`
const TAIL = /* glsl */`
  gl_FragColor = vec4(col, 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`
const SKIN = /* glsl */`${LIGHT}
uniform vec3 iris; uniform vec2 eyeAt, look, chin; uniform float size, sharp, brow, open, burn, mood, shout, lip, nose;
vec3 eye(vec3 col, vec2 p, bool dark){
  float s = p.x < 0. ? -1. : 1.; vec2 q = (vec2(abs(p.x), p.y) - eyeAt) / size; float w = 1.42, t = (q.x + w) / (2. * w), e = clamp(t, 0., 1.);
  float line = mix(-.20 - .06 * sharp, .16 + .12 * sharp, e), arch = e * (1. - e) * 4.;
  float up = line + open * (.60 - .10 * sharp) * pow(arch, .62) * mix(1.12, .86, e) - max(0., mood) * .16 * (1. - e) * arch, low = line - open * (.46 - .10 * sharp) * pow(arch, .85);
  float in_ = max(q.y - up, low - q.y); in_ = max(in_, abs(q.x) - w);
  // white, iris, pupil, light
  vec2 g = q - vec2(look.x * s * .4 - .06, look.y * .3 + .02 + line * .4); float r = length(g * vec2(1., .84));
  vec3 white = mix(vec3(.94, .95, 1.), vec3(.60, .60, .82), cut(up - .17 - q.y)), ir = mix(iris * .32, iris * 1.15, smoothstep(.35, -.5, g.y));
  ir = mix(ir, iris * .16, cut(.47 - r)); ir = mix(ir, vec3(.03, .02, .06), cut(r - .20)); ir = mix(ir, iris * 1.5 + .15, cut(length(g * vec2(.7, 1.) - vec2(0., -.33)) - .13)); ir = mix(ir, vec3(1.), cut(length((g - vec2(-.17 * s, .24)) * vec2(1., .8)) - .115));
  vec3 e3 = mix(white, ir, cut(r - .56)); if (dark) e3 *= mix(vec3(1.), shade, .35);
  e3 = mix(e3, mix(iris * 1.6 + .25, vec3(1.), cut(r - .42)), burn);
  col = mix(col, e3, cut(in_));
  // lids
  float th = (.10 + .15 * smoothstep(.0, .75, t)) * smoothstep(-.06, .10, t) * smoothstep(1.17, .92, t), wing = max(0., t - 1.) * 1.5;
  float lash = max(abs(q.y - up - wing - th * .5) - th * .5, max(-t - .04, t - 1.16)); vec3 ink = mix(inkCol, iris * .5, burn * .6);
  float th2 = .035 * smoothstep(.35, .7, t) * smoothstep(1.04, .9, t); col = mix(col, ink, cut(abs(q.y - low + .02) - th2) * step(.001, th2));
  float cr = up + .30 + .10 * e, th3 = .026 * smoothstep(.12, .4, t) * smoothstep(1.05, .85, t); col = mix(col, mix(col, inkCol, .55), cut(abs(q.y - cr) - th3) * step(.001, th3) * open);
  col = mix(col, ink, cut(lash));
  // brow
  float b = (q.x + 1.65) / 3.7, bc = clamp(b, 0., 1.), by = 1.02 + .55 * bc - .55 * bc * bc * bc + mood * .42 * (bc - .62) - mood * .10, bt = .17 * brow * smoothstep(-.02, .14, b) * pow(max(0., 1. - bc), .55); col = mix(col, inkCol, cut(max(abs(q.y - by) - bt, max(-b, b - 1.))));
  return col;
}
void main(){
  if (vEdge < 0.) discard;
  vec3 n = normalize(vN), c = base; vec2 p = vD.xy; bool front = vD.z > 3.; float l = dot(n, key), lit = band(l, .12);
  bool wrapped = vMark > .5 && p.y < -20.;
  if (wrapped) { float w = fract((vD.y + vD.x * .35 + vD.z * .2) * .46); c = mix(vec3(.90, .89, .95), vec3(.48, .46, .60), cut(w - .10)); }
  // the shadow the head throws on the neck
  if (front || vD.z > -2.) { float under = p.y - (chin.x - 4.6 + abs(p.x - 1.2) * .72); if (p.y < chin.x + 2.2 && p.y > collar.x - 6. && under > 0.) lit = min(lit, n.y < -.3 || p.y < chin.x + .4 ? 0. : 1.); }
  vec3 col = mix(dusk(c), c * sun, lit);
  if (!wrapped && lit > .5) col = mix(col, c * vec3(1., .72, .74), band(.17 - l, .0) * .55);     // a thin warm edge where the light ends
  if (vD.z > 5. && p.y > chin.x - 1. && p.y < 7.) {
    vec3 ln = mix(inkCol, c * .45, .25); bool dark = lit < .5;
    col = eye(col, p, dark);
    float cx = clamp(p.x / 1.75, -1., 1.), my = lip + .10 * cx * cx - .05 * cos(p.x * 2.4), mt = .075 * (1. - cx * cx * .7);   // mouth
    if (shout > .02) { float oy = lip - shout * .75, m = length((p - vec2(0., oy)) / vec2(1.25, .25 + shout * .95)) - 1.; col = mix(col, vec3(.22, .05, .12), cut(m)); col = mix(col, vec3(.96, .95, 1.), cut(max(m, oy + shout * .42 - p.y))); col = mix(col, ln, cut(abs(m) - .07)); }
    else { col = mix(col, ln, cut(max(abs(p.y - my) - mt, abs(p.x) - 1.75))); col = mix(col, dusk(c), cut(length((p - vec2(0., lip - .95)) / vec2(.75, .13)) - 1.) * .75); }
    col = mix(col, dusk(c), cut(max(max(-(p.x + .72), p.x + .10), abs(p.y - nose + .02 + (p.x + .1) * .5) - (p.x + .72) * .42)) * .85); col = mix(col, ln, stroke(p, vec2(-.50, nose - .18), vec2(-.12, nose - .30), .035, .02));   // nose
  }
  if (vD.z > 1. && p.y < chin.x - 2.) {   // collarbones and the two cords of the neck
    vec3 ln = mix(dusk(c), inkCol, .35); float ax = abs(p.x);
    col = mix(col, ln, stroke(vec2(ax, p.y), vec2(1.1, collar.x - 3.4), vec2(8.2, collar.x - 1.6), .05, .02)); col = mix(col, ln, stroke(vec2(ax, p.y), vec2(1.0, collar.x - 2.8), vec2(3.6, collar.x + 3.5), .05, .012));
  }
  col = finish(col, n, (vD.z > 5. && p.y > chin.x + 1. ? .0 : 1.));
${TAIL}`
const CLOTH = /* glsl */`${LIGHT}
void main(){
  float hem = 9.;
#ifdef VEST
  { vec2 q = vD.xy; bool fr = vD.z > collar.y; float dy = collar.x + 1.6 - q.y, nk = (length(vec2(q.x / 7.4, max(0., dy) / (fr ? 6.4 : 3.2))) - 1.) * 5.; if (dy < 0.) nk = abs(q.x) - 7.4; float ar = collar.w - 1.6 + 2.6 * clamp((collar.z + 1. - q.y) / 12., 0., 1.) - abs(q.x); hem = min(nk, ar); if (hem < 0.) discard; }
#endif
  vec3 n = normalize(vN); if (!gl_FrontFacing) n = -n; vec3 c = base; if (hem < .75) c = accent * .75; else if (hem < 1.05) c = base * .4; if (vMark > .86) c = accent * .85; else if (vMark > .79) c = base * .35;
  float s = 9., ax = abs(vD.x);   // seams, drawn where a tailor would sew them
#ifdef VEST
  s = min(abs(ax - 5.2 - .010 * (vD.y - collar.z) * (vD.y - collar.z)), abs(vD.x + .0) + step(vD.z, 0.) * 9.); s = min(s, abs(vD.y - collar.z + 9. - ax * .5) + step(vD.z, 0.) * 9.); if (vD.z < 0.) s = min(s, abs(vD.y - collar.z + 6. + ax * .35));
#endif
#ifdef PANTS
  float leg = vD.y; s = min(abs(leg + 112. + 1.2 * cos(vD.x)), abs(leg + 124. + 1.2 * cos(vD.x))); s = min(s, abs(leg + 118.) + step(vD.z, 1.) * 9.); if (ax > 11.5 && abs(vD.z + .8) < 1.5 && leg > -112.) c = accent * .55; s = min(s, ax > 11.5 ? abs(abs(vD.z + .8) - 1.8) : 9.);
#endif
  c = mix(c, base * .28, 1. - smoothstep(.16, .30, s));
  float l = dot(n, key) + .035 * sin(vD.y * .9 - vD.x * .5);   // folds break the edge of the shadow
  vec3 col = mix(mix(c * shade * .9, shade * .10, .35), c * sun, band(l, .16)); col += (c * .7 + .03) * band(l, .74);
  col = finish(col, n, 1.);
${TAIL}`
const HAIR = /* glsl */`${LIGHT}
void main(){
  vec3 n = normalize(vN); float x = vUv2.x, tip = 1. - vUv2.y, l = dot(n, key);
  vec3 col = mix(base * .55, base * 1.25, band(l + .10 * (x - .5), .10));
  float zig = abs(fract(x * 1.5 + .25) - .5) * .22, h = n.y * .82 + n.z * .35;   // the ring of light round the head
  col = mix(col, mix(base * 3.2, vec3(.62, .70, 1.), .35), band(.055 - abs(h - .80 + zig), 0.) * band(l, .0));
  float w = fwidth(x) * 1.4, e = min(x, 1. - x); col = mix(col, inkCol, smoothstep(w * 1.6, w * .5, e) * smoothstep(.12, .55, tip) * step(w, .3));   // ink runs in from the points
  col = finish(col, n, 1.);
${TAIL}`
/** Bosses: almost black, split by burning cracks, edged with their own colour. */
const DARK = /* glsl */`${LIGHT}
uniform vec3 fire, edgeCol; uniform float heat, seams, blink;
float h1(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); } float noise1(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h1(i), h1(i + vec2(1., 0.)), f.x), mix(h1(i + vec2(0., 1.)), h1(i + 1.), f.x), f.y); }
vec2 h2(vec2 p){ p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3))); return fract(sin(p) * 43758.5453); }
void main(){
  vec3 n = normalize(vN); if (!gl_FrontFacing) n = -n; float l = dot(n, key);
  vec3 col = mix(base * .35, base, band(l, .10)); col = mix(col, base * 1.7 + edgeCol * .05, band(l, .66));
  vec2 q = vec2(vD.x + vD.z * .55, vD.y + vD.z * .2) / seams, c = floor(q), f = fract(q); float d1 = 9., d2 = 9.;
  for (int y = -1; y < 2; y++) for (int x = -1; x < 2; x++) { vec2 g = vec2(float(x), float(y)); vec2 r = g + .15 + .7 * h2(c + g) - f; float d = dot(r, r); if (d < d1) { d2 = d1; d1 = d; } else d2 = min(d2, d); }
  float e = sqrt(d2) - sqrt(d1), pulse = .75 + .25 * sin(time * 2.2 + vD.y * .05), w = (.05 + .05 * sin(vD.y * .09 + vD.x * .13)) * (.6 + heat);
  float open = smoothstep(.45, .80, noise1(vD.xy * .035 + 7.) * .9 + heat * .55 - .10);   // cracks run in patches, never all over
  col = mix(col, fire * .55, cut(e - w * 2.2 * open) * .55 * open); col = mix(col, mix(fire, vec3(1., .8, .6), .16 + .5 * clamp(heat - .6, 0., 1.)) * pulse * 1.25, cut(e - w * open) * open);
  float v = max(0., dot(n, vV)), side = dot(n, rimDir); col = mix(col, edgeCol, band((1. - v) * smoothstep(-.5, .5, side), .60)); col += edgeCol * .16 * smoothstep(.55, 1., 1. - v); col = mix(col, vec3(1.), blink);
${TAIL}`
export const dark = (base: string, fire: string, edge: string, seams = 9) => new ShaderMaterial({ vertexShader: VERT, fragmentShader: DARK, side: DoubleSide, uniforms: { ...light, base: { value: new Color(base) }, accent: { value: new Color(edge) }, fire: { value: new Color(fire) }, edgeCol: { value: new Color(edge) }, heat: { value: .4 }, seams: { value: seams }, blink: { value: 0 } } })
export type Paint = 'skin' | 'cloth' | 'hair'
export type Face = ReturnType<typeof face>
export const paint = (kind: Paint | 'vest' | 'pants', base: string, trim = '#46d7ff', f?: Face) => new ShaderMaterial({
  defines: kind === 'vest' ? { VEST: 1 } : kind === 'pants' ? { PANTS: 1 } : {},
  vertexShader: VERT, fragmentShader: { skin: SKIN, cloth: CLOTH, vest: CLOTH, pants: CLOTH, hair: HAIR }[kind], side: kind === 'skin' ? FrontSide : DoubleSide,
  stencilWrite: kind === 'skin', stencilRef: 1, stencilZPass: ReplaceStencilOp,
  uniforms: { ...light, ...(f ?? {}), base: { value: new Color(base) }, accent: { value: new Color(trim) } },
})
/** The ink line: the same mesh, a little fatter, seen from inside. Hair uses the true shape of its locks. */
export const inkLine = (kind: 'plain' | 'hair' | 'vest' | 'skin' = 'plain') => new ShaderMaterial({
  side: BackSide, uniforms: { ink: light.ink, inkCol: light.inkCol, collar: light.collar }, defines: kind === 'plain' ? {} : { [kind.toUpperCase()]: 1 },
  vertexShader: /* glsl */`
#include <common>
#include <skinning_pars_vertex>
attribute float edge; attribute vec3 solid, draw; uniform float ink; varying float vEdge, vK; varying vec3 vD;
void main(){ vEdge = edge; vD = draw * 100.; float k = 1.; vK = 1.;
  #ifdef SKIN
  bool mid = vD.z > 9. && abs(vD.x) < 4.6 && vD.y > -8.2 && vD.y < 6.;
  #endif
  #include <beginnormal_vertex>
  #ifdef HAIR
  objectNormal = solid;
  #endif
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  #include <begin_vertex>
  #include <skinning_vertex>
  #ifdef SKIN
  if (mid) k = smoothstep(.80, .45, dot(normalize(mat3(modelMatrix) * (skinMatrix * vec4(0., 0., 1., 0.)).xyz), normalize(cameraPosition - (modelMatrix * vec4(transformed, 1.)).xyz))); vK = k;
  #endif
  vec4 m = modelViewMatrix * vec4(transformed, 1.); vec3 o = normalize(normalMatrix * objectNormal); m.xy += o.xy * ink * k * clamp(-m.z * .45, .5, 3.); m.z -= .0015 + (1. - k) * .02; gl_Position = projectionMatrix * m; }`,
  fragmentShader: /* glsl */`uniform vec3 inkCol; uniform vec4 collar; varying float vEdge, vK; varying vec3 vD; void main(){ if (vK < .5) discard;
#ifdef VEST
  vec2 q = vD.xy; float dy = collar.x + 1.6 - q.y, nk = (length(vec2(q.x / 7.4, max(0., dy) / (vD.z > collar.y ? 6.4 : 3.2))) - 1.) * 5.; if (dy < 0.) nk = abs(q.x) - 7.4; if (min(nk, collar.w - 1.6 + 2.6 * clamp((collar.z + 1. - q.y) / 12., 0., 1.) - abs(q.x)) < 0.) discard;
#else
  if (vEdge < 0.) discard;
#endif
  gl_FragColor = vec4(inkCol, 1.);
  #include <colorspace_fragment>
  }`,
})
/** The shadow the fringe throws on the face: the hair again, moved down, darkening only skin, and only once. */
export const hairShadow = () => new ShaderMaterial({
  side: DoubleSide, depthWrite: false, transparent: true, blending: CustomBlending, blendSrc: ZeroFactor, blendDst: SrcColorFactor, uniforms: {},
  stencilWrite: true, stencilRef: 1, stencilFunc: EqualStencilFunc, stencilZPass: IncrementStencilOp,
  vertexShader: /* glsl */`
#include <common>
#include <skinning_pars_vertex>
void main(){
  #include <skinbase_vertex>
  #include <begin_vertex>
  #include <skinning_vertex>
  vec4 m = modelViewMatrix * vec4(transformed, 1.); m.xy += vec2(-.007, -.012); m.z += .012; gl_Position = projectionMatrix * m; }`,
  fragmentShader: 'void main(){ gl_FragColor = vec4(.60, .50, .80, 1.); }',
})
