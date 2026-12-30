/** The drawn look: flat bands of light, a bright rim, ink outlines, and muscles that light up. */
import { BackSide, Color, DoubleSide, FrontSide, ShaderMaterial, type Texture, Vector3 } from 'three'

/** Shared by every character on screen, so one change of light changes all of them. */
export const light = {
  key: { value: new Vector3(.45, .8, .65).normalize() }, rimDir: { value: new Vector3(-.6, .35, -.7).normalize() },
  sun: { value: new Color('#fff4ea') }, shade: { value: new Color('#5a4a86') }, rim: { value: new Color('#ff3a2a') }, rimK: { value: 1.15 }, time: { value: 0 },
  /** strength per muscle, in the order of the pack */ glow: { value: new Float32Array(24) }, glowCol: { value: new Color('#ff5a2a') }, ink: { value: .0032 }, inkCol: { value: new Color('#07060b') },
}
const VERT = /* glsl */`
#include <common>
#include <skinning_pars_vertex>
attribute float zone, zk, edge, mark; uniform float glow[24];
varying vec3 vN, vV, vP, vRest; varying vec2 vUv2; varying float vGlow, vEdge, vMark;
void main(){
  vUv2 = uv; vEdge = edge; vMark = mark; vRest = position; int z = int(zone + .5); float g = 0.; for (int i = 0; i < 24; i++) if (i == z) g = glow[i]; vGlow = g * zk;
  #include <beginnormal_vertex>
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  #include <begin_vertex>
  #include <skinning_vertex>
  vec4 w = modelMatrix * vec4(transformed, 1.); vP = w.xyz; vN = normalize(mat3(modelMatrix) * objectNormal); vV = normalize(cameraPosition - w.xyz);
  gl_Position = projectionMatrix * viewMatrix * w;
}`
const FRAG = /* glsl */`
uniform vec3 key, rimDir, sun, shade, rim, glowCol, base, accent; uniform float rimK, time, kind; uniform sampler2D map; uniform float hasMap;
varying vec3 vN, vV, vP, vRest; varying vec2 vUv2; varying float vGlow, vEdge, vMark;
void main(){
  if (vEdge < 0.) discard;
  vec4 t = hasMap > .5 ? texture2D(map, vUv2) : vec4(.72, .72, .72, 1.);
  if (kind > 1.5 && t.a < .5) discard;
  vec3 n = normalize(vN); if (!gl_FrontFacing) n = -n;
  float l = dot(n, key), v = max(0., dot(n, vV));
  vec3 c = base;
  if (kind < .5) c = base * mix(vec3(1.), t.rgb / .72, .28);                     // flat colour, with a hint of lips and brow
  if (kind > 1.5) c = base * (hasMap > .5 ? .65 + t.r * .8 : mix(1.35, .8, vUv2.y)); // hair
  if (kind < .5 && vMark > .5) { float w = fract((vRest.y + vRest.x * .35 + vRest.z * .2) * 46.); c = mix(vec3(.80, .77, .74), vec3(.42, .39, .42), smoothstep(.1, .0, w)); }
  if (kind > .5 && kind < 1.5) { if (vEdge < .16) c = accent * .75; if (vMark > .86) c = accent * .8; else if (vMark > .8) c = base * .3; }
  float a = smoothstep(-.03, .05, l), b = smoothstep(.5, .56, l);
  vec3 lit = c * sun * (.92 + .16 * b), dark = c * shade * 1.05;
  vec3 col = mix(dark, lit, a);
  if (kind < .5 && vMark < .5) col += c * vec3(.35, .08, .04) * (1. - abs(l - .01) * 14.) * step(abs(l - .01), .07) * .7; // warm edge where skin turns away
  if (kind > 1.5) { float s = smoothstep(.90, .97, sin(n.y * 5.2 + n.x * .8 + t.r * 1.6)) * a; col += base * s * 1.6 + vec3(.05) * s; }
  float r = smoothstep(.52, .60, 1. - v) * smoothstep(-.15, .35, dot(n, rimDir));
  col += rim * r * rimK;
  if (vGlow > .001) { float p = .72 + .28 * sin(time * 5.), lines = .82 + .18 * sin(vP.y * 420. + time * 6.); col = mix(col, glowCol * (1.1 + .5 * (1. - v)), clamp(vGlow * p * lines, 0., .92)); }
  gl_FragColor = vec4(col, 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`
export type Paint = 'skin' | 'cloth' | 'hair'
export const paint = (kind: Paint, base: string, map?: Texture | null, trim = '#ff3a2a') => new ShaderMaterial({
  vertexShader: VERT, fragmentShader: FRAG, side: kind === 'skin' ? FrontSide : DoubleSide,
  uniforms: { ...light, base: { value: new Color(base) }, accent: { value: new Color(trim) }, map: { value: map ?? null }, hasMap: { value: map ? 1 : 0 }, kind: { value: { skin: 0, cloth: 1, hair: 2 }[kind] } },
})
/** The ink line: the same mesh, a little fatter, seen from inside. */
export const inkLine = (map?: Texture | null) => new ShaderMaterial({
  side: BackSide, uniforms: { ink: light.ink, inkCol: light.inkCol, map: { value: map ?? null }, cut: { value: map ? 1 : 0 } },
  vertexShader: /* glsl */`
#include <common>
#include <skinning_pars_vertex>
attribute float edge; uniform float ink; varying vec2 vUv2; varying float vEdge;
void main(){ vUv2 = uv; vEdge = edge;
  #include <beginnormal_vertex>
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  #include <begin_vertex>
  #include <skinning_vertex>
  vec4 m = modelViewMatrix * vec4(transformed, 1.); m.xyz += normalize(normalMatrix * objectNormal) * ink * clamp(-m.z * .45, .5, 3.); gl_Position = projectionMatrix * m; }`,
  fragmentShader: /* glsl */`uniform vec3 inkCol; uniform sampler2D map; uniform float cut; varying vec2 vUv2; varying float vEdge; void main(){ if (vEdge < 0.) discard; if (cut > .5 && texture2D(map, vUv2).a < .5) discard; gl_FragColor = vec4(inkCol, 1.);
  #include <colorspace_fragment>
  }`,
})
/** The eye: white, a dark ring, and an iris in the chosen colour that can burn. */
export const eyePaint = (colour: string, map: Texture) => new ShaderMaterial({
  uniforms: { map: { value: map }, iris: { value: new Color(colour) }, burn: { value: 0 }, time: light.time },
  vertexShader: /* glsl */`
#include <common>
#include <skinning_pars_vertex>
varying vec2 vUv2; void main(){ vUv2 = uv;
  #include <skinbase_vertex>
  #include <begin_vertex>
  #include <skinning_vertex>
  gl_Position = projectionMatrix * modelViewMatrix * vec4(transformed, 1.); }`,
  fragmentShader: /* glsl */`uniform sampler2D map; uniform vec3 iris; uniform float burn, time; varying vec2 vUv2;
  void main(){ vec3 t = texture2D(map, vUv2).rgb; float l = dot(t, vec3(.33)); float white = smoothstep(.62, .8, l); vec3 c = mix(iris * (l * 1.9), vec3(.93, .92, .95), white); c += iris * burn * (1. - white) * (1.6 + .4 * sin(time * 9.)); gl_FragColor = vec4(c, 1.);
  #include <colorspace_fragment>
  }`,
})
