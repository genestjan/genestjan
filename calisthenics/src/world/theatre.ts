/**
 * The one stage of the whole app: the player's character, the Keeper, the sky, the fire and the lens. A fight, a story panel and the home
 * screen are all drawn here, one at a time, so a phone never holds two. What happens on it is decided by duel.ts and shots.ts.
 */
import { type Color, Group, PerspectiveCamera, Quaternion, Scene, Vector3, WebGLRenderer } from 'three'
import type { Look } from '../contract.ts'
import { Aura, type Fire } from './aura.ts'
import { NIGHT, type Sky, backdrop, shards } from './backdrop.ts'
import { Bolts } from './bolts.ts'
import { LOOK } from './body.ts'
import { Boss } from './boss.ts'
import { calm } from './calm.ts'
import { CastShadow } from './cast-shadow.ts'
import { type Plate, Scarf, bracers } from './gear.ts'
import { DUSK, Hall, LEVEL } from './hall.ts'
import { Hero } from './hero.ts'
import { Chips, Dust, Shield, Star, Trail, Wave } from './hits.ts'
import { MOODS, type Mood, type MoodId } from './moods.ts'
import { light, lightFrom } from './ink.ts'
import { Lens } from './lens.ts'
import { disc } from './stage.ts'
import type { V3 } from './pose.ts'

const VIOLET: Fire = { core: '#b04dff', mid: '#5a18c9', deep: '#270d7a', edge: '#080418' }
/** Dots per point of the screen, how coarse the flames are, how smooth the edges. A phone starts in the middle and finds its own level. */
export const LEVELS = [{ dots: 1, flames: 5, smooth: 0 }, { dots: 1.5, flames: 4, smooth: 2 }, { dots: 2.25, flames: 4, smooth: 4 }] as const
export const V = (a: V3) => new Vector3(a[0], a[1], a[2])
export const lerp = (a: V3, b: V3, k: number): V3 => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]
export const out = (k: number) => 1 - (1 - Math.min(1, Math.max(0, k))) ** 3

/** What a gift looks like once it is worn. */
const GIFTS: Record<string, (h: Hero) => Plate[]> = { 'docker-guards': h => bracers(h, '#4a4458', '#ffb44a') }

export class Theatre {
  cam = new PerspectiveCamera(40, 1, .05, 60); scene = new Scene(); time = 0
  hero: Hero; foe: Boss | null = null; fire: Aura; dread: Aura | null = null; lens: Lens; star = new Star(); shield = new Shield(); trail = new Trail(6); claw = new Trail(7, '#a99be8'); chips = new Chips(26); dust = new Dust(); /** light that trails from burning eyes */ eyes = [new Trail(12, '#7fdcff'), new Trail(12, '#7fdcff')]; wave = new Wave(); bolts = new Bolts(); hall: Hall | null = null; private inside = false; floor = disc(2.2)
  /** in the scene behind everybody, for props of one shot */ props = new Group()
  private r: WebGLRenderer; private sky; private asp = { value: 1 }; private base: string; private gear: Plate[] = []; private worn = ''; private bits; private scarf: Scarf | null = null; w = 1; h = 1; private level = 1
  private constructor(r: WebGLRenderer, hero: Hero, base: string) {
    this.r = r; this.hero = hero; this.base = base; this.sky = backdrop(undefined, this.asp); this.lens = new Lens(2, 2, 2); this.fire = new Aura(hero.group, 2, 2); this.floor.rotation.x = -Math.PI / 2; this.floor.position.y = .006; this.bits = shards(90)
    this.scene.add(this.sky, hero.group, this.bits, this.floor, this.wave.mesh, this.fire.sheet, this.trail.mesh, this.claw.mesh, this.star.mesh, this.shield.mesh, this.chips.group, this.dust.group, this.bolts.mesh, ...this.eyes.map(e => e.mesh), this.props)
  }
  /** Fails when the phone has no WebGL; the caller keeps its words and pictures. */
  static async open(canvas: HTMLCanvasElement, base: string, look: Look | null): Promise<Theatre> {
    const r = new WebGLRenderer({ canvas, antialias: false, stencil: true, powerPreference: 'high-performance' }); r.setPixelRatio(1)
    return new Theatre(r, await Hero.load(base, look ?? LOOK), base)
  }
  async dress(look: Look | null, gifts: string[]) {
    if (look && look !== this.hero.look) { await this.hero.dress(look); this.worn = '-' }
    const key = gifts.join(); if (key === this.worn) return
    this.gear.forEach(g => this.hero.group.remove(g.group)); this.gear = gifts.flatMap(g => GIFTS[g]?.(this.hero) ?? []); this.gear.forEach(g => this.hero.group.add(g.group)); this.worn = key
    if (gifts.includes('nurse-scarf') !== !!this.scarf) { if (this.scarf) { this.hero.group.remove(this.scarf.group); this.scarf.dispose(); this.scarf = null } else { this.scarf = new Scarf(this.hero); this.hero.group.add(this.scarf.group) } }
  }
  /** Only the Slab is drawn so far. Any other Keeper is a shape in the dark, which is words and light, not this. */
  async meet(keeper: string | null) {
    if (keeper !== 'slab' || this.foe) return
    this.foe = await Boss.slab(this.base); this.dread = new Aura(this.foe.group, 2, 2, VIOLET); this.dread.sheet.renderOrder = -7; this.scene.add(this.foe.group, this.dread.sheet); this.size(this.w, this.h, this.level)
  }
  size(w: number, h: number, level = this.level) {
    this.w = w; this.h = h; this.level = level; const q = LEVELS[level]!, d = Math.min(q.dots, globalThis.devicePixelRatio || 1), W = Math.max(2, Math.round(w * d)), H = Math.max(2, Math.round(h * d))
    this.r.setSize(W, H, false); this.lens.size(W, H, q.smooth); this.fire.size(W, H, q.flames); this.dread?.size(W, H, q.flames); this.asp.value = this.cam.aspect = w / h; this.cam.updateProjectionMatrix()
  }
  quality(level: number) { if (level !== this.level) this.size(this.w, this.h, level) }
  /** The same, in real dots, for a picture that is copied elsewhere. */
  fit(W: number, H: number) { this.w = W; this.h = H; const q = LEVELS[this.level]!; this.r.setSize(W, H, false); this.lens.size(W, H, q.smooth); this.fire.size(W, H, q.flames); this.dread?.size(W, H, q.flames); this.asp.value = this.cam.aspect = W / H; this.cam.updateProjectionMatrix() }
  /** 0 to .4: moves the picture down, where something is written over the top. */ drop = 0
  look(eye: V3, at: V3, fov: number, roll = 0) { const c = this.cam; c.fov = fov * (1 + this.drop * .5); c.position.copy(V(eye)); c.up.set(Math.sin(roll), Math.cos(roll), 0); c.lookAt(V(at)); c.updateProjectionMatrix(); if (this.drop) { c.projectionMatrix.elements[9]! += this.drop; c.projectionMatrixInverse.copy(c.projectionMatrix).invert() } c.updateMatrixWorld() }
  shake(k: number) { if (k <= 0 || calm.still) return; const q = k * k * .11, t = this.time; this.cam.position.x += Math.sin(t * 71) * q; this.cam.position.y += Math.sin(t * 93 + 1) * q; this.cam.updateMatrixWorld() }
  /** Where a bone of the hero, or of the Keeper, is in the world. */
  bone(n: string, foe = false) { const h = foe ? this.foe!.hero : this.hero, p = h.frame.pos[h.body.id[n]!]!.clone(); return foe ? p.applyMatrix4(this.foe!.group.matrixWorld) : p }
  place(at: V3, turn = Math.PI) { const g = this.foe?.group; if (!g) return; g.position.copy(V(at)); g.rotation.y = turn; g.updateMatrixWorld() }
  /** Everything back to quiet. Each moment sets what it needs. */
  quiet() {
    const l = this.lens, f = this.hero.face; l.impact = l.focus = l.shift = l.dark = 0; l.seed = Math.floor(this.time * 12); this.star.mesh.visible = this.shield.mesh.visible = this.trail.mesh.visible = this.claw.mesh.visible = this.chips.group.visible = this.dust.group.visible = this.wave.mesh.visible = false; this.outside(true); this.inside = false; this.stand = null; if (this.hall) this.hall.group.visible = false; this.paint(NIGHT, 1); this.dust.tint('#3a3350', '#8d84b4'); this.wave.mesh.position.y = .012; this.sky.material.uniforms['dim']!.value = this.sky.material.uniforms['rush']!.value = 0
    this.mood('sky'); this.level0 = 0; f.burn.value = 0; this.hero.feel('focus'); this.hero.group.visible = true; this.hero.headless = false; if (this.foe) this.foe.group.visible = true; this.fire.power = .5; if (this.dread) this.dread.power = .7
  }
  private light_: Mood = MOODS.sky
  /** The light of the place, for everybody in the picture. */
  mood(id: MoodId) { const m: Mood = this.light_ = MOODS[id]; light.sun.value.set(m.sun); light.shade.value.set(m.shade); light.rim.value.set(m.rim); light.duskK.value = m.dusk; this.lens.grade(m.ground, m.air, m.shaft) }
  /** How dark the sky is, and how much it is smeared by speed. */ night(dim: number, rush = 0) { const u = this.sky.material.uniforms; u['dim']!.value = dim; u['rush']!.value = calm.still ? 0 : rush }
  /** A line of light behind each eye, for as long as they burn. */
  private glare() {
    const h = this.hero, on = h.group.visible && h.face.burn.value > .75, i = h.body.id['head']!, J = h.body.joints[i]!, e = h.body.tip['eye']!; this.eyes.forEach((tr, k) => { tr.mesh.visible = on; if (!on) return tr.clear(); const at = new Vector3(e.x * (k ? -1 : 1), e.y, e.z + .012).sub(J), up = at.clone(); up.y += .013; for (const p of [at, up]) p.applyQuaternion(h.frame.rot[i]!).add(h.frame.pos[i]!).applyMatrix4(h.group.matrixWorld); tr.add(up, at) })
  }
  private eye = new Vector3(); private facing = new Quaternion()
  /** The next frame is another picture: new fire, not what is left of the last one. */ cut() { this.fire.cut(); this.dread?.cut(); this.eyes.forEach(e => e.clear()) }
  /** Draws one frame. `side` is where the light comes from. `seen` false: time and cloth move on, but nothing is drawn. */
  draw(dt: number, side = 1, seen = true) {
    this.time += dt; light.time.value = this.time; this.lens.now = this.time; lightFrom(this.cam, side, this.light_.high, this.light_.front); this.lens.side = side; light.rimK.value = this.light_.edge + (this.hero.group.visible ? .7 * Math.max(0, this.fire.power - .3) : 0); this.gear.forEach(g => g.step())
    if (this.scarf) for (let k = Math.max(1, Math.min(4, Math.round(dt * 48))); k > 0; k--) this.scarf.step(1 / 48)
    if (!seen) return
    this.stand?.(); if (this.hall && this.inside) this.hall.group.visible = this.sky.material.uniforms['rush']!.value < .5   // speed wipes the room away
    if (this.eye.distanceTo(this.cam.position) > .55 || this.facing.angleTo(this.cam.quaternion) > .35) this.cut(); this.eye.copy(this.cam.position); this.facing.copy(this.cam.quaternion)
    this.scene.updateMatrixWorld(); this.faces(); this.glare(); this.bolts.power = Math.min(1, (this.fire.power - .38) * 2); this.bolts.step(this.hero, this.cam, this.time)
    for (const [a, on] of [[this.fire, this.hero.group.visible], [this.dread, !!this.foe?.group.visible]] as const) if (a) { a.sheet.visible = on && a.power > .02; if (a.sheet.visible) a.step(this.r, this.scene, this.cam, dt + 1e-5, this.time) }
    this.lens.render(this.r, this.scene, this.cam)
  }
  /** Everybody in sight goes on feeling what they feel. */
  private faces() { for (const s of this.shadows.values()) s.mesh.visible = false; const all: Hero[] = []; this.scene.traverseVisible(o => { const h = o.userData['hero'] as Hero | undefined; if (h) all.push(h) }); for (const h of all) { let s = this.shadows.get(h); if (!s) { this.shadows.set(h, s = new CastShadow()); this.scene.add(s.mesh) } s.cast(h, this.level0); if (!h.beast) h.live(this.time, .3 / (h.frame.pos[h.body.id['head']!]!.clone().applyMatrix4(h.group.matrixWorld).distanceTo(this.cam.position) * 2 * Math.tan(this.cam.fov * Math.PI / 360)) * this.r.domElement.height) } }
  private shadows = new Map<Hero, CastShadow>(); /** height of the floor people throw their shadow on; null on stairs */ level0: number | null = 0
  get canvas() { return this.r.domElement }
  /** The flooded gym: the place of the first fight. Called each frame it is shown, after quiet(). */
  flooded(stir = 0) {
    if (!this.hall) this.scene.add((this.hall = new Hall()).group); const f = this.foe?.group.position, h = this.hero.group.position, u = this.sky.material.uniforms
    this.inside = true; this.hall.group.visible = true; this.bits.visible = this.floor.visible = false; this.mood('hall'); this.level0 = LEVEL + .004; this.wave.mesh.position.y = LEVEL + .01; this.paint(DUSK, 0); this.dust.tint('#43639a', '#dcecff'); if (this.dread) this.dread.power = .4
    this.stand = () => this.hall!.set(u['dim']!.value, this.hero.group.visible ? this.fire.power : 0, [h.x, h.z], f && this.foe!.group.visible ? [f.x, f.z] : [0, 40], stir)
  }
  private stand: (() => void) | null = null; private painted: Sky = NIGHT
  private paint(s: Sky, ring: number) { if (this.painted === s) return; this.painted = s; const u = this.sky.material.uniforms; for (const k of ['top', 'mid', 'low', 'glow'] as const) (u[k]!.value as Color).set(s[k]); u['halo']!.value = ring }
  /** Open sky, or the dark of a room. */
  outside(on: boolean) { this.sky.visible = this.bits.visible = this.floor.visible = on }
  /** Everybody in black, with only their edges lit: for the pages before the player has a face. */
  shadow(rim = '#7a5cff') { light.duskK.value = 1; light.sun.value.set('#0b0919'); light.shade.value.set('#06040f'); light.rim.value.set(rim) }
  dispose() { for (const s of this.shadows.values()) s.dispose(); this.hero.dispose(); this.foe?.dispose(); this.fire.dispose(); this.dread?.dispose(); this.bolts.dispose(); this.lens.dispose(); this.scarf?.dispose(); this.r.dispose() }
}
