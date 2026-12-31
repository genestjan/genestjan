/** Everybody in the story who is not the player. Cut from the same mesh, so they belong to the same world. */
import { Group } from 'three'
import { LOOK, type Look } from './body.ts'
import { Hero, type Beast } from './hero.ts'
import { chair } from './places.ts'
import type { Pose } from './pose.ts'

/** Pim, eleven. A child's proportions: a smaller body, a bigger head. */
const PIM: Look = { ...LOOK, frame: .5, muscle: -.5, weight: -.5, height: -.2, face: [.6, 1, .4], sliders: { 'face-full': .5, 'nose-wide': -.9, 'jaw-wide': -.4, neck: -.7, shoulders: -.9 }, skin: '#c98f66', hair: 'bob', hairColour: '#5a2f1c', eyes: '#ffb347', top: '#e0a02c', trousers: '#3a5a4a', trim: '#fff2c9', drawn: { size: 1.62, sharp: .35, brow: .7 } }
const small: Beast['mould'] = (p, a, n) => { const k = .70, head = p.y > n.y - .01; if (head) { p.x *= 1.24; p.z = n.z + (p.z - n.z) * 1.22; p.y = n.y + (p.y - n.y) * 1.24 } else if (p.y > a.y * .55) p.x *= .92; p.x *= k; p.y *= k; p.z *= k }
/** Dado, trainer. Sixty-odd, arms like bridge cables, laughs with his whole body. */
const DADO: Look = { ...LOOK, frame: 1, muscle: 1, weight: .45, height: .1, face: [1, .2, .5], sliders: { 'nose-wide': .5, 'nose-long': .3, 'jaw-wide': .8, 'mouth-wide': .4, 'face-full': .4, neck: .5, shoulders: 1 }, skin: '#7d4f35', hair: 'buzz', hairColour: '#d9dbe6', eyes: '#6b4a2f', top: '#8c2f39', trousers: '#2b2e3d', trim: '#ffb347', drawn: { size: 1.1, sharp: .8, brow: 1.7 } }

export const SEAT: Pose = { hips: [-4, 0, 0], back: [4, 0, 0], neck: [-2, 0, 0], at: [0, .565, -.06], legs: [{ to: [.12, .20, .46], pole: [.15, 1, .6], flat: -6, turn: 4 }, { to: [-.12, .20, .46], pole: [-.15, 1, .6], flat: -6, turn: 4 }],
  arms: [{ to: [.32, .66, .20], pole: [1, .2, -1], fingers: [-.1, -.3, 1], palm: [0, -1, -.2], grip: .5 }, { to: [-.32, .66, .20], pole: [-1, .2, -1], fingers: [.1, -.3, 1], palm: [0, -1, -.2], grip: .5 }] }
export const LAUGH: Pose = { ...SEAT, hips: [-6, 0, 0], back: [-4, 0, 0], neck: [-8, 4, 6], arms: [{ to: [.10, .88, .20], pole: [1, -.4, -.4], fingers: [-1, 0, .2], palm: [0, 0, -1], grip: .3 }, { to: [-.36, .72, .14], pole: [-1, .2, -1], fingers: [.2, -.5, 1], palm: [0, -1, 0], grip: .7 }] }
export const POINT: Pose = { ...SEAT, back: [8, 0, 6], neck: [-6, 0, -4], arms: [{ to: [.32, .66, .20], pole: [1, .2, -1], fingers: [-.1, -.3, 1], palm: [0, -1, -.2], grip: .5 }, { to: [-.16, 1.02, .46], pole: [-1, -.8, .2], fingers: [.5, .6, .5], palm: [.4, 0, -1], grip: 1 }] }

export interface Person { hero: Hero; group: Group }
export async function meetPim(base: string): Promise<Person> { const h = await Hero.load(base, PIM, undefined, small); return { hero: h, group: h.group } }
export async function meetDado(base: string): Promise<Person> { const h = await Hero.load(base, DADO), g = new Group(); g.add(h.group, chair()); return { hero: h, group: g } }
