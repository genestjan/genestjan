/** The character on the stage: meshes, colours, the face and the pose of the moment. */
import { DetachedBindMode, Bone, type BufferGeometry, Group, type Material, Matrix4, Skeleton, SkinnedMesh } from 'three'
import { Body, Frame, LOOK, readPack, type Look } from './body.ts'
import { dark, face, hairShadow, inkLine, light, paint } from './ink.ts'
import { Rig, type Pose } from './pose.ts'

export const HAIR = ['tousled', 'spike', 'swept', 'wild', 'long', 'bob', 'ponytail', 'afro', 'buzz'] as const

/** A boss cut from the same cloth: its own proportions, black stone skin, its own fire. */
export interface Beast { mould: NonNullable<Body['mould']>; base: string; fire: string; edge: string; seams?: number }

export class Hero {
  group = new Group(); body: Body; rig: Rig; frame: Frame; skeleton: Skeleton; look: Look = LOOK; face = face()
  beast?: Beast
  private base: string; private bones: Bone[]; private rest = new Matrix4(); private meshes = new Map<string, SkinnedMesh[]>()
  private constructor(base: string, body: Body) {
    this.base = base; this.body = body; this.rig = new Rig(body); this.frame = new Frame(body.names.length)
    this.bones = body.names.map(() => { const b = new Bone(); b.matrixAutoUpdate = b.matrixWorldAutoUpdate = false; return b })
    this.skeleton = new Skeleton(this.bones, body.names.map(() => new Matrix4()))
  }
  static async load(base: string, look: Look = LOOK, beast?: Beast) { const h = new Hero(base, new Body(await readPack(`${base}body.bin`))); if (beast) { h.beast = beast; h.body.mould = beast.mould } await h.dress(look); return h }
  private put(name: string, g: BufferGeometry | null, ...mats: Material[]) {
    for (const m of this.meshes.get(name) ?? []) { this.group.remove(m); (m.material as Material).dispose() }
    this.meshes.set(name, g ? mats.map((mat, i) => { const m = new SkinnedMesh(g, mat); m.bindMode = DetachedBindMode; m.bind(this.skeleton, this.rest); m.frustumCulled = false; m.renderOrder = name === 'hair' ? 2 + i : 0; this.group.add(m); return m }) : [])
  }
  /** Changes the look. Everything is cut to the new body, clothes and hair too. */
  async dress(look: Look) {
    const hair = look.hair ? await readPack(`${this.base}hair-${look.hair}.bin`) : null, B = this.body, f = this.face
    this.look = look; if (hair) B.parts['hair'] = B.fitted(hair, 'hair'); else delete B.parts['hair']
    B.shape(look); const t = B.tip, y = t['eye']!.y; f.eyeAt.value.set(t['eye']!.x * 100 + .15, -.15); f.lip.value = (t['lip']!.y - y) * 100; f.nose.value = (t['nose']!.y - y) * 100; f.chin.value.set((t['chin']!.y - y) * 100, t['chin']!.z * 100); if (!this.beast) light.collar.value.set((B.joints[B.id['neck']!]!.y - y) * 100, B.joints[B.id['neck']!]!.z * 100, (B.joints[B.id['armL']!]!.y - y) * 100, B.joints[B.id['armL']!]!.x * 100)
    f.iris.value.set(look.eyes); f.size.value = look.drawn.size; f.sharp.value = look.drawn.sharp; f.brow.value = look.drawn.brow
    if (this.beast) { const k = this.beast, m = dark(k.base, k.fire, k.edge, k.seams); for (const n of ['body', 'pants', 'top']) this.put(n, B.parts[n]!, m); return }
    this.put('body', B.parts['body']!, paint('skin', look.skin, look.trim, f), inkLine('skin')); this.put('pants', B.parts['pants']!, paint('pants', look.trousers, look.trim), inkLine()); this.put('top', B.parts['top']!, paint('vest', look.top, look.trim), inkLine('vest'))
    this.put('hair', B.parts['hair'] ?? null, hairShadow(), paint('hair', look.hairColour), inkLine('hair'))
  }
  pose(p: Pose) { this.rig.solve(p, this.frame); this.frame.pos.forEach((_, i) => this.frame.matrix(i, this.body.joints[i]!, this.bones[i]!.matrixWorld)) }
  /** Lights up muscles by name, 0 to 1. */
  glow(m: Record<string, number>) { const list = this.body.pack.head.muscles as string[]; light.glow.value.fill(0); for (const [k, x] of Object.entries(m)) for (const n of k === 'Core' ? ['Abs', 'Side abs', 'Lower back'] : [k]) { const i = list.indexOf(n); if (i > 0) light.glow.value[i] = Math.max(light.glow.value[i]!, x) } }
  dispose() { for (const l of this.meshes.values()) for (const m of l) (m.material as Material).dispose(); for (const g of Object.values(this.body.parts)) g.dispose() }
}
