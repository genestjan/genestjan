/**
 * Blood Calisthenics living logo. No dependencies, no image files.
 *
 * The mark is three continuous strands that really pass over and under each other in 3D:
 * the letter B, a gym ring, and a drop whose body is a second ring of the same size.
 * Each strand carries an invisible collar, so whatever passes behind it is cut with an even gap.
 *
 * const logo = createMark(canvas, { wordmark: true, glow: canvas2, grid: canvas3 })
 * logo.intro() | logo.beat(x, y) | logo.hold(true/false) | logo.setBuild(0..1) | logo.destroy()
 */

// ---------- shape, in the units of the original artwork (y points down) ----------
export const RING = 84.5, RING_HALF = 17.5, B_HALF = 23, GAP = 10
export const ringCentre = [910, 426], dropCentre = [1000, 408]
const TH = 29 * Math.PI / 180, OX = 1000, OY = 480

const arc = (c, r, a0, a1, n) => Array.from({ length: n + 1 }, (_, i) => {
  const a = a0 + (a1 - a0) * i / n
  return [c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)]
})
export const ringPath = arc(ringCentre, RING, -Math.PI / 2, Math.PI * 1.5, 96).slice(0, -1)
export const dropPath = [[dropCentre[0], dropCentre[1] - RING / Math.sin(TH)], ...arc(dropCentre, RING, -TH, Math.PI + TH, 72)]
export const chipPath = [[868, 291], [958, 291]]
export const bPath = [[1042, 291], [1150, 291], [1181, 336], [1126, 424], [1181, 496], [1128, 568], [886, 568]]
export const barPath = [[1025, 424], [1126, 424]]

const L = {
  B: [{ p: [[-7, 102.5], [88, 102.5], [101, 90], [101, 70], [88, 58], [12.5, 58]], a: -1.04, b: 0 },
      { p: [[84, 58], [101, 44], [101, 26], [86, 12.5], [12.5, 12.5], [12.5, 79]], a: 0, b: 0 }],
  L: [{ p: [[12.5, 115], [12.5, 12.5], [94, 12.5]], a: 0, b: 0 }],
  O: [{ p: [[30, 102.5], [98, 102.5], [111, 90], [111, 28], [94, 12.5], [26, 12.5], [12.5, 26], [12.5, 85]], closed: true }],
  D: [{ p: [[-7, 102.5], [92, 102.5], [107, 88], [107, 28], [91, 12.5], [12.5, 12.5], [12.5, 79]], a: -1.04, b: 0 }],
}
const WORD = [['B', 670], ['L', 806], ['O', 920], ['O', 1059], ['D', 1195]]

// ---------- turning a line into a solid ----------
const ridge = (w, t, h) => [[-w, -t], [-w, t], [0, t + h], [w, t], [w, -t], [0, -t - h]]
const plate = (w, t, h, b) => [[-w, -t], [-w, t], [b - w, t + h], [w - b, t + h], [w, t], [w, -t], [w - b, -t - h], [b - w, -t - h]]

/** pts are y-up. Vertex: position 3, normal 3, distance along 1, height 0..1 1, across -1..1 1. */
function sweep(out, { pts, closed, prof, half, t, h, capA, capB, zAt, post, collar }) {
  const n = pts.length, segs = closed ? n : n - 1, dirs = [], len = [0]
  for (let i = 0; i < segs; i++) {
    const a = pts[i], b = pts[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1])
    dirs.push([(b[0] - a[0]) / l, (b[1] - a[1]) / l]); len.push(len[i] + l)
  }
  const nor = d => [-d[1], d[0]], total = len[segs]
  const lift = z => Math.max(0, (Math.abs(z) - t) / h)
  const at = (i, seg, o, z) => { // where offset o sits at vertex i
    const p = pts[i % n], before = closed ? dirs[(i - 1 + segs) % segs] : dirs[i - 1], after = closed ? dirs[i % segs] : dirs[i]
    let x, y
    if (before && after) {
      const a = nor(before), b = nor(after), q = 1 + a[0] * b[0] + a[1] * b[1]
      x = p[0] + (a[0] + b[0]) / q * o; y = p[1] + (a[1] + b[1]) / q * o
    } else {
      const d = before || after, m = nor(d), cap = before ? capB : capA, way = before ? -1 : 1
      const push = o * cap.k + way * cap.inset * lift(z)
      x = p[0] + m[0] * o + d[0] * push; y = p[1] + m[1] * o + d[1] * push
    }
    const lifted = z + (zAt ? zAt(p[0], p[1]) : 0)
    if (post) [x, y] = post(x, y)
    return [x, y, lifted]
  }
  const push = (p, m, s, o, z) => out.push(p[0], p[1], p[2], m[0], m[1], m[2], s, lift(z), o / half)
  const smooth = i => { // normal shared across gentle bends, split at hard corners
    const a = closed ? dirs[(i - 1 + segs) % segs] : dirs[i - 1], b = closed ? dirs[i % segs] : dirs[i]
    if (!a || !b || a[0] * b[0] + a[1] * b[1] < .93) return null
    const l = Math.hypot(a[0] + b[0], a[1] + b[1]); return nor([(a[0] + b[0]) / l, (a[1] + b[1]) / l])
  }
  const edges = collar ? [[[-half - GAP, -t], [half + GAP, -t]]] : prof.map((p, j) => [p, prof[(j + 1) % prof.length]])
  for (let i = 0; i < segs; i++) {
    const m0 = smooth(i) || nor(dirs[i]), m1 = smooth(i + 1) || nor(dirs[i])
    for (const [A, B] of edges) {
      let eo = B[1] - A[1], ez = A[0] - B[0]; const q = Math.hypot(eo, ez) || 1; eo /= q; ez /= q
      if (eo * (A[0] + B[0]) + ez * (A[1] + B[1]) < 0) { eo = -eo; ez = -ez }
      const N = m => [m[0] * eo, m[1] * eo, ez]
      const a = at(i, i, ...A), b = at(i, i, ...B), c = at(i + 1, i, ...B), d = at(i + 1, i, ...A)
      push(a, N(m0), len[i], ...A); push(b, N(m0), len[i], ...B); push(c, N(m1), len[i + 1], ...B)
      push(a, N(m0), len[i], ...A); push(c, N(m1), len[i + 1], ...B); push(d, N(m1), len[i + 1], ...A)
    }
  }
  if (!closed && !collar) for (const end of [0, 1]) {
    const i = end ? n - 1 : 0, d = dirs[end ? segs - 1 : 0], s = end ? total : 0, way = end ? 1 : -1
    const front = prof.filter(p => p[1] > 0), back = prof.filter(p => p[1] < 0), side = [front[0], front.at(-1), ...[back[0], back.at(-1)].sort((a, b) => b[0] - a[0])]
    for (const face of [front, back, side]) {
      const P = face.map(p => at(i, 0, ...p)), u = P[1].map((v, k) => v - P[0][k]), v = P[2].map((w, k) => w - P[0][k])
      let m = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]
      const q = Math.hypot(...m) || 1, f = (m[0] * d[0] + m[1] * d[1]) * way < 0 ? -1 : 1; m = m.map(x => x / q * f)
      for (let k = 1; k < P.length - 1; k++) for (const j of [0, k, k + 1]) push(P[j], m, s, ...face[j])
    }
  }
  if (!closed && collar) for (const end of [0, 1]) { // the collar also wraps the ends
    const i = end ? n - 1 : 0, d = dirs[end ? segs - 1 : 0], w = end ? 1 : -1, a = at(i, 0, -half - GAP, -t), b = at(i, 0, half + GAP, -t)
    const c = [b[0] + d[0] * w * GAP, b[1] + d[1] * w * GAP, b[2]], e = [a[0] + d[0] * w * GAP, a[1] + d[1] * w * GAP, a[2]]
    for (const p of [a, b, c, a, c, e]) push(p, [0, 0, 1], end ? total : 0, 0, -t)
  }
  return total
}

const up = p => [p[0] - OX, OY - p[1]]
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v))

function buildParts(wordmark) {
  const parts = []
  const add = (name, mat, pivot, strands) => {
    const solid = [], collar = []; let length = 0
    for (const s of strands) { length = Math.max(length, sweep(solid, s)); sweep(collar, { ...s, pts: s.collarPts || s.pts, collar: true }) }
    parts.push({ name, mat, pivot, length, solid: new Float32Array(solid), collar: new Float32Array(collar) })
  }
  const Y = y => OY - y, cut = (k, inset) => ({ k, inset })
  const rp = { half: RING_HALF, t: 5, h: 13, prof: ridge(RING_HALF, 5, 13) }, bp = { half: B_HALF, t: 5, h: 17, prof: ridge(B_HALF, 5, 17) }
  const slope = y => (Y(417) - y) / 2.6 // the two rings lean opposite ways, which is what links them
  add('b', 1, up([1050, 430]), [{ ...bp, pts: bPath.map(up), capA: cut(-.55, 0), capB: cut(.55, 24), zAt: (x, y) => clamp((Y(291) - y) / 133) * 32 + 8 }])
  add('chip', 0, up([905, 291]), [{ ...bp, pts: chipPath.map(up), capA: cut(-.71, 26), capB: cut(.55, 0), zAt: () => 8 }])
  add('bar', 1, up([1080, 424]), [{ ...bp, pts: barPath.map(up), capA: cut(0, 18), capB: cut(0, 0), zAt: () => 40, collarPts: [[1025, 424], [1092, 424]].map(up) }])
  add('ring', 0, up(ringCentre), [{ ...rp, pts: ringPath.map(up), closed: true, zAt: (x, y) => slope(y) }])
  add('drop', 0, up(dropCentre), [{ ...rp, pts: dropPath.map(up), closed: true, zAt: (x, y) => -slope(y) }])
  if (wordmark) WORD.forEach(([c, x], i) => {
    const post = (a, b) => [a + b * .24 + x - OX, b + Y(760)]
    add('w' + i, 2, [x - OX + 70, Y(702)], L[c].map(s => ({
      half: 12.5, t: 3, h: 5, prof: plate(12.5, 3, 5, 3.2), pts: s.p, closed: s.closed, capA: cut(s.a, 3), capB: cut(s.b, 3), post,
    })))
  })
  return parts
}

// ---------- shaders ----------
const VS = `attribute vec3 p,n;attribute vec3 q;uniform mat4 M;uniform vec4 F;uniform vec2 O;varying vec3 vN,vP,vQ;
void main(){vec4 w=M*vec4(p,1.);vN=mat3(M)*n;vP=w.xyz;vQ=q;float k=1.-w.z/1500.;
gl_Position=vec4(w.x*F.x+O.x*k,w.y*F.y+O.y*k,-w.z*.0006,k);}`
const FS = `precision highp float;varying vec3 vN,vP,vQ;uniform vec3 lamp;uniform float mat,time,build,len,heat,collar,flow;uniform vec4 wave;
float hash(vec2 v){return fract(sin(dot(v,vec2(41.3,289.1)))*43758.5);}
float noise(vec2 v){vec2 i=floor(v),f=fract(v);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
void main(){float s=vQ.x,edge=build*(len+60.);if(s>edge)discard;if(collar>.5){gl_FragColor=vec4(0.);return;}
vec3 N=normalize(vN),V=normalize(vec3(-vP.xy*.6,1500.)-vec3(0.,0.,vP.z)),D=normalize(lamp-vP),H=normalize(D+V);
float dif=max(dot(N,D),0.),spec=pow(max(dot(N,H),0.),26.),fres=pow(1.-max(dot(N,V),0.),3.);
vec3 R=reflect(-V,N);float sky=smoothstep(-.1,.75,R.y)+.55*smoothstep(.04,0.,abs(R.x-.35-lamp.x*.0006));
float brush=noise(vec2(s*.035,vQ.z*38.))*.6+noise(vec2(s*.11,vQ.z*90.))*.4;
float low=max(dot(N,normalize(vec3(.55,-.8,.15))),0.);vec3 c;
if(mat<.5){c=mix(vec3(.20,0.,.03),vec3(1.,.10,.14),clamp(dif*1.35-.12,0.,1.1));c+=vec3(1.,.42,.40)*spec*.75+vec3(.55,.09,.10)*sky*.30;}
else if(mat<1.5){float m=.72+brush*.5;c=vec3(.055,.062,.075)+vec3(.36,.39,.44)*dif*m;c+=vec3(.75,.82,.92)*(spec*.45+sky*.10)*m;c=mix(c,vec3(.72,.03,.08)*(.45+.9*low),smoothstep(.22,.60,low)*.92);}
else{float m=.9+brush*.16;c=mix(vec3(.30,.33,.39),vec3(.90,.93,.98),dif)*m+vec3(1.)*spec*.35;c=mix(c,vec3(.95,.10,.15),smoothstep(.30,.62,low)*.92);}
float top=mat>1.5?0.:smoothstep(.90,1.,vQ.y);c+=(mat<.5?vec3(1.,.55,.50):vec3(1.,.22,.24))*top*(.32+.6*dif);
float trim=mat>1.5?0.:1.-smoothstep(.04,.12,vQ.y);c+=(mat<.5?vec3(.42,.04,.07):vec3(.12,.13,.15))*trim*step(.2,N.z);
float along=fract(s/max(len,1.)-flow),pulse=exp(-along*along*160.)+exp(-(1.-along)*(1.-along)*2600.);
float vein=mat>1.5?.13:smoothstep(.35,1.,vQ.y);c+=vec3(1.,.20,.16)*pulse*vein*(mat<.5?.95:.8);
float ring=wave.w*exp(-pow((distance(vP.xy,wave.xy)-wave.z)/34.,2.));c+=vec3(1.,.36,.28)*ring;
float hot=exp(-max(edge-s,0.)/70.)*step(build,.999);c=mix(c,vec3(1.6,.95,.55),hot);
c+=vec3(1.,.13,.10)*heat*(.25+.75*vQ.y)*.6;c+=(mat<.5?vec3(.9,.12,.14):vec3(.5,.10,.14))*fres*.45;
gl_FragColor=vec4(c/(1.+max(max(c.r,max(c.g,c.b))-1.,0.)*.55),1.);}`
const VP = `attribute vec4 a;attribute float b;uniform vec4 F;uniform vec2 O;uniform float px;varying float life;
void main(){life=b;float k=1.-a.z/1500.;gl_Position=vec4(a.x*F.x+O.x*k,a.y*F.y+O.y*k,-a.z*.0006,k);gl_PointSize=max(1.,a.w*px*(.3+b));}`
const FP = `precision mediump float;varying float life;void main(){float d=length(gl_PointCoord-.5)*2.;float g=pow(max(1.-d,0.),2.)*life;gl_FragColor=vec4(vec3(1.,.28+.5*life,.16+.35*life*life)*g,g*.6);}`

// ---------- small maths ----------
const back = x => { x = clamp(x); return 1 + 2.4 * (x - 1) ** 3 + 1.4 * (x - 1) ** 2 }
const ease = x => { x = clamp(x); return x * x * (3 - 2 * x) }
function matrix(yaw, pitch, part, m) { // whole-logo turn, then the part's own move about its pivot
  const [px, py] = part.pivot, { x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1 } = m
  const rot = (a, b, c) => {
    const [ca, sa, cb, sb, cc, sc] = [Math.cos(a), Math.sin(a), Math.cos(b), Math.sin(b), Math.cos(c), Math.sin(c)]
    return [cb * cc, sa * sb * cc + ca * sc, sa * sc - ca * sb * cc, -cb * sc, ca * cc - sa * sb * sc, ca * sb * sc + sa * cc, sb, -sa * cb, ca * cb]
  }
  const A = rot(pitch, yaw, 0), B = rot(rx, ry, rz).map(v => v * s), R = new Array(9)
  for (let c = 0; c < 3; c++) for (let r = 0; r < 3; r++) R[c * 3 + r] = A[r] * B[c * 3] + A[3 + r] * B[c * 3 + 1] + A[6 + r] * B[c * 3 + 2]
  const T = [px + x, py + y, z], o = r => A[r] * T[0] + A[3 + r] * T[1] + A[6 + r] * T[2] - R[r] * px - R[3 + r] * py
  return [R[0], R[1], R[2], 0, R[3], R[4], R[5], 0, R[6], R[7], R[8], 0, o(0), o(1), o(2), 1]
}

export function createMark(canvas, opt = {}) {
  const gl = canvas.getContext('webgl', { alpha: true, antialias: true, premultipliedAlpha: true, preserveDrawingBuffer: !!opt.still })
  if (!gl) return null
  const view = opt.view || (opt.wordmark ? [655, 165, 1345, 905] : [788, 172, 1230, 610]) // left, top, right, bottom
  const parts = buildParts(opt.wordmark), host = opt.host || canvas
  const calm = () => opt.calm ?? matchMedia('(prefers-reduced-motion: reduce)').matches

  let prog, spk, U, W, sparkBuf, W_ = 0, H_ = 0, scale = 1, ox = 0, oy = 0, dpr = 1, raf = 0, dead = false, seen = true
  const compile = (vs, fs) => {
    const p = gl.createProgram()
    for (const [t, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const s = gl.createShader(t); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw Error(gl.getShaderInfoLog(s)); gl.attachShader(p, s) }
    gl.linkProgram(p); return p
  }
  const where = (p, names) => Object.fromEntries(names.map(n => [n, gl.getUniformLocation(p, n)]))
  function setup() {
    prog = compile(VS, FS); spk = compile(VP, FP)
    U = where(prog, ['M', 'F', 'O', 'lamp', 'mat', 'time', 'build', 'len', 'heat', 'collar', 'flow', 'wave']); W = where(spk, ['F', 'O', 'px'])
    for (const p of parts) for (const k of ['solid', 'collar']) { const b = p[k + 'Buf'] = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, p[k], gl.STATIC_DRAW) }
    sparkBuf = gl.createBuffer(); gl.enable(gl.DEPTH_TEST); gl.clearColor(0, 0, 0, 0)
  }
  setup()

  // ---------- state ----------
  const now = () => performance.now() / 1000
  let start = calm() || opt.still ? -99 : now(), last = now(), clock = 0, manual = null
  let yaw = 0, pitch = 0, vy = 0, vp = 0, aimX = 0, aimY = 0, lx = -260, ly = 420
  let holding = false, pull = 0, pullV = 0, kick = 0, beatAt = -9, wave = { x: 0, y: 0, t: -9, power: 0 }, sparks = [], flow = 0, slammed = false
  const pops = parts.map(() => ({ v: 0, a: 0 }))

  const burst = (x, y, n, force) => { for (let i = 0; i < n && sparks.length < 260; i++) { const a = Math.random() * 6.283, f = force * (.25 + Math.random()); sparks.push({ x, y, z: 30 + Math.random() * 40, vx: Math.cos(a) * f, vy: Math.sin(a) * f + force * .35, vz: (Math.random() - .3) * f, l: 1, d: .7 + Math.random() * 1.1, s: 2 + Math.random() * 5 }) } }
  function beat(x = 0, y = OY - 408, power = 1) {
    beatAt = now(); wave = { x, y, t: now(), power }
    parts.forEach((p, i) => { pops[i].v += power * 5 / (1 + Math.hypot(p.pivot[0] - x, p.pivot[1] - y) / 160) })
    burst(x, y, Math.round(26 * power), 260 * power); opt.onBeat?.(power)
  }
  function hold(on) { if (on === holding) return; holding = on; if (!on && pull > .15) { const p = clamp(pull); kick = p; beat(40, 60, .7 + p * 1.1); burst(-45, 60, Math.round(60 * p), 420) } }
  function intro() { start = now(); slammed = false; manual = null; sparks = []; pull = 0; wake() }
  function setBuild(v) { manual = clamp(v); wake() }

  function resize() {
    const r = canvas.getBoundingClientRect(); dpr = Math.min(devicePixelRatio || 1, opt.maxDpr || 2); W_ = r.width; H_ = r.height
    canvas.width = Math.max(1, Math.round(W_ * dpr)); canvas.height = Math.max(1, Math.round(H_ * dpr))
    const pad = opt.pad || 0, vw = view[2] - view[0], vh = view[3] - view[1]
    scale = Math.min((W_ - pad * 2) / vw, (H_ - pad * 2 - (opt.foot || 0)) / vh)
    ox = -((view[0] + view[2]) / 2 - OX) * scale; oy = ((view[1] + view[3]) / 2 - OY) * scale + (opt.foot || 0) / 2
    for (const c of [opt.glow, opt.grid]) if (c) { const k = c === opt.glow ? .16 : Math.min(dpr, 1.5); c.width = Math.max(1, W_ * k); c.height = Math.max(1, H_ * k) }
    opt.onLayout?.({ scale, x: wx => W_ / 2 + ox + (wx - OX) * scale, y: wy => H_ / 2 - oy + (wy - OY) * scale }); wake()
  }

  function pose(p, i, t, T, slow) {
    const m = { s: 1, x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0, build: 1, heat: 0 }, on = slow ? 0 : 1
    const hb = Math.max(0, 1 - (now() - beatAt) / .5), lub = on * (Math.exp(-((((t * .95) % 1) * 9) ** 2)) + .6 * Math.exp(-((((t * .95) % 1 - .2) * 11) ** 2)))
    const w = (f, ph) => Math.sin(t * f + ph) * on, P = pull
    if (p.name === 'drop') { m.s = 1 + lub * .028 + hb * .05; m.y = w(1.1, 0) * 3; m.rz = w(.9, 1) * .022; m.x = P * 17; m.rz += P * .10; m.heat = lub * .25 + P * .7 }
    if (p.name === 'ring') { m.rz = w(.8, .5) * .05; m.ry = w(1.2, 2) * .13; m.rx = w(.95, .3) * .09; m.x = w(.8, 2.2) * 3 - P * 20; m.y = w(1.3, 1.4) * 3 - P * 7; m.s = 1 + hb * .035; m.heat = P * .7 }
    if (p.name === 'b') { m.x = w(.7, 3) * 2.5 + P * 30; m.y = w(.85, .7) * 2.5; m.ry = w(.6, 1) * .05 + P * .22; m.heat = P * .25 }
    if (p.name === 'chip') { m.x = w(1.15, 4) * 2.5 - P * 34; m.y = w(1.3, 3) * 2.5 + P * 16; m.rz = P * .22; m.heat = lub * .2 + P * .5 }
    if (p.name === 'bar') { m.x = w(1.4, 1) * 3 + P * 46; m.z = w(1.4, 2) * 2 + P * 26; m.heat = lub * .3 + P * .4 }
    if (p.mat === 2) { const k = +p.name[1]; m.y = w(1.5, -k * .75) * 3.4; m.rx = w(1.1, -k * .6) * .10; m.ry = w(.9, -k * .8) * .10; m.x = (k - 2) * P * 13; m.z = P * 30 * Math.sin(k * 2 + 1); m.heat = P * .15 }
    m.s *= 1 + pops[i].a * .055; m.z += pops[i].a * 30
    if (manual != null) { const order = { drop: 0, ring: .22, chip: .42, b: .46, bar: .84 }[p.name] ?? .7; m.build = clamp((manual - order) / ({ b: .38, bar: .16 }[p.name] || .26)); return m }
    // opening: a drop falls, becomes the ring-drop, a ring links through it, the B is forged, letters land
    if (p.name === 'drop') { const f = clamp(T / .45), g = back((T - .45) / .55); m.y += (1 - f * f) * 420; m.s *= .16 + .84 * g; m.heat += Math.max(0, 1 - T / 1.5) }
    if (p.name === 'ring') { const e = ease((T - .55) / .85); m.build = clamp((T - .5) / .75); m.x -= (1 - e) * 190; m.ry += (1 - e) * 2.6; m.rz += (1 - e) * -2; m.heat += Math.max(0, 1 - (T - .5) / 1.6) }
    if (p.name === 'b') m.build = ease((T - .9) / 1.1)
    if (p.name === 'chip') { const e = ease((T - 1.35) / .5); m.build = T > 1.35 ? 1 : 0; m.x -= (1 - e) * 300; m.y += (1 - e) * 130; m.rz += (1 - e) * 2.4; m.ry += (1 - e) * 3 }
    if (p.name === 'bar') { const e = clamp((T - 1.75) / .3); m.x += (1 - e * e) * 420; m.build = T > 1.72 ? 1 : 0; m.heat += Math.max(0, 1 - Math.abs(T - 2.05) / .5) }
    if (p.mat === 2) { const k = +p.name[1], e = back((T - 2.0 - k * .08) / .6); m.build = T > 2 + k * .08 ? 1 : 0; m.y -= (1 - e) * 120; m.rx += (1 - e) * 1.9; m.s *= .6 + .4 * e }
    return m
  }

  function drawGrid(t, W0) {
    const c = opt.grid, g = c.getContext('2d'), k = c.width / W_, cell = Math.max(46, 84 * scale), r = wave.r * scale, cx = W_ / 2 + ox + wave.x * scale, cy = H_ / 2 - oy - wave.y * scale
    g.setTransform(k, 0, 0, k, 0, 0); g.clearRect(0, 0, W_, H_); g.lineWidth = 1
    const sx = W_ / 2 - yaw * 60 + Math.sin(t * .2) * 8, sy = H_ / 2 + pitch * 60 + (t * 5) % cell
    const bend = (x, y) => { const dx = x - cx, dy = y - cy, d = Math.hypot(dx, dy) || 1, f = wave.a * 18 * Math.exp(-(((d - r) / 60) ** 2)); return [x + dx / d * f, y + dy / d * f, f] }
    const line = (vertical, at) => { g.beginPath(); let hot = 0; const end = vertical ? H_ : W_; for (let q = 0; q <= end + 24; q += 24) { const [x, y, f] = vertical ? bend(at, q) : bend(q, at); hot = Math.max(hot, f); g.lineTo(x, y) } g.strokeStyle = `rgba(${130 + hot * 7 | 0},${146 - hot * 5 | 0},${170 - hot * 6 | 0},${.11 + hot * .02})`; g.stroke() }
    for (let x = sx % cell - cell; x < W_ + cell; x += cell) line(true, x)
    for (let y = sy % cell - cell; y < H_ + cell; y += cell) line(false, y)
  }

  function frame() {
    raf = 0; if (dead || gl.isContextLost()) return
    const n = now(), dt = Math.min(.05, n - last), slow = calm(), T = opt.still ? 99 : n - start; last = n; clock += slow ? 0 : dt; const t = opt.still ? opt.at || 0 : clock
    pullV += ((holding ? 1 : 0) - pull) * (holding ? 26 : 210) * dt; pullV *= Math.exp(-(holding ? 7 : 9) * dt); pull += pullV * dt
    pops.forEach(p => { p.v += -p.a * 170 * dt; p.v *= Math.exp(-7 * dt); p.a += p.v * dt * 6 })
    if (!drag) { const home = Math.round(yaw / 6.2832) * 6.2832; vy += ((home + aimX * .34) - yaw) * 22 * dt; vp += (aimY * .24 - pitch) * 22 * dt; const f = Math.exp(-5 * dt); vy *= f; vp *= f; yaw += vy * dt; pitch += vp * dt }
    if (!slammed && manual == null && T > 2.05 && T < 9) { slammed = true; if (!slow) beat(80, 56, 1.2) }
    lx += (-260 + aimX * 620 - lx) * Math.min(1, dt * 6); ly += (420 - aimY * 520 - ly) * Math.min(1, dt * 6)
    flow = slow ? .3 : (flow + dt * (.22 + pull * .5)) % 1
    const wt = n - wave.t; wave.r = wt * 900; wave.a = wt < 1.4 ? wave.power * (1 - wt / 1.4) : 0

    gl.viewport(0, 0, canvas.width, canvas.height); gl.depthMask(true); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.useProgram(prog); gl.disable(gl.BLEND)
    const F = [2 * scale / W_, 2 * scale / H_, 0, 0], O = [2 * ox / W_, 2 * oy / H_], sway = slow ? 0 : 1, Y0 = opt.still ? opt.yaw || 0 : yaw + Math.sin(t * .55) * .10 * sway, P0 = opt.still ? opt.pitch || 0 : pitch + Math.sin(t * .43 + 1) * .06 * sway
    gl.uniform4fv(U.F, F); gl.uniform2fv(U.O, O); gl.uniform3f(U.lamp, lx + Math.sin(t * .7) * 90 * sway, ly, 520); gl.uniform1f(U.time, t); gl.uniform4f(U.wave, wave.x, wave.y, wave.r, wave.a)
    const loc = ['p', 'n', 'q'].map(a => gl.getAttribLocation(prog, a)); loc.forEach(l => gl.enableVertexAttribArray(l))
    parts.forEach((p, i) => {
      const m = pose(p, i, t, T, slow); if (m.build <= 0) return
      gl.uniformMatrix4fv(U.M, false, matrix(Y0, P0, p, m)); gl.uniform1f(U.mat, p.mat); gl.uniform1f(U.build, m.build); gl.uniform1f(U.len, p.length); gl.uniform1f(U.heat, m.heat); gl.uniform1f(U.flow, (flow + i * .23) % 1)
      for (const k of p.mat === 2 ? ['solid'] : ['solid', 'collar']) {
        gl.uniform1f(U.collar, k === 'collar' ? 1 : 0); gl.bindBuffer(gl.ARRAY_BUFFER, p[k + 'Buf']); loc.forEach((l, j) => gl.vertexAttribPointer(l, 3, gl.FLOAT, false, 36, j * 12)); gl.drawArrays(gl.TRIANGLES, 0, p[k].length / 9)
      }
    })
    // sparks, plus embers drifting up while it idles
    if (!slow && !opt.still && opt.wordmark && Math.random() < dt * 9) sparks.push({ x: (Math.random() - .5) * 620, y: -330, z: Math.random() * 120 - 60, vx: 0, vy: 45 + Math.random() * 50, vz: 0, l: .55, d: .16, s: 3, ember: 1 })
    sparks = sparks.filter(s => { s.l -= s.d * dt; s.x += (s.vx + (s.ember ? Math.sin(t * 2 + s.y * .02) * 20 : 0)) * dt; s.y += s.vy * dt; s.z += s.vz * dt; if (!s.ember) { s.vy -= 620 * dt; s.vx *= Math.exp(-1.2 * dt) } return s.l > 0 })
    if (sparks.length) {
      loc.forEach(l => gl.disableVertexAttribArray(l)); gl.useProgram(spk); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.depthMask(false); gl.uniform4fv(W.F, F); gl.uniform2fv(W.O, O); gl.uniform1f(W.px, scale * dpr * 2)
      gl.bindBuffer(gl.ARRAY_BUFFER, sparkBuf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(sparks.flatMap(s => [s.x, s.y, s.z, s.s, s.l])), gl.DYNAMIC_DRAW)
      const a = gl.getAttribLocation(spk, 'a'), b = gl.getAttribLocation(spk, 'b'); gl.enableVertexAttribArray(a); gl.enableVertexAttribArray(b); gl.vertexAttribPointer(a, 4, gl.FLOAT, false, 20, 0); gl.vertexAttribPointer(b, 1, gl.FLOAT, false, 20, 16); gl.drawArrays(gl.POINTS, 0, sparks.length); gl.disableVertexAttribArray(b); gl.disableVertexAttribArray(a)
    }
    if (opt.glow) { const g = opt.glow.getContext('2d'); g.clearRect(0, 0, opt.glow.width, opt.glow.height); g.drawImage(canvas, 0, 0, opt.glow.width, opt.glow.height) }
    if (opt.grid) drawGrid(t)
    opt.onFrame?.({ t, T: manual == null ? T : 99, pull, yaw: Y0, pitch: P0, pulse: wave.a, slow })
    const busy = Math.abs(vy) + Math.abs(vp) + Math.abs(pullV) > .002 || wave.a > 0 || sparks.length || holding || drag || T < 4
    if (!opt.still && seen && (!slow || busy)) wake()
  }
  const wake = () => { if (!raf && !dead) { raf = requestAnimationFrame(frame) } }

  // ---------- touch, mouse and keyboard ----------
  let drag = null, timer = 0
  const world = e => { const r = canvas.getBoundingClientRect(); return [(e.clientX - r.left - W_ / 2 - ox) / scale, -(e.clientY - r.top - H_ / 2 + oy) / scale] }
  const aim = e => { const r = canvas.getBoundingClientRect(); aimX = clamp((e.clientX - r.left) / W_ * 2 - 1, -1, 1); aimY = clamp((e.clientY - r.top) / H_ * 2 - 1, -1, 1); wake() }
  const on = {
    pointermove(e) { if (drag || (e.pointerType === 'mouse' && (e.clientX || e.clientY))) aim(e); if (drag && e.pointerId === drag.id) { const dx = e.clientX - drag.px, dy = e.clientY - drag.py; drag.far += Math.abs(dx) + Math.abs(dy); drag.px = e.clientX; drag.py = e.clientY; if (drag.far > 10) { clearTimeout(timer); if (!holding) { yaw += dx * .011; pitch = clamp(pitch + dy * .006, -.9, .9); vy = dx * .011 / .016; vp = 0 } } } },
    pointerdown(e) { if (e.button) return; drag = { id: e.pointerId, px: e.clientX, py: e.clientY, far: 0 }; aim(e); timer = setTimeout(() => { if (drag && drag.far < 11) hold(true) }, 240) },
    pointerup(e) { if (!drag) return; clearTimeout(timer); const tap = drag.far < 11 && !holding; drag = null; vy = clamp(vy, -14, 14); if (tap) beat(...world(e)); hold(false); if (e.pointerType !== 'mouse') aimX = aimY = 0; wake() },
    pointercancel() { clearTimeout(timer); drag = null; hold(false); aimX = aimY = 0; wake() },
    pointerleave(e) { if (e.pointerType === 'mouse' && !drag) { aimX = aimY = 0; wake() } },
    contextmenu(e) { e.preventDefault() },
    keydown(e) { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat && e.target === host) { e.preventDefault(); hold(true); wake() } if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { vy += e.key === 'ArrowLeft' ? -9 : 9; wake() } },
    keyup(e) { if (e.key === ' ' || e.key === 'Enter') { if (pull < .15) beat(); hold(false) } },
    blur() { hold(false) },
  }
  const lost = e => { e.preventDefault() }, back_ = () => { setup(); resize() }
  if (!opt.still && opt.interactive !== false) for (const k in on) host.addEventListener(k, on[k])
  canvas.addEventListener('webglcontextlost', lost); canvas.addEventListener('webglcontextrestored', back_)
  const size = new ResizeObserver(resize); size.observe(canvas)
  const eye = new IntersectionObserver(([e]) => { seen = e.isIntersecting; last = now(); if (seen) wake() }); eye.observe(canvas)
  resize()

  return { intro, beat, hold(on_) { hold(on_); wake() }, setBuild, spin(v = 13) { vy += v; wake() }, wake,
    destroy() { dead = true; cancelAnimationFrame(raf); clearTimeout(timer); size.disconnect(); eye.disconnect(); for (const k in on) host.removeEventListener(k, on[k]); canvas.removeEventListener('webglcontextlost', lost); canvas.removeEventListener('webglcontextrestored', back_); gl.getExtension('WEBGL_lose_context')?.loseContext() } }
}
