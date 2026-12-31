/** The fight above the buttons: the player's character does the exercise, and every finished set lands on the Keeper. It only shows; the workout never waits for it. */
import { useEffect, useRef, useState } from 'preact/hooks'
import type { ComponentChildren } from 'preact'
import { music, sfx, type SfxId } from '../../device/sound.ts'
import { state } from '../../state.ts'
import { type Now as FoeNow, type Panel, cardOf, foeNow, worn } from '../../story.ts'
import { Bar } from '../../ui/Game.tsx'
import { Plate } from '../../ui/Reader.tsx'
import { Stage } from '../../ui/Stage.tsx'
import type { Beat, Now } from '../../world/duel.ts'
import type { Stage as Open } from '../../world/open.ts'

/** Exercises the character can already show. For any other it stands guard, and the finished set is the blow. */
export const SHOWN = new Set(['duck-under', 'jab-cross', 'push-up', 'knee-push-up', 'wall-push-up'])
const SOUND: Record<Beat, [SfxId, number]> = { swing: ['sweep', .8], duck: ['duck', 1], jab: ['jab', 1], hit: ['hit', 1], push: ['hit', .7], draw: ['sweep', .5], heavy: ['heavy', 1], crack: ['crack', 1] }

export function Arena({ now, saves, children }: { now(): Omit<Now, 'left' | 'foe'>; /** how many sets have been saved; each one is a blow */ saves: number; children: ComponentChildren }) {
  const foe = foeNow(), open = useRef<Open | null>(null), before = useRef<{ foe: FoeNow | null; saves: number }>({ foe, saves }), [hit, setHit] = useState<{ n: number; weak: boolean; key: number } | null>(null)
  /** The number and the bar wait for the fist: until it lands, the health from before the set is shown. */
  const landed = useRef<(() => void) | null>(null), [felt, setFelt] = useState(saves), seen = useRef(foe); if (felt === saves) seen.current = foe
  const bar = seen.current
  const share = foe ? foe.left / foe.health : 0, latest = useRef({ share, here: false }); latest.current = { share, here: !!foe && !foe.fallen && foe.keeper.id === 'slab' }
  const layers = !foe ? 1 : share > .66 ? 1 : share > .33 ? 2 : 3
  useEffect(() => { music('slab', { layers, fade: 2 }) }, [layers])
  useEffect(() => () => music(null, { fade: 2 }), [])
  useEffect(() => {
    const was = before.current; before.current = { foe, saves }; if (saves === was.saves) return
    const n = was.foe ? was.foe.left - (foe?.keeper.id === was.foe.keeper.id ? foe.left : 0) : 0; if (n <= 0) { setFelt(saves); return }
    const last = state.sets.reduce<typeof state.sets[number] | null>((a, s) => (!a || s.atMs >= a.atMs ? s : a), null)
    const land = () => { if (landed.current !== land) return; landed.current = null; setFelt(saves); setHit({ n, weak: !!last && was.foe!.weak.includes(last.exerciseId), key: saves }) }
    landed.current = land
    if (!open.current) { land(); sfx('heavy'); return }   // no picture on this phone: the number and the sound still come
    const late = setTimeout(land, 2600)   // a phone that draws very slowly
    void open.current.duel.play('blow').then(() => { land(); if (foe?.fallen && state.live?.session.status !== 'Finished') { sfx('fall'); return open.current?.duel.play('fall') } })
    return () => clearTimeout(late)
  }, [saves])
  // the first time a move comes up, its picture from the comic cuts in. It lies over the fight only: the count and every button stay in reach
  const doing = now(), move = doing.act === 'move' && foe && !foe.fallen ? doing.move : '', shown = useRef(new Set<string>()), [card, setCard] = useState<Panel | null>(null)
  useEffect(() => {
    if (!move || shown.current.has(move)) return
    const c = cardOf(foe!.keeper.id, move), wait = shown.current.size || saves ? 0 : 2000; shown.current.add(move); if (!c) return
    const a = setTimeout(() => { setCard(c); if (c.sfx) sfx(c.sfx as SfxId) }, wait), b = setTimeout(() => setCard(null), wait + 2300); return () => { clearTimeout(a); clearTimeout(b); setCard(null) }
  }, [move])
  return <div class="arena">
    <Stage look={state.settings.look} gifts={worn()} keeper={foe?.keeper.id ?? null} frame={(s, dt) => s.duel.frame({ ...now(), left: latest.current.share, foe: latest.current.here }, dt)}
      onOpen={s => { open.current = s; s.theatre.drop = foe ? .16 : 0; s.duel.onBeat = b => { sfx(SOUND[b][0], { gain: SOUND[b][1] }); if (b === 'heavy') landed.current?.() }; if (latest.current.here && !saves) void s.duel.play('meet') }} />
    {bar && <div class="foe-hud"><p><b>{bar.keeper.name}</b><span class="num">{bar.fallen ? 0 : bar.left} / {bar.fallen ? '0' : bar.health}</span></p><Bar value={bar.left / bar.health} label={`${bar.keeper.name}: health left`} /></div>}
    {hit && <p class="blow" key={hit.key} aria-hidden="true">{hit.n}{hit.weak && <small>Weak spot</small>}</p>}
    {card && <div class="cut-in in" key={card.art} onClick={() => setCard(null)}><Plate p={card} eager /></div>}
    <div class="count">{children}</div>
  </div>
}
