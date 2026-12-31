/** The character on the stage: meshes, colours, the face and the pose of the moment. */
import { DetachedBindMode, Bone, BufferGeometry, Group, type Material, Matrix4, Quaternion, Skeleton, SkinnedMesh, type ShaderMaterial, Vector3, Vector4 } from 'three'
import { Body, Frame, LOOK, readPack, type Look } from './body.ts'
import { dark, face, hairShadow, inkLine, light, paint, through } from './ink.ts'
import { Rig, type Pose } from './pose.ts'
import { FEELINGS, Visage, blend, type Feeling, type Mood, type Traits } from './visage.ts'

export { HAIR } from '../look.ts'

/** A boss cut from the same cloth: its own proportions, black stone skin, its own fire. */
export interface Beast { mould: NonNullable<Body['mould']>; base: string; fire: string; edge: string; seams?: number }

/** The part of the face with the eyes and brows, out of the same points. */
function strip(g: BufferGeometry) {
  const o = new BufferGeometry(), d = g.getAttribute('draw'), all = g.index!.array, some: number[] = []; for (const n in g.attributes) o.setAttribute(n, g.attributes[n]!)
  const on = (i: number) => d.getZ(i) > .05 && d.getY(i) > -.03 && d.getY(i) < .045; for (let i = 0; i < all.length; i += 3) if (on(all[i]!) && on(all[i + 1]!) && on(all[i + 2]!)) some.push(all[i]!, all[i + 1]!, all[i + 2]!)
  o.setIndex(some); return o
}
export class Hero {
  group = new Group(); body: Body; rig: Rig; frame: Frame; skeleton: Skeleton; look: Look = LOOK; face = face()
  beast?: Beast
  /** seen through this person's own eyes: their head is out of the way */ headless = false
  private base: string; private collar = { value: new Vector4(-20, 0, -24, 16) }; private bones: Bone[]; private rest = new Matrix4(); private meshes = new Map<string, SkinnedMesh[]>()
  private constructor(base: string, body: Body) {
    this.base = base; this.body = body; this.rig = new Rig(body); this.frame = new Frame(body.names.length)
    this.bones = body.names.map(() => { const b = new Bone(); b.matrixAutoUpdate = b.matrixWorldAutoUpdate = false; return b })
    this.group.userData['hero'] = this; this.skeleton = new Skeleton(this.bones, body.names.map(() => new Matrix4()))
  }
  static async load(base: string, look: Look = LOOK, beast?: Beast, mould?: Beast['mould']) { const h = new Hero(base, new Body(await readPack(`${base}body.bin`))); if (beast) h.beast = beast; h.body.mould = beast?.mould ?? mould; await h.dress(look); return h }
  private put(name: string, g: BufferGeometry | null, ...mats: Material[]) {
    for (const m of this.meshes.get(name) ?? []) { this.group.remove(m); (m.material as Material).dispose() }
    for (const m of mats as ShaderMaterial[]) if (m.uniforms['collar']) m.uniforms['collar'] = this.collar   // everyone's vest is cut to their own neck
    this.meshes.set(name, g ? mats.map((mat, i) => { const m = new SkinnedMesh(g, mat); m.bindMode = DetachedBindMode; m.bind(this.skeleton, this.rest); m.frustumCulled = false; m.renderOrder = name === 'hair' ? 2 + i : 0; this.group.add(m); return m }) : [])
  }
  /** Changes the look. Everything is cut to the new body, clothes and hair too. */
  async dress(look: Look) {
    const hair = look.hair ? await readPack(`${this.base}hair-${look.hair}.bin`) : null, B = this.body, f = this.face
    this.look = look; if (hair) B.parts['hair'] = B.fitted(hair, 'hair'); else delete B.parts['hair']
    B.shape(look); const t = B.tip, y = t['eye']!.y, cm = (n: string) => (t[n]!.y - y) * 100, neck = B.joints[B.id['neck']!]!, arm = B.joints[B.id['armL']!]!
    f.lip.value = cm('lip'); f.nose.value = cm('nose'); f.chin.value.set(cm('chin'), t['chin']!.z * 100); this.collar.value.set((neck.y - y) * 100, neck.z * 100, (arm.y - y) * 100, arm.x * 100)
    this.traits = { eyeX: t['eye']!.x * 100, nose: cm('nose'), lip: cm('lip'), chin: cm('chin'), size: look.drawn.size, sharp: look.drawn.sharp, brow: look.drawn.brow, iris: look.eyes, hair: look.hairColour, skin: look.skin, frame: look.frame }
    if (this.beast) { const k = this.beast, m = dark(k.base, k.fire, k.edge, k.seams); for (const n of ['body', 'pants', 'top']) this.put(n, B.parts[n]!, m); return }
    this.put('body', B.parts['body']!, paint('skin', look.skin, look.trim, f), inkLine('skin', f)); this.put('pants', B.parts['pants']!, paint('pants', look.trousers, look.trim), inkLine()); this.put('top', B.parts['top']!, paint('vest', look.top, look.trim), inkLine('vest'))
    this.put('hair', B.parts['hair'] ?? null, hairShadow(), paint('hair', look.hairColour), inkLine('hair'))
    this.put('eyes', hair ? strip(B.parts['body']!) : null, through(f)); for (const m of this.meshes.get('eyes')!) m.renderOrder = 6
  }
  /** What this person feels now. The face moves there by itself. */
  feel(m: Mood | Feeling, look: [number, number] = [0, 0]) { this.want = typeof m === 'string' ? FEELINGS[m] : m; this.gaze = look }
  /** Moves the face on: towards the feeling, a blink now and then, eyes that are never quite still. `px` is how tall the head is on the screen. */
  live(now: number, px: number) {
    if (this.beast || !this.traits) return
    this.visage ??= new Visage(); this.face.plate.value = this.visage.texture
    const gap = now - this.at; this.at = now; const k = gap < 0 || gap > .5 ? 1 : 1 - Math.exp(-gap * 16); this.now_ = blend(this.now_, this.want, k)
    // drawn on twos, as the poses are
    const t = Math.floor(now * 12) / 12, turn = Math.floor((t + this.seed) / 3.4), shut = (t + this.seed) - turn * 3.4 - (Math.sin(turn * 12.9) * .5 + .5) * 2.4, blink = shut >= 0 && shut < .26 && this.want.lid > .3 && now > .3 ? [.45, .04, .35][Math.min(2, Math.floor(shut * 12))]! : 1
    const dart = Math.sin(Math.floor((t + this.seed) / 1.3) * 7.7) * .10, F = { ...this.now_, lid: this.now_.lid * blink }
    const key = light.key.value, X = new Vector3(1, 0, 0).applyQuaternion(this.frame.rot[this.body.id['head']!]!).applyQuaternion(this.group.getWorldQuaternion(new Quaternion())), s = X.dot(key); if (Math.abs(s) > .12) this.side = s > 0 ? 1 : -1
    this.face.jaw.value = F.jaw; this.visage.draw(F, this.traits, [this.gaze[0] + dart, this.gaze[1]], this.face.burn.value, this.side, Math.min(3, Math.max(1, Math.round(330 / Math.max(40, px) * 2) / 2)))
  }
  private visage?: Visage; private traits?: Traits; private want: Feeling = FEELINGS.calm; private now_: Feeling = FEELINGS.calm; private gaze: [number, number] = [0, 0]; private at = -9; private side = 1; private seed = Math.random() * 3
  pose(p: Pose) { this.rig.solve(p, this.frame); this.frame.pos.forEach((_, i) => this.frame.matrix(i, this.body.joints[i]!, this.bones[i]!.matrixWorld)); if (this.headless) this.bones[this.body.id['head']!]!.matrixWorld.scale(new Vector3(0, 0, 0)) }
  /** Lights up muscles by name, 0 to 1. */
  glow(m: Record<string, number>) { const list = this.body.pack.head.muscles as string[]; light.glow.value.fill(0); for (const [k, x] of Object.entries(m)) for (const n of k === 'Core' ? ['Abs', 'Side abs', 'Lower back'] : [k]) { const i = list.indexOf(n); if (i > 0) light.glow.value[i] = Math.max(light.glow.value[i]!, x) } }
  dispose() { this.visage?.dispose(); for (const l of this.meshes.values()) for (const m of l) (m.material as Material).dispose(); for (const g of Object.values(this.body.parts)) g.dispose() }
}
