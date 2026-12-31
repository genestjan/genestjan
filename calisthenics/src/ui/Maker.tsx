/** The player makes their character: a live figure on top, choices below. Every change shows at once. */
import { useRef, useState } from 'preact/hooks'
import type { Look } from '../contract.ts'
import { HAIR, LOOK } from '../look.ts'
import type { Stage as Open } from '../world/open.ts'
import { Icon } from './kit.tsx'
import { Stage } from './Stage.tsx'
import './maker.css'

type Tab = 'Body' | 'Face' | 'Hair' | 'Clothes'
const TABS: Tab[] = ['Body', 'Face', 'Hair', 'Clothes']
const SKIN = ['#f6d7c3', '#efc2a0', '#e2b08c', '#d19a72', '#c08457', '#a86d44', '#8d5636', '#70422a', '#533020', '#3a2219']
const HAIRS = ['#14131f', '#1b1a2e', '#3a2418', '#6b3f22', '#a8662f', '#d9a441', '#f0dfae', '#d9dbe6', '#b3203a', '#5a35c9', '#1f6fd6', '#1fa287']
const EYES = ['#58d8ff', '#6b4a2f', '#a8752f', '#4fae6a', '#7a8aa6', '#b45cff', '#ff5a6e', '#ffc04a']
const CLOTH = ['#1a1c2b', '#f1f1f4', '#7d1f2e', '#1d3f7a', '#1f5a47', '#4b2a78', '#b3701c', '#5b6274'], TRIM = ['#46d7ff', '#ffb44a', '#ff3a5e', '#7ef06a', '#c25bff', '#ffffff']
const NAMES: Record<string, string> = { tousled: 'Tousled', spike: 'Spikes', swept: 'Swept back', wild: 'Wild', long: 'Long', bob: 'Bob', ponytail: 'Ponytail', afro: 'Afro', buzz: 'Buzz cut', '': 'None' }
const FACES: [string, Look['face']][] = [['Face 1', [1, .1, .1]], ['Face 2', [.1, 1, .1]], ['Face 3', [.1, .1, 1]], ['Mix', [1, .6, 1]]]
/** Starting points, so that one tap already gives somebody. */
const START: [string, Partial<Look>][] = [
  ['Lean', {}],
  ['Small', { frame: 0, height: -.4, muscle: 0, weight: -.3, face: [.2, 1, .2], hair: 'bob', skin: '#d19a72', eyes: '#a8752f', trim: '#ffb44a', sliders: { 'nose-wide': -.6, 'jaw-wide': -.7, neck: -.5, shoulders: -.5 } }],
  ['Strong', { muscle: .9, weight: .1, height: .3, hair: 'swept', hairColour: '#3a2418', skin: '#c08457', eyes: '#4fae6a', trim: '#7ef06a', sliders: { 'nose-wide': -.2, 'jaw-wide': .3, neck: .3, shoulders: .5 } }],
  ['Big', { muscle: .2, weight: .8, height: .1, face: [1, .1, .1], hair: 'buzz', skin: '#8d5636', eyes: '#6b4a2f', trim: '#ff3a5e', sliders: { 'face-full': .3, 'jaw-wide': .1 } }],
  ['Tall', { frame: 0, height: .8, muscle: .4, weight: -.2, face: [.1, .1, 1], hair: 'ponytail', hairColour: '#14131f', skin: '#70422a', eyes: '#ffc04a', trim: '#c25bff', sliders: { 'nose-wide': -.4, 'jaw-wide': -.5, neck: -.3 } }],
  ['Veteran', { muscle: .4, weight: .1, height: 0, face: [1, .1, .1], hair: 'swept', hairColour: '#d9dbe6', skin: '#efc2a0', eyes: '#7a8aa6', drawn: { size: 1.1, sharp: .9, brow: 1.5 }, sliders: { 'nose-long': .3, 'jaw-wide': .2 } }],
]
const pick = <T,>(a: readonly T[]) => a[Math.floor(Math.random() * a.length)]!, any = (low: number, high: number) => Math.round((low + Math.random() * (high - low)) * 100) / 100
const surprise = (): Look => ({ ...LOOK, frame: pick([0, 1]), muscle: any(-.3, .8), weight: any(-.5, .5), height: any(-.6, .7), face: pick(FACES)[1], skin: pick(SKIN), hair: pick(HAIR), hairColour: pick(HAIRS), eyes: pick(EYES), top: pick(CLOTH), trousers: pick(CLOTH), trim: pick(TRIM), sliders: { 'nose-wide': any(-.9, .2), 'jaw-wide': any(-.8, .3), 'mouth-wide': any(-.5, .3), 'face-full': any(-.5, .3), neck: any(-.6, .2), shoulders: any(-.6, .4) }, drawn: { size: any(1.1, 1.5), sharp: any(.6, 1.3), brow: any(.7, 1.4) } })

function Range({ label, value, low = -1, high = 1, ends, onChange }: { label: string; value: number; low?: number; high?: number; ends: [string, string]; onChange(v: number): void }) {
  return <label class="range"><b>{label}</b><input type="range" min={low} max={high} step=".05" value={value} aria-valuetext={value < low + (high - low) * .34 ? ends[0] : value > low + (high - low) * .66 ? ends[1] : 'Middle'} onInput={e => onChange(Number(e.currentTarget.value))} /><small aria-hidden="true"><span>{ends[0]}</span><span>{ends[1]}</span></small></label>
}
function Colours({ label, list, value, onChange }: { label: string; list: string[]; value: string; onChange(v: string): void }) {
  return <fieldset class="colours"><legend>{label}</legend><div>{list.map((c, i) => <button type="button" class="dot" style={`--c:${c}`} aria-label={`${label} ${i + 1}`} aria-pressed={c === value} onClick={() => onChange(c)} />)}</div></fieldset>
}

export function Maker({ value, gifts, onChange }: { value: Look; gifts?: string[]; onChange(l: Look): void }) {
  const [tab, setTab] = useState<Tab>('Body'), turn = useRef(0), held = useRef<number | null>(null), zoom = useRef(0), near = tab === 'Face' || tab === 'Hair'
  const set = (p: Partial<Look>) => onChange({ ...value, ...p }), slide = (name: string) => (v: number) => set({ sliders: { ...value.sliders, [name]: v } }), at = (name: string) => value.sliders[name] ?? 0, drawn = (p: Partial<Look['drawn']>) => set({ drawn: { ...value.drawn, ...p } })
  const frame = ({ theatre: T, duel }: Open, dt: number) => { zoom.current += ((near ? 1 : 0) - zoom.current) * Math.min(1, dt * 7); if (held.current === null) turn.current *= 1 - Math.min(1, dt * .6); duel.portrait(dt, zoom.current, turn.current + .12 * Math.sin(T.time * .5)) }
  return <div class="maker">
    <Stage class="figure" look={value} gifts={gifts} frame={frame}><p class="soft">Your character is on the way.</p></Stage>
    <div class="spin" aria-hidden="true" onPointerDown={e => { held.current = e.clientX; e.currentTarget.setPointerCapture(e.pointerId) }} onPointerMove={e => { if (held.current !== null) { turn.current += (e.clientX - held.current) * .012; held.current = e.clientX } }} onPointerUp={() => { held.current = null }} onPointerCancel={() => { held.current = null }} />
    <div class="starts-row" role="group" aria-label="Start from">{START.map(([name, l]) => <button type="button" class="chip" onClick={() => onChange({ ...LOOK, ...l })}>{name}</button>)}<button type="button" class="chip" onClick={() => onChange(surprise())}><Icon name="swap" />Surprise me</button></div>
    <div class="tabs-row" role="group" aria-label="What to change">{TABS.map(t => <button type="button" class="btn" aria-pressed={t === tab} onClick={() => setTab(t)}>{t}</button>)}</div>
    {tab === 'Body' && <div class="fields">
      <p class="soft small">Make it look like you today. It is your hero, so nobody can get it wrong.</p>
      <Range label="Frame" value={value.frame} low={0} ends={['Narrow', 'Broad']} onChange={frame => set({ frame })} /><Range label="Muscle" value={value.muscle} ends={['Soft', 'Strong']} onChange={muscle => set({ muscle })} /><Range label="Size" value={value.weight} ends={['Slim', 'Big']} onChange={weight => set({ weight })} />
      <Range label="Height" value={value.height} ends={['Short', 'Tall']} onChange={height => set({ height })} /><Range label="Shoulders" value={at('shoulders')} ends={['Narrow', 'Wide']} onChange={slide('shoulders')} /><Colours label="Skin" list={SKIN} value={value.skin} onChange={skin => set({ skin })} />
    </div>}
    {tab === 'Face' && <div class="fields">
      <fieldset class="segments"><legend>Shape</legend><div>{FACES.map(([name, face]) => <button type="button" class="btn" aria-pressed={face.every((n, i) => n === value.face[i])} onClick={() => set({ face })}>{name}</button>)}</div></fieldset>
      <Range label="Jaw" value={at('jaw-wide')} ends={['Fine', 'Wide']} onChange={slide('jaw-wide')} /><Range label="Cheeks" value={at('face-full')} ends={['Thin', 'Full']} onChange={slide('face-full')} /><Range label="Nose width" value={at('nose-wide')} ends={['Narrow', 'Wide']} onChange={slide('nose-wide')} /><Range label="Nose length" value={at('nose-long')} ends={['Short', 'Long']} onChange={slide('nose-long')} /><Range label="Mouth" value={at('mouth-wide')} ends={['Small', 'Wide']} onChange={slide('mouth-wide')} />
      <Range label="Eye size" value={value.drawn.size} low={.9} high={1.6} ends={['Small', 'Big']} onChange={size => drawn({ size })} /><Range label="Look" value={value.drawn.sharp} low={0} high={1.4} ends={['Soft', 'Sharp']} onChange={sharp => drawn({ sharp })} /><Range label="Eyebrows" value={value.drawn.brow} low={.4} high={1.8} ends={['Light', 'Heavy']} onChange={brow => drawn({ brow })} />
      <Colours label="Eyes" list={EYES} value={value.eyes} onChange={eyes => set({ eyes })} />
    </div>}
    {tab === 'Hair' && <div class="fields"><fieldset class="segments wrap"><legend>Style</legend><div>{HAIR.map(h => <button type="button" class="btn" aria-pressed={h === value.hair} onClick={() => set({ hair: h })}>{NAMES[h]}</button>)}</div></fieldset><Colours label="Hair colour" list={HAIRS} value={value.hairColour} onChange={hairColour => set({ hairColour })} /></div>}
    {tab === 'Clothes' && <div class="fields"><Colours label="Top" list={CLOTH} value={value.top} onChange={top => set({ top })} /><Colours label="Trousers" list={CLOTH} value={value.trousers} onChange={trousers => set({ trousers })} /><Colours label="Edges" list={TRIM} value={value.trim} onChange={trim => set({ trim })} /></div>}
  </div>
}
