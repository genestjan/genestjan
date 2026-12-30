/** The Well in 3D: a burning mouth, rings of broken stone behind it, the Keeper, and you in front of it. Every shape is made here; there are no model files. */
import { AdditiveBlending, BoxGeometry, BufferAttribute, BufferGeometry, CanvasTexture, CapsuleGeometry, Color, CylinderGeometry, DirectionalLight, FogExp2, Group, HemisphereLight, IcosahedronGeometry, InstancedMesh, Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, PerspectiveCamera, PlaneGeometry, PointLight, Points, Scene, ShaderMaterial, Sprite, SpriteMaterial, SphereGeometry, Vector3, WebGLRenderer } from 'three'

export interface Mood {
  /** floors gone down */ depth: number
  /** 0 to 1: how brightly the gate burns */ power: number
  /** what is left of the Keeper, 0 to 1. null: nobody there */ health: number | null
}
/** Same shapes every time: a small seeded random. */
const seeded = (a: number) => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
const FLOOR = 7, RINGS = 7

/** A box with its corners knocked about, so it reads as broken stone. */
function stone(rnd: () => number, rough = .28) {
  const g = new BoxGeometry(1, 1, 1).toNonIndexed(), p = g.getAttribute('position'), moved = new Map<string, Vector3>()
  for (let i = 0; i < p.count; i++) {
    const v = new Vector3().fromBufferAttribute(p, i), key = `${v.x},${v.y},${v.z}`
    if (!moved.has(key)) moved.set(key, v.clone().add(new Vector3(rnd() - .5, rnd() - .5, rnd() - .5).multiplyScalar(rough)))
    const m = moved.get(key)!; p.setXYZ(i, m.x, m.y, m.z)
  }
  g.computeVertexNormals(); return g
}
function glowTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128
  const g = c.getContext('2d')!, r = g.createRadialGradient(64, 64, 0, 64, 64, 64)
  r.addColorStop(0, '#fff'); r.addColorStop(.18, '#ffffffb0'); r.addColorStop(.45, '#ffffff38'); r.addColorStop(1, '#fff0'); g.fillStyle = r; g.fillRect(0, 0, 128, 128)
  return new CanvasTexture(c)
}
const FIRE = `varying vec2 uv2; uniform float time, power, hit; uniform vec3 deep, mid, hot;
float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p){ float a = .5, s = 0.; for (int i = 0; i < 4; i++){ s += a * n(p); p = p * 2.03 + 17.; a *= .5; } return s; }
void main(){ vec2 p = uv2 * 2. - 1.; float r = length(p), a = atan(p.y, p.x);
  float swirl = fbm(vec2(cos(a + r * 2.6 - time * .35), sin(a + r * 2.6 - time * .35)) * 2.2 + vec2(0., -time * .5 - r * 1.5));
  float edge = smoothstep(.98, .7, r + swirl * .16), rim = smoothstep(.5, .86, r) * edge, wave = exp(-pow((r - (1. - hit) * 1.1) * 7., 2.)) * hit;
  float heat = rim * (.75 + swirl) + pow(swirl, 2.2) * edge * .8 + wave * 1.4;
  vec3 c = mix(deep * .25, mid, smoothstep(.12, .8, heat)); c = mix(c, hot, smoothstep(.85, 1.55, heat));
  gl_FragColor = vec4(c * heat * (.55 + power * .85), edge * (.55 + heat * .5)); }`

const AURA = `varying vec2 uv2; uniform float time, power, hit; uniform vec3 mid, hot;
float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
void main(){ vec2 p = uv2 * 2. - 1.; float lick = n(vec2(p.x * 3.2, p.y * 1.6 - time * 1.9)) * .6 + n(vec2(p.x * 7., p.y * 3.5 - time * 3.1)) * .4;
  float body = length(vec2(p.x * (1.5 + p.y * .75), p.y * .92 + .06)), flame = smoothstep(.95, .3, body + (lick - .5) * .75 * smoothstep(-1., .4, p.y));
  gl_FragColor = vec4(mix(mid, hot, flame * lick), flame * (.16 + lick * .5) * (.45 + power * .5 + hit)); }`

/** x, y, z, width, height, depth, turn, and how early the piece breaks off (0 first, 1 last). x is mirrored when `pair`. */
const BODY: [pair: boolean, x: number, y: number, z: number, w: number, h: number, d: number, turn: number, last: number][] = [
  [false, 0, 1.95, .5, .74, .72, .8, 0, 1], [false, 0, 2.24, .78, .92, .26, .5, 0, .95], [false, 0, 1.6, .8, .56, .3, .5, 0, .82],
  [true, .52, 1.02, .1, 1.02, 1.12, 1.05, .16, .97], [false, 0, .22, .05, .95, .7, .85, 0, .9], [true, .42, -.42, 0, .78, .66, .8, -.12, .88],
  [true, 1.42, 1.62, 0, 1.24, .96, 1.15, -.32, .74], [true, 1.62, 2.3, -.1, .42, .95, .46, -.42, .12], [true, 1.16, 2.36, -.25, .32, .78, .36, -.2, .22], [true, 2.02, 1.98, -.05, .32, .7, .38, -.8, .05],
  [true, 1.86, .72, .14, .74, 1.0, .8, .1, .6], [true, 2.06, -.32, .42, .98, 1.24, 1.0, .06, .5], [true, 2.36, .02, .3, .26, .7, .4, -.35, .16], [true, 2.02, -1.26, .62, 1.0, .78, 1.05, 0, .42],
  [true, .72, -1.12, .1, .78, .95, .85, .08, .7], [true, .84, -1.86, .3, .96, .5, 1.2, 0, .66], [false, 0, 2.5, -.4, .36, .85, .4, 0, .3], [true, .5, 2.42, -.5, .28, .62, .3, -.25, .26], [false, 0, .95, .72, .5, .62, .3, 0, .36],
]
interface Piece { mesh: Mesh; home: Vector3; turn: number; last: number; out: Vector3; loose: number; kick: number }

export function createScene(canvas: HTMLCanvasElement) {
  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: false, powerPreference: 'low-power' })
  renderer.setClearColor(0, 0)
  const scene = new Scene(), fog = scene.fog = new FogExp2(0x050508, .052), camera = new PerspectiveCamera(46, 1, .1, 80), rnd = seeded(11), glow = glowTexture()
  const rock = new MeshStandardMaterial({ color: 0x3a3c48, roughness: .82, metalness: .25, flatShading: true }), skin = new MeshStandardMaterial({ color: 0x343642, roughness: .62, metalness: .4, flatShading: true })
  const sky = new HemisphereLight(0x8fa0c8, 0x120308, .55), key = new DirectionalLight(0xcfd9ff, 1.25), back = new PointLight(0xff3030, 90, 26, 1.7), heart = new PointLight(0xff5020, 12, 7, 1.6)
  key.position.set(-3, 5, 7); scene.add(sky, key, back)

  // The gate and the fire inside it. It always waits one floor ahead of the camera.
  const fire = new ShaderMaterial({ transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms: { time: { value: 0 }, power: { value: .4 }, hit: { value: 0 }, deep: { value: new Color() }, mid: { value: new Color() }, hot: { value: new Color() } }, vertexShader: 'varying vec2 uv2; void main(){ uv2 = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: FIRE })
  const gate = new Group(), portal = new Mesh(new PlaneGeometry(10.4, 10.4), fire), halo = new Sprite(new SpriteMaterial({ map: glow, blending: AdditiveBlending, depthWrite: false, transparent: true, fog: false }))
  halo.scale.setScalar(17); halo.position.z = -.6; gate.add(portal, halo); scene.add(gate)

  // Rings of slabs down the shaft. They are reused in front when the camera has passed them.
  const at = new Object3D(), rings: { mesh: InstancedMesh; spin: number }[] = []
  for (let r = 0; r < RINGS; r++) {
    const count = 30, mesh = new InstancedMesh(stone(rnd, .42), rock, count)
    for (let i = 0; i < count; i++) {
      const a = i / count * 2 * Math.PI + rnd() * .12, far = 5 + rnd() * .9 + (i % 3 ? 0 : .8)
      at.position.set(Math.cos(a) * far, Math.sin(a) * far, (rnd() - .5) * 2.4); at.rotation.set(rnd() * .5, rnd() * .5, a + (rnd() - .5) * .5); at.scale.set(.9 + rnd() * 1.5, .5 + rnd() * .85, .7 + rnd() * 1.6); at.updateMatrix(); mesh.setMatrixAt(i, at.matrix)
    }
    mesh.position.z = -r * FLOOR; rings.push({ mesh, spin: (r % 2 ? -1 : 1) * (.02 + rnd() * .03) }); scene.add(mesh)
  }

  // The Keeper.
  const keeper = new Group(), pieces: Piece[] = []
  for (const [pair, x, y, z, w, h, d, turn, last] of BODY) for (const side of pair ? [1, -1] : [1]) {
    const mesh = new Mesh(stone(rnd), skin), home = new Vector3(x * side, y, z)
    mesh.scale.set(w, h, d); mesh.position.copy(home); mesh.rotation.z = turn * side
    keeper.add(mesh); pieces.push({ mesh, home, turn: turn * side, last: last - (side < 0 ? .02 : 0), out: new Vector3(x * side || .3, y - .6, z + .4).normalize(), loose: 0, kick: 0 })
  }
  const lit = new MeshBasicMaterial({ fog: false }), eyes = [1, -1].map(s => { const e = new Mesh(new BoxGeometry(.17, .055, .05), lit); e.position.set(.19 * s, 1.98, .98); e.rotation.z = .3 * s; return e })
  const core = new Mesh(new SphereGeometry(.3, 12, 8), lit); core.position.set(0, .82, .62)
  const shine = [core.position, eyes[0]!.position, eyes[1]!.position].map((p, i) => { const s = new Sprite(new SpriteMaterial({ map: glow, blending: AdditiveBlending, depthWrite: false, transparent: true, fog: false })); s.position.copy(p); s.position.z += .25; s.scale.setScalar(i ? .75 : 2.6); return s })
  heart.position.set(0, .8, 1.3); keeper.add(...eyes, core, ...shine, heart); scene.add(keeper)

  // You, seen from behind, on a ledge.
  const hero = new Group(), cloth = new MeshStandardMaterial({ color: 0x15161d, roughness: .7, metalness: .1, flatShading: true }), flesh = new MeshStandardMaterial({ color: 0x4a3a38, roughness: .55, flatShading: true })
  const limb = (r: number, l: number, x: number, y: number, z: number, turn: number, m = flesh) => { const b = new Mesh(new CapsuleGeometry(r, l, 3, 7), m); b.position.set(x, y, z); b.rotation.z = turn; hero.add(b); return b }
  const head = new Mesh(new IcosahedronGeometry(.155, 1), cloth); head.scale.set(.92, 1.14, 1); head.position.y = 1.72
  const trunk = new Mesh(new CylinderGeometry(.345, .215, .62, 8), cloth); trunk.scale.z = .62; trunk.position.y = 1.2
  const hips = new Mesh(new CylinderGeometry(.215, .26, .24, 8), cloth); hips.scale.z = .7; hips.position.y = .82
  hero.add(head, trunk, hips); limb(.075, .1, 0, 1.55, 0, 0)
  const arms = [1, -1].map(s => { limb(.115, .05, .345 * s, 1.41, 0, 0, cloth); limb(.075, .24, .425 * s, 1.19, 0, .2 * s); limb(.066, .24, .5 * s, .88, -.04, .1 * s); limb(.082, .02, .525 * s, .69, -.06, 0, cloth); limb(.112, .3, .145 * s, .56, 0, .1 * s, cloth); return limb(.085, .34, .205 * s, .14, .02, .06 * s, cloth) })
  const ledge = new Mesh(stone(rnd, .2), rock); ledge.scale.set(3.6, .7, 1.5); ledge.position.y = -.5
  const breath = new ShaderMaterial({ transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms: { time: { value: 0 }, power: { value: .4 }, hit: { value: 0 }, mid: { value: new Color() }, hot: { value: new Color() } }, vertexShader: fire.vertexShader, fragmentShader: AURA })
  const aura = new Mesh(new PlaneGeometry(2.7, 3.1), breath); aura.position.set(0, 1.12, -.35); hero.add(aura, ledge); hero.rotation.y = .12; scene.add(hero)

  // Embers.
  const N = 130, spots = new Float32Array(N * 3), seeds = new Float32Array(N)
  for (let i = 0; i < N; i++) { spots.set([(rnd() - .5) * 11, rnd() * 12 - 6, -rnd() * 11], i * 3); seeds[i] = rnd() }
  const dust = new BufferGeometry(); dust.setAttribute('position', new BufferAttribute(spots, 3)); dust.setAttribute('seed', new BufferAttribute(seeds, 1))
  const embers = new Points(dust, new ShaderMaterial({ transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms: { time: { value: 0 }, dot: { value: 1 }, hot: { value: new Color() } },
    vertexShader: 'attribute float seed; uniform float time, dot; varying float on; void main(){ vec3 p = position; float t = time * (.35 + seed * .8); p.y = mod(p.y + t + 6., 12.) - 6.; p.x += sin(t * 1.7 + seed * 40.) * .35; vec4 v = modelViewMatrix * vec4(p, 1.); on = (.35 + .65 * sin(time * 3. + seed * 60.)) * smoothstep(6., 3.5, abs(p.y)); gl_PointSize = dot * (16. + seed * 26.) / -v.z; gl_Position = projectionMatrix * v; }',
    fragmentShader: 'uniform vec3 hot; varying float on; void main(){ float d = length(gl_PointCoord - .5); gl_FragColor = vec4(hot, smoothstep(.5, .05, d) * on); }' }))
  embers.frustumCulled = false; scene.add(embers)

  const mood: Mood = { depth: 0, power: .4, health: null }
  let lift = 0, depth = 0, power = .4, health = 1, there = 0, shock = 0, time = 0, wide = 1, tall = 1
  const ease = (from: number, to: number, dt: number, speed: number) => from + (to - from) * (1 - Math.exp(-dt * speed))

  return {
    mood,
    /** Takes the look's colours from the page. */
    paint(a: string, e: string, l: string) {
      const base = new Color(a), hot = new Color(e), light = new Color(l)
      fire.uniforms.deep!.value.copy(base); fire.uniforms.mid!.value.copy(base).lerp(hot, .35); fire.uniforms.hot!.value.copy(light)
      breath.uniforms.mid!.value.copy(base); breath.uniforms.hot!.value.copy(hot).lerp(light, .4); halo.material.color.copy(base); back.color.copy(base); heart.color.copy(hot); lit.color.copy(light); shine.forEach(s => s.material.color.copy(hot)); embers.material.uniforms.hot!.value.copy(hot).lerp(light, .3)
      fog.color.copy(base).multiplyScalar(.035)
    },
    /** How much of the picture's lower edge is covered by the page, 0 to 1. */
    raise(part: number) { lift = part },
    size(w: number, h: number, dots: number) { wide = w; tall = h; renderer.setPixelRatio(dots); renderer.setSize(w, h, false); embers.material.uniforms.dot!.value = dots; camera.aspect = w / h; camera.fov = w < h ? 54 : 42; camera.setViewOffset(w, h, 0, h * lift * .5, w, h); camera.updateProjectionMatrix() },
    hit(force: number) { shock = Math.min(1.4, force); for (const p of pieces) p.kick = Math.max(p.kick, force * (.3 + .7 * Math.random())) },
    /** Jumps to the wanted state without moving there. */
    settle() { depth = mood.depth; power = mood.power; health = mood.health ?? 1; there = mood.health === null ? 0 : 1 },
    draw(dt: number) {
      time += dt; depth = ease(depth, mood.depth, dt, 1.6); power = ease(power, mood.power, dt, 2); there = ease(there, mood.health === null ? 0 : 1, dt, 3); if (mood.health !== null) health = ease(health, mood.health, dt, 3); shock = Math.max(0, shock - dt * 1.5)
      const z = -depth * FLOOR, shake = shock * shock * .16, narrow = Math.max(1, .82 / (wide / tall))
      camera.position.set(Math.sin(time * .23) * .35 + (Math.random() - .5) * shake, .55 + Math.sin(time * .31) * .18 + (Math.random() - .5) * shake, z + 8.2 * Math.min(1.35, narrow)); camera.lookAt(0, .35, z - 3)
      gate.position.z = z - 4.4; portal.rotation.z = time * .03; halo.material.opacity = .3 + power * .4 + shock * .3; back.position.set(0, 1.4, z - 3.4); back.intensity = 60 + power * 90 + shock * 160
      rings.forEach((r, i) => { const ahead = Math.ceil((-z - i * FLOOR - 6) / (RINGS * FLOOR)); r.mesh.position.z = -(i + Math.max(0, ahead) * RINGS) * FLOOR + 1.5; r.mesh.rotation.z += r.spin * dt * (1 + shock * 8) })
      fire.uniforms.time!.value = embers.material.uniforms.time!.value = time; fire.uniforms.power!.value = power; fire.uniforms.hit!.value = Math.min(1, shock); embers.position.z = z + 4
      hero.position.set(-.62, -2.12, z + 3.2); trunk.scale.x = 1 + Math.sin(time * 1.6) * .018; arms.forEach((a, i) => { a.position.z = .02 + Math.sin(time * .8 + i * 3) * .008 }); breath.uniforms.time!.value = time; breath.uniforms.power!.value = power; breath.uniforms.hit!.value = shock
      keeper.visible = there > .01; keeper.position.set(.5, .1 - (1 - there) * 5 + Math.sin(time * .9) * .06, z - .4); keeper.rotation.y = Math.sin(time * .35) * .16
      const beat = .82 + .18 * Math.sin(time * 2.4) + shock * .6; heart.intensity = 9 * beat + (1 - health) * 10; core.scale.setScalar(.8 + .25 * beat + (1 - health) * .3); shine[0]!.scale.setScalar(2.2 * beat + (1 - health) * 1.6)
      for (const p of pieces) {
        p.loose = ease(p.loose, health <= 0 || health < 1 - p.last ? 1 : 0, dt, 2.2); p.kick = Math.max(0, p.kick - dt * 2.4)
        const far = p.loose * (1.15 + p.last * .5) + p.kick * .34 + (health <= 0 ? p.loose * 5 : 0)
        p.mesh.position.copy(p.home).addScaledVector(p.out, far); p.mesh.position.y += Math.sin(time * 1.1 + p.last * 20) * .16 * p.loose + (p.home.y > .5 ? Math.sin(time * 1.4) * .025 : 0)
        p.mesh.rotation.set(p.loose * time * .35, p.loose * time * .5, p.turn + p.loose * .7)
      }
      renderer.render(scene, camera)
    },
  }
}
