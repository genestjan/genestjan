/** The player's character as plain data: the usual one, what may be chosen, and the limits. Nothing here draws, so any page may read it. */
import type { Look } from './contract.ts'

export const HAIR = ['tousled', 'spike', 'swept', 'wild', 'long', 'bob', 'ponytail', 'afro', 'buzz'] as const
export const LOOK: Look = { frame: 1, muscle: .75, weight: -.55, height: .2, face: [1, .6, 1], sliders: { 'nose-wide': -.8, 'nose-long': -.4, 'jaw-wide': -.4, 'mouth-wide': -.4, 'face-full': -.35, neck: .1, shoulders: .45, lats: .7, waist: -.8, thighs: -.7, calves: -.2, hips: -.7, taper: .9, chest: .4, 'head-invertedtriangular': .35 }, skin: '#e2b08c', hair: 'tousled', hairColour: '#1b1a2e', eyes: '#58d8ff', top: '#1a1c2b', trousers: '#23263a', trim: '#46d7ff', drawn: { size: 1.42, sharp: 1, brow: 1 } }

const part = (v: unknown, low: number, high: number, other: number) => typeof v === 'number' && Number.isFinite(v) ? Math.min(high, Math.max(low, v)) : other
const colour = (v: unknown, other: string) => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v : other
/** What was stored, kept inside the limits, because names here pick files and numbers bend the body. Null when there is no character yet. */
export function cleanLook(v: unknown): Look | null {
  if (!v || typeof v !== 'object') return null
  const l = v as Partial<Look>, d = LOOK, face = Array.isArray(l.face) ? l.face : d.face, drawn = l.drawn ?? d.drawn
  return {
    frame: part(l.frame, 0, 1, d.frame), muscle: part(l.muscle, -1, 1, 0), weight: part(l.weight, -1, 1, 0), height: part(l.height, -1, 1, 0),
    face: [part(face[0], 0, 1, 1), part(face[1], 0, 1, 0), part(face[2], 0, 1, 0)],
    sliders: Object.fromEntries(Object.entries(l.sliders ?? {}).filter(([k]) => /^[a-z-]{1,40}$/.test(k)).slice(0, 40).map(([k, n]) => [k, part(n, -1, 1, 0)])),
    skin: colour(l.skin, d.skin), hair: (HAIR as readonly unknown[]).includes(l.hair) ? l.hair! : d.hair, hairColour: colour(l.hairColour, d.hairColour), eyes: colour(l.eyes, d.eyes),
    top: colour(l.top, d.top), trousers: colour(l.trousers, d.trousers), trim: colour(l.trim, d.trim),
    drawn: { size: part(drawn.size, .5, 2, 1), sharp: part(drawn.sharp, 0, 2, 1), brow: part(drawn.brow, 0, 2, 1) },
  }
}
