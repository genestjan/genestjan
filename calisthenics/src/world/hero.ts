/** The character on the stage: meshes, colours and the pose of the moment. */
import { Bone, DoubleSide, Group, Matrix4, Mesh, MeshBasicMaterial, type BufferGeometry, type Material, Skeleton, SkinnedMesh, SRGBColorSpace, type Texture, TextureLoader } from 'three'
import { Body, Frame, LOOK, readPack, type Look } from './body.ts'
import { eyePaint, inkLine, light, paint } from './ink.ts'
import { Rig, type Pose } from './pose.ts'

const load = (base: string, name: string) => new Promise<Texture>((ok, no) => new TextureLoader().load(`${base}${name}.webp`, t => { t.colorSpace = SRGBColorSpace; t.anisotropy = 4; ok(t) }, undefined, no))

/** Hair made of drawn locks, without a picture. */
export const DRAWN = new Set(['spike', 'fringe', 'swept', 'wild', 'flow'])

export class Hero {
  group = new Group(); body: Body; rig: Rig; frame: Frame; skeleton: Skeleton; look: Look = LOOK
  private base: string; private bones: Bone[]; private rest = new Matrix4(); private meshes = new Map<string, SkinnedMesh[]>()
  private constructor(base: string, body: Body) {
    this.base = base; this.body = body; this.rig = new Rig(body); this.frame = new Frame(body.names.length)
    this.bones = body.names.map(() => { const b = new Bone(); b.matrixAutoUpdate = b.matrixWorldAutoUpdate = false; return b })
    this.skeleton = new Skeleton(this.bones, body.names.map(() => new Matrix4()))
  }
  static async load(base: string, look: Look = LOOK) { const h = new Hero(base, new Body(await readPack(`${base}body.bin`))); await h.dress(look); return h }
  private put(name: string, g: BufferGeometry, ...mats: Material[]) {
    for (const m of this.meshes.get(name) ?? []) { this.group.remove(m); (m.material as Material).dispose() }
    this.meshes.set(name, mats.map(mat => { const m = new SkinnedMesh(g, mat); m.bind(this.skeleton, this.rest); m.frustumCulled = false; this.group.add(m); return m }))
  }
  /** Changes the look. Everything is cut to the new body, clothes and hair too. */
  async dress(look: Look) {
    const [skin, eye, brow, lash, hairMap, hair] = await Promise.all([load(this.base, look.frame >= .5 ? 'skin-m' : 'skin-f'), load(this.base, 'eye'), load(this.base, look.brows), load(this.base, 'lashes'),
      look.hair && !DRAWN.has(look.hair) ? load(this.base, `hair-${look.hair}`) : null, look.hair ? readPack(`${this.base}hair-${look.hair}.bin`) : null])
    this.look = look; const B = this.body; if (hair) B.parts['hair'] = B.fitted(hair, 'hair'); else delete B.parts['hair']
    B.shape(look); if (B.parts['hair']) B.fit(B.parts['hair'])
    this.put('body', B.parts['body']!, paint('skin', look.skin, skin), inkLine()); this.put('pants', B.parts['pants']!, paint('cloth', look.trousers, null, look.trim), inkLine()); this.put('top', B.parts['top']!, paint('cloth', look.top, null, look.trim), inkLine())
    this.put('eyes', B.parts['eyes']!, eyePaint(look.eyes, eye))
    this.put('lashes', B.parts['lashes']!, new MeshBasicMaterial({ map: lash, alphaTest: .35, side: DoubleSide, color: '#120d12' })); this.put('brows', B.parts[`brows/${look.brows}`]!, new MeshBasicMaterial({ map: brow, alphaTest: .3, side: DoubleSide, color: look.hairColour }))
    if (B.parts['hair']) this.put('hair', B.parts['hair'], paint('hair', look.hairColour, hairMap), ...(DRAWN.has(look.hair) ? [inkLine()] : [])); else this.put('hair', B.parts['eyes']!)
  }
  pose(p: Pose) { this.rig.solve(p, this.frame); this.frame.pos.forEach((_, i) => this.frame.matrix(i, this.body.joints[i]!, this.bones[i]!.matrixWorld)) }
  /** Lights up muscles by name, 0 to 1. */
  glow(m: Record<string, number>) { const list = this.body.pack.head.muscles as string[]; light.glow.value.fill(0); for (const [k, x] of Object.entries(m)) for (const n of k === 'Core' ? ['Abs', 'Side abs', 'Lower back'] : [k]) { const i = list.indexOf(n); if (i > 0) light.glow.value[i] = Math.max(light.glow.value[i]!, x) } }
  dispose() { for (const l of this.meshes.values()) for (const m of l) (m.material as Material).dispose(); for (const g of Object.values(this.body.parts)) g.dispose() }
}
export type { Mesh }
