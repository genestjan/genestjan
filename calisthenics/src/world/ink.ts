/** The drawn look: one hard shadow, a bright rim on one side, ink outlines, a face made of lines, and muscles that light up. */
import { BackSide, Color, CustomBlending, DoubleSide, EqualStencilFunc, FrontSide, IncrementStencilOp, type Matrix4, ReplaceStencilOp, ShaderMaterial, SrcColorFactor, type Texture, Vector2, Vector3, Vector4, ZeroFactor, ZeroStencilOp } from 'three'

/** Shared by every character on screen, so one change of light changes all of them. */
export const light = {
  key: { value: new Vector3(.62, .55, .72).normalize() }, rimDir: { value: new Vector3(-.85, .25, -.35).normalize() },
  sun: { value: new Color('#fff6f2') }, shade: { value: new Color('#6a58c4') }, rim: { value: new Color('#5fe0ff') }, rimK: { value: 1.2 }, /** how much of the shadow's colour gets into skin */ duskK: { value: .3 }, time: { value: 0 },
  /** strength per muscle, in the order of the pack */ glow: { value: new Float32Array(24) }, glowCol: { value: new Color('#ff5a2a') }, ink: { value: .0026 }, inkCol: { value: new Color('#0b0818') },
  /** neck height and depth, shoulder height and width: where the vest is cut */ collar: { value: new Vector4(-20, 0, -24, 16) },
}
/** `view` points from the scene to the camera: faces are drawn differently from the side.
 * The light stands where the camera wants it, as a painter would place it: never a face lost in shadow. `side` 1 is light from the right. */
export const view = new Vector3(0, 0, 1)
export const lightFrom = (cam: { matrixWorld: Matrix4 }, side = 1, high = .55, depth = .72) => { view.set(0, 0, 1).transformDirection(cam.matrixWorld); light.key.value.set(.62 * side, high, depth).transformDirection(cam.matrixWorld); light.rimDir.value.set(-.85 * side, .3, -.35).transformDirection(cam.matrixWorld) }
/** The face: a drawing (visage.ts) laid on the front of the head, and a jaw that really drops. Lengths are centimetres on the head. */
export const face = () => ({ plate: { value: null as Texture | null }, /** eyes burning, 0 to 1 */ burn: { value: 0 }, jaw: { value: 0 }, lip: { value: -6.3 }, nose: { value: -4.4 }, chin: { value: new Vector2(-11.27, 14.6) } })
/** How far a point of the face goes down with the jaw. */
const JAW = /* glsl */`
uniform float jaw, lip; uniform vec2 chin;
float drop(vec3 d){ return jaw * 1.35 * smoothstep(lip + .1, lip - 1.6, d.y) * smoothstep(chin.x - 6.5, chin.x - 2.2, d.y) * smoothstep(1., 6., d.z); }
`
const HEAD = /* glsl */`
#include <common>
#include <skinning_pars_vertex>
attribute float zone, zk, edge, mark, onhead; attribute vec3 draw; uniform float glow[24];
varying vec3 vN, vV, vP, vD; varying vec2 vUv2; varying float vGlow, vEdge, vMark, vHead;
#ifdef FACE${JAW}#endif
`
const VERT = /* glsl */`${HEAD}
void main(){
  vUv2 = uv; vEdge = edge; vMark = mark; vHead = onhead; vD = draw.xyz * 100.; int z = int(zone + .5); float g = 0.; for (int i = 0; i < 24; i++) if (i == z) g = glow[i]; vGlow = g * zk;
  #include <beginnormal_vertex>
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  #include <begin_vertex>
  #ifdef FACE
  transformed.y -= drop(vD) * .01;
  #endif
  #include <skinning_vertex>
  vec4 w = modelMatrix * vec4(transformed, 1.); vP = w.xyz; vN = normalize(mat3(modelMatrix) * objectNormal); vV = normalize(cameraPosition - w.xyz);
  gl_Position = projectionMatrix * viewMatrix * w;
}`
/** How far inside the vest a point of the body is, in centimetres; below 0 there is no cloth. The neck is an oval, the armhole one round line that lies on the ribs. */
const VEST = /* glsl */`
float vest(vec3 d, vec4 collar, out float nk){ vec2 q = d.xy; float dy = collar.x + 1.6 - q.y, ax = abs(q.x); nk = dy < 0. ? ax - 7.4 : (length(vec2(q.x / 7.4, dy / (d.z > collar.y ? 6.4 : 3.2))) - 1.) * 5.;
  float ar = collar.w - 7.4 + 8. * clamp((collar.z + 1. - q.y) / 12., 0., 1.) - ax; if (ax > collar.w - 9.) ar = min(ar, (length(vec2((q.y - collar.z + 6.8) / 8.4, (d.z - collar.y - .7) / 8.)) - 1.) * 8.); return min(nk, ar); }`
const LIGHT = /* glsl */`
uniform vec3 key, rimDir, sun, shade, rim, glowCol, base, accent, inkCol; uniform float rimK, duskK, time; uniform vec4 collar;
varying vec3 vN, vV, vP, vD; varying vec2 vUv2; varying float vGlow, vEdge, vMark, vHead;
float cut(float d){ return clamp(.5 - d / max(fwidth(d), 1e-5), 0., 1.); }                         // a crisp edge at any size
float band(float x, float at){ float w = max(fwidth(x), .004); return smoothstep(at - w, at + w, x); }
float stroke(vec2 p, vec2 a, vec2 b, float ra, float rb){ vec2 d = b - a; float t = clamp(dot(p - a, d) / dot(d, d), 0., 1.); return cut(length(p - a - d * t) - mix(ra, rb, t)); }
vec3 skinDusk(vec3 c){ return c * mix(vec3(.66, .52, .55), shade * 1.7, duskK); }   // skin in shadow stays skin, but takes a little of the room. visage.ts paints with the same sum
vec3 dusk(vec3 c){ return mix(c * shade * 1.15, shade * .34, .28); }
vec3 finish(vec3 col, vec3 n, float k, float thin){
  // the edge light is a line, never a patch: at most a centimetre wide, so a flat back seen from the side stays dark
  float v = max(0., dot(n, vV)), side = dot(n, rimDir), e = (1. - v) * smoothstep(-.1, .45, side); vec2 q = (viewMatrix * vec4(vP, 1.)).xy; float px = max(1e-5, min(length(dFdx(q)), length(dFdy(q))));
  col = mix(col, rim * rimK, band(e, max(thin, 1. - fwidth(e) / px * .010)) * k);
  if (vGlow > .001) { float p = .74 + .26 * sin(time * 5.), l = .84 + .16 * sin(vP.y * 420. + time * 6.); col = mix(col, glowCol * (1.1 + .5 * (1. - v)), clamp(vGlow * p * l, 0., .92)); }
  return col;
}
`
const TAIL = /* glsl */`
  gl_FragColor = vec4(col, 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`
const SKIN = /* glsl */`${LIGHT}${VEST}
uniform sampler2D plate; uniform vec2 chin; uniform float burn;
void main(){
  if (vEdge < 0.) discard;
  if (vD.y > collar.z - 34. && vHead < .5) { float nk; if (vest(vD, collar, nk) > .3) discard; }   // skin well under the cloth can never come through it
  vec3 n = normalize(vN), c = base; vec2 p = vD.xy; bool front = vD.z > 3.; float l = dot(n, key), lit = band(l, .12);
  bool wrapped = vMark > .5 && p.y < -20.;
  if (wrapped) { float w = fract((vD.y + vD.x * .35 + vD.z * .2) * .46); c = mix(vec3(.90, .89, .95), vec3(.48, .46, .60), cut(w - .10)); }
  // Under the jaw: solid black that follows its edge, then the soft shadow of the head on the neck.
  float ax = abs(p.x), under = 0.; bool neck = vD.z > collar.y - 1. && p.y < chin.x + 6. && p.y > collar.x - 6. && ax < 9. && vHead < .5;
  if (neck) { if (p.y > chin.x - 3.9 + abs(p.x - 1.2) * .50 + (vD.z - collar.y) * .10) lit = 0.; under = cut(chin.x - 2.3 + ax * .86 - p.y); }
  vec3 col = mix(skinDusk(c), c * sun, lit); if (wrapped) col = mix(dusk(c), c * sun, lit); col = mix(col, inkCol * .9, under);
  if (vD.z > 4.) {
    vec4 d = texture2D(plate, vec2(p.x / 18. + .5, (p.y - 6.5) / 18. + 1.)); vec3 ink = d.rgb; float out_ = max(max(abs(p.x) - 8.8, p.y - 6.4), -11.4 - p.y);
    if (lit < .5) ink *= mix(skinDusk(vec3(1.)), vec3(1.), burn);
    if (out_ < 0.) col = mix(col, ink * mix(sun, vec3(1.), burn * step(.35, max(d.g, d.b))), d.a);
  }
  if (vD.z > 1. && p.y < chin.x - 2. && under < .5) {   // collarbones and the two cords of the neck
    vec3 ln = mix(skinDusk(c), inkCol, .35);
    col = mix(col, ln, stroke(vec2(ax, p.y), vec2(1.1, collar.x - 3.4), vec2(8.2, collar.x - 1.6), .05, .02)); col = mix(col, ln, stroke(vec2(ax, p.y), vec2(1.0, collar.x - 2.8), vec2(3.6, collar.x + 3.5), .05, .012));
  }
  float pit = smoothstep(6., 10., length(vec2(ax - collar.w, p.y - collar.z + 9.)));   // the hollow under a raised arm is in shadow, not at an edge
  col = finish(col, n, (vD.z > 5. && p.y > chin.x + 1. ? .0 : pit), .80);
${TAIL}`
const CLOTH = /* glsl */`${LIGHT}${VEST}
void main(){
  float hem = 9., sew = 9.;
#ifdef VEST
  { float nk; hem = vest(vD, collar, nk); if (hem < 0.) discard; sew = hem; }
#endif
  vec3 n = normalize(vN); if (!gl_FrontFacing) n = -n; vec3 c = base; if (!gl_FrontFacing) c = base * .5; else if (sew < .5) c = accent * .75; else if (sew < .8) c = base * .4; if (vMark > .86) c = accent * .85; else if (vMark > .79) c = base * .35;
  float s = 9., ax = abs(vD.x);   // seams, drawn where a tailor would sew them
#ifdef VEST
  s = min(abs(ax - 5.2 - .010 * (vD.y - collar.z) * (vD.y - collar.z)), abs(vD.x + .0) + step(vD.z, 0.) * 9.); s = min(s, abs(vD.y - collar.z + 9. - ax * .5) + step(vD.z, 0.) * 9.); if (vD.z < 0.) s = min(s, abs(vD.y - collar.z + 6. + ax * .35));
#endif
#ifdef PANTS
  float leg = vD.y; s = min(abs(leg + 112. + 1.2 * cos(vD.x)), abs(leg + 124. + 1.2 * cos(vD.x))); s = min(s, abs(leg + 118.) + step(vD.z, 1.) * 9.); if (leg < -92. && ax > 11.5 && abs(vD.z + .8) < .55) c = accent * .5; s = min(s, ax > 11.5 ? abs(abs(vD.z + .8) - .8) : 9.);
#endif
  c = mix(c, base * .28, 1. - smoothstep(.16, .30, s));
  float lit = dot(n, key), l = lit + .05 * sin(vD.y * .17 - vD.x * .10);   // long, slow folds: the edge of the shadow bends, it never ripples
  vec3 col = mix(mix(c * shade * .9, shade * .10, .35), c * sun, band(l, .16)); col += (c * .7 + .03) * band(lit, .74) * sun.r;
  float edgeK = smoothstep(9., 17., abs(vD.y + 83.));   // the seat folds with every kick: no edge light in those folds, on trousers or shirt
  col = finish(col, n, edgeK, .80);
${TAIL}`
const HAIR = /* glsl */`${LIGHT}
void main(){
  vec3 n = normalize(vN); float x = vUv2.x, tip = 1. - vUv2.y, l = dot(n, key);
  vec3 col = mix(base * .70, base * 1.05, band(l + .10 * (x - .5), -.42));
  float hair_ = abs(fract(x * 3. + .13 * sin(tip * 5.)) - .5); col = mix(col, col * .55, smoothstep(.10, .02, hair_) * smoothstep(.10, .5, tip) * .8);   // single hairs inside a lock
  // the shine: a few short strokes in threes, each in its own lock, on hair that is otherwise flat and dark
  float a = atan(n.x, n.z) * 5.2, g = floor(a), q = fract(a) - .5, h = n.y * .82 + n.z * .35, sit = .74 + .05 * sin(g * 2.4), dash = 0.;
  for (int i = -1; i < 2; i++) { float u = q - float(i) * .15, up = sit + float(1 - abs(i)) * .012, len = i == 0 ? .075 : .050, e = (h - up) / len; dash = max(dash, cut((abs(u) - .034 * (1. - e * e)))* step(abs(e), 1.)); }
  if (mod(g, 2.) < .5) col = mix(col, mix(base * 2.6, vec3(.40, .44, .66), .55), dash * band(l, .0)); col *= sun;
  float w = fwidth(x) * 1.4, e = min(x, 1. - x); col = mix(col, inkCol, smoothstep(w * 1.6, w * .5, e) * smoothstep(.12, .55, tip) * step(w, .3));   // ink runs in from the points
  col = finish(col, n, 1., .975);
${TAIL}`
/** Living rock, drawn as stone is in a comic: three greys, thick black cracks, and light in the cracks the hero has opened. */
const STONE = /* glsl */`${LIGHT}
uniform vec3 fire, edgeCol; uniform float heat, seams, blink;
vec2 h2(vec2 p){ p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3))); return fract(sin(p) * 43758.5453); }
float n1(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h2(i).x, h2(i + vec2(1., 0.)).x, f.x), mix(h2(i + vec2(0., 1.)).x, h2(i + 1.).x, f.x), f.y); }
vec2 cell(vec2 q){ vec2 c = floor(q), f = fract(q); float a = 9., b = 9., id = 0.; for (int y = -1; y < 2; y++) for (int x = -1; x < 2; x++) { vec2 g = vec2(float(x), float(y)), o = h2(c + g), r = g + .12 + .76 * o - f; float d = dot(r, r); if (d < a) { b = a; a = d; id = o.y; } else b = min(b, d); } return vec2(sqrt(b) - sqrt(a), id); }
void main(){
  vec3 n = normalize(vN); if (!gl_FrontFacing) n = -n; vec2 q = vec2(vD.x + vD.z * .55, vD.y + vD.z * .2); vec2 A = cell((q + 2.2 * vec2(n1(q * .21), n1(q * .21 + 7.))) / seams), B = cell(q / seams * 2.3 + 3.);
  float l = dot(n, key) + (A.y - .5) * .30;                                                       // every block turns its own way to the light
  vec3 dark_ = mix(base * .22, shade * .16, .45), mid = mix(base * .52, base * shade * 1.1, .40), col = mix(dark_, mid, band(l, -.12)); col = mix(col, base * sun, band(l, .34)); col = mix(col, base * sun * 1.38, band(l, .84));
  col *= .90 + .16 * step(.52, n1(q * .5));                                                       // worn patches
  float v = max(0., dot(n, vV)), side = dot(n, rimDir); col = mix(col, edgeCol * .9, band((1. - v) * smoothstep(-.35, .6, side), .52) * .42);
  float w = .085 + .07 * n1(q * .13), some = step(.46, n1(q * .11 + 4.)), a = cut(A.x - w), b = cut(B.x - .055) * some; col = mix(col, inkCol, max(a, b * .85));
  col = mix(col, base * sun * 1.25, cut(abs(A.x - w - .045) - .018) * step(.1, l) * .55);                    // a lit lip along each crack
  float open = smoothstep(.70, .80, n1(q * .055 + 7.) * .62 + heat * .62); col = mix(col, fire * .8, cut(A.x - w * 1.25) * open); col = mix(col, vec3(.92, .99, 1.), cut(A.x - w * .55) * open); 
  col = mix(col, vec3(1.), blink);
${TAIL}`
export const stone = (base: string, fire: string, edge: string, seams = 9) => new ShaderMaterial({ vertexShader: VERT, fragmentShader: STONE, side: DoubleSide, uniforms: { ...light, base: { value: new Color(base) }, accent: { value: new Color(edge) }, fire: { value: new Color(fire) }, edgeCol: { value: new Color(edge) }, heat: { value: .3 }, seams: { value: seams }, blink: { value: 0 } } })
export type Paint = 'skin' | 'cloth' | 'hair'
export type Face = ReturnType<typeof face>
export const paint = (kind: Paint | 'vest' | 'pants', base: string, trim = '#46d7ff', f?: Face) => new ShaderMaterial({
  defines: kind === 'skin' ? { FACE: 1 } : kind === 'vest' ? { VEST: 1 } : kind === 'pants' ? { PANTS: 1 } : {},
  vertexShader: VERT, fragmentShader: { skin: SKIN, cloth: CLOTH, vest: CLOTH, pants: CLOTH, hair: HAIR }[kind], side: kind === 'skin' ? FrontSide : DoubleSide,
  stencilWrite: kind === 'skin' || kind === 'hair', stencilRef: 1, stencilZPass: kind === 'hair' ? ZeroStencilOp : ReplaceStencilOp,   // hair in front of skin takes no shadow of its own
  uniforms: { ...light, ...(f ?? {}), base: { value: new Color(base) }, accent: { value: new Color(trim) } },
})
/** The ink line: the same mesh, a little fatter, seen from inside. Hair uses the true shape of its locks. */
export const inkLine = (kind: 'plain' | 'hair' | 'vest' | 'skin' = 'plain', f?: Face) => new ShaderMaterial({
  side: BackSide, uniforms: { ...(f ?? {}), ink: light.ink, inkCol: light.inkCol, collar: light.collar }, defines: kind === 'plain' ? {} : { [kind.toUpperCase()]: 1 },
  vertexShader: /* glsl */`
#include <common>
#include <skinning_pars_vertex>
attribute float edge; attribute vec3 solid, draw; uniform float ink; varying float vEdge, vK; varying vec3 vD;
  #ifdef SKIN
${JAW}
  #endif
void main(){ vEdge = edge; vD = draw * 100.; float k = 1., deep = 0.; vK = 1.;
  #ifdef SKIN
  bool mid = vD.z > 9. && abs(vD.x) < 4.6 && vD.y > -10. && vD.y < 6.; if (vD.y < -3. && vD.y > -16. && vD.z > 0.) deep = .010;   // no specks of ink along the fold of the jaw
  #endif
  #include <beginnormal_vertex>
  #ifdef HAIR
  objectNormal = solid;
  #endif
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  #include <begin_vertex>
  #ifdef SKIN
  transformed.y -= drop(vD) * .01;
  #endif
  #include <skinning_vertex>
  #ifdef SKIN
  if (mid) k = smoothstep(.80, .45, dot(normalize(mat3(modelMatrix) * (skinMatrix * vec4(0., 0., 1., 0.)).xyz), normalize(cameraPosition - (modelMatrix * vec4(transformed, 1.)).xyz))); vK = k;
  #endif
  vec4 m = modelViewMatrix * vec4(transformed, 1.); vec3 o = normalize(normalMatrix * objectNormal); m.xy += o.xy * ink * k * clamp(-m.z * .45, .5, 3.); m.z -= .0015 + (1. - k) * .02 + deep; gl_Position = projectionMatrix * m; }`,
  fragmentShader: /* glsl */`uniform vec3 inkCol; uniform vec4 collar; varying float vEdge, vK; varying vec3 vD;${VEST}
void main(){ if (vK < .5) discard;
#ifdef VEST
  float nk; if (vest(vD, collar, nk) < 0.) discard;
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
  fragmentShader: 'void main(){ gl_FragColor = vec4(.52, .42, .44, 1.); }',
})
/** Eyes and brows show faintly through the fringe, as they do in a drawing. The face again, only that strip of it, brought in front of the hair. */
export const through = (f: Face) => new ShaderMaterial({
  transparent: true, depthWrite: false, uniforms: { plate: f.plate, inkCol: light.inkCol },
  vertexShader: /* glsl */`
#include <common>
#include <skinning_pars_vertex>
attribute vec3 draw; varying vec3 vD; varying float vF;
void main(){ vD = draw * 100.;
  #include <beginnormal_vertex>
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  #include <begin_vertex>
  #include <skinning_vertex>
  vec4 m = modelViewMatrix * vec4(transformed, 1.); vF = dot(normalize(normalMatrix * objectNormal), normalize(-m.xyz)); vec4 q = m; q.z += .055; gl_Position = projectionMatrix * m; vec4 c = projectionMatrix * q; gl_Position.z = c.z / c.w * gl_Position.w; }`,
  fragmentShader: /* glsl */`uniform sampler2D plate; varying vec3 vD; varying float vF;
void main(){ vec2 p = vD.xy; if (vD.z < 5. || vF < .22 || p.y < -1.5 || p.y > 2.9) discard; vec4 d = texture2D(plate, vec2(p.x / 18. + .5, (p.y - 6.5) / 18. + 1.)); float k = smoothstep(.85, 1., d.a) * .62; if (k < .02) discard; gl_FragColor = vec4(d.rgb, k);
  #include <colorspace_fragment>
}`,
})
