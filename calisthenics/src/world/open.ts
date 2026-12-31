/** Opens the one stage of the app when it is first needed, and hands the same one to every page after that. */
import type { Look } from '../contract.ts'
import { Duel } from './duel.ts'
import { calm } from './calm.ts'
import { Projector } from './projector.ts'
import { Theatre } from './theatre.ts'

export interface Stage { theatre: Theatre; duel: Duel; projector: Projector }
export const BASE = `${import.meta.env.BASE_URL}media/avatar/`
let opening: Promise<Stage | null> | null = null

async function make(look: Look | null): Promise<Stage | null> {
  const canvas = document.createElement('canvas'); canvas.setAttribute('aria-hidden', 'true')
  try {
    const theatre = await Theatre.open(canvas, BASE, look)
    // the phone may take the drawing away when it is short of memory: the next page opens a new stage
    canvas.addEventListener('webglcontextlost', () => { opening = null })
    return { theatre, duel: new Duel(theatre), projector: new Projector(theatre, BASE) }
  } catch (e) { console.warn('The stage is not available', e); opening = null; return null }
}
/** Null when this phone cannot draw it, or its files are not here yet. Words and training never depend on it. */
export async function openStage(look: Look | null, gifts: string[], keeper: string | null = null): Promise<Stage | null> {
  calm.still = matchMedia('(prefers-reduced-motion: reduce)').matches
  const s = await (opening ??= make(look)); if (!s) return null
  try { await s.theatre.dress(look, gifts); await s.theatre.meet(keeper) } catch (e) { console.warn('Part of the stage is not available', e) }
  s.theatre.drop = 0; s.projector.clear(); return s
}
